const club='https://www.liverpoolfc.com';
export const MEDIA_FEEDS = [
  'https://www.theguardian.com/football/rss','https://feeds.bbci.co.uk/sport/football/rss.xml',
  'https://www.theguardian.com/football/transfer-window/rss','https://www.skysports.com/rss/11095',
];
export const CLUB_INDEX = {future_talents:`${club}/news/listing/academy-team-news`,transfer_analysis:`${club}/news/listing/mens-team-news`};
const entity = x=>String(x??'').replace(/&(?:amp|quot|apos|#39|#x27);/gi,e=>({'&amp;':'&','&quot;':'"','&apos;':"'",'&#39;':"'",'&#x27;':"'"})[e.toLowerCase()]??e);
const attr = (s,n) => entity(s.match(new RegExp(`\\s${n}="([^"]*)"`,'i'))?.[1]);
export function newsUrl(raw) {
  try {
    const u=new URL(raw);
    if(u.protocol!=='https:'||u.username||u.password||u.port)return '';
    if(u.origin===club) {
      u.pathname=u.pathname.replace(/^\/en\/news\//,'/news/');
      if(!/^\/news\/[a-z0-9-]+$/.test(u.pathname))return '';
    } else if(!/^(?:www\.theguardian\.com|www\.bbc\.com|www\.bbc\.co\.uk|www\.skysports\.com)$/.test(u.hostname)||!/^\/(?:football|sport\/football)\//.test(u.pathname))return '';
    u.hash='';u.search='';return u.href.replace(/\/$/,'');
  }catch{return '';}
}
export function clubIndexEntries(html,typeId) {
  const list=[];
  for(const card of html.matchAll(/<article\b[^>]*data-testid="article-card"[^>]*>([\s\S]*?)<\/article>/gi)) {
    const a=card[1].match(/<a\b[^>]*data-testid="article-card__link"[^>]*>/i)?.[0]||'';
    const href=attr(a,'href'),title=attr(a,'aria-label');
    const day=attr(card[1].match(/<time\b[^>]*>/i)?.[0]||'','datetime');
    if(!/^\/news\/[a-z0-9-]+$/.test(href)||!title||!/^\d{4}-\d\d-\d\d$/.test(day))continue;
    list.push({url:`${club}${href}`,title,published:`${day}T00:00:00Z`,clubIndex:typeId});
  }
  return list.slice(0,35);
}
const confirmedTitle=/\b(?:signs?|joins?|completes?|agrees?|new contract|contract extension|loan move|loan deal|loan switch)\b/i;
const confirmedProse=/\b(?:has|have) (?:completed|signed|joined|agreed|extended|confirmed)|\b(?:is|are) (?:delighted|pleased) to (?:announce|confirm)\b/i;
export const rejectNewsShape = /^papers:|\b(?:liveblog|live blog|paper talk|transfer (?:centre|center)|transfer (?:roundup|round-up)|rumour mill|highlights|gossip|women['’]s|football manager|video game)\b/i;
export function clubCandidateTitle(title,typeId) {
  if(rejectNewsShape.test(title))return false;
  if(typeId==='transfer_analysis')return confirmedTitle.test(title)&&!/academy|u21|u18|youth|ticket|head coach/i.test(title);
  return /\b(?:loan watch|u18s?|u19s?|u21s?|academy|youngster|prospect)\b/i.test(title)&&!/preview|fixture details|opponents confirmed|to face|watch u\d|press conference/i.test(title);
}
export function parseOfficialClubArticle(html,item,typeId,now,ageLimit,readBody) {
  let schema;
  for(const hit of html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { const value=JSON.parse(hit[1]); if(value['@type']==='NewsArticle'&&newsUrl(value.url)===item.url){schema=value;break;} } catch {}
  }
  if(!schema||schema.publisher?.name!=='Liverpool FC'||!clubCandidateTitle(schema.headline,typeId)||schema.datePublished?.slice(0,10)!==item.published.slice(0,10))return null;
  const age=now-Date.parse(schema.datePublished);
  if(!Number.isFinite(age)||age<0||age>ageLimit)return null;
  const body=[...html.matchAll(/<p\b[^>]*class="rte-content_rteContent__(?:paragraph|lead)[^"]*"[^>]*>([\s\S]*?)<\/p>/gi)].map(([,p])=>p).join('</p><p>');
  if(!body)return null;
  const text=readBody(`<article><p>${body}</p></article>`);
  if(typeId==='transfer_analysis'&&(!confirmedProse.test(`${schema.description??''} ${text.slice(0,600)}`)||/head coach|managerial appointment|sporting director|chief executive/i.test(`${schema.headline} ${schema.description??''}`)))return null;
  // An academy fixture by itself is not a player profile. Require evidence tied to
  // development/role, a debut, an age descriptor or a documented loan spell.
  if(typeId==='future_talents'&&(body.split('</p><p>').length<4||!/\b(?:\d{2}[ -]year[ -]old|on loan|loan club|debut|development|promotion|first.team|progression|training with)\b/i.test(text)))return null;
  return {title:schema.headline,text,published:schema.datePublished,role:'مصدر رسمي للنادي'};
}
