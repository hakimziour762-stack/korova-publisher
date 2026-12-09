import { endingIssue, matchEffects } from './auto-ending.mjs';
import { axes, teamCoverageIssue } from './auto-evidence.mjs';
import { normalizedRedCards, normalizedVarEvents } from '../../korova-tactics-engine.mjs';
import { renderTacticalReferenceFrame } from '../../scripts/korova-tactical-publish.mjs';

const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const text=v=>String(v??'').trim();
const terminology=v=>text(v).replace(/(?:الدفاع المرتد|التمركز الدفاعي أثناء الاستحواذ\s*\(rest[\s-]*defen[cs]e\)|\brest[\s-]*defen[cs]e\b)/gi,'التمركز الدفاعي أثناء الاستحواذ');
const linkStyle='color:#38bdf8;text-decoration:underline;text-underline-offset:3px;font-weight:700;overflow-wrap:anywhere';
const headingStyle='color:#e7aa20 !important;font-size:19.5px;font-weight:800;margin:32px 0 14px;border-bottom:2px solid #233242;padding-bottom:8px;line-height:1.5';
const bodyStyle='margin:0 0 18px;line-height:2.05;color:#e2e8f0 !important;font-size:16.5px;text-align:start';
const panelStyle='background:#0e1722;border-right:3px solid #38bdf8;border-radius:6px;padding:12px 14px;margin:0 0 12px;font-size:14px;line-height:1.8;color:#cbd5e1 !important';
function safeLink(raw){try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}}
function sourceAnchor(source){return `<a href="${e(safeLink(source.url))}" rel="nofollow noopener noreferrer" style="${linkStyle}">${e(source.publisher||source.title||'المصدر')}</a>`;}
function decisions(match){
 const minute=t=>/^\d{1,3}(?:\+\d{1,2})?$/.test(text(t).replace(/[’']/g,''))?`د. ${e(t)} · `:'';
 const reds=normalizedRedCards(match).map(c=>`${minute(c.time)}بطاقة حمراء${c.player?` — ${e(c.player)}`:''}`);
 const review=normalizedVarEvents(match).map(v=>{
  const missed=/missed/i.test(v.kind)||/ركلة جزاء ضائعة|إهدار ركلة جزاء/.test(`${v.info} ${v.assistText} ${v.label}`);
  const heading=missed?'ركلة جزاء ضائعة':'مراجعة تقنية الفيديو';
  return `${minute(v.time)}${heading}${v.player?` — ${e(v.player)}`:''}${v.label&&v.label!==heading?` · ${e(v.label)}`:''}`;
 });
 const notes=[...reds,...review];
 if(!notes.length)return '';
 return `<details style="${panelStyle}"><summary style="cursor:pointer;color:#38bdf8;font-weight:800">القرارات المسجّلة في المباراة</summary><ul>${notes.map(n=>`<li>${n}</li>`).join('')}</ul></details>`;
}

// Match-card, formation board, typographic hierarchy and footer are the same
// presentation primitives as the public Black Bulls–USMA reference article.
// Only the new evidence-based text is inserted; the old writer is never called.
export function renderAutomaticTactical(match,{sourceLookup={},tacticalAnalysis:a}={}){
 const id=String(match?.id??match?.event_key??'');
 if(!/^\d{1,16}$/.test(id)||!Object.hasOwn(axes,a?.axis??'')||!text(a?.thesis)||teamCoverageIssue(a?.sections,match)||endingIssue(a))throw new Error('Invalid tactical render input');
 const sources=new Map((sourceLookup.results??[]).filter(s=>s.type==='analysis'&&s.contentAvailable===true&&safeLink(s.url)).map(s=>[s.url,s]));
 const blocks=a.sections.map((s,i)=>{
  const cited=(s.source_urls??[]).map(url=>sources.get(url)).filter(Boolean);
  if(!cited.length||!text(s.heading)||!text(s.body))throw new Error('Missing tactical citation or section');
  const body=terminology(s.body).split(/\n+/).filter(Boolean).map(p=>`<p style="${bodyStyle}">${e(p)}</p>`).join('');
  return `<section id="kt-${id}-${i+1}"><h3 style="${headingStyle}">${i+1}. ${e(s.heading)}</h3>${body}<p style="${panelStyle}">الدليل: ${cited.map(sourceAnchor).join(' · ')}</p></section>`;
 }).join('\n');
 const limits=(a.limitations??[]).filter(v=>text(v)).map(v=>`<p style="margin:4px 0 0">${e(terminology(v))}</p>`).join('');
 const thesis=`<div style="${panelStyle}"><strong style="color:#e7aa20;font-size:16px">♟️ الفكرة التكتيكية · ${e(axes[a.axis])}</strong><p style="${bodyStyle};margin:5px 0 0">${e(terminology(a.thesis))}</p></div>`;
 const effect=matchEffects(match);
 const ref=(part)=>`<a href="#kt-${id}-${part.section}" style="${linkStyle}">المحور ${part.section}: ${e(a.sections[part.section-1].heading)}</a>`;
 const summary=`<section><h3 style="${headingStyle}">🏁 خلاصة المباراة وأثرها</h3><p style="${bodyStyle}">${e(terminology(a.ending.takeaway.text))}</p><p style="${panelStyle}">مرجع الخلاصة: ${ref(a.ending.takeaway)}</p>${effect?`<p style="margin:18px 0 9px;color:#e7aa20;font-weight:800">${e(effect.headline)}</p>`:''}<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr));gap:10px">${['home','away'].map((side,i)=>`<div style="${panelStyle};border-right-color:${i?'#38bdf8':'#e7aa20'}"><h4 style="margin:0 0 6px;color:${i?'#38bdf8':'#e7aa20'};font-size:16px">${e(match[side])}</h4><p style="margin:0 0 8px;color:#f1f5f9">${e(terminology(a.ending[side].text))}</p>${effect?.[side]?`<p style="margin:0 0 7px;color:#cbd5e1"><b>أثر النتيجة:</b> ${e(effect[side])}</p>`:''}<small>${ref(a.ending[side])}</small></div>`).join('')}</div></section>`;
 const marker='<!-- KOROVA_TACTICS_ENGINE:v1 --><!-- KOROVA_TACTICAL_LAYOUT:reference-v1 -->';
 const content=marker+renderTacticalReferenceFrame(match,`${thesis}${blocks}${limits?`<aside style="${panelStyle}"><strong style="color:#e7aa20">حدود القراءة</strong>${limits}</aside>`:''}${decisions(match)}${summary}`);
 return {id,title:`${match.home} × ${match.away} | ${text(a.title_angle)}`,content,labels:['تحليل-تكتيكي'],articleType:'tactical'};
}
