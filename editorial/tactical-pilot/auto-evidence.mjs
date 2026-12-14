export const axes = Object.freeze({press:'الضغط الأول', buildup:'الخروج بالكرة', width:'العرض والأطراف', halfspace:'أنصاف المساحات', transition:'التحول بعد الافتكاك', restdefence:'التأمين خلف الهجمة', block:'الدفاع دون الكرة', setpiece:'الكرات الثابتة', marking:'الرقابة والتغطية', substitution:'أثر التبديلات'});
export const autoPrompt = `هذا مسار النشر التلقائي. اجعل الأطروحة حول آلية واحدة في هذه المباراة. أضف title_angle بالعربية (عنوان قصير خاص بالآلية، بلا أسماء الفريقين أو النتيجة أو أرقام)، وaxis من: ${Object.keys(axes).join(', ')}. اكتب ثلاثة أقسام أساسية بالترتيب وأضف لكل قسم side: home للفريق المضيف، away للفريق الضيف، interaction للحظة أو الآلية التي اصطدم فيها الحلّان أو رجّحت أحدهما. في متن كل قسم مخصص لفريق، اذكر اسم الفريق حرفياً كما في match، واشرح ما حاول فعله بالكرة أو دونها، ما الذي نجح، وما الذي حدّ من نجاحه بقدر ما تثبته الأدلة. أعط الفريق الآخر تفسيراً تكتيكياً مستقلاً، لا مجرد ذكر النتيجة أو سرد أسماء البدلاء. اشرح أثر التعديلات إن وثّقه النص، ولا تجعل التزامن وحده سبباً. يمكن إضافة قسم رابع side=extra لردّ مضاد أو تعديل موثّق يزيد الفهم. يمكن لكل قسم أكثر من فقرة عند الحاجة؛ لا تختصر على حساب فهم أي فريق، ولا تحشُ النص. لكل قسم أضف evidence_quote: مقطع حرفي قصير (6 إلى 20 كلمة متصلة بلغته الأصلية) من مصدر تكتيكي واحد بالضبط في source_urls، يصف الآلية أو الواقعة المذكورة. لا تستعمل المقطع نفسه أو مقاطع متداخلة. في limitations وضّح ما لا يثبته النص. لا تدّع مشاهدة فيديو أو تحققاً مستقلاً. لا تكتب أرقاماً أو دقائق أو اقتباسات في النص العربي؛ بيانات النتيجة ستضاف منفصلة.`;
const compact=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}\p{Cf}]/gu,' ').replace(/\s+/g,' ').trim();
const ar=s=>compact(s).replace(/\p{M}/gu,'').replace(/[أإآ]/g,'ا');
const tactical=/\b(?:press\w*|build up|block|compact|drop(?:ped|ping)? (?:ever )?deeper|midfield|flanks?|wide|width|channels?|half spaces?|overlaps?|overloads?|transition\w*|counterattack\w*|counter attack\w*|marking|set pieces?|back line|defensive lin\w*|between the lines|cover\w*|cross(?:ed|es|ing)?|starting and finishing|presi[oó]n|press[aã]o|pressione|sa[ií]da de bola|salida de bal[oó]n|costruzione|constru[cç][aã]o|bloque|blocco|bloco|tra le linee|entre l[ií]neas|entre linhas|transici[oó]n|transizione|transi[cç][aã]o|ripartenza|assetto tattico|baricentro|mediana|centrocampo|rimessa laterale|imbucata|secondo palo|manovra|difende|calcio piazzato|profondit[aà]|profundidad|profundidade|marcatura|marcaje|marca[cç][aã]o|cobertura)\b|ضغط|تمركز|ارتداد|تحول|خط الدفاع|بناء اللعب|رقابة|مساحات|تغطية|بين الخطوط|أطراف/i;
const roles=['home','away','interaction','extra'];
export function teamCoverageIssue(sections, match){
 if(!Array.isArray(sections)||sections.length<3||sections.length>4||sections.some((s,i)=>s?.side!==roles[i]))return 'TEAM_COVERAGE_MISSING';
 for(const [i,side] of ['home','away'].entries()){
  const name=ar(match?.[side]);
  if(!name||!` ${ar(sections[i].body)} `.includes(` ${name} `))return 'TEAM_COVERAGE_UNCLEAR';
 }
 if(new Set(sections.map(s=>ar(s.body))).size!==sections.length)return 'TEAM_COVERAGE_REPEATED';
 return '';
}
export function evidenceIssue(article, sources, match) {
 if(!Object.hasOwn(axes,article?.axis??''))return 'ANGLE_NOT_CLASSIFIED';
 const title=String(article.title_angle??'').trim(), thesis=String(article.thesis??'').trim();
 if(title.length<18||title.length>94||!/[\u0621-\u064a]/.test(title)||/^(?:تحليل|قراءة|ماذا|كيف لعب|ما الذي حدث|أسرار)(?:\s|$)/u.test(title)||title.includes('|'))return 'ANGLE_TITLE_GENERIC';
 if(thesis.length<80||!Array.isArray(article.sections)||!article.limitations?.some(x=>ar(x).length>=45))return 'ANALYSIS_INCOMPLETE';
 const coverage=teamCoverageIssue(article.sections,match);
 if(coverage)return coverage;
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
