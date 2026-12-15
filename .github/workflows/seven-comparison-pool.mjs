import { comparisonKey } from './editorial-topic-keys.mjs';

// Editor-verified FIFA profiles. Add profiles to the relevant cohort rather than
// hardcoding pairs; a new profile joins only peers who share its comparison lens.
const profiles = {
  buffon: ['بوفون','goalkeeping-great-buffon-turns-40-2927110'],
  casillas: ['كاسياس','casillas-hangs-up-his-gloves'],
  neuer: ['نوير','world-class-neuer-reaches-historic-milestone'],
  zoff: ['زوف','dino-zoff-an-icon-turns-80'],
  klose: ['كلوزه','klose-good-chance-my-record-will-be-broken-2926157'],
  muller: ['غيرد مولر','a-tribute-to-gerd-muller'],
  fontaine: ['جوست فونتين','fifa-world-cup-record-breaker-fontaine-dies'],
};
const cohorts = [
  { ids:['buffon','casillas','neuer','zoff'], title:'حراسة المرمى في المونديال', lens:'قارن الدور في المنتخب، التجربة في المونديال واللحظات التي يوثّقها كل ملف. لا تنسب للحارس تصدياً أو خصائص تكتيكية لا يذكرها المصدر.', proof:/goalkeep|keeper|clean sheet|golden glove|between the posts/i },
  { ids:['klose','muller','fontaine'], title:'التسجيل في المونديال بين الذروة والاستمرارية', lens:'قارن بين حصيلة النسخة الواحدة والإجمالي عبر النسخ حيث يثبت المصدر ذلك. افصل الأهداف الدولية عن أهداف كأس العالم؛ لا تدّع ترتيباً عالمياً حالياً من ملفات تاريخية.', proof:/goals?|scor(?:e|er|ing)|striker/i },
];
export const comparisonPoolLabels = Object.fromEntries(Object.entries(profiles).map(([key,[label]])=>[key,label]));
const groupedPairs = cohorts.map(group=>group.ids.flatMap((left,i)=>group.ids.slice(i+1).map(right=>({left,right,group}))));
const orderedPairs = Array.from({length:Math.max(...groupedPairs.map(x=>x.length))},(_,i)=>groupedPairs.map(x=>x[i]).filter(Boolean)).flat();
export const comparisonPoolPairs = orderedPairs.map(({left,right})=>[left,right]);
const reference = id=>({title:`FIFA — ${profiles[id][0]}`,url:`https://inside.fifa.com/news/${profiles[id][1]}`,subject:id});
export const comparisonPool = orderedPairs.map(({left,right,group})=>({
  id:`profiles-${[left,right].sort().join('-')}`,
  editorialKey:comparisonKey(left,right),
  title:`${profiles[left][0]} و${profiles[right][0]}: ${group.title}`,
  topic:`${group.title} — ${profiles[left][0]} مقابل ${profiles[right][0]}. ${group.lens}`,
  subjects:[profiles[left][0],profiles[right][0]],
  proof:group.proof,
  sources:[reference(left),reference(right)],
}));
export function comparisonSourceFits(source, reference, seed) {
  const text=` ${source.text.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,' ')} `;
  const subject=reference.subject==='muller'?'gerd muller':reference.subject;
  return text.includes(` ${subject} `)&&text.includes(' world cup ')&&seed.proof.test(text);
}
