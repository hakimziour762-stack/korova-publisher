export const axes = Object.freeze({press:'الضغط الأول', buildup:'الخروج بالكرة', width:'العرض والأطراف', halfspace:'أنصاف المساحات', transition:'التحول بعد الافتكاك', restdefence:'التأمين خلف الهجمة', block:'الدفاع دون الكرة', setpiece:'الكرات الثابتة', marking:'الرقابة والتغطية', substitution:'أثر التبديلات'});
export const autoPrompt = `هذا مسار النشر التلقائي. اجعل الأطروحة حول آلية واحدة في هذه المباراة. أضف title_angle بالعربية (عنوان قصير خاص بالآلية، بلا أسماء الفريقين أو النتيجة أو أرقام)، وaxis من: ${Object.keys(axes).join(', ')}. اكتب ثلاثة أقسام فقط: الآلية، مثال مستقل يوضح تطبيقها، وحدودها أو مثال مضاد موثق (إن غاب المثال المضاد، اذكر حدود الدليل ولا تخترع واقعة). لكل قسم أضف evidence_quote: مقطع حرفي قصير (6 إلى 20 كلمة متصلة بلغته الأصلية) من مصدر تكتيكي واحد بالضبط في source_urls، يصف الآلية أو الواقعة المذكورة. لا تستعمل المقطع نفسه أو مقاطع متداخلة. في limitations وضّح ما لا يثبته النص. لا تدّع مشاهدة فيديو أو تحققاً مستقلاً. لا تكتب أرقاماً أو دقائق أو اقتباسات في النص العربي؛ بيانات النتيجة ستضاف منفصلة.`;
const compact=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}\p{Cf}]/gu,' ').replace(/\s+/g,' ').trim();
const ar=s=>compact(s).replace(/\p{M}/gu,'').replace(/[أإآ]/g,'ا');
const tactical=/\b(?:press\w*|build up|block|midfield|flanks?|wide|width|channels?|half spaces?|overlaps?|overloads?|transition\w*|counterattack\w*|counter attack\w*|marking|set pieces?|back line|defensive lin\w*|between the lines|cover\w*)\b|ضغط|تمركز|ارتداد|تحول|خط الدفاع|بناء اللعب|رقابة|مساحات|تغطية|بين الخطوط|أطراف/i;
export function evidenceIssue(article, sources) {
 if(!Object.hasOwn(axes,article?.axis??''))return 'ANGLE_NOT_CLASSIFIED';
 const title=String(article.title_angle??'').trim(), thesis=String(article.thesis??'').trim();
 if(title.length<18||title.length>94||!/[\u0621-\u064a]/.test(title)||/^(?:تحليل|قراءة|ماذا|كيف لعب|ما الذي حدث|أسرار)(?:\s|$)/u.test(title)||title.includes('|'))return 'ANGLE_TITLE_GENERIC';
 if(thesis.length<80||article.sections?.length!==3||!article.limitations?.some(x=>ar(x).length>=45))return 'ANALYSIS_INCOMPLETE';
 const passages=[];const headlines=new Set();
 const copy=[title,thesis,...article.limitations,...article.sections.flatMap(s=>[s.heading,s.body])];
 if(copy.some(s=>typeof s!=='string'||/[\p{N}<>]|https?:|شاهدنا|شاهدتُ?|رصدنا من الفيديو|راجعنا اللقطات/u.test(s)))return 'UNVERIFIED_TEXT';
 for(const s of article.sections){
  if(!s.heading?.trim()||headlines.has(ar(s.heading))||String(s.body??'').length<120||s.source_urls?.length!==1)return 'SECTION_INCOMPLETE';
  headlines.add(ar(s.heading));
  const q=compact(s.evidence_quote), words=q.split(' '), url=s.source_urls[0], source=sources.get(url);
  if(words.length<6||words.length>20||!source||!tactical.test(q)||!` ${compact(source.body)} `.includes(` ${q} `))return 'PASSAGE_NOT_VERIFIED';
  if(passages.some(old=>old.url===url&&Array.from({length:words.length-3},(_,i)=>words.slice(i,i+4).join(' ')).some(piece=>` ${old.q} `.includes(` ${piece} `))))return 'REUSED_PASSAGE';
  passages.push({url,q});
 }
 return '';
}
export const angleWords = s => [...new Set(ar(s).split(' ').map(x=>x.replace(/^(?:وال|بال|لل|ال)/,'')).filter(x=>x.length>=3&&!['مباراة','فريق','مواجهة','الذي','التي','على','بين','بعد','قبل','خلال','امام'].includes(x)))];
export function angleOverlap(a,b){const aa=angleWords(a), bb=new Set(angleWords(b));const overlap=aa.filter(x=>bb.has(x)).length;return overlap>=3&&overlap/Math.min(aa.length,bb.size)>=0.68;}
