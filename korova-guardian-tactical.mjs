// Read only public, dated Guardian match reports from its own football feed.
// Do not use previews, liveblogs, search snippets, comments or access-controlled pages.
const base='https://www.theguardian.com';
const feed=`${base}/football/rss`;
const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const localDay=stamp=>new Date(stamp+3600000).toISOString().slice(0,10);
const nextDayIso=day=>{const d=new Date(`${day}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10);};
function decode(value){
 return String(value??'').trim().replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/,'$1').replace(/&(?:amp|lt|gt|quot|apos|nbsp|rsquo|lsquo|ndash|mdash|prime|egrave|eacute|agrave|ograve|ugrave|igrave|#\d+|#x[a-f0-9]+);/gi,x=>{
  const keys={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',rsquo:'’',lsquo:'‘',ndash:'–',mdash:'—',prime:'′',egrave:'è',eacute:'é',agrave:'à',ograve:'ò',ugrave:'ù',igrave:'ì'}, k=x.slice(1,-1).toLowerCase();
  if(k[0]!=='#')return keys[k]??x;
  const n=k[1]==='x'?Number.parseInt(k.slice(2),16):Number(k.slice(1));return n>0&&n<=0x10ffff?String.fromCodePoint(n):x;
 });
}
const plain=value=>decode(value).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const tag=(xml,name)=>decode(xml.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)<\\/${name}>`,'i'))?.[1]);
const attribute=(element,name)=>decode(element.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`,'i'))?.slice(1).find(v=>v!=null));
function meta(html,property){
 for(const hit of html.matchAll(/<meta\b[^>]*>/gi))if(attribute(hit[0],'property')===property||attribute(hit[0],'name')===property)return attribute(hit[0],'content');
 return '';
}
function checkURL(raw,day){
 try{
  const u=new URL(raw),[y,m,d]=day.split('-');
  if(!months[Number(m)-1]||u.origin!==base||u.username||u.password||u.search||u.hash)return '';
  if(!new RegExp(`^/football/${y}/${months[Number(m)-1]}/${d}/[a-z0-9-]+-match-report$`).test(u.pathname))return '';
  return u.href;
 }catch{return '';}
}
async function smallText(fetchImpl,url,type,max){
 const res=await fetchImpl(url,{headers:{accept:type},redirect:'error',signal:AbortSignal.timeout(9000)});
 if(!res.ok||res.redirected||!type.split(',').some(t=>res.headers.get('content-type')?.toLowerCase().includes(t)))throw Error('GUARDIAN_READ_FAILED');
 if(Number(res.headers.get('content-length'))>max)throw Error('GUARDIAN_TOO_LARGE');
 const reader=res.body.getReader(),decoder=new TextDecoder();let total=0,txt='';
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max)throw Error('GUARDIAN_TOO_LARGE');txt+=decoder.decode(value,{stream:true});}
 }catch(err){await reader.cancel().catch(()=>{});throw err;}
 return txt+decoder.decode();
}
function parseFeed(xml){
 return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0,50).map(([,item])=>({
  url:tag(item,'link'),title:plain(tag(item,'title')),published:Date.parse(tag(item,'pubDate')),
  categories:[...item.matchAll(/<category\b[^>]*>([\s\S]*?)<\/category>/gi)].map(([,c])=>plain(c)),
 }));
}
function articleBody(html){
 const article=html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1];
 if(!article)return '';
 const start=article.search(/<div\b[^>]*\bid=["']maincontent["'][^>]*>/i);
 if(start<0)return '';
 return [...article.slice(start).matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(([,p])=>plain(p)).filter(p=>p&&!/^(?:sign up to|kick off your evenings with|after newsletter promotion|before newsletter promotion)/i.test(p)).join('\n\n').slice(0,7000);
}
export async function guardianExactReport(match,{fetchImpl,now,allowNextDay=false,cache,matchesBoth,matchesWinner,isTactical}){
 const day=String(match?.date??''),kick=Date.parse(`${match?.time??''}+01:00`);
 const allowedDays=/^\d{4}-\d\d-\d\d$/.test(day)?new Set(allowNextDay?[day,nextDayIso(day)]:[day]):new Set();
 if(!allowedDays.size||!Number.isFinite(now)||!Number.isFinite(kick)||!allowedDays.has(localDay(now)))return {results:[],status:'not_applicable'};
 if(!cache.has(feed))cache.set(feed,smallText(fetchImpl,feed,'application/rss+xml,application/xml,text/xml',700000).then(parseFeed).catch(()=>null));
 const rows=await cache.get(feed);
 if(!rows)return {results:[],status:'feed_unavailable'};
 const candidates=rows.filter(r=>[...allowedDays].some(d=>checkURL(r.url,d))&&Number.isFinite(r.published)&&r.published>=kick+75*60000&&r.published<=now&&allowedDays.has(localDay(r.published))&&matchesBoth(`${r.title} ${r.url}`)&&matchesBoth(r.categories.join(' '))).slice(0,3);
 const score=[Number(match.home_score),Number(match.away_score)].sort((a,b)=>b-a);
 if(!score.every(Number.isInteger)||score.some(n=>n<0||n>50))return {results:[],status:'score_invalid'};
 const scorePattern=new RegExp(`(?:^|[^\\d])${score[0]}\\s*[-–]\\s*${score[1]}(?:[^\\d]|$)`);
 let unavailable=0;
 for(const row of candidates){
  let html;try{html=await smallText(fetchImpl,row.url,'text/html',1500000);}catch{unavailable++;continue;}
  const canonical=meta(html,'og:url'),description=plain(meta(html,'og:description'));
  const published=Date.parse(meta(html,'article:published_time'));
  if(canonical!==row.url||!Number.isFinite(published)||Math.abs(published-row.published)>60*1000||!matchesBoth(description)||!scorePattern.test(description)||!matchesWinner(description))continue;
  const text=articleBody(html);
  if(text.length<800||!isTactical(row.title,row.url,text))continue;
  return {results:[{title:row.title,url:row.url,publisher:'The Guardian',domain:'theguardian.com',type:'analysis',date:new Date(published).toISOString(),body:text,contentAvailable:true,matchBasis:'date',provider:'Guardian Football RSS + article'}],status:'verified'};
 }
 return {results:[],status:candidates.length?(unavailable===candidates.length?'article_unavailable':'article_not_verified'):'no_indexed_match'};
}

export { localDay, nextDayIso, plain, tag, meta, smallText };
