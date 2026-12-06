// Prevent a country label in a domestic club competition from reaching the article.
// Do not guess the club from a bad upstream translation.
const key = v => String(v || '').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[إأآ]/g,'ا').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const countries = new Set(['مصر','egypt','الجزائر','algeria','المغرب','morocco','تونس','tunisia','السعودية','saudi arabia','قطر','qatar','العراق','iraq','الارجنتين','argentina','البرازيل','brazil','فرنسا','france','المانيا','germany','اسبانيا','spain','ايطاليا','italy','انجلترا','england','زامبيا','zambia']);
const domestic = /ligue [12]|bundesliga|premier league|serie [ab]|la liga|laliga|eredivisie|championship|الدوري (?:الفرنسي|الانجليزي|الايطالي|الاسباني|الالماني|الجزائري|السعودي|الهولندي|التونسي|المصري|المغربي)|كاس (?:ملك اسبانيا|فرنسا|انجلترا)/;
const nationalContext = /\bnational teams?\b|\bworld cup\b|\bafcon\b|منتخبات|كاس العالم|كاس امم|تصفيات/;
export function fixtureIdentityIssue(match, expectedId) {
  const id=String(match?.id ?? match?.matchId ?? match?.event_key ?? '').trim();
  if (expectedId != null && id !== String(expectedId).trim()) return 'MATCH_ID_MISMATCH';
  const league = key(match?.league_name || match?.league || match?.competition);
  if (domestic.test(league) && !nationalContext.test(league) && [match?.home,match?.away].some(t => countries.has(key(t)))) return 'COUNTRY_IN_CLUB_COMPETITION';
  return '';
}
