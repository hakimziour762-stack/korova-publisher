// Stable editorial identities. Changing a source URL or title is not a new subject.
function normalize(value) {
  return String(value || '').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'')
    .replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ـ/g,'')
    .replace(/[٠-٩]/g,d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
function contains(text, alias) {
  const key = normalize(alias);
  const padded = ` ${text} `;
  return padded.includes(` ${key} `) || (/^[\u0600-\u06ff]/.test(key) && padded.includes(` و${key} `));
}
export const comparisonKey = (left, right) => `comparison:${[left,right].sort().join('+')}`;
export function comparisonTitleKey(title, pairs, labels) {
  const text = normalize(title);
  const extras = {pele:['بيله','بليه','بيلي','pelé'], maradona:['مرادونا','دييغو مارادونا'], xavi:['خافي'], guardiola:['جوارديولا'], salah:['محمد صلاح'], mane:['ساديو ماني']};
  const matches = name => [name, labels[name], ...(extras[name] || [])].filter(Boolean).some(alias => contains(text,alias));
  // Ronaldo's full name must not make a Ronaldo/other-player title ambiguous.
  const found = pairs.filter(([a,b]) => matches(a) && matches(b));
  return found.length === 1 ? comparisonKey(...found[0]) : '';
}
export function algeriaAfconKey(value) {
  const text = normalize(value);
  if (!/(?:^| )(?:الجزائر|الجزاير|للجزائر|الجزائري|الجزايري|algeria|algerian)(?: |$)/.test(text)) return '';
  if (!/افريقيا|افريقي|افكون|afcon|africa|تتويج|بطل|اللقب|champion|ruled the continent/.test(text)) return '';
  const years = [...new Set(text.match(/\b(?:1990|2019)\b/g) || [])];
  return years.length === 1 ? `algeria-afcon:${years[0]}` : '';
}
export function editorialMarker(post) {
  return String(post?.content || '').match(/<!--\s*KOROVA_EDITORIAL_TOPIC:([a-z0-9_:+ -]{1,100});\s*-->/)?.[1] || '';
}
