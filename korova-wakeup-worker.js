// Cron-only wake signal. All collection, writing, verification and Blogger publishing stay in Korova.
export default {
  async scheduled(_controller, env, ctx) {
    const target = String(env.KOROVA_NEWS_URL || '').trim();
    const secret = String(env.NEWS_CRON_SECRET || '').trim();
    if (!target || !secret) throw new Error('Set KOROVA_NEWS_URL and NEWS_CRON_SECRET as Worker secrets/variables.');
    const u = new URL(target);
    if (u.protocol !== 'https:' || u.hostname !== 'korova-publisher.onrender.com' || u.pathname !== '/api/news/run') {
      throw new Error('KOROVA_NEWS_URL must be the exact HTTPS Korova cron endpoint.');
    }
    ctx.waitUntil((async () => {
      const response = await fetch(u, {
        method: 'POST',
        headers: { 'x-korova-cron-secret': secret, 'content-type': 'application/json' },
        body: '{}',
        signal: AbortSignal.timeout(120000)
      });
      if (!response.ok && response.status !== 202) throw new Error(`Korova wake returned HTTP ${response.status}`);
      console.log(`Korova wake accepted: HTTP ${response.status}`);
    })());
  }
};
