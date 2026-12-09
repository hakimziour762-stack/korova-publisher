import { normalizedGoals } from '../../korova-tactics-engine.mjs';

export const endingPrompt = `أضف ending بنفس البنية: {"takeaway":{"text":"...","section":1},"home":{"text":"...","section":1},"away":{"text":"...","section":2}}. section هو رقم القسم الذي يستند إليه النص (من 1 إلى 4، شرط أن يكون القسم موجوداً). takeaway خلاصة خاصة بالمباراة: ما الذي حسم الفكرة، وما حدودها؟ لا تكرر المقدمة. home وaway أثر مختلف ومحدد لكل فريق: ماذا أتاح له سلوكه، أو ماذا خسر من خيارات في هذه المواجهة؟ استند في كل بطاقة إلى ما ذُكر بالفعل في القسم المشار إليه، بلا واقعة جديدة أو نبوءة. لا تكتب أرقاماً ولا نقاط ترتيب ولا تأهلاً أو إقصاء أو مباراة قادمة، فالأثر على النتيجة يضاف من بيانات موثوقة منفصلة. لا تستخدم عبارات إنشائية مثل انتصار معنوي وجرس إنذار.`;
const clean=v=>String(v??'').trim();
export const endingPartSchema={type:'object',properties:{text:{type:'string'},section:{type:'integer'}},required:['text','section'],additionalProperties:false};
export const endingSchema={type:'object',properties:{takeaway:endingPartSchema,home:endingPartSchema,away:endingPartSchema},required:['takeaway','home','away'],additionalProperties:false};
export const readEnding=x=>Object.fromEntries(['takeaway','home','away'].map(k=>[k,{text:clean(x?.[k]?.text).slice(0,650),section:x?.[k]?.section}]));
const fingerprint=s=>clean(s).normalize('NFKD').replace(/[\p{M}\p{Cf}\p{P}\p{S}\s]/gu,'').replace(/[أإآ]/g,'ا');
export function endingIssue(analysis){
 const parts=['takeaway','home','away'].map(k=>analysis?.ending?.[k]);
 const flags=/[\p{N}<>]|https?:|(?:في|إلى|عن|من)\s+(?:الصدارة|المركز|الترتيب)|(?:حسم|ضمن|فقد|حقق)\s+(?:الصدارة|التأهل|التاهل|اللقب|البطولة)|(?:ودّ?ع|أُقصي|اقصي)\s+(?:البطولة|المسابقة|الدوري)|المباراة القادمة|الجولة المقبلة|النقاط الثلاث|نقطة ثمينة|انتصار معنوي|جرس إنذار|شاهدنا/u;
 if(parts.some(p=>!p||typeof p.text!=='string'||p.text.length<75||p.text.length>650||!/[\u0621-\u064a]/.test(p.text)||flags.test(p.text)||!Number.isInteger(p.section)||!analysis.sections?.[p.section-1]))return 'ENDING_NOT_GROUNDED';
 const items=parts.map(p=>fingerprint(p.text));
 if(new Set(items).size!==3||items.includes(fingerprint(analysis.thesis)))return 'ENDING_REPETITIVE';
 return '';
}
const score=v=>/^(?:\d|[1-4]\d|50)$/.test(String(v))?Number(v):NaN;
function pointsContext(m){
 const stage=clean(m.stage_name||m.stage||m.league_group);
 if(/نهائي|خروج|ذهاب|إياب|إقصائ|knock.?out|play.?off|final|round of/i.test(stage))return false;
 if(/مرحلة الدوري|دور المجموعات|مرحلة المجموعات|league phase|group stage|regular season|الموسم العادي/i.test(stage))return true;
 const league=clean(m.league_name);
 return /الدوري (?:الإنجليزي الممتاز|الإسباني|الإيطالي|الألماني|الفرنسي|البرتغالي)|الرابطة المحترفة الجزائرية|premier league|la liga|serie a|bundesliga|ligue 1/i.test(league)&&!/كأس|cup|play.?off|women|السيدات/i.test(league);
}
function verifiedStates(m, h, a){
 const all=normalizedGoals(m);if(all.length!==h+a||!all.length)return null;
 const trail=[0];let x=0,y=0,last=-1;
 for(const g of all){
  if(!Number.isFinite(g.minute)||g.minute<=last||!['home','away'].includes(g.side))return null;
  last=g.minute;const s=g.score.match(/^\s*(\d+)\s*[-–:]\s*(\d+)\s*$/);
  if(!s)return null;
  const gx=Number(s[1]),gy=Number(s[2]);
  // Trust no reconstructed state if team, running score and final tally disagree.
  if(gx!==x+(g.side==='home'?1:0)||gy!==y+(g.side==='away'?1:0))return null;
  x=gx;y=gy;trail.push(x-y);
 }
 return x===h&&y===a?trail:null;
}
export function matchEffects(m){
 const h=score(m.home_score), a=score(m.away_score);
 if(!Number.isFinite(h)||!Number.isFinite(a))return null;
 const points=pointsContext(m), trail=verifiedStates(m,h,a);
 if(h===a){
  const homeChased=trail?.some(n=>n<0),awayChased=trail?.some(n=>n>0);
  if(h===0)return {headline:'تعادل بلا أهداف',home:points?'خرج بنقطة من دون أن يسجل.':'أنهى المباراة دون أن يسجل أو يستقبل هدفًا.',away:points?'أضاف نقطة إلى رصيده دون أن يستقبل هدفًا.':'حافظ على شباكه ولم يسجل.'};
  return {headline:homeChased||awayChased?'ردّ على التأخر لكن النتيجة بقيت متعادلة':'تعادل بهدف لكل فريق أو أكثر',home:(homeChased?'عاد في النتيجة بعدما تأخر. ':awayChased?'لم يحتفظ بالتقدم. ':'أنهى اللقاء متعادلًا. ')+(points?'حصل على نقطة.':''),away:(awayChased?'عاد في النتيجة بعدما تأخر. ':homeChased?'لم يحتفظ بالتقدم. ':'أنهى اللقاء متعادلًا. ')+(points?'حصل على نقطة.':'')};
 }
 const winner=h>a?'home':'away';const sign=h>a?1:-1;
 const cameBack=trail?.some(n=>n*sign<0);
 const restored=Boolean(trail?.slice(1,-1).some((n,i)=>n===0&&trail[i]*sign>0));
 const multi=Math.abs(h-a)>1;
 const winning=cameBack?'قلب التأخر إلى فوز.':restored?'استعاد التقدم بعد التعادل وأنهى اللقاء فائزًا.':multi?'أنهى المباراة بفارق أكثر من هدف.':'حسم المباراة بفارق هدف.';
 const losing=cameBack?'لم يحافظ على تقدمه.':restored?'عاد بالتعادل لكنه لم يحتفظ به.':multi?'خرج خاسرًا بفارق أكثر من هدف.':'تلقى خسارة بفارق هدف.';
 return {headline:cameBack?'النتيجة انقلبت بعد التقدم الأول':restored?'التعادل لم يصمد':multi?'الفوز بفارق أكثر من هدف':'الفارق كان هدفًا واحدًا',[winner]:`${winning}${points?' أضاف ثلاث نقاط.':''}`,[winner==='home'?'away':'home']:`${losing}${points?' خرج بلا نقاط من المباراة.':''}`};
}
