import 'server-only';
import * as cheerio from 'cheerio';

export type NewsCandidate={title:string;url:string;publishedAt:string;source:string};
export type GeneratedNews={title:string;body:string};
const FEEDS=[
  {url:'https://feeds.bbci.co.uk/sport/football/rss.xml',source:'BBC Sport'},
  {url:'https://www.theguardian.com/football/rss',source:'The Guardian'},
  {url:'https://www.skysports.com/rss/12040',source:'Sky Sports'},
  {url:'https://www.dzfoot.com/feed',source:'DZfoot'},
  {url:'https://www.lagazettedufennec.com/feed/',source:'La Gazette du Fennec'},
  {url:'https://www.ennaharonline.com/feed/',source:'النهار'},
  {url:'https://www.lequipe.fr/rss/actu_rss_Football.xml',source:'L’Équipe'}
] as const;
const ALLOWED=new Set(['bbc.co.uk','bbc.com','theguardian.com','skysports.com','dzfoot.com','lagazettedufennec.com','ennaharonline.com','lequipe.fr']);
function allowed(url:string){try{const u=new URL(url);return u.protocol==='https:'&&[...ALLOWED].some(h=>u.hostname===h||u.hostname.endsWith('.'+h));}catch{return false;}}
function dateOf(s:string){const n=Date.parse(s);return Number.isFinite(n)?new Date(n).toISOString():'';}
export async function discoverNewsCandidates(fetcher:typeof fetch=fetch,now=Date.now()):Promise<NewsCandidate[]>{
 const all:NewsCandidate[]=[];
 await Promise.all(FEEDS.map(async feed=>{try{
  const r=await fetcher(feed.url,{headers:{'user-agent':'KorovaNewsDesk/1.0','accept':'application/rss+xml, application/xml, text/xml'},signal:AbortSignal.timeout(10000)});
  if(!r.ok)return;const xml=(await r.text()).slice(0,1_500_000);const $=cheerio.load(xml,{xmlMode:true});
  $('item, entry').each((_,el)=>{const item=$(el);const title=item.find('title').first().text().trim();let link=item.find('link').first().text().trim()||item.find('link').attr('href')||'';if(!link&&item.find('guid').length)link=item.find('guid').first().text().trim();const published=dateOf(item.find('pubDate').first().text()||item.find('published').first().text()||item.find('updated').first().text());if(title&&link&&published&&now-Date.parse(published)<=72*3600000&&Date.parse(published)<=now+3600000&&allowed(link)){all.push({title:title.slice(0,300),url:new URL(link).href,publishedAt:published,source:feed.source});}});
 }catch{/* A failed feed is isolated; other public feeds continue. */}}));
 const seen=new Set<string>();return all.sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt)).filter(x=>{const key=new URL(x.url).origin+new URL(x.url).pathname;if(seen.has(key))return false;seen.add(key);return true;});
}
export async function writeGroundedArabicDraft(apiKey:string,candidate:NewsCandidate,sourceText:string,fetcher:typeof fetch=fetch):Promise<GeneratedNews>{
 if(!apiKey)throw Error('مفتاح الكاتب غير مضبوط في إعدادات كوروفا.');
 const r=await fetcher('https://integrate.api.nvidia.com/v1/chat/completions',{method:'POST',signal:AbortSignal.timeout(60000),headers:{authorization:'Bearer '+apiKey,'content-type':'application/json'},body:JSON.stringify({model:process.env.NEWS_WRITER_MODEL||'nvidia/nemotron-3-ultra-550b-a55b',temperature:0.2,max_tokens:1800,messages:[{role:'system',content:'أنت محرر أخبار رياضية عربي. اكتب مسودة عربية فصحى فقط اعتمادًا حصريًا على نص المصدر المرفق. لا تضف من ذاكرتك أسماء أو أرقامًا أو تواريخ أو سياقًا. ميّز بوضوح بين الخبر المؤكد والمفاوضات والاحتمالات. لا تنسب إلى جهة إعلانًا لم يصدر عنها. لا تستخدم وصف «رسمي» إلا إذا ورد بيان رسمي صريح في المصدر. أخرج JSON فقط بالشكل {"title":"عنوان موجز دقيق","body":"فقرتان إلى أربع فقرات نصية مفصولة بسطر فارغ"}. إذا كان المصدر غير كافٍ أو لا يتضمن واقعة خبرية، أخرج {"title":"","body":""}.'},{role:'user',content:JSON.stringify({feedTitle:candidate.title,source:candidate.source,url:candidate.url,publishedAt:candidate.publishedAt,sourceText:sourceText.slice(0,14000)})}]})});
 if(!r.ok)throw Error('خدمة كتابة الأخبار أعادت HTTP '+r.status);
 const j=await r.json() as {choices?:{message?:{content?:string}}[]};const raw=String(j.choices?.[0]?.message?.content||'').replace(/^```(?:json)?\s*|\s*```$/g,'');let out:GeneratedNews;try{out=JSON.parse(raw);}catch{throw Error('رد كاتب الأخبار غير صالح؛ لم تُنشأ مسودة.');}
 const title=String(out.title||'').trim().slice(0,180),body=String(out.body||'').trim();if(!title||body.length<180)throw Error('المصدر لم ينتج مسودة خبرية كافية؛ أُوقف دون نشر.');return {title,body};
}
