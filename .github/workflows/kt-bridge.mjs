/* kt-bridge.mjs — جسر العمليات المتزامنة لمحرك التحليلات (يُستدعى كعملية فرعية)
   الأوضاع: fetch | token | kvget <key> | kvset <key> | kvdel <key> */
import fs from 'node:fs';
import tls from 'node:tls';

const [mode, ...args] = process.argv.slice(2);

function fail(msg, code) { console.error(String(msg)); process.exit(code || 1); }

if (mode === 'fetch') {
  let s = '';
  process.stdin.on('data', d => s += d);
  process.stdin.on('end', async () => {
    try {
      const { url, opts } = JSON.parse(s || '{}');
      const o = opts || {};
      const init = {
        method: String(o.method || 'get').toUpperCase(),
        headers: Object.assign({}, o.headers || {}),
        redirect: o.followRedirects === false ? 'manual' : 'follow'
      };
      if (o.contentType) init.headers['Content-Type'] = o.contentType;
      if (o.payload != null) init.body = typeof o.payload === 'string' ? o.payload : JSON.stringify(o.payload);
      const ctl = new AbortController();
      const to = setTimeout(() => ctl.abort(), Number(o.timeoutMs || 45000));
      init.signal = ctl.signal;
      const r = await fetch(url, init);
      const text = await r.text();
      const headers = {};
      r.headers.forEach((v, k) => { headers[k] = v; });
      clearTimeout(to);
      console.log(JSON.stringify({ code: r.status, text, headers }));
    } catch (e) {
      console.log(JSON.stringify({ code: 0, text: String((e && e.message) || e), headers: {} }));
    }
  });
} else if (mode === 'token') {
  const TF = process.env.KT_TOKEN_FILE || '/tmp/kt-token.json';
  try {
    const c = JSON.parse(fs.readFileSync(TF, 'utf8'));
    if (c && c.token && c.exp > Date.now() + 60000) { console.log(c.token); process.exit(0); }
  } catch {}
  const body = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID || '',
    client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
    refresh_token: process.env.GOOGLE_REFRESH_TOKEN || '',
    grant_type: 'refresh_token'
  });
  fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  }).then(r => r.json()).then(j => {
    if (j && j.access_token) {
      try { fs.writeFileSync(TF, JSON.stringify({ token: j.access_token, exp: Date.now() + ((Number(j.expires_in) || 3600) - 120) * 1000 })); } catch {}
      console.log(j.access_token);
    } else fail('token error: ' + JSON.stringify(j).slice(0, 200), 2);
  }).catch(e => fail(e && e.message, 2));
} else if (mode === 'kvget' || mode === 'kvset' || mode === 'kvdel') {
  let s = '';
  process.stdin.on('data', d => s += d);
  process.stdin.on('end', () => kvRun(mode, args[0], s).then(v => {
    if (v != null) process.stdout.write(String(v));
    process.exit(0);
  }).catch(e => fail(e && e.message, 3)));
} else fail('unknown mode ' + mode);

function kvRun(cmd, key, val) {
  return new Promise((resolve, reject) => {
    const url = new URL(process.env.VALKEY_URL || '');
    const sock = tls.connect({
      host: url.hostname,
      port: Number(url.port || 6379),
      servername: url.hostname,
      rejectUnauthorized: true
    });
    let buf = Buffer.alloc(0);
    let authed = false;
    let wantLen = -1;
    const done = (v) => { try { sock.destroy(); } catch {} resolve(v); };
    const err = (e) => { try { sock.destroy(); } catch {} reject(e); };
    sock.setTimeout(20000, () => err(new Error('kv timeout')));
    sock.on('error', err);
    sock.on('connect', () => {
      if (url.password) {
        const user = url.username && url.username !== 'default' ? url.username + ' ' : '';
        sock.write('AUTH ' + user + decodeURIComponent(url.password) + '\r\n');
      } else { authed = true; send(); }
    });
    sock.on('data', d => {
      buf = Buffer.concat([buf, d]);
      if (!authed) {
        const i = buf.indexOf('\r\n');
        if (i < 0) return;
        const line = buf.slice(0, i).toString();
        buf = buf.slice(i + 2);
        if (line[0] !== '+') return err(new Error('AUTH failed: ' + line));
        authed = true;
        send();
        return;
      }
      parse();
    });
    function send() {
      const kb = Buffer.from(String(key), 'utf8');
      if (cmd === 'kvget') {
        sock.write(Buffer.concat([Buffer.from('*2\r\n$3\r\nGET\r\n$'), Buffer.from(String(kb.length)), Buffer.from('\r\n'), kb, Buffer.from('\r\n')]));
      } else if (cmd === 'kvset') {
        const vb = Buffer.from(String(val == null ? '' : val), 'utf8');
        sock.write(Buffer.concat([
          Buffer.from('*3\r\n$3\r\nSET\r\n$'), Buffer.from(String(kb.length)), Buffer.from('\r\n'), kb, Buffer.from('\r\n$'),
          Buffer.from(String(vb.length)), Buffer.from('\r\n'), vb, Buffer.from('\r\n')
        ]));
      } else {
        sock.write(Buffer.concat([Buffer.from('*2\r\n$3\r\nDEL\r\n$'), Buffer.from(String(kb.length)), Buffer.from('\r\n'), kb, Buffer.from('\r\n')]));
      }
    }
    function parse() {
      if (!buf.length) return;
      /* buf[0] رقم Byte؛ تحويله بString يعطي "43" بدل "+" و"36" بدل "$".
         لذلك كانت ردود Valkey السليمة تُسجّل خطأً ويضيع Get/Set المشترك. */
      const t = String.fromCharCode(buf[0]);
      if (t === '$') {
        const i = buf.indexOf('\r\n');
        if (i < 0) return;
        const len = Number(buf.slice(1, i).toString());
        if (len < 0) return done(null);
        if (buf.length < i + 2 + len + 2) return;
        return done(buf.slice(i + 2, i + 2 + len).toString('utf8'));
      }
      const i = buf.indexOf('\r\n');
      if (i < 0) return;
      const line = buf.slice(0, i).toString();
      if (t === '+') return done(line === '+OK' ? 'OK' : line);
      if (t === ':') return done(line.slice(1));
      return err(new Error('kv error: ' + line));
    }
    if (authed) send();
  });
}
