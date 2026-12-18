import { localDay, nextDayIso, plain, tag, meta, smallText } from './korova-guardian-tactical.mjs';
const base='https://sport.sky.it', feed=`${base}/rss/sport.xml`;
const month={gen:'Jan',feb:'Feb',mar:'Mar',apr:'Apr',mag:'May',giu:'Jun',lug:'Jul',ago:'Aug',set:'Sep',ott:'Oct',nov:'Nov',dic:'Dec'};
const months='gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre'.split(' ');
const competitionPath=/^\/calcio\/serie-a\/partite\/\d{4}\/giornata-\d{1,2}\/[a-z0-9-]+\/risultato-gol$/;
function safePage(raw){
 try{const u=new URL(raw);return u.origin===base&&!u.username&&!u.password&&!u.search&&!u.hash&&competitionPath.test(u.pathname)?u.href:'';}catch{return '';}
}
function parseRSS(xml){
 return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0,120).map(([,row])=>{
  const raw=tag(row,'pubDate').match(/^(?:[a-z]{3},\s+)?(\d{1,2}) ([a-z]{3}) (\d{4} \d\d:\d\d:\d\d GMT)$/i);
  const pub=raw&&Date.parse(`${raw[1]} ${month[raw[2].toLowerCase()]??raw[2]} ${raw[3]}`);
  return {url:safePage(tag(row,'link')),title:plain(tag(row,'title')),pub};
 });
}
const prose=/(?:pressing|pressione|costruzione|blocco|ripartenza|manovra|secondo palo|imbucata|difende|calcio piazzato|spazi[oa]|ritmi)/i;
const stripComments=s=>s.replace(/<!--[\s\S]*?-->/g,'');
function capture(html,name){
 const re=new RegExp(`<span\\b[^>]*class="[^"]*\\b${name}(?=[ "_>-])[^"]*"[^>]*>([\\s\\S]*?)<\\/span>`,'i');
 return plain(html.match(re)?.[1]);
}
function extract(html){
 const intro=html.match(/<div\b[^>]*class="c-article-abstract(?: |\")[^>]*>\s*<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1];
 const summary=plain(intro);
 if(summary.length<250)return [];
 const reports=[];
 // The page may also include ratings, statistics, preview and generic live scores.
 // Keep only the editorial summary and detailed, minute-tagged match events.
 for(const post of html.split(/<div\b[^>]*class="lvbg-post"[^>]*>/i).slice(1,130)){
  const first=post.match(/<div\b[^>]*class="lvbg-post__body"[^>]*>[\s\S]*?<p\b[^>]*>([\s\S]*?)<\/p>/i);
  if(!first)continue;
  const event=plain(post.slice(0,first.index)),text=plain(first[1]);
  const stamp=`${event} ${text}`.match(/(?:^|\s)(\d{1,3})(?:\+\d{1,2})?\s*['’]\s*-/);
  if(stamp&&Number(stamp[1])>=1&&Number(stamp[1])<=120&&text.length>=75&&prose.test(text))reports.push(text);
 }
 return [...new Set([summary,...reports])];
}
export async function skyItaliaExactReport(match,{fetchImpl,now,allowNextDay=false,cache,matchesBoth,matchesSide}){
 const day=String(match.date??''),kick=Date.parse(`${match.time??''}+01:00`);
 const [yr,mo,dt]=day.split('-'),expectedDate=`${Number(dt)} ${months[Number(mo)-1]} ${yr}`;
 const h=match.home_score,a=match.away_score;
 const allowedDays=/^\d{4}-\d\d-\d\d$/.test(day)?new Set(allowNextDay?[day,nextDayIso(day)]:[day]):new Set();
 if(!allowedDays.size||!Number.isFinite(now)||!Number.isFinite(kick)||!allowedDays.has(localDay(now))||![h,a].every(n=>n!=null&&/^\d{1,2}$/.test(String(n))&&n<=50))return {results:[],status:'not_applicable'};
 if(!cache.has(feed))cache.set(feed,smallText(fetchImpl,feed,'application/rss+xml,application/xml,text/xml',850000).then(parseRSS).catch(()=>null));
 const rows=await cache.get(feed);
 if(!rows)return {results:[],status:'feed_unavailable'};
 const order=new RegExp(`^(.{2,70})-(.{2,70})\\s+${h}\\s*[-–]\\s*${a}(?!\\d)`,'i');
 const headline=s=>{const m=s.match(order);return Boolean(m&&matchesSide(m[1],'home')&&!matchesSide(m[1],'away')&&matchesSide(m[2],'away')&&!matchesSide(m[2],'home'));};
 const candidates=rows.filter(r=>r.url&&Number.isFinite(r.pub)&&r.pub>=kick+75*60000&&r.pub<=now&&allowedDays.has(localDay(r.pub))&&matchesBoth(r.url)&&headline(r.title)).slice(0,2);
 let unavailable=0;
 for(const row of candidates){
  let html;try{html=stripComments(await smallText(fetchImpl,row.url,'text/html',1500000));}catch{unavailable++;continue;}
  if(meta(html,'og:url')!==row.url||capture(html,'ftbl__match-status__label')!=='Fine'||!capture(html,'ftbl__match-data__label-datelong').endsWith(expectedDate))continue;
  if(capture(html,'ftbl__match-countdown__result').replace(/\s/g,'')!==`${h}-${a}`||!headline(meta(html,'og:description').replace(/^Leggi su Sky Sport l'articolo\s+/i,'')))continue;
  const parts=extract(html),body=parts.join('\n\n').slice(0,6400);
  if(body.length<800||parts.length<4||!matchesBoth(body))continue;
  return {results:[{title:row.title,url:row.url,publisher:'Sky Sport Italia',domain:'sport.sky.it',type:'analysis',date:new Date(row.pub).toISOString(),body,contentAvailable:true,matchBasis:'date',provider:'Sky Sport Italia RSS + final match page'}],status:'verified'};
 }
 return {results:[],status:candidates.length?(unavailable===candidates.length?'article_unavailable':'article_not_verified'):'no_indexed_match'};
}

const italpressBase='https://www.italpress.com', italpressFeed=`${italpressBase}/feed/`;
// Separate, dated wire-service reports: no match widget, ratings or live entries.
export async function italpressExactReport(match,{fetchImpl,now,allowNextDay=false,cache,matchesBoth,matchesSide}){
 const day=String(match.date??''),kick=Date.parse(`${match.time??''}+01:00`);
 const h=Number(match.home_score),a=Number(match.away_score);
 const allowedDays=/^\d{4}-\d\d-\d\d$/.test(day)?new Set(allowNextDay?[day,nextDayIso(day)]:[day]):new Set();
 if(!allowedDays.size||!Number.isFinite(now)||!Number.isFinite(kick)||!allowedDays.has(localDay(now))||match.home_score==null||match.away_score==null||![h,a].every(n=>Number.isInteger(n)&&n>=0&&n<=50)||h===a)return {results:[],status:'not_applicable'};
 const higher=Math.max(h,a),lower=Math.min(h,a),winner=h>a?'home':'away',loser=h>a?'away':'home';
 const score=new RegExp(`(?<!\\d)${higher}\\s*[-–]\\s*${lower}(?!\\d)`);
 const exactLine=title=>{
  const clauses=title.split(/\b(?:vince|batte|battut[oa])\b/i);
  if(clauses.length!==2||!score.test(title))return false;
  if(matchesSide(clauses[0],winner)&&!matchesSide(clauses[0],loser)&&matchesSide(clauses[1],loser)&&!matchesSide(clauses[1],winner))return true;
  const [subject,object]=title.split(',');
  return Boolean(object&&/torna a vincere/i.test(subject)&&matchesSide(subject,winner)&&!matchesSide(subject,loser)&&matchesSide(object,loser)&&!matchesSide(object,winner)&&/battut[oa]/i.test(object)&&score.test(object));
 };
 if(!cache.has(italpressFeed))cache.set(italpressFeed,smallText(fetchImpl,italpressFeed,'application/rss+xml,application/xml,text/xml',700000).then(xml=>[...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0,60).map(([,x])=>({url:tag(x,'link'),title:plain(tag(x,'title')),pub:Date.parse(tag(x,'pubDate'))}))).catch(()=>null));
 const rows=await cache.get(italpressFeed);
 if(!rows)return {results:[],status:'feed_unavailable'};
 const safe=url=>{try{const u=new URL(url);return u.origin===italpressBase&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/[a-z0-9-]+\/$/.test(u.pathname)&&!/(?:pagelle|pronostico|diretta|video)/i.test(u.pathname);}catch{return false;}};
 const candidates=rows.filter(r=>safe(r.url)&&Number.isFinite(r.pub)&&r.pub>=kick+75*60000&&r.pub<=now&&allowedDays.has(localDay(r.pub))&&exactLine(r.title)).slice(0,2);
 let unavailable=0;
 for(const row of candidates){
  let html;try{html=await smallText(fetchImpl,row.url,'text/html',1000000);}catch{unavailable++;continue;}
  const published=Date.parse(meta(html,'article:published_time'));
  if(meta(html,'og:url')!==row.url||meta(html,'og:type')!=='article'||!exactLine(meta(html,'og:description'))||!Number.isFinite(published)||Math.abs(published-row.pub)>60000)continue;
  const article=html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1]||'';
  const proseHtml=article.match(/<!-- content -->\s*((?:<p\b[^>]*>[\s\S]*?<\/p>\s*)+)/i)?.[1]||'';
  const lines=[...proseHtml.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(([,p])=>plain(p.replace(/<br\s*\/?\s*>/gi,' ')));
  const body=lines.join('\n\n').slice(0,6500), signals=/assetto tattico|baricentro|mediana|centrocampo|rimessa laterale|pressing|ripartenza|blocco/i;
  const passages=body.split(/(?<=[.!?])\s+/u).filter(s=>s.length>=45&&signals.test(s));
  if(body.length<1000||passages.length<3||!matchesBoth(body))continue;
  return {results:[{title:row.title,url:row.url,publisher:'Italpress',domain:'italpress.com',type:'analysis',date:new Date(published).toISOString(),body,contentAvailable:true,matchBasis:'date',provider:'Italpress RSS + article'}],status:'verified'};
 }
 return {results:[],status:candidates.length?(unavailable===candidates.length?'article_unavailable':'article_not_verified'):'no_indexed_match'};
}
