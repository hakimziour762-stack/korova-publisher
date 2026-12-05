#!/usr/bin/env node
/** KOROVA HISTORY DAILY: six categories, official sources only, resume safely. */
import { writeFile as fsWriteFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import {
  HISTORY_TOPICS,
  buildArticleHtml,
  cleanText,
  entityKey,
  fetchJson,
  generateAiText,
  historyTitle,
  historyHtmlNeedsRepair,
  repairHistoryHtml,
  validateGeneratedText,
  wordCount,
} from "./history-articles.mjs";
import { discoverOfficialTopics } from "./history-discovery.mjs";
import { algeriaAfconKey, editorialMarker } from "./editorial-topic-keys.mjs";

const AFCON_STORY_GAP_MS = 7 * 86400_000;

const EXCEPTIONAL = new Set(["حرب كرة القدم", "كارثة ميونخ الجوية", "كارثة هيلزبرة", "كارثة ملعب هيسل", "كارثة سوبرغا الجوية"]);
const DAILY_SKIP = new Set(["يد مارادونا", "مباراة الجزائر وألمانيا 1982", "حرب كرة القدم"]);
const EXTRA_TOPICS = [
  { name: "كارثة هيلزبرة", type: "قصة" },
  { name: "كارثة ملعب هيسل", type: "قصة" },
  { name: "كارثة سوبرغا الجوية", type: "قصة" },
  { name: "البرازيل ضد ألمانيا (كأس العالم 2014)", type: "قصة" },
  { name: "ماراكانازو 1950", type: "قصة" },
  { name: "مباراة القرن 1970", type: "قصة" },
  { name: "منتخب البرازيل 1970", type: "قصة" },
  { name: "الكاميرون والأرجنتين 1990", type: "قصة" },
  { name: "السنغال وفرنسا 2002", type: "قصة" },
  { name: "المغرب في كأس العالم 2022", type: "قصة" },
  { name: "ريمونتادا برشلونة 2017", type: "قصة" },
  { name: "ريمونتادا روما 2018", type: "قصة" },
  { name: "ريمونتادا ليفربول 2019", type: "قصة" },
  { name: "الجزائر بطلة أفريقيا 1990", type: "قصة" },
  { name: "الجزائر بطلة أفريقيا 2019", type: "قصة" },
];
const ALL_TOPICS = [...HISTORY_TOPICS, ...EXTRA_TOPICS];
const isExceptionalTopic = topic => EXCEPTIONAL.has(topic.name) || topic.exceptional === true;
export const DAILY_CATEGORIES = Object.freeze([
  { id: "clubs", label: "أندية", match: t => t.type === "نادي" },
  { id: "tournaments", label: "بطولات", match: t => t.type === "بطولة" },
  { id: "players", label: "لاعبون", match: t => t.type === "لاعب" },
  { id: "coaches", label: "مدربون", match: t => t.type === "مدرب" },
  { id: "strange", label: "قصص كروية غريبة", match: t => t.type === "قصة" && !isExceptionalTopic(t) && !DAILY_SKIP.has(t.name) },
  { id: "exceptional", label: "حروب وأحداث استثنائية", match: t => isExceptionalTopic(t) && !DAILY_SKIP.has(t.name) },
]);
const CLUB_PRIORITY = ["ريال مدريد", "برشلونة", "ليفربول", "أياكس أمستردام", "النادي الأهلي", "نادي بورتو", "نادي بنفيكا", "مولودية الجزائر", "شبيبة القبائل", "وفاق سطيف"];

/* كل صفحة هنا اختيرت لموضوعها، لا لمجرد وجود صورة أو كلمة في محرك بحث.
   الموضوع غير المسجل يتخطى بأمان؛ لا Wikipedia ولا Wikimedia ولا مصدر بديل عام. */
export const OFFICIAL_TOPIC_SOURCES = Object.freeze({
  "النادي الأهلي": [
    { publisher: "CAF", title: "الأهلي ومسار الهيمنة الإفريقية", url: "https://www.cafonline.com/caf-champions-league/news/ahly-looking-at-maintaining-dominance-in-africa/" },
    { publisher: "CAF", title: "ملف الأهلي قبل نهائي دوري أبطال إفريقيا", url: "https://www.cafonline.com/caf-champions-league/news/totalenergies-caf-cl-final-meet-the-finalists/", imageExclude: /kaizer|chiefs/i },
    { publisher: "CAF", title: "سجل الأهلي في كأس السوبر الإفريقي", url: "https://www.cafonline.com/caf-super-cup/news/all-you-need-to-know-about-the-totalenergies-caf-super-cup-2024/" },
  ],
  "وفاق سطيف": [
    { publisher: "CAF", title: "وفاق سطيف والعودة في نهائي 1988", url: "https://www.cafonline.com/caf-champions-league/news/a-rare-event-teams-to-have-overturned-a-first-leg-deficit-in-the-totalenergies-caf-champions-league-final/" },
    { publisher: "CAF", title: "A history of country derbies in the CAF Champions League", url: "https://www.cafonline.com/caf-champions-league/news/a-history-of-country-derbies-in-the-totalenergies-caf-champions-league/" },
    { publisher: "CAF", title: "ES Setif vs Al Ahly: Confirmation or Comeback", url: "https://www.cafonline.com/caf-champions-league/news/es-setif-vs-al-ahly-confirmation-or-comeback/" },
    { publisher: "CAF", title: "Debutants Fortune FC shock ES Setif in Bakau", url: "https://www.cafonline.com/caf-champions-league/news/debutants-fortune-fc-shock-es-setif-in-bakau/" },
  ],
  "دوري أبطال أوروبا": [
    { publisher: "UEFA", title: "Setting the standard for club football", url: "https://www.uefa.com/uefachampionsleague/news/0268-121578ca9f2b-3ebc8c09202b-1000--setting-the-standard-for-club-football/" },
    { publisher: "UEFA", title: "Sixty-five years of European club football", url: "https://www.uefa.com/uefachampionsleague/news/0253-0d806e351eaa-c122dffd9552-1000--sixty-five-years-of-european-club-football/" },
    { publisher: "UEFA", title: "Fifty years of finals", url: "https://www.uefa.com/uefachampionsleague/news/01a9-0e6ccbd2937e-2089cb6fcefc-1000--fifty-years-of-finals/" },
    { publisher: "UEFA", title: "Which teams have won the European Cup or Champions League?", url: "https://www.uefa.com/uefachampionsleague/news/0275-1541637ad1db-88aeeefefefd-1000--which-teams-have-won-the-european-cup-or-champions-league/" },
  ],
  "رابح ماجر": [
    { publisher: "FIFA", title: "Madjer, une marque déposée", url: "https://inside.fifa.com/fr/news/madjer-une-marque-deposee-881275" },
    { publisher: "UEFA", title: "Legendary Moments: Madjer's back-heel", url: "https://www.uefa.com/uefachampionsleague/news/021f-0e8fdb967775-761b0eca2869-1000--legendary-moments-madjer-s-back-heel/" },
    { publisher: "FC Porto", title: "Vintage: Madjer", url: "https://www.fcporto.pt/pt/noticias/20241203-pt-vintage-madjer" },
  ],
  "أليكس فيرغسون": [
    { publisher: "UEFA", title: "In profile: Sir Alex Ferguson", url: "https://www.uefa.com/uefachampionsleague/news/0253-0d81cb734a50-6f9c9e821390-1000--in-profile-sir-alex-ferguson/" },
    { publisher: "Premier League", title: "Ferguson and Wenger inducted into Premier League Hall of Fame", url: "https://www.premierleague.com/en/news/3123408" },
    { publisher: "FIFA", title: "When the winners cried and the losers danced", url: "https://inside.fifa.com/en/news/united-stun-bayern-in-camp-nou-comeback-2343860" },
  ],
  "ملحمة إسطنبول 2005": [
    { publisher: "UEFA", title: "Miracle of Istanbul: the final in the words of Liverpool's heroes", url: "https://www.uefa.com/uefachampionsleague/news/025d-0f782b45c942-3e20b8c30dfa-1000--miracle-of-istanbul-2005-champions-league-final-in-the-w/" },
    { publisher: "FIFA", title: "Football's finest fightbacks", url: "https://inside.fifa.com/news/football-s-finest-fightbacks" },
    { publisher: "Liverpool FC", title: "On this day in 2005: How we reported the miracle of Istanbul", url: "https://www.liverpoolfc.com/news/features/351604-liverpool-2005-champions-league-final-istanbul" },
    { publisher: "Liverpool FC", title: "Istanbul 2005: defining pictures", url: "https://www.liverpoolfc.com/news/first-team/222771-istanbul-2005-11-defining-pictures-on-the-11th-anniversary" },
    { publisher: "UEFA", title: "Benítez buoyed by belief", url: "https://www.uefa.com/uefachampionsleague/news/01a9-0e6cccda964d-2b2dc9ccc9ba-1000--benitez-buoyed-by-belief/" },
    { publisher: "UEFA", title: "Xabi Alonso on the 2005 Champions League final", url: "https://fr.uefa.com/uefachampionsleague/news/0270-13e657f3f72b-868b25336332-1000--xabi-alonso-raconte-sa-finale-de-l-uefa-champions-league-2005-a/" },
  ],
  "كارثة ميونخ الجوية": [
    { publisher: "FIFA", title: "The flowers of Manchester", url: "https://inside.fifa.com/news/the-flowers-manchester-2001912" },
    { publisher: "UEFA", title: "Remembering Harry Gregg, the Hero of Munich", url: "https://www.uefa.com/news-media/news/025a-0f8e7543373b-21fea84ee824-1000--remembering-harry-gregg-the-hero-of-munich/" },
    { publisher: "UEFA", title: "UEFA pays Munich respects", url: "https://www.uefa.com/news-media/news/01ca-0f84cdbcf92c-a2f4a2f8fc99-1000--uefa-pays-munich-respects/" },
    { publisher: "UEFA", title: "Munich survivor Ray Wood dies", url: "https://www.uefa.com/news-media/news/0187-0f843ecde49d-d1af5b34c2af-1000--munich-survivor-ray-wood-dies/" },
    { publisher: "UEFA", title: "United stirred by Milan memories", url: "https://www.uefa.com/uefachampionsleague/news/01a6-0ea791de1dc7-0915d0ba8bc1-1000--united-stirred-by-milan-memories/" },
    { publisher: "UEFA", title: "Keeping pace with the times", url: "https://www.uefa.com/news-media/news/0217-0e9b869ae761-59cebe3d9562-1000--keeping-pace-with-the-times/" },
  ],
  "ريال مدريد": [
    {"publisher": "UEFA", "title": "Real Madrid greatest European games", "url": "https://www.uefa.com/uefachampionsleague/news/newsid=2280456.html"},
    {"publisher": "UEFA", "title": "Madrid's European Cup finals", "url": "https://www.uefa.com/uefachampionsleague/news/0250-0c51077e88f5-16d1b98c88fc-1000--madrid-s-european-cup-finals/"},
    {"publisher": "FIFA", "title": "Real Madrid write new chapter in their rich European history", "url": "https://inside.fifa.com/tournaments/mens/clubworldcup/uae2018/news/real-madrid-write-new-chapter-in-their-rich-european-history"},
  ],
  "برشلونة": [
    {"publisher": "FC Barcelona", "title": "125 years since the ad in Los Deportes", "url": "https://www.fcbarcelona.com/en/club/news/4153324/125-years-since-the-ad-in-los-deportes"},
    {"publisher": "FC Barcelona", "title": "114 years of history", "url": "https://www.fcbarcelona.com/en/news/1132934/114-years-of-history"},
    {"publisher": "UEFA", "title": "Club facts: Barcelona", "url": "https://www.uefa.com/uefachampionsleague/news/0252-0e751c35b866-a5ff52197a9f-1000--club-facts-barcelona/"},
  ],
  "ليفربول": [
    {"publisher": "Liverpool FC", "title": "Liverpool FC celebrates 133rd birthday", "url": "https://www.liverpoolfc.com/news/liverpool-fc-celebrates-133rd-birthday"},
    {"publisher": "Liverpool FC", "title": "Liverpool Football Club is formed", "url": "https://soccerschools.liverpoolfc.com/history/timeline/1892-1917/liverpool-football-club-is-formed"},
    {"publisher": "UEFA", "title": "Club facts: Liverpool", "url": "https://www.uefa.com/uefaeuropaleague/news/0223-0e91296db014-fdaac582dc61-1000--club-facts-liverpool/"},
  ],
  "أياكس أمستردام": [
    {"publisher": "Ajax", "title": "Club history", "url": "https://english.ajax.nl/club/history"},
    {"publisher": "Ajax", "title": "125 years of Ajax: white-red-white history", "url": "https://english.ajax.nl/articles/125-years-of-ajax-white-red-white-history-from-start-to-finish"},
    {"publisher": "UEFA", "title": "Ten claims to fame: Ajax", "url": "https://www.uefa.com/uefaeuropaleague/news/newsid=2462402.html"},
  ],
  "مولودية الجزائر": [
    {"publisher": "FAF", "title": "قرن على تأسيس مولودية الجزائر", "url": "https://www.faf.dz/29746/?lang=ar"},
    {"publisher": "CAF", "title": "MC Alger, l'étoffe d’un champion", "url": "https://www.cafonline.com/fr/infos/mc-alger-letoffe-d-un-champion/"},
    {"publisher": "CAF", "title": "1976 – MC Alger: a rare final comeback", "url": "https://www.cafonline.com/caf-champions-league/news/a-rare-event-teams-to-have-overturned-a-first-leg-deficit-in-the-totalenergies-caf-champions-league-final/"},
    {"publisher": "CAF", "title": "MC Alger hold firm to book Champions League group berth", "url": "https://www.cafonline.com/caf-champions-league/news/mc-alger-hold-firm-to-book-totalenergies-caf-champions-league-group-berth/"},
  ],
  "شبيبة القبائل": [
    {"publisher": "CAF", "title": "The 16 teams in the CAF Champions League group stage draw", "url": "https://www.cafonline.com/caf-champions-league/news/the-16-teams-in-the-totalenergies-caf-champions-league-group-stage-draw/"},
    {"publisher": "CAF", "title": "Substitute Mouaki sends JS Kabylie into CAF CL quarters", "url": "https://www.cafonline.com/caf-champions-league/news/substitute-mouaki-sends-js-kabylie-into-totalenergies-caf-cl-quarters/"},
    {"publisher": "CAF", "title": "Souyad late winner sees Kabylie stun holders Wydad", "url": "https://www.cafonline.com/total-caf-champions-league/2022/news/souyad-late-winner-sees-kabylie-stun-holders-wydad"},
    {"publisher": "CAF", "title": "All you need to know about past winners of the CAF Champions League", "url": "https://www.cafonline.com/caf-champions-league/news/all-you-need-to-know-about-past-winners-of-the-caf-champions-league/"},
  ],
  "نادي بورتو": [
    {"publisher": "FC Porto", "title": "Uma paixão com 132 anos", "url": "https://www.fcporto.pt/pt/noticias/20250928-pt-uma-paixao-com-132-anos"},
    {"publisher": "UEFA", "title": "Raise a glass to Porto", "url": "https://www.uefa.com/uefachampionsleague/news/025a-0eaae2d4aef0-8d3790dac4c0-1000--raise-a-glass-to-porto/"},
    {"publisher": "UEFA", "title": "Club facts: Porto", "url": "https://www.uefa.com/uefaeuropaleague/news/0253-0e99c819daf8-45480e51051e-1000--club-facts-porto/"},
    {"publisher": "FC Porto", "title": "Duas décadas de Gelsenkirchen", "url": "https://www.fcporto.pt/pt/noticias/20240526-pt-duas-decadas-de-gelsenkirchen"},
  ],
  "نادي بنفيكا": [
    {"publisher": "SL Benfica", "title": "Fundação", "url": "https://www.slbenfica.pt/en-us/instituicao/clube/historia/fundacao", "imageExclude": /./},
    {"publisher": "UEFA", "title": "Benfica's century of success", "url": "https://www.uefa.com/news-media/news/019a-0e6acd549833-74fb4b70b4ee-1000--benfica-s-century-of-success/"},
    {"publisher": "UEFA", "title": "1961/62: Eusébio strikes gold for Benfica", "url": "https://www.uefa.com/uefachampionsleague/news/0258-0e6a045944ea-75ee25be6a88-1000--1961-62-eusebio-strikes-gold-for-benfica/"},
    {"publisher": "UEFA", "title": "The greatest teams of all time: Benfica 1960-62", "url": "https://www.uefa.com/uefachampionsleague/news/0253-0d7ff54758e9-79e665db9ac4-1000--the-greatest-teams-of-all-time-benfica-1960-62/"},
    {"publisher": "SL Benfica", "title": "Two-time European Champion in Amsterdam", "url": "https://www.slbenfica.pt/en-us/agora/noticias/2017_2018/05/02/efemeride-benfica-bicampeao-europeu-1962", "imageOnly": /bicampeao|eusebio|1961|1962/i},
    {"publisher": "UEFA", "title": "Eusébio's 75th birthday: Watch his finest hour", "url": "https://www.uefa.com/uefachampionsleague/news/0235-0e9613933666-0ee051766d5e-1000--eusebio-s-75th-birthday-watch-his-finest-hour/"},
  ],
  "كأس العالم لكرة القدم": [
    {"publisher": "FIFA", "title": "Classic World Cup curtain-raisers remembered", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/classic-curtain-raisers-remembered-as-qatar-2022-countdown-continues"},
    {"publisher": "FIFA", "title": "The Finals that made history", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/the-finals-that-made-history"},
    {"publisher": "FIFA", "title": "FIFA Legends mark the 1,000th match of the World Cup", "url": "https://inside.fifa.com/organisation/news/fifa-legends-mark-match-1000-world-cup"},
  ],
  "كأس أمم أفريقيا": [
    {"publisher": "CAF", "title": "Before Morocco 2025: The champions who built AFCON's legacy", "url": "https://www.cafonline.com/afcon2025/news/before-morocco-2025-the-champions-who-built-afcon-s-legacy/"},
    {"publisher": "CAF", "title": "The evolution of the AFCON trophy: A definitive history", "url": "https://www.cafonline.com/afcon2025/news/the-evolution-of-the-totalenergies-caf-afcon-trophy-a-definitive-history/"},
    {"publisher": "CAF", "title": "Africa Cup of Nations informative facts", "url": "https://www.cafonline.com/caf-africa-cup-of-nations/news/totalenergies-caf-africa-cup-of-nations-informative-facts/"},
  ],
  "كوبا أمريكا": [
    {"publisher": "CONMEBOL Copa América", "title": "110 Years of the Copa América", "url": "https://copaamerica.com/en/news/110-years-conmebol-copa-america", "excludeFacts": true},
    {"publisher": "CONMEBOL Copa América", "title": "Every Copa América Champion in History", "url": "https://copaamerica.com/en/news/all-of-the-conmebol-copa-america-champions"},
    {"publisher": "CONMEBOL Copa América", "title": "All Copa América editions: champions, hosts and iconic players", "url": "https://copaamerica.com/en/news/all-conmebol-copa-america-editions-champions-host-nations-best-players"},
    {"publisher": "CONMEBOL Copa América", "title": "The Copa América Trophy: History and design", "url": "https://copaamerica.com/en/news/conmebol-copa-america-trophy-history-weight-who-designed-it"},
  ],
  "دوري أبطال أفريقيا": [
    {"publisher": "CAF", "title": "All you need to know about past winners of the CAF Champions League", "url": "https://www.cafonline.com/caf-champions-league/news/all-you-need-to-know-about-past-winners-of-the-caf-champions-league/"},
    {"publisher": "CAF", "title": "North vs South: how North Africa has dominated this competition", "url": "https://www.cafonline.com/caf-champions-league/news/north-vs-south-how-north-africa-has-dominated-this-competition/"},
    {"publisher": "CAF", "title": "CAF Competitions", "url": "https://www.cafonline.com/en/competitions/caf-competitions/"},
  ],
  "كأس العالم للأندية": [
    {"publisher": "FIFA", "title": "A world first for the new millennium", "url": "https://inside.fifa.com/news/a-world-first-for-the-new-millennium"},
    {"publisher": "FIFA", "title": "The FIFA Club World Cup in numbers", "url": "https://inside.fifa.com/tournaments/mens/clubworldcup/uae2021/news/the-fifa-club-world-cup-in-stats"},
    {"publisher": "FIFA", "title": "FIFA Club World Cup Morocco 2022 in Numbers", "url": "https://inside.fifa.com/news/fifa-club-world-cup-morocco-2022-tm-in-numbers"},
    {"publisher": "FIFA", "title": "Real Madrid write new chapter in their rich European history", "url": "https://inside.fifa.com/tournaments/mens/clubworldcup/uae2018/news/real-madrid-write-new-chapter-in-their-rich-european-history"},
  ],
  "الدوري الإنجليزي الممتاز": [
    {"publisher": "Premier League", "title": "Premier League History, Origins & Creation", "url": "https://www.premierleague.com/en/history"},
    {"publisher": "Premier League", "title": "1992/93 Season Review", "url": "https://www.premierleague.com/en/news/58731"},
    {"publisher": "Premier League", "title": "New to the Premier League? Here's all you need to know", "url": "https://www.premierleague.com/en/news/4365156/premier-leagues-beginners-guide-all-you-need-to-know"},
  ],
  "الدوري الإسباني": [
    {"publisher": "LaLiga", "title": "LaLiga remembers 90 years of professional football history", "url": "https://www.laliga.com/en-GB/news/laliga-remembers-90-years-of-professional-football-history"},
    {"publisher": "LaLiga", "title": "LaLiga premieres 90 years of stories that made history", "url": "https://www.laliga.com/en-GB/news/laliga-premieres-the-series-90-years-of-stories-that-made-history"},
    {"publisher": "RFEF", "title": "Historia de la Liga española: Los primeros años", "url": "https://rfef.es/es/noticias/historia-de-la-liga-espanola-los-primeros-anos-1929-1936"},
  ],
  "لخضر بلومي": [
    {"publisher": "FIFA", "title": "Belloumi: Algeria have a great footballing history", "url": "https://inside.fifa.com/news/belloumi-algeria-have-a-great-footballing-history-2847178"},
    {"publisher": "FIFA", "title": "Salah Assad, mémoire du miracle algérien", "url": "https://inside.fifa.com/fr/tournaments/mens/worldcup/1982spain/news/salah-assad-memoire-du-miracle-algerien-2791350"},
    {"publisher": "FIFA", "title": "Star-studded memories of the first Futsal World Cup", "url": "https://inside.fifa.com/news/star-studded-memories-of-the-first-futsal-world-cup-2830895"},
    {"publisher": "CAF", "title": "La crème des footballeurs issus des villes hôtes du CHAN 2022", "url": "https://www.cafonline.com/fr/championnat-dafrique-des-nations/news/la-creme-des-footballeurs-issus-des-villes-hotes-du-chan-totalenergies-2022/"},
    {"publisher": "FIFA", "title": "African nations at the FIFA World Cup", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/african-nations-at-the-fifa-world-cup"},
    {"publisher": "CAF", "title": "CAN 1988: Le Maroc, théâtre d'une compétition historique", "url": "https://www.cafonline.com/fr/can2025/infos/can-1988-le-maroc-theatre-dune-competition-historique/", "imageInclude": /gettyimages-98138871/i, "excludeFacts": true},
  ],
  "زين الدين زيدان": [
    {"publisher": "FIFA", "title": "Zidane, étoile d'or dans le ciel Bleu", "url": "https://inside.fifa.com/fr/news/zidane-etoile-d-or-dans-le-ciel-bleu"},
    {"publisher": "FIFA", "title": "Zidane heads France to the heavens", "url": "https://inside.fifa.com/news/zidane-heads-france-the-heavens-2134354"},
    {"publisher": "FIFA", "title": "15 mai 2002 : Le coup de génie de Zizou", "url": "https://inside.fifa.com/fr/news/15-mai-2002-le-coup-de-genie-de-zizou"},
  ],
  "دييغو مارادونا": [
    {"publisher": "FIFA", "title": "Diego Maradona: images of a unique career", "url": "https://inside.fifa.com/news/diego-maradona-images-of-a-unique-career"},
    {"publisher": "FIFA", "title": "Happy 60th, Diego", "url": "https://inside.fifa.com/tournaments/mens/worldcup/1982spain/news/happy-60th-maradona"},
    {"publisher": "FIFA", "title": "Maradona at the World Cup", "url": "https://inside.fifa.com/en/news/happy-birthday-to-you-2847179-x8868"},
    {"publisher": "FIFA", "title": "Maradona's immortal 11-second dash", "url": "https://inside.fifa.com/tournaments/mens/worldcup/1986mexico/news/maradona-s-immortal-11-second-dash-2802747"},
  ],
  "بيليه": [
    {"publisher": "FIFA", "title": "FIFA President pays tribute to Pelé one year on", "url": "https://inside.fifa.com/organisation/president/news/fifa-president-pays-tribute-to-pele-one-year-on-from-his-passing"},
    {"publisher": "FIFA", "title": "Regal images of football's king", "url": "https://inside.fifa.com/tournaments/mens/worldcup/1970mexico/news/regal-images-of-football-s-king-pele"},
    {"publisher": "FIFA", "title": "Ronaldo presents Pelé's wife with The Best FIFA Special Award", "url": "https://inside.fifa.com/organisation/news/ronaldo-presents-peles-wife-marcia-aoki-with-special-recognition-award"},
    {"publisher": "FIFA", "title": "Football and the world mourns Pelé", "url": "https://inside.fifa.com/news/pele-immortal-forever-with-us"},
  ],
  "يوهان كرويف": [
    {"publisher": "FIFA", "title": "Farewell to football's thriller incomparable", "url": "https://inside.fifa.com/en/news/farewell-to-football-s-thriller-incomparable-2772199"},
    {"publisher": "UEFA", "title": "Johan Cruyff, le joueur du peuple", "url": "https://fr.uefa.com/news-media/news/0253-0d811291ae5d-2302c974f153-1000--johan-cruyff-le-joueur-du-peuple/"},
    {"publisher": "FIFA", "title": "Cruyff, le plus grand maestro néerlandais", "url": "https://inside.fifa.com/fr/news/cruyff-le-plus-grand-maestro-neerlandais"},
    {"publisher": "Ajax", "title": "Fourteen photos: The story of Cruijff at Ajax", "url": "https://english.ajax.nl/articles/fourteen-photos-the-story-of-cruijff-at-ajax"},
    {"publisher": "FC Barcelona", "title": "Johan Cruyff", "url": "https://www.fcbarcelona.com/en/card/648131/johan-cruyff"},
  ],
  "فرانز بكنباور": [
    {"publisher": "FIFA", "title": "A tribute to Franz Beckenbauer: 1945-2024", "url": "https://inside.fifa.com/organisation/news/a-tribute-to-franz-beckenbauer-1945-2024"},
    {"publisher": "FIFA", "title": "Der Kaiser turns 75", "url": "https://inside.fifa.com/en/news/der-kaiser-turns-75"},
    {"publisher": "UEFA", "title": "EURO 1972 Team of the Tournament", "url": "https://www.uefa.com/uefaeuro/history/news/0253-0d7bd0da58f2-d557c23f55fa-1000--euro-1972-team-of-the-tournament/"},
  ],
  "جورج ويا": [
    {"publisher": "AC Milan", "title": "George Weah: stats and matches", "url": "https://www.acmilan.com/en/club/legends/players/weah"},
    {"publisher": "CAF", "title": "Rich history of the CAF Men's Player of the Year Award", "url": "https://www.cafonline.com/news/rich-history-of-the-caf-men-s-player-of-the-year-award/"},
    {"publisher": "CAF", "title": "CAF President concludes successful visit to Liberia and Sierra Leone", "url": "https://www.cafonline.com/news/caf-president-concludes-successful-visit-to-liberia-and-sierra-leone"},
    {"publisher": "AC Milan", "title": "Time machine: Weah in AC Milan v Sparta Praha", "url": "https://www.acmilan.com/en/news/articles/history/2024-03-05/time-machine-weah-in-ac-milan-v-sparta-praha"},
  ],
  "صامويل إيتو": [
    {"publisher": "CAF", "title": "Celebrating the legends of the Africa Cup of Nations", "url": "https://www.cafonline.com/caf-africa-cup-of-nations/news/one-year-to-go-before-totalenergies-caf-afcon-2025-celebrating-the-legends-of-the-competition/"},
    {"publisher": "FIFA", "title": "Samuel Eto'o career and honours", "url": "https://inside.fifa.com/en/news/happy-birthday-to-you-2768811"},
    {"publisher": "FIFA", "title": "Eto'o, la preuve par neuf", "url": "https://inside.fifa.com/fr/news/eto-o-la-preuve-par-neuf-2428503"},
    {"publisher": "CAF", "title": "AFCON Records – No one scores like Eto’o", "url": "https://www.cafonline.com/afcon2025/news/afcon-records-no-one-scores-like-eto-o/"},
  ],
  "ديدييه دروغبا": [
    {"publisher": "CAF", "title": "CAF welcomes African football legends to General Assembly", "url": "https://www.cafonline.com/news/caf-welcomes-african-football-legends-to-47th-caf-general-assembly-in-kinshasa/"},
    {"publisher": "FIFA", "title": "Drogba: This competition will be very important for African teams", "url": "https://inside.fifa.com/organisation/news/drogba-this-competition-will-be-very-important-for-african-teams"},
    {"publisher": "FIFA", "title": "Drogba, les mémoires d'un Eléphant", "url": "https://inside.fifa.com/fr/news/drogba-les-memoires-d-un-elephant-2418312"},
    {"publisher": "Chelsea FC", "title": "Chelsea's team of 120 centre-forward: Didier Drogba", "url": "https://www.chelseafc.com/en/news/article/chelseas-team-of-120-centre-forward-didier-drogba"},
  ],
  "أرسين فينغر": [
    {"publisher": "UEFA", "title": "Arsène Wenger", "url": "https://www.uefa.com/uefachampionsleague/news/0230-0e751b67d864-929d9f122ee0-1000--arsene-wenger/"},
    {"publisher": "Premier League", "title": "Wenger: I pursued perfection at Arsenal", "url": "https://www.premierleague.com/en/news/3123290"},
    {"publisher": "Arsenal", "title": "Arsène Wenger statue unveiled at Emirates Stadium", "url": "https://www.arsenal.com/news/arsene-wenger-statue-unveiled-at-emirates-stadium-aJVyt1p24w10"},
  ],
  "كارلو أنشيلوتي": [
    {"publisher": "UEFA", "title": "Carlo Ancelotti", "url": "https://www.uefa.com/uefachampionsleague/news/01da-0e822d1f0361-11c7de148b79-1000--carlo-ancelotti/"},
    {"publisher": "FIFA", "title": "The Best FIFA Men's Coach 2024 Carlo Ancelotti", "url": "https://inside.fifa.com/organisation/news/best-awards-ancelotti-hayes-reactions-real-madrid-chelsea-uswnt"},
    {"publisher": "UEFA", "title": "Champions League coaches records", "url": "https://www.uefa.com/uefachampionsleague/news/0281-180976ac459d-c0132ab89877-1000--uefa-champions-league-entraineurs-les-stats/"},
    {"publisher": "Real Madrid", "title": "Ancelotti becomes the most decorated coach in Real Madrid history", "url": "https://www.realmadrid.com/en-US/news/football/first-team/latest-news/ancelotti-18-12-2024"},
    {"publisher": "AC Milan", "title": "Carlo Ancelotti: stats and matches", "url": "https://www.acmilan.com/en/club/legends/players/ancelotti"},
  ],
  "بيب غوارديولا": [
    {"publisher": "UEFA", "title": "Josep Guardiola", "url": "https://www.uefa.com/uefachampionsleague/news/0252-0e764be2c247-18b687939779-1000--josep-guardiola/"},
    {"publisher": "Premier League", "title": "Pep Guardiola Manager Profile", "url": "https://www.premierleague.com/managers/5285/Josep-Guardiola/overview"},
    {"publisher": "Premier League", "title": "Guardiola's new contract: Stats behind his time at Man City", "url": "https://www.premierleague.com/en/news/4171737"},
  ],
  "جوزيه مورينيو": [
    {"publisher": "UEFA", "title": "José Mourinho", "url": "https://www.uefa.com/uefachampionsleague/news/0252-0e74e2815f6a-5e149f65904e-1000--jose-mourinho/"},
    {"publisher": "Premier League", "title": "José Mourinho Manager Profile", "url": "https://www.premierleague.com/managers/2663/Jos%C3%A9-Mourinho/overview"},
    {"publisher": "Premier League", "title": "Mourinho's Premier League history in numbers", "url": "https://www.premierleague.com/en/news/1497703"},
    {"publisher": "FIFA", "title": "11 questions for Jose Mourinho", "url": "https://inside.fifa.com/news/11-questions-for-jose-mourinho-2862355-x5485"},
    {"publisher": "AS Roma", "title": "Timeline: Jose Mourinho's incredible career", "url": "https://www.asroma.com/en/news/61361/timeline-jose-mourinhos-incredible-career-so-far"},
  ],
  "جمال بلماضي": [
    {"publisher": "CAF", "title": "A year ago, Algeria ruled the continent", "url": "https://www.cafonline.com/caf-africa-cup-of-nations/news/a-year-ago-algeria-ruled-the-continent"},
    {"publisher": "CAF", "title": "TotalEnergies CAF AFCON: Meet the Coaches - Group D", "url": "https://www.cafonline.com/caf-africa-cup-of-nations/news/totalenergies-caf-afcon-meet-the-coaches-group-d/"},
    {"publisher": "FIFA", "title": "Algeria reflects on a golden year", "url": "https://inside.fifa.com/news/algeria-reflects-on-a-golden-year"},
  ],
  "فضيحة خيخون": [
    {"publisher": "DFB", "title": "ألمانيا في مونديال 1982 وتبعات خيخون", "url": "https://www.dfb.de/news/wm-1982erst-im-finale-gegen-italien-chancenlos", "factInclude": /gijon|ballgeschiebe|algerien|österreich|fifa-rüge|hrubesch|weiterkommen/i, "imageExclude": /./},
    {"publisher": "DFB", "title": "خيخون وإقصاء الجزائر في سجل المنتخب الألماني", "url": "https://www.dfb.de/news/detail/1000-laenderspiele-die-dunklen-stunden-252223", "factInclude": /gijon|Vier Jahre später kam, wieder gegen Österreich/i, "imageExclude": /./},
    {"publisher": "FIFA", "title": "African nations at the FIFA World Cup", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/african-nations-at-the-fifa-world-cup", "factInclude": /algeria|gijon|belloumi|madjer|west germany player/i, "imageOnly": /algeria|belloumi|madjer|gijon/i},
    {"publisher": "FIFA", "title": "Belloumi: Algeria have a great footballing history", "url": "https://inside.fifa.com/news/belloumi-algeria-have-a-great-footballing-history-2847178"},
    {"publisher": "FIFA", "title": "82 days to go: The party gets bigger in Spain", "url": "https://inside.fifa.com/tournaments/mens/worldcup/2018russia/news/march-24--wc-countdown-82-days-2934012", "factInclude": /1982|24 participants|24 sides|second round|twelve teams|Algeria|Honduras|Cameroon|Kuwait|New Zealand/i},
    {"publisher": "CAF", "title": "La crème des footballeurs issus des villes hôtes du CHAN 2022", "url": "https://www.cafonline.com/fr/championnat-dafrique-des-nations/news/la-creme-des-footballeurs-issus-des-villes-hotes-du-chan-totalenergies-2022/", "excludeFacts": true},
    {"publisher": "CAF", "title": "CHAN is an important platform to discover new African stars – Rabah Madjer", "url": "https://www.cafonline.com/caf-african-nations-championship/news/chan-is-an-important-platform-to-discover-new-african-stars-rabah-madjer/", "excludeFacts": true},
  ],
  "معجزة ليستر سيتي 2016": [
    {"publisher": "Premier League", "title": "2015/16 Season Review", "url": "https://www.premierleague.com/en/news/693680"},
    {"publisher": "Premier League", "title": "The Premier League's greatest underdog stories", "url": "https://www.premierleague.com/en/news/4220354"},
    {"publisher": "Premier League", "title": "2016/17 preview: Foxes look to upset odds again", "url": "https://www.premierleague.com/en/news/67802"},
  ],
  "معجزة بيرن 1954": [
    {"publisher": "FIFA", "title": "4 juillet 1954 : le miracle de Berne", "url": "https://inside.fifa.com/fr/news/miracle-berne-1194303"},
    {"publisher": "FIFA", "title": "Bern braces itself for Switzerland 1954", "url": "https://inside.fifa.com/tournaments/mens/worldcup/1954switzerland/news/bern-braces-itself-for-switzerland-1954-2846410"},
    {"publisher": "FIFA", "title": "West Germany great Horst Eckel passes away", "url": "https://inside.fifa.com/en/news/west-germany-great-horst-eckel-passes-away"},
  ],
  "زائير وركلة 1974": [
    {"publisher": "FIFA", "title": "22 juin 1974 : Le Zaïre entre dans l'histoire", "url": "https://inside.fifa.com/fr/tournaments/mens/worldcup/2014brazil/news/le-zaire-entre-dans-l-histoire-et-en-sort-sans-gloire-2380908"},
    {"publisher": "FIFA", "title": "Leopards roar to Germany 1974", "url": "https://inside.fifa.com/news/leopards-roar-germany-1974-771439"},
    {"publisher": "FIFA", "title": "Cuper hoping to make the Leopards roar", "url": "https://inside.fifa.com/en/news/cuper-hoping-to-make-the-leopards-roar"},
  ],
  "أستراليا وساموا الأمريكية 31-0": [
    {"publisher": "FIFA", "title": "The story behind an unlikely world record", "url": "https://inside.fifa.com/news/the-story-behind-an-unlikely-world-record", "imageExclude": /next-goal-wins|film-poster|pxoj0dzyeufx0zngggy7/i},
    {"publisher": "FIFA", "title": "Tears and cheers as goal king Archie bids farewell", "url": "https://inside.fifa.com/news/tears-and-cheers-as-goal-king-archie-bids-farewell-2791455"},
    {"publisher": "FIFA", "title": "Football Federation American Samoa", "url": "https://inside.fifa.com/associations/ASA"},
  ],
  "غانا والأوروغواي 2010": [
    {"publisher": "FIFA", "title": "De revancha en revancha: las historias detrás del Grupo H", "url": "https://inside.fifa.com/es/tournaments/mens/worldcup/qatar2022/news/de-revancha-en-revancha-las-historias-detras-del-grupo-h", "imageOnly": /jczpxe2dqcdlut0q9rxc|ghana|gyan/i},
    {"publisher": "FIFA", "title": "63 days to go: Extra-time drama", "url": "https://inside.fifa.com/tournaments/mens/worldcup/2018russia/news/1204--63-days-to-go-2937236", "imageOnly": /11ee45de7df4698d/i},
    {"publisher": "FIFA", "title": "RE-LIVE: 2010 World Cup Rewind", "url": "https://inside.fifa.com/tournaments/mens/worldcup/2018russia/news/watch-2010-world-cup-rewind"},
    {"publisher": "FIFA", "title": "Reunions aplenty in Group H", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/article-page-greater-than-fwc-draw-2022-greater-than-group-h-rematch-group", "imageOnly": /jczpxe2dqcdlut0q9rxc|ghana|gyan/i},
    {"publisher": "FIFA", "title": "African nations at the FIFA World Cup", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/african-nations-at-the-fifa-world-cup", "imageOnly": /ghana|boateng|gyan/i},
  ],
  "قضية كالتشيوبولي": [
    {"publisher": "UEFA", "title": "Juve and two others relegated", "url": "https://www.uefa.com/news-media/news/01b7-0f848bc6c2b9-9a50289a4924-1000--juve-and-two-others-relegated/"},
    {"publisher": "FIGC", "title": "Assegnazione scudetto 2006 all’Inter", "url": "https://www.figc.it/it/federazione/news/tfn-assegnazione-scudetto-2006-all-inter-dichiarato-inammissibile-il-ricorso-della-juventus/"},
    {"publisher": "Juventus", "title": "Rinascita", "url": "https://www.juventus.com/it/club/la-storia/la-rinascita"},
    {"publisher": "Inter", "title": "Serie A 2005/06: il titolo assegnato dopo Calciopoli", "url": "https://www.inter.it/en/club/palmares/serie-a?season=2005-2006", "imageOnly": /2005|2006/i},
    {"publisher": "Inter", "title": "From one star to another: Nerazzurri history", "url": "https://www.inter.it/en/news/scudetto-inter-history-second-star", "imageOnly": /2005|2006/i},
    {"publisher": "FIGC", "title": "Abete sulle intercettazioni: attenzione e trasparenza", "url": "https://www.figc.it/it/federazione/news/abete-sulle-intercettazioni-dalla-figc-massima-attenzione-e-trasparenza-x5hjqpr0"},
  ],
  "هدف إنجلترا 1966": [
    {"publisher": "FIFA", "title": "Hurst hammers his way into history", "url": "https://inside.fifa.com/tournaments/mens/worldcup/1966england/news/hurst-hammers-his-way-into-history-2878688"},
    {"publisher": "FIFA", "title": "The Finals that made history", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/the-finals-that-made-history", "imageExclude": /179276c382cafb00/i},
    {"publisher": "FIFA", "title": "Hurst: It was at least one metre over the line", "url": "https://inside.fifa.com/news/the-debate-goes-on-2813334"},
    {"publisher": "FIFA", "title": "The late heroes of the World Cup", "url": "https://inside.fifa.com/tournaments/mens/worldcup/2018russia/news/the-late-heroes-of-the-world-cup"},
    {"publisher": "FIFA", "title": "Remembering Bobby Moore", "url": "https://inside.fifa.com/tournaments/mens/worldcup/1966england/news/remembering-bobby-moore-2017217"},
  ],
  "كارثة هيلزبرة": [
    {"publisher": "Liverpool FC", "title": "35 years on – Never forgotten", "url": "https://www.liverpoolfc.com/news/35-years-never-forgotten", "imageExclude": /./},
    {"publisher": "Liverpool FC", "title": "LFC remembers the 97 on 35th anniversary of Hillsborough", "url": "https://www.liverpoolfc.com/news/lfc-remembers-97-35th-anniversary-hillsborough"},
    {"publisher": "Liverpool FC", "title": "LFC pays respects on 36th anniversary of Hillsborough tragedy", "url": "https://www.liverpoolfc.com/news/lfc-pays-respects-36th-anniversary-hillsborough-tragedy", "excludeFacts": true},
    {"publisher": "Liverpool FC", "title": "LFC pays respects on 37th anniversary of Hillsborough tragedy", "url": "https://www.liverpoolfc.com/news/liverpool-fc-pays-respects-37th-anniversary-hillsborough-tragedy"},
    {"publisher": "Liverpool FC", "title": "Everton FC unveils new permanent Hillsborough memorial", "url": "https://www.liverpoolfc.com/news/everton-fc-unveils-new-permanent-hillsborough-memorial"},
  ],
  "كارثة ملعب هيسل": [
    {"publisher": "UEFA", "title": "1984/85: Football mourns Heysel victims", "url": "https://www.uefa.com/uefachampionsleague/news/0253-0d7b1e29a07a-96de9655acd4-1000--1984-85-football-mourns-heysel-victims/", "imageExclude": /./},
    {"publisher": "UEFA", "title": "Never again: Michel Platini on the 30th anniversary of Heysel", "url": "https://uefa.com/insideuefa/about-uefa/news/0253-0d802a759230-064ec465df9c-1000--never-again-michel-platini-on-the-30th-anniversary-of-heysel/"},
    {"publisher": "Juventus", "title": "Verso Altrove – In memory of the victims of Heysel", "url": "https://www.juventus.com/en/news/articles/verso-altrove-in-memory-of-the-victims-of-heysel", "factInclude": /May 29, 1985|39 people|non-violence|collective memory/i},
    {"publisher": "Liverpool FC", "title": "Forever Bound memorial unveiled to mark Heysel anniversary", "url": "https://www.liverpoolfc.com/news/forever-bound-memorial-unveiled-mark-heysel-anniversary"},
  ],
  "كارثة سوبرغا الجوية": [
    {"publisher": "UEFA", "title": "Struggling Torino look for a grand gesture", "url": "https://www.uefa.com/news-media/news/01d9-0f85bb5ed68b-d24a9de4a5bf-1000--struggling-torino-look-for-a-grand-gesture/", "factInclude": /Superga|Grande Torino|Mazzola|1940s|1947|Benfica|31 people|18 players|five successive|93 matches|Hungary/i},
    {"publisher": "Torino FC", "title": "The tragedy of Superga", "url": "https://www.torinofc.it/en/storia/tragedy-superga"},
    {"publisher": "FIGC", "title": "Superga Tragedy: The Grande Torino side is a true national monument", "url": "https://www.figc.it/en/figc/news/superga-tragedy-gravina-the-grande-torino-side-is-a-true-national-monument-c4742zzf"},
  ],
  "البرازيل ضد ألمانيا (كأس العالم 2014)": [
    {"publisher": "FIFA", "title": "One year on: Germany's seventh heaven", "url": "https://inside.fifa.com/tournaments/mens/worldcup/2014brazil/news/one-year-on-germany-s-seventh-heaven-2662009"},
    {"publisher": "FIFA", "title": "Germans reign as Brazil thrills the world", "url": "https://inside.fifa.com/tournaments/mens/worldcup/2014brazil/news/germans-reign-as-brazil-thrills-the-world-2404806"},
    {"publisher": "FIFA", "title": "Ten standout World Cup matches from the past decade", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/ten-standout-world-cup-matches-from-the-past-decade"},
  ],
  "ماراكانازو 1950": [
    {"publisher": "FIFA", "title": "Maracana: Seven momentous matches from its 70 years", "url": "https://inside.fifa.com/news/maracana-seven-momentous-matches-from-its-70-years", "imageOnly": /1950|maracana/i},
    {"publisher": "FIFA", "title": "The Finals that made history", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/the-finals-that-made-history"},
    {"publisher": "FIFA", "title": "El silencio del Maracaná en Brasil 1950", "url": "https://inside.fifa.com/es/tournaments/mens/worldcup/1950brazil/news/videotecamundialista-22-marzo-2933972"},
    {"publisher": "FIFA", "title": "AUF celebrates 120th anniversary", "url": "https://inside.fifa.com/news/auf-celebrates-120th-anniversary-3069452", "imageOnly": /ghiggia|1950|maracana/i},
  ],
  "مباراة القرن 1970": [
    {"publisher": "FIFA", "title": "Joy and pain as Rivera settles Game of the Century", "url": "https://inside.fifa.com/tournaments/mens/worldcup/1970mexico/news/joy-and-pain-as-rivera-settles-game-of-the-century-2833346"},
    {"publisher": "FIFA", "title": "Der Kaiser turns 75", "url": "https://inside.fifa.com/en/news/der-kaiser-turns-75"},
    {"publisher": "FIFA", "title": "Maradona, Socrates, Voller and hallowed Azteca turf", "url": "https://inside.fifa.com/tournaments/mens/worldcup/1986mexico/news/maradona-socrates-voller-and-hallowed-azteca-turf-2803984"},
  ],
  "منتخب البرازيل 1970": [
    {"publisher": "FIFA", "title": "Brazil's history-making Hurricane", "url": "https://inside.fifa.com/news/brazil-s-history-making-hurricane-2865951"},
    {"publisher": "FIFA", "title": "Captain’s clincher earns Brazil immortality", "url": "https://inside.fifa.com/tournaments/mens/worldcup/1970mexico/news/captain-s-clincher-earns-brazil-immortality-2804373"},
    {"publisher": "FIFA", "title": "FIFA President pays tribute to Pelé one year on", "url": "https://inside.fifa.com/organisation/president/news/fifa-president-pays-tribute-to-pele-one-year-on-from-his-passing"},
  ],
  "الكاميرون والأرجنتين 1990": [
    {"publisher": "FIFA", "title": "Stage set for a San Siro shock", "url": "https://inside.fifa.com/tournaments/mens/worldcup/1990italy/news/stage-set-for-a-san-siro-shock-2862314"},
    {"publisher": "FIFA", "title": "Classic curtain-raisers remembered", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/classic-curtain-raisers-remembered-as-qatar-2022-countdown-continues"},
    {"publisher": "CAF", "title": "Cameroonian legends reflect on CHAN 2020", "url": "https://www.cafonline.com/caf-african-nations-championship/news/cameroonian-legends-reflect-on-total-chan-2020/"},
  ],
  "السنغال وفرنسا 2002": [
    {"publisher": "FIFA", "title": "Diouf: Senegal's win over France is the World Cup's greatest", "url": "https://inside.fifa.com/news/diouf-interview-senegal-france-2002-fifa-world-cup"},
    {"publisher": "FIFA", "title": "Classic curtain-raisers remembered", "url": "https://inside.fifa.com/tournaments/mens/worldcup/qatar2022/news/classic-curtain-raisers-remembered-as-qatar-2022-countdown-continues"},
    {"publisher": "CAF", "title": "Senegal troops inspired by stalwart Cisse", "url": "https://www.cafonline.com/news/senegal-troops-inspired-by-stalwart-cisse/"},
  ],
  "المغرب في كأس العالم 2022": [
    {"publisher": "CAF", "title": "Morocco aim to make World Cup history again after 2022 breakthrough", "url": "https://www.cafonline.com/fifa-world-cup/news/morocco-aim-to-make-world-cup-history-again-after-2022-breakthrough/", "imageOnly": /2022|jioh8ccf5ow0xbitcihp|1245514659|bounou3/i},
    {"publisher": "CAF", "title": "Stat Attack: Morocco", "url": "https://www.cafonline.com/news/stat-attack-morocco/"},
    {"publisher": "FIFA", "title": "Moroccan football’s continuing success", "url": "https://inside.fifa.com/advancing-football/fifa-forward/news/moroccan-footballs-continuing-success"},
    {"publisher": "FIFA", "title": "Morocco make history at Qatar 2022", "url": "https://inside.fifa.com/blogs//fwc-2022-live-blog-vi-en", "excludeFacts": true, "imageOnly": /morocco|bounou|en-nesyri|hakimi/i},
    {"publisher": "FIFA", "title": "Bounou: There's not a bad national team in Africa", "url": "https://inside.fifa.com/news/bounou-morocco-fifa-world-cup-qualifiers-interview", "imageOnly": /bounou|morocco/i},
  ],
  "ريمونتادا برشلونة 2017": [
    {"publisher": "UEFA", "title": "Barcelona make history with stunning comeback", "url": "https://www.uefa.com/uefachampionsleague/news/0237-0e966c1b69f6-14f87a701fd9-1000--barcelona-make-history-with-stunning-comeback/"},
    {"publisher": "UEFA", "title": "How Barcelona tore up the history books", "url": "https://uefa.com/uefachampionsleague/news/newsid=2447822.html"},
    {"publisher": "FC Barcelona", "title": "Two years since the historic comeback against PSG", "url": "https://www.fcbarcelona.com/en/football/first-team/news/1088764/two-years-since-the-historic-comeback-against-psg/featured"},
  ],
  "ريمونتادا روما 2018": [
    {"publisher": "UEFA", "title": "Roma stun Barcelona to reach semi-finals", "url": "https://www.uefa.com/uefachampionsleague/news/0244-0e9cca96247f-6f619a17c764-1000--roma-stun-barcelona-to-reach-semi-finals/"},
    {"publisher": "UEFA", "title": "Greatest Champions League comebacks", "url": "https://www.uefa.com/uefachampionsleague/news/0253-0d81208b1748-92fe774865cf-1000--greatest-champions-league-comebacks-la-remontada-liverpool-vs-b/"},
    {"publisher": "AS Roma", "title": "Roma 3-0 Barcelona: Match report, reaction and key statistics", "url": "https://www.asroma.com/en/news/39930/roma-3-0-barcelona-match-report-reaction-and-key-statistics"},
    {"publisher": "AS Roma", "title": "Juan Jesus's epic reflection on Barcelona night", "url": "https://www.asroma.com/en/news/57951/we-are-not-11-we-are-an-empire-juan-jesuss-epic-reflection-on-barca-night"},
  ],
  "ريمونتادا ليفربول 2019": [
    {"publisher": "UEFA", "title": "Liverpool 4-0 Barcelona: Champions League at a glance", "url": "https://www.uefa.com/uefachampionsleague/news/0251-0e99aae66a0d-4ef82ebc84f0-1000--liverpool-4-0-barcelona-champions-league-at-a-glance/"},
    {"publisher": "UEFA", "title": "The best comebacks in UEFA Champions League history", "url": "https://www.uefa.com/uefachampionsleague/news/026f-13d651b2ebbc-1bb832e7401c-1000--best-champions-league-comebacks/"},
    {"publisher": "UEFA", "title": "2018/19: The best pair of Champions League semi-finals", "url": "https://www.uefa.com/uefachampionsleague/news/0274-14f2207191c2-31a2ab4d6dae-1000--2018-19-the-best-pair-of-semis-ever/"},
    {"publisher": "UEFA", "title": "Clásicos de la Champions League: Liverpool 4-0 Barcelona", "url": "https://es.uefa.com/uefachampionsleague/news/025d-0f557066200f-0c1627268ac8-1000--clasicos-de-la-uefa-champions-league-liverpool-barcelona-4-0/"},
  ],
  "الجزائر بطلة أفريقيا 1990": [
    {"publisher": "CAF", "title": "AFCON opening matches favour the hosts", "url": "https://www.cafonline.com/afcon2025/news/afcon-opening-matches-favour-the-hosts-can-morocco-continue-the-tradition/"},
    {"publisher": "FIFA", "title": "Madjer, une marque déposée", "url": "https://inside.fifa.com/fr/news/madjer-une-marque-deposee-881275"},
    {"publisher": "CAF", "title": "CHAN is an important platform to discover new African stars – Rabah Madjer", "url": "https://www.cafonline.com/caf-african-nations-championship/news/chan-is-an-important-platform-to-discover-new-african-stars-rabah-madjer/"},
    {"publisher": "CAF", "title": "La crème des footballeurs issus des villes hôtes du CHAN 2022", "url": "https://www.cafonline.com/fr/championnat-dafrique-des-nations/news/la-creme-des-footballeurs-issus-des-villes-hotes-du-chan-totalenergies-2022/"},
  ],
  "الجزائر بطلة أفريقيا 2019": [
    {"publisher": "CAF", "title": "A year ago, Algeria ruled the continent", "url": "https://www.cafonline.com/caf-africa-cup-of-nations/news/a-year-ago-algeria-ruled-the-continent"},
    {"publisher": "CAF", "title": "Night of contrasting emotions as Senegal mourn, Algeria celebrate", "url": "https://www.cafonline.com/afcon2025/news/night-of-contrasting-emotions-as-senegal-mourn-algeria-celebrate/"},
    {"publisher": "FIFA", "title": "Argelia, y su ascenso tras el título", "url": "https://inside.fifa.com/es/fifa-world-ranking/men/news/argelia-sube-28-puestos-tras-proclamarse-campeona-de-africa-3046316"},
  ],
});

const TOPIC_IMAGE_INCLUDE = Object.freeze({
  "ريال مدريد": /real madrid|madrid|bernab[eé]u|di st[eé]fano|pusk[aá]s/i,
  "النادي الأهلي": /al ahly|alahly|ahly|aboutrika|أهلي/i,
  "وفاق سطيف": /setif|s[eé]tif|entente|وفاق/i,
  "دوري أبطال أوروبا": /champions league|european cup|real madrid|liverpool|milan|bayern|barcelona/i,
  "رابح ماجر": /madjer|rabah|porto|algeria/i,
  "أليكس فيرغسون": /ferguson|manchester united|man united|old trafford/i,
  "ملحمة إسطنبول 2005": /istanbul|liverpool|milan|gerrard|dudek|2005/i,
  "كارثة ميونخ الجوية": /munich|manchester united|busby|babes|1958/i,
  "برشلونة": /barcelona|bar[cç]a|camp nou|blaugrana/i,
  "ليفربول": /liverpool|anfield|reds/i,
  "أياكس أمستردام": /ajax|amsterdam|cruyff/i,
  "مولودية الجزائر": /mouloudia|mc alger|mca|مولودية/i,
  "شبيبة القبائل": /js kabylie|kabylie|jsk|شبيبة/i,
  "نادي بورتو": /porto|drag[ãa]o|dragons/i,
  "نادي بنفيكا": /benfica|eus[eé]bio|águias|aguilas/i,
  "كأس العالم لكرة القدم": /world cup|worldcup|jules rimet|world champions/i,
  "كأس أمم أفريقيا": /afcon|africa cup|african cup|caf africa/i,
  "كوبا أمريكا": /copa am[eé]rica|conmebol/i,
  "دوري أبطال أفريقيا": /caf champions|african cup|champions league/i,
  "كأس العالم للأندية": /club world cup|intercontinental|corinthians|real madrid/i,
  "الدوري الإنجليزي الممتاز": /premier league|manchester united|brian deane/i,
  "الدوري الإسباني": /laliga|la liga|espanyol|barcelona|real madrid|liga/i,
  "لخضر بلومي": /belloumi|algeria|بلومي/i,
  "زين الدين زيدان": /zidane|zizou/i,
  "دييغو مارادونا": /maradona/i,
  "بيليه": /pel[eé]|edson arantes/i,
  "يوهان كرويف": /cruyff|cruijff/i,
  "فرانز بكنباور": /beckenbauer|kaiser/i,
  "جورج ويا": /weah/i,
  "صامويل إيتو": /eto.?o|eto’o|eto\'o/i,
  "ديدييه دروغبا": /drogba/i,
  "أرسين فينغر": /wenger|arsenal/i,
  "كارلو أنشيلوتي": /ancelotti/i,
  "بيب غوارديولا": /guardiola|pep/i,
  "جوزيه مورينيو": /mourinho/i,
  "جمال بلماضي": /belmadi|algeria|بلماضي|الجزائر/i,
  "فضيحة خيخون": /algeria|germany|gijon|belloumi|madjer/i,
  "معجزة ليستر سيتي 2016": /leicester|lcfc|vardy|mahrez|ranieri|morgan|schmeichel/i,
  "معجزة بيرن 1954": /1954|bern|berne|germany|hungary|eckel|rahn/i,
  "زائير وركلة 1974": /zaire|za[iï]re|ilunga|mwepu|leopards/i,
  "أستراليا وساموا الأمريكية 31-0": /australia|american samoa|samoa|thompson|salapu/i,
  "غانا والأوروغواي 2010": /ghana|uruguay|suarez|su[aá]rez|gyan/i,
  "قضية كالتشيوبولي": /calciopoli|figc|borrelli|juventus|inter|scudetto/i,
  "هدف إنجلترا 1966": /hurst|england|1966|wembley/i,
  "كارثة هيلزبرة": /hillsborough|memorial|97|never forgotten/i,
  "كارثة ملعب هيسل": /heysel|39|juventus|liverpool|memorial/i,
  "كارثة سوبرغا الجوية": /superga|torino|grande torino|mazzola/i,
  "البرازيل ضد ألمانيا (كأس العالم 2014)": /brazil|germany|klose|kroos|schurrle|mineirao/i,
  "ماراكانازو 1950": /maracana|maracanã|uruguay|brazil|ghiggia|1950/i,
  "مباراة القرن 1970": /rivera|beckenbauer|italy|germany|1970|azteca/i,
  "منتخب البرازيل 1970": /1970|jairzinho|carlos alberto|mexico/i,
  "الكاميرون والأرجنتين 1990": /cameroon|argentina|omam|1990|maradona/i,
  "السنغال وفرنسا 2002": /senegal|france|diouf|diop|2002/i,
  "المغرب في كأس العالم 2022": /morocco|hakimi|bounou|en-nesyri|spain|portugal/i,
  "ريمونتادا برشلونة 2017": /barcelona|barça|neymar|sergi roberto|psg|paris/i,
  "ريمونتادا روما 2018": /roma|dzeko|džeko|manolas|de rossi/i,
  "ريمونتادا ليفربول 2019": /liverpool|anfield|origi|wijnaldum|alexander-arnold/i,
  "الجزائر بطلة أفريقيا 1990": /algeria|madjer|menad|1990/i,
  "الجزائر بطلة أفريقيا 2019": /algeria|belmadi|bounedjah|mahrez|2019|الجزائر/i,
});

const META_LINE = /دفتر الوقائع|تعليمات الكتابة|عدد الكلمات|الكلمات المطلوبة|كلمة في الملف|رفضت المسودة|إليك\s+(?:مقال|ملف)|فيما يلي\s+(?:مقال|ملف)/i;
const SOURCE_CHALLENGE = /security service to protect itself|cloudflare ray id|access denied|captcha|verify you are human|enable javascript and cookies/i;
const FACT_NOISE = /cookie|newsletter|sign up|subscribe|advertisement|all rights reserved|download the app|follow us|article body|article summary|corps de l'article|cuerpo del artículo|related articles|read also|watch live|video unavailable|copyright|©|privacy policy/i;
const FACT_TOPIC = /كرة|نادي|منتخب|مباراة|بطولة|كأس|دوري|هدف|لاعب|مدرب|football|soccer|fifa|uefa|caf|club|team|match|final|goal|player|coach|manager|champion|league|cup|title|futebol|clube|jogo|golo|campeonato|foot|équipe|match|but|coupe|championnat|entraîneur|partido|equipo|gol|entrenador|plane|aeroplane|crash|fans|supporters|fußball|fussball|spiel|sieg|mannschaft|weltmeisterschaft|gijon/i;
const FACT_KNOWN_ERROR = /Cameroon stunned defending champions Argentina 1-0 in USA 1994|In a volcanic, 16-1 upset|first time an African team emerged victorious at a World Cup/i;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function norm(value) {
  return cleanText(value).normalize("NFKD").replace(/\p{M}+/gu, "")
    .replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").toLowerCase();
}

function decodeHtml(value) {
  const table = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", ndash: "–", mdash: "—", eacute: "é", egrave: "è", agrave: "à", ccedil: "ç", oacute: "ó", aacute: "á", iacute: "í", uacute: "ú", ouml: "ö", uuml: "ü", auml: "ä", szlig: "ß", laquo: "«", raquo: "»", times: "×", deg: "°", middot: "·" };
  return String(value ?? "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]+);/gi, (all, entity) => {
    if (table[entity.toLowerCase()]) return table[entity.toLowerCase()];
    const hex = entity[1]?.toLowerCase() === "x";
    const number = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
    if (!Number.isFinite(number) || number < 0 || number > 0x10ffff) return all;
    try { return String.fromCodePoint(number); } catch { return all; }
  });
}

function htmlAttributes(tag) {
  const result = {};
  for (const match of String(tag || "").matchAll(/([:\w-]+)\s*=\s*(["'])([\s\S]*?)\2/g)) result[match[1].toLowerCase()] = decodeHtml(match[3]);
  return result;
}

export function officialArticleText(html) {
  const source = String(html || "").replace(/<script\b[\s\S]*?<\/script>/gi, " ").replace(/<style\b[\s\S]*?<\/style>/gi, " ").replace(/<noscript\b[\s\S]*?<\/noscript>/gi, " ");
  const extract = scope => [...scope.matchAll(/<(p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)]
    .map(match => cleanText(decodeHtml(match[2])))
    .filter(text => text.length >= 40 && !FACT_NOISE.test(text) && !/lp-|data-reverse|var\(--|@media|recaptcha|email address:|first name:|last name:/i.test(text))
    .join("\n");
  const preferred = source.match(/<article\b[^>]*>[\s\S]*?<\/article>/i)?.[0] || source.match(/<main\b[^>]*>[\s\S]*?<\/main>/i)?.[0] || "";
  const first = extract(preferred);
  if (wordCount(first) >= 100) return first.slice(0, 30_000);
  return extract(source).slice(0, 30_000);
}

export function officialImageKey(value) {
  try {
    const url = new URL(value);
    const fifaAsset = url.pathname.match(/^\/m\/([^/]+)/i);
    if (/digitalhub\.fifa\.com$/i.test(url.hostname) && fifaAsset) return `${url.hostname}/m/${fifaAsset[1]}`.toLowerCase();
    const path = url.pathname.replace(/\/format\/[^/]+\//gi, "/").replace(/\/(?:thumb|thumbnail)\//gi, "/").replace(/\/{2,}/g, "/");
    if (/^(?:www\.)?fcbarcelona\.com$/i.test(url.hostname)) return `fcbarcelona${path.replace(/^\/(?:fcbarcelona\/)?photo(?:-resources)?\//i, "/")}`.toLowerCase();
    if (/^(?:images\.copaamerica\.com|copaamerica-imagens-prod\.s3\.sa-east-1\.amazonaws\.com)$/i.test(url.hostname)) return `copaamerica${path}`.toLowerCase();
    if (/^(?:resources\.premierleague\.com|resources\.premierleague\.pulselive\.com)$/i.test(url.hostname)) {
      return `premierleague/${path.split("/").pop()}`.toLowerCase();
    }
    if (/^(?:images\.ctfassets\.net|contentfulproxy\.stadion\.io)$/i.test(url.hostname)) return `contentful${path}`.toLowerCase();
    return `${url.hostname}${path}`.toLowerCase();
  } catch { return String(value || "").split("?")[0].toLowerCase(); }
}

export function officialArticleImages(html, pageUrl) {
  const source = String(html || ""), candidates = [];
  const add = (raw, alt = "") => {
    try {
      const url = new URL(String(raw || "").trim(), pageUrl);
      if (url.hostname.toLowerCase() === "contentfulproxy.stadion.io") url.hostname = "images.ctfassets.net";
      const fifaTransform = url.hostname.toLowerCase() === "digitalhub.fifa.com" && /^\/transform\//i.test(url.pathname);
      if (url.protocol !== "https:" || (!fifaTransform && !/\.(?:jpe?g|png|webp)(?:$|\?)/i.test(url.href)) || /[?&]format=avif(?:&|$)/i.test(url.href)) return;
      url.hash = "";
      url.pathname = url.pathname.replace(/\/{2,}/g, "/");
      const text = `${url.pathname} ${url.search} ${alt}`;
      if (/(?:^|[\/_\-.])(?:logos?|icons?|favicons?|sprites?|placeholders?|defaults?|fallbacks?|generic|avatars?|flags?)(?:[\/_\-.]|$)|\/share\/|variant64x64|(?:width|w|height|h)(?:=|%3A)(?:[1-9]|[1-9]\d|1[01]\d|12[0-8])(?:\D|$)/i.test(text)) return;
      if (/\/m\/605981858ebaad97\/|129802200HC016_FIFA_Executi|\/media\/e5joy0ul\/cafonline\.jpg/i.test(url.href)) return;
      if (/\/images\/og\.png$/i.test(url.pathname) || /calendar-sidebar|newsletter|never-miss/i.test(text)) return;
      candidates.push({ url: url.href, alt: cleanText(alt), key: officialImageKey(url.href) });
    } catch { /* ignore invalid image URL */ }
  };
  for (const match of source.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = htmlAttributes(match[0]), kind = String(attrs.property || attrs.name || "").toLowerCase();
    if (["og:image", "og:image:url", "twitter:image", "twitter:image:src"].includes(kind)) add(attrs.content, attrs["og:image:alt"] || attrs["twitter:image:alt"] || "");
  }
  const preferred = source.match(/<article\b[^>]*>[\s\S]*?<\/article>/i)?.[0] || source.match(/<main\b[^>]*>[\s\S]*?<\/main>/i)?.[0] || source;
  for (const picture of preferred.matchAll(/<picture\b[^>]*>[\s\S]*?<\/picture>/gi)) {
    const imgTag = picture[0].match(/<img\b[^>]*>/i)?.[0] || "";
    const imgAttrs = htmlAttributes(imgTag), alt = imgAttrs.alt || imgAttrs.title || "";
    for (const source of picture[0].matchAll(/<source\b[^>]*>/gi)) {
      const attrs = htmlAttributes(source[0]);
      const raw = String(attrs.srcset || "").split(",")[0].trim().split(/\s+/)[0];
      if (raw) add(raw, alt);
    }
  }
  for (const match of preferred.matchAll(/<img\b[^>]*>/gi)) {
    const attrs = htmlAttributes(match[0]);
    add(attrs.src || attrs["data-src"] || attrs["data-original"], attrs.alt || attrs.title || "");
  }
  // FIFA story galleries are CSS background images followed by an editorial caption,
  // not <img> elements. Keep the caption so topic relevance can still be enforced.
  const decodedPreferred = decodeHtml(preferred);
  for (const match of decodedPreferred.matchAll(/url\(\s*['"]?(https?:\/\/[^)'"\s]+)['"]?\s*\)/gi)) {
    const nearby = decodedPreferred.slice(match.index, match.index + 2500);
    const caption = nearby.match(/<(?:h[1-6]|figcaption)\b[^>]*>([\s\S]*?)<\/(?:h[1-6]|figcaption)>/i)?.[1] || "";
    add(match[1], cleanText(caption.replace(/<[^>]+>/g, " ")));
  }
  const unique = new Map();
  for (const candidate of candidates) {
    if (!unique.has(candidate.key)) unique.set(candidate.key, { url: candidate.url, alt: candidate.alt });
    else if (!unique.get(candidate.key).alt && candidate.alt) unique.get(candidate.key).alt = candidate.alt;
  }
  return [...unique.values()].slice(0, 24);
}

function officialFactSentences(text, include) {
  const output = [], seen = new Set();
  const lines = String(text || "").split(/\r?\n/).flatMap(line => line.split(/(?<=[.!؟?])\s+/));
  for (const line of lines) {
    const sentence = cleanText(line).replace(/\s+/g, " ").trim();
    if (sentence.length < 45 || sentence.length > 650 || FACT_NOISE.test(sentence) || FACT_KNOWN_ERROR.test(sentence) || !FACT_TOPIC.test(sentence)) continue;
    if (include && !include.test(sentence)) continue;
    const key = norm(sentence);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    output.push(sentence);
    if (output.length >= 16) break;
  }
  return output;
}

export async function fetchOfficialText(url, options = {}) {
  const response = await (options.fetchImpl || fetch)(url, {
    headers: {
      "User-Agent": "KorovaHistoryArticles/1.0",
      Accept: "text/html,application/xhtml+xml",
      "Accept-Language": "en,fr;q=0.9,ar;q=0.8,pt;q=0.7,es;q=0.6",
    },
    signal: AbortSignal.timeout(options.timeoutMs || 40_000),
  });
  const html = await response.text();
  if (!response.ok) {
    const error = new Error(`HTTP ${response.status} من ${new URL(url).hostname}`);
    error.status = response.status;
    throw error;
  }
  return { html, finalUrl: response.url || url };
}

export async function fetchOfficialSources(topic, options = {}) {
  const definitions = topic.officialSources || OFFICIAL_TOPIC_SOURCES[topic.name] || [];
  if (!definitions.length) throw new Error(`NO_OFFICIAL_SOURCES: لا توجد مصادر رسمية مسجلة لـ ${topic.name}.`);
  const fetchText = options.fetchText || (url => fetchOfficialText(url, options));
  const fetched = [], errors = [];
  for (const definition of definitions) {
    try {
      const result = await fetchText(definition.url);
      const html = typeof result === "string" ? result : String(result?.html || "");
      const finalUrl = typeof result === "object" && result?.finalUrl ? result.finalUrl : definition.url;
      if (!html) throw new Error(`SOURCE_UNAVAILABLE: ${new URL(definition.url).hostname}`);
      const text = officialArticleText(html);
      if (SOURCE_CHALLENGE.test(html) && wordCount(text) < 120) throw new Error(`SOURCE_UNAVAILABLE: ${new URL(definition.url).hostname}`);
      const facts = officialFactSentences(text, definition.factInclude);
      const images = officialArticleImages(html, finalUrl);
      const source = { ...definition, url: definition.url, finalUrl, text, facts, images };
      fetched.push(source);
      if (wordCount(text) < 60 || facts.length < 2) errors.push({ url: definition.url, error: "نص المصدر الرسمي غير كافٍ للوقائع." });
    } catch (error) {
      errors.push({ url: definition.url, error: String(error?.message || error).slice(0, 220) });
    }
  }
  const factSources = fetched.filter(source => !source.excludeFacts && wordCount(source.text) >= 60 && source.facts.length >= 2);
  if (factSources.length < 2) {
    const error = new Error(`OFFICIAL_FACTS_INSUFFICIENT: المصادر الصالحة للوقائع ${factSources.length}/2 لـ ${topic.name}.`);
    error.details = errors;
    error.fetched = fetched.map(source => ({ url: source.url, words: wordCount(source.text), facts: source.facts.length, images: source.images.length }));
    throw error;
  }
  const raw = factSources.map(source => source.text).join("\n\n").slice(0, 45_000);
  const packet = factSources.map(source => `المصدر الرسمي: ${source.publisher} — ${source.title}\n${source.facts.map(fact => `- ${fact}`).join("\n")}`).join("\n\n");
  return { topic, fetched, factSources, facts: { raw, packet }, sourceErrors: errors };
}

export async function verifyOfficialImage(image, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  for (const method of ["HEAD", "GET"]) {
    try {
      const response = await fetchImpl(image.url, {
        method,
        headers: method === "GET" ? { Range: "bytes=0-2047", "User-Agent": "KorovaHistoryImageCheck/1.0" } : { "User-Agent": "KorovaHistoryImageCheck/1.0" },
        signal: AbortSignal.timeout(options.imageTimeoutMs || 20_000),
      });
      if (!response.ok && method === "HEAD") continue;
      if (!response.ok) return false;
      const mime = String(response.headers.get("content-type") || "").toLowerCase();
      if (method === "HEAD" && !/^image\/(?:jpeg|jpg|png|webp)\b/.test(mime)) continue;
      if (method === "GET") {
        if (!/^image\/(?:jpeg|jpg|png|webp)\b/.test(mime)) return false;
        const body = await response.arrayBuffer();
        if (body.byteLength < 500) return false;
        const bytes = new Uint8Array(body, 0, Math.min(body.byteLength, 16));
        const jpeg = bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF;
        const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47;
        const webp = bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
        return jpeg || png || webp;
      }
    } catch { if (method === "GET") return false; }
  }
  return false;
}

export async function selectOfficialImages(topic, official, options = {}) {
  const verify = options.verifyImage || (image => verifyOfficialImage(image, options));
  const selected = [], seen = new Set();
  const candidates = official.fetched.flatMap(source => source.images.filter(image => {
    const value = `${image.url} ${image.alt || ""}`;
    const include = topic.imageInclude || TOPIC_IMAGE_INCLUDE[topic.name];
    const searchable = value.replace(/[-_]+/g, " ");
    const alt = String(image.alt || "").trim();
    const genericAlt = !alt || /^embed\b/i.test(alt) || /^[\w-]+\.(?:jpe?g|png|webp)$/i.test(alt);
    const dedicatedPage = Boolean(include && genericAlt && include.test(source.url.replace(/[-_]+/g, " ")));
    const explicitlyVetted = Boolean(source.imageInclude && source.imageInclude.test(value));
    const allowed = source.imageOnly ? source.imageOnly.test(value) : (explicitlyVetted || !include || include.test(searchable) || dedicatedPage);
    return allowed && (!source.imageExclude || !source.imageExclude.test(value));
  }).map(image => ({
    ...image,
    alt: image.alt || `${topic.name} — ${source.title}`,
    sourceUrl: source.url,
    sourceTitle: source.title,
    publisher: source.publisher,
  })));
  for (const image of candidates) {
    if (selected.length >= 3) break;
    const key = officialImageKey(image.url);
    if (!key || seen.has(key)) continue;
    let valid = false;
    try { valid = await verify(image, topic); } catch { valid = false; }
    if (!valid) continue;
    seen.add(key);
    selected.push(image);
  }
  if (selected.length !== 3) {
    const error = new Error(`NO_RELEVANT_OFFICIAL_IMAGES: الصور الرسمية المؤكدة ${selected.length}/3 لـ ${topic.name}.`);
    const counts = new Map();
    for (const image of candidates) counts.set(image.sourceUrl, (counts.get(image.sourceUrl) || 0) + 1);
    error.imageChecks = official.fetched.slice(0, 6).map(source => ({
      url: source.url, extracted: source.images.length, relevant: counts.get(source.url) || 0,
      verified: selected.filter(image => image.sourceUrl === source.url).length,
    }));
    throw error;
  }
  return selected;
}

export function cleanGeneratedDraft(raw) {
  let text = String(raw || "").replace(/^\s*```(?:markdown|text)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
  const firstHeading = text.search(/^#{2,3}\s/m);
  if (firstHeading > 0) text = text.slice(firstHeading);
  return text.split(/\r?\n/).filter(line => !META_LINE.test(line)).join("\n").trim();
}

function numberSet(value) {
  let text = String(value ?? "").replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
  for (let guard = 0; guard < 4; guard++) {
    const compact = text.replace(/(\d)[,\u066C\u202F\u00A0](?=\d{3}(?:\D|$))/g, "$1");
    if (compact === text) break;
    text = compact;
  }
  return new Set((text.match(/\d+(?:[.,]\d+)?/g) || []).map(n => n.replace(",", ".")));
}

function comparisonWords(value) {
  return norm(value).replace(/[^\p{L}\p{N}]+/gu, " ").split(/\s+/).filter(Boolean);
}

/** يحذف الجملة المخالفة فقط؛ لا يضيف وقائع ولا يوسع النص لبلوغ عدد. */
export function createTextSanitizer(sourceRaw) {
  const sourceWords = comparisonWords(sourceRaw), phrases = new Set();
  for (let i = 0; i <= sourceWords.length - 12; i++) phrases.add(sourceWords.slice(i, i + 12).join(" "));
  const allowedNumbers = numberSet(sourceRaw);
  const copied = sentence => {
    const words = comparisonWords(sentence);
    for (let i = 0; i <= words.length - 12; i++) if (phrases.has(words.slice(i, i + 12).join(" "))) return true;
    return false;
  };
  return text => String(text || "").split(/\r?\n/).map(line => {
    return line.split(/(?<=[.!؟])\s+/).filter(sentence => {
      const unknown = [...numberSet(sentence)].filter(n => !allowedNumbers.has(n));
      return unknown.length === 0 && !copied(sentence);
    }).join(" ");
  }).filter(line => line.trim()).join("\n").trim();
}

function dailyBlocks(text) {
  const blocks = [];
  let paragraph = [];
  const flush = () => {
    const value = paragraph.join(" ").replace(/\s+/g, " ").trim();
    if (value) blocks.push({ kind: "paragraph", text: value });
    paragraph = [];
  };
  for (const line of String(text || "").split(/\r?\n/)) {
    const heading = line.match(/^\s*(#{2,3})\s+(.+?)\s*$/);
    if (heading) {
      flush();
      blocks.push({ kind: "heading", text: heading[2].trim() });
    } else if (!line.trim()) flush();
    else paragraph.push(line.trim());
  }
  flush();
  return blocks;
}

function similarParagraph(a, b) {
  const left = new Set(comparisonWords(a).filter(word => word.length > 2));
  const right = new Set(comparisonWords(b).filter(word => word.length > 2));
  if (left.size < 7 || right.size < 7) return false;
  const intersection = [...left].filter(word => right.has(word)).length;
  const union = new Set([...left, ...right]).size;
  return union > 0 && intersection / union >= 0.76;
}

export function validateDailyText(text, facts) {
  const base = validateGeneratedText(text, facts.packet, facts.raw, { enforceMinWords: false });
  if (!base.ok) return base;
  const blocks = dailyBlocks(text);
  const headings = blocks.filter(block => block.kind === "heading");
  const paragraphs = blocks.filter(block => block.kind === "paragraph");
  const seenHeadings = new Set();
  for (const heading of headings) {
    const key = norm(heading.text).replace(/[^\p{L}\p{N}]+/gu, " ");
    if (!key || seenHeadings.has(key)) return { ok: false, reason: "عنوان مكرر داخل المقال", words: base.words };
    seenHeadings.add(key);
  }
  const seenParagraphs = new Set();
  for (let i = 0; i < paragraphs.length; i++) {
    const key = norm(paragraphs[i].text).replace(/\s+/g, " ");
    if (seenParagraphs.has(key)) return { ok: false, reason: "فقرة مكررة داخل المقال", words: base.words };
    seenParagraphs.add(key);
    for (let j = 0; j < i; j++) {
      if (similarParagraph(paragraphs[i].text, paragraphs[j].text)) return { ok: false, reason: "فقرتان تعيدان الفكرة نفسها", words: base.words };
    }
  }
  return { ...base, headings: headings.length, paragraphs: paragraphs.length };
}

function dailyPrompt(topic, facts, feedback = "") {
  return {
    system: "أنت كاتب رياضي عربي مستقل. استعمل دفتر الوقائع الرسمي فقط ولا تختلق واقعة أو اسمًا أو رقمًا، ولا تنسخ عبارات المصدر.",
    user: `الموضوع: ${topic.name}\nالنوع: ${topic.type}\n\n` +
      "اكتب ملفًا تاريخيًا عربيًا أصليًا بالقدر الذي تسمح به الوقائع، بلا هدف عددي للكلمات وبلا حشو. " +
      "استعمل عنوانين ## أو ### على الأقل وخمس فقرات مفيدة، مع مدخل وتسلسل وقراءة تحليلية مرتبطة بالوقائع. " +
      "لا تكرر عنوانًا أو فقرة أو فكرة بصياغة أخرى، ولا تضف محورًا إذا لم تكفِ الوقائع له. " +
      "لا تضع روابط أو HTML أو شرحًا للتعليمات. اربط الأرقام بسياقها الزمني ولا تقدم القديم بصيغة حاليًا.\n\n" +
      `دفتر الوقائع من الصفحات الرسمية:\n${facts.packet}` +
      (feedback ? `\n\nرفضت المسودة السابقة لهذا السبب: ${feedback}. صحح السبب وأرجع المقال فقط.` : ""),
  };
}

export async function buildDailyArticle(topic, options = {}) {
  const env = options.env || process.env;
  const official = await fetchOfficialSources(topic, options);
  const images = await selectOfficialImages(topic, official, options);
  const sanitize = createTextSanitizer(official.facts.raw);
  const generate = options.aiGenerate || generateAiText;
  const writer = options.generateText || (prompt => generate({ ...prompt, env }));
  let feedback = "", lastReason = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    let raw;
    try {
      raw = await writer({ ...dailyPrompt(topic, official.facts, feedback), topic, attempt });
    } catch (error) {
      error.historyAi = true;
      throw error;
    }
    const text = sanitize(cleanGeneratedDraft(raw));
    const check = validateDailyText(text, official.facts);
    if (check.ok) {
      const title = historyTitle(topic);
      const usedSources = new Set(official.factSources.map(source => source.url));
      images.forEach(image => usedSources.add(image.sourceUrl));
      const sources = official.fetched.filter(source => usedSources.has(source.url)).map(source => ({ title: source.title, url: source.url, publisher: source.publisher }));
      return {
        topic, title,
        description: `ملف تاريخي أصلي عن ${topic.name} اعتمادًا على وقائع وصور من مصادر رسمية.`.slice(0, 150),
        labels: ["مقالات", "KOROVA أصلي", "كرة القدم", topic.name],
        words: check.words,
        images: images.map(image => image.url),
        sources,
        sourceErrors: official.sourceErrors,
        html: buildArticleHtml({ topic, title, content: text, images, sources }),
      };
    }
    lastReason = check.reason;
    feedback = check.reason;
  }
  throw new Error(`رفض الكاتب بعد 3 محاولات: ${lastReason}`);
}

export function isHistoryPost(post) {
  const content = String(post?.content || "");
  if (/KOROVA_HISTORY_V\d+|KOROVA_HISTORY_TOPIC:/.test(content)) return true;
  if (/KOROVA_ORIGINAL_V1/.test(content) && /korova-club-report/.test(content)) return true;
  if (/KOROVA_CONTENT_TYPE:|KOROVA_CONTENT_KEY:|KOROVA_DIRECT_NEWS_V1|KOROVA_NEWS_ORIGINAL|KOROVA_BEYOND_MATCH_ID:/.test(content)) return false;
  const labels = new Set(post?.labels || []);
  if (DAILY_CATEGORIES.some(category => labels.has(category.label))) return true;
  return /^ملف تاريخي عن\s+/.test(String(post?.title || "").trim());
}

async function dailyBlogger(env, fetcher) {
  for (const name of ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN"]) {
    if (!env[name]) throw new Error(`متغير ناقص للنشر: ${name}`);
  }
  const blogId = String(env.HISTORY_BLOG_ID || "").trim();
  if (!blogId) throw new Error("HISTORY_BLOG_ID ناقص.");
  const token = await fetcher("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, refresh_token: env.GOOGLE_REFRESH_TOKEN, grant_type: "refresh_token" }).toString(),
  });
  if (!token.access_token) throw new Error("Google OAuth لم يرجع access token.");
  const auth = { Authorization: `Bearer ${token.access_token}` };
  const base = `https://www.googleapis.com/blogger/v3/blogs/${encodeURIComponent(blogId)}/posts`;
  return {
    async listPosts(withBodies = false) {
      const posts = [];
      const maxResults = withBodies ? 100 : 500, pageLimit = withBodies ? 3 : 10;
      for (const status of ["LIVE", "DRAFT"]) {
        let pageToken = "";
        for (let guard = 0; guard < pageLimit; guard++) {
          const data = await fetcher(`${base}?status=${status}&maxResults=${maxResults}&fetchBodies=${withBodies ? "true" : "false"}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`, { headers: auth });
          (data.items || []).forEach(post => posts.push({ ...post, status }));
          pageToken = data.nextPageToken || "";
          if (!pageToken) break;
        }
      }
      return posts;
    },
    async publish(article, live, category) {
      const data = await fetcher(`${base}?isDraft=${live ? "false" : "true"}`, {
        method: "POST", retries: 0,
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "blogger#post", title: article.title, content: article.html, labels: [...new Set([...(article.labels || []), category])].slice(0, 8), searchDescription: article.description }),
      });
      if (!data.id && !data.url) throw new Error("Blogger لم يرجع معرف المقال أو رابطه.");
      return { ...data, url: data.url || `https://www.blogger.com/blog/post/edit/${encodeURIComponent(blogId)}/${encodeURIComponent(data.id)}` };
    },
    async update(postId, html) {
      const data = await fetcher(`${base}/${encodeURIComponent(postId)}`, {
        method: "PATCH", retries: 0,
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({ content: html }),
      });
      if (!data.id) throw new Error("Blogger لم يؤكد تحديث المقال التاريخي.");
      return data;
    },
  };
}

export async function repairExistingHistoryPosts(posts, blogger, options = {}) {
  const limit = Math.max(1, Math.min(100, Number(options.limit || 24)));
  const repairs = [];
  for (const post of posts || []) {
    if (repairs.length >= limit) break;
    if (!isHistoryPost(post) || !post?.id || !post?.content || !historyHtmlNeedsRepair(post.content)) continue;
    try {
      const repaired = repairHistoryHtml(post.content);
      if (!repaired.changed) continue;
      if (typeof blogger?.update !== "function") throw new Error("عميل Blogger لا يدعم تحديث المقالات.");
      await blogger.update(post.id, repaired.html);
      repairs.push({ id: post.id, title: post.title || repaired.topic, status: "repaired", words: repaired.words, images: 3 });
    } catch (error) {
      repairs.push({ id: post.id, title: post.title || "", status: "error", error: String(error?.message || error).slice(0, 300) });
    }
  }
  return repairs;
}

function dayKey(value) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(value));
  const get = type => parts.find(x => x.type === type)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function historyPostMeta(html) {
  const result = {};
  for (const match of String(html || "").matchAll(/<meta\b[^>]*>/gi)) {
    const tag = match[0];
    const property = tag.match(/\bitemprop\s*=\s*["']([^"']+)["']/i)?.[1];
    const content = tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i)?.[1];
    if (property && content !== undefined && (property === "name" || property === "identifier" || property === "keywords")) result[property] = content;
  }
  return result;
}

function throttled(fetcher, waitMs = 350) {
  let last = 0;
  return async (url, options) => {
    const wait = Math.max(0, last + waitMs - Date.now());
    if (wait) await sleep(wait);
    last = Date.now();
    return fetcher(url, options);
  };
}

function argumentValue(args, name) {
  const i = args.indexOf(name);
  if (i >= 0) return args[i + 1] || "";
  const found = args.find(x => x.startsWith(name + "="));
  return found ? found.slice(name.length + 1) : "";
}

export async function runDailyHistory(options = {}) {
  const env = options.env || process.env, publish = options.publish === true;
  const repairOnly = options.repairOnly === true;
  const fetcher = throttled(options.fetchJson || fetchJson, Number(env.HISTORY_HTTP_GAP_MS || 350));
  const requested = DAILY_CATEGORIES.slice(0, Math.max(1, Math.min(6, Number(options.count || 6))));
  const perCategory = Math.min(8, Math.max(1, Math.trunc(Number(env.HISTORY_DAILY_PER_CATEGORY)) || 4));
  const build = options.buildArticle || buildDailyArticle;
  const articles = [], errors = [];
  let blogger = null, categories = requested, alreadyPublished = 0, repairs = [];
  const now = options.now instanceof Date ? options.now : new Date();
  const afconStories = new Set();
  let algeriaAfconRecent = false;
  const usedTitles = new Set(), usedNames = new Set(), usedDiscoveryKeys = new Set(), usedDiscoveryTerms = new Set();
  const knownNames = new Set(ALL_TOPICS.flatMap(topic => [topic.name, ...(topic.aliases || [])]).map(entityKey));
  const knownSources = new Set(Object.values(OFFICIAL_TOPIC_SOURCES).flat().map(source => source.url));
  const knownTopics = ALL_TOPICS.map(topic => ({ ...topic, officialSources: OFFICIAL_TOPIC_SOURCES[topic.name] || [] }));
  const discoveryCache = {};
  const discoveryEnabled = options.discovery !== false && String(env.HISTORY_DISCOVERY || "1") !== "0";
  const discover = options.discoverTopics || discoverOfficialTopics;

  if (publish) {
    blogger = options.blogger || await dailyBlogger(env, fetcher);
    const allPosts = await blogger.listPosts();
    const posts = allPosts.filter(isHistoryPost);
    for (const post of allPosts) {
      const key = algeriaAfconKey(post.title);
      if (!key) continue;
      afconStories.add(key);
      const age = now - Date.parse(post.published || '');
      if ((!post.status || post.status === 'LIVE') && age >= 0 && age < AFCON_STORY_GAP_MS) algeriaAfconRecent = true;
    }
    const repairPosts = posts.some(post => post?.content)
      ? posts
      : (await blogger.listPosts(true)).filter(isHistoryPost);
    repairs = await repairExistingHistoryPosts(repairPosts, blogger, { limit: Number(env.HISTORY_REPAIR_LIMIT || 24) });
    if (repairOnly) {
      const repairErrors = repairs.filter(item => item.status === "error");
      return {
        ok: repairErrors.length === 0, repairOnly: true, preview: false,
        repaired: repairs.filter(item => item.status === "repaired").length,
        repairs, published: 0, count: 0, target: 0, dailyCompleted: 0,
        alreadyPublished: 0, articles: [], errors: repairErrors,
      };
    }
    posts.forEach(post => { if (post.title) usedTitles.add(entityKey(post.title)); });
    repairPosts.forEach(post => {
      const tag = editorialMarker(post);
      if (tag.startsWith("algeria-afcon:")) afconStories.add(tag);
      const meta = historyPostMeta(post.content);
      if (meta.name) usedNames.add(entityKey(meta.name));
      if (meta.identifier) usedDiscoveryKeys.add(meta.identifier.replace(/\/$/, ""));
      if (meta.keywords) String(meta.keywords).split(",").map(x => x.trim().toLowerCase()).filter(Boolean).forEach(x => usedDiscoveryTerms.add(x));
    });
    const categoryByTitle = new Map();
    for (const topic of ALL_TOPICS) {
      for (const category of DAILY_CATEGORIES) {
        if (category.match(topic) && !categoryByTitle.has(entityKey(historyTitle(topic)))) {
          categoryByTitle.set(entityKey(historyTitle(topic)), category.label);
        }
      }
    }
    const today = dayKey(now), completed = new Set();
    posts.filter(post => post.status === "LIVE" && post.published && dayKey(post.published) === today)
      .forEach(post => {
        (post.labels || []).forEach(label => completed.add(label));
        const mapped = categoryByTitle.get(entityKey(post.title || ""));
        if (mapped) completed.add(mapped);
      });
    categories = requested.filter(category => !completed.has(category.label));
    alreadyPublished = requested.length - categories.length;
  }

  for (const category of categories) {
    let succeeded = false, attempts = 0, duplicateCandidates = 0, discoveredCount = 0, quotaError = null;
    const registered = ALL_TOPICS.filter(topic => category.match(topic) && OFFICIAL_TOPIC_SOURCES[topic.name]).sort((a, b) => {
      if (category.id !== "clubs") return 0;
      return (CLUB_PRIORITY.indexOf(a.name) < 0 ? 999 : CLUB_PRIORITY.indexOf(a.name)) - (CLUB_PRIORITY.indexOf(b.name) < 0 ? 999 : CLUB_PRIORITY.indexOf(b.name));
    });
    const attemptCandidates = async (candidates, attemptLimit) => {
      for (const topic of candidates) {
        if (succeeded || quotaError || attempts >= attemptLimit) break;
        if (!topic || !category.match(topic)) continue;
        const title = historyTitle(topic);
        const afconKey = algeriaAfconKey(topic.name) || algeriaAfconKey(title);
        if (afconKey && (afconStories.has(afconKey) || algeriaAfconRecent)) { duplicateCandidates++; continue; }
        const titleKey = entityKey(title), nameKey = entityKey(topic.name);
        const discoveryKey = String(topic.discoveryKey || "").replace(/\/$/, "");
        const discoveryTerms = (topic.discoveryAnchors || []).map(term => String(term).toLowerCase()).filter(term => term && !/^\d{4}$/.test(term));
        if (usedTitles.has(titleKey) || usedNames.has(nameKey) || (discoveryKey && usedDiscoveryKeys.has(discoveryKey)) || discoveryTerms.some(term => usedDiscoveryTerms.has(term))) { duplicateCandidates++; continue; }
        attempts++;
        try {
          const article = await build(topic, { env, fetchJson: fetcher, fetchText: options.fetchText, verifyImage: options.verifyImage, generateText: options.generateText, aiGenerate: options.aiGenerate });
          const finalAfconKey = afconKey || algeriaAfconKey(article.title);
          if (finalAfconKey && (afconStories.has(finalAfconKey) || algeriaAfconRecent)) { duplicateCandidates++; continue; }
          if (finalAfconKey) {
            afconStories.add(finalAfconKey);
            algeriaAfconRecent = true;
            article.html = `<!-- KOROVA_EDITORIAL_TOPIC:${finalAfconKey}; -->\n${article.html}`;
          }
          const previewFile = `history-preview-${category.id}.html`;
          usedTitles.add(entityKey(article.title));
          usedNames.add(nameKey);
          if (discoveryKey) usedDiscoveryKeys.add(discoveryKey);
          (topic.discoveryAnchors || []).forEach(term => usedDiscoveryTerms.add(String(term).toLowerCase()));
          const summary = { category: category.label, topic: topic.name, title: article.title, words: article.words, images: article.images.length, sources: article.sources?.length || 0, discovered: topic.discovered === true };
          if (!publish) {
            await (options.writeFile || fsWriteFile)(previewFile, article.html, "utf8");
            articles.push({ ...summary, file: previewFile });
          } else {
            let post;
            try {
              post = await blogger.publish(article, String(env.HISTORY_PUBLISH_LIVE || "1") === "1", category.label);
            } catch (error) {
              const publishError = new Error(`Blogger publish failed: ${String(error?.message || error)}`);
              publishError.name = "BloggerPublishError";
              throw publishError;
            }
            articles.push({ ...summary, url: post.url });
          }
          succeeded = true;
        } catch (error) {
          if (error?.name === "BloggerPublishError") throw error;
          const message = String(error?.message || error).slice(0, 300);
          const issue = { category: category.label, topic: topic.name, error: message };
          if (Array.isArray(error?.fetched)) issue.sourceChecks = error.fetched.slice(0, 6).map(({ url, words, facts, images }) => ({ url, words, facts, images }));
          if (Array.isArray(error?.imageChecks)) issue.imageChecks = error.imageChecks.slice(0, 6);
          if (Array.isArray(error?.details)) issue.sourceErrors = error.details.slice(0, 6).map(({ url, error: detail }) => ({ url, error: detail }));
          errors.push(issue);
          /* فشل صفحة رسمية أو صورة أو مسودة يخص المرشح وحده؛ ننتقل للمرشح
             التالي ثم لباقي الأصناف. التوقف المؤقت فقط لحصة مزود الكتابة. */
          if (error?.historyAi && /429|quota|rate\s*limit/i.test(message)) quotaError = error;
        }
      }
    };

    const stopForQuota = () => {
      if (!quotaError) return null;
      return { ok: false, retry: true, published: articles.length, count: articles.length, target: requested.length, dailyCompleted: alreadyPublished + articles.length, alreadyPublished, articles, errors, repairs, repaired: repairs.filter(item => item.status === "repaired").length };
    };

    /* جرّب موضوعًا رسميًا جديدًا أولًا؛ القائمة المسجلة شبكة أمان وليست سقفًا.
       كل مرشح مكتشف يمر ببوابة الوقائع والصور نفسها قبل أي معاينة أو نشر. */
    if (discoveryEnabled) {
      let discovered = [];
      try {
        discovered = await discover({
          category, cache: discoveryCache, excludeKeys: usedDiscoveryKeys, excludeNames: usedNames, excludeTerms: usedDiscoveryTerms,
          knownNames, knownSources, knownTopics, limit: Math.max(12, perCategory * 4),
          fetchText: options.discoveryFetchText, timeoutMs: Number(env.HISTORY_DISCOVERY_TIMEOUT_MS || 45_000),
        });
      } catch (error) {
        errors.push({ category: category.label, error: `DISCOVERY: ${String(error?.message || error).slice(0, 260)}` });
      }
      discoveredCount = Array.isArray(discovered) ? discovered.length : 0;
      await attemptCandidates(Array.isArray(discovered) ? discovered : [], perCategory);
      const stopped = stopForQuota();
      if (stopped) return stopped;
    }
    if (!succeeded) await attemptCandidates(registered, attempts + perCategory);
    const stopped = stopForQuota();
    if (stopped) return stopped;
    if (!succeeded) errors.push({ category: category.label,
      code: attempts ? "NO_VERIFIED_TOPIC" : "NO_UNUSED_TOPIC",
      error: attempts ? "لم يجتز أي موضوع جديد مراحل التحقق والتحرير." : "لم نجد مرشحًا جديدًا غير مكرر لهذا الصنف.",
      attempted: attempts, discovered: discoveredCount, registered: registered.length, duplicateCandidates });
  }
  const repairFailed = repairs.some(item => item.status === "error");
  return { ok: articles.length === categories.length && !repairFailed,
    missingCategories: categories.filter(category => !articles.some(article => article.category === category.label)).map(category => category.label), preview: !publish, published: publish ? articles.length : 0, count: articles.length, target: requested.length, dailyCompleted: alreadyPublished + articles.length, alreadyPublished, articles, errors, repairs, repaired: repairs.filter(item => item.status === "repaired").length };
}

async function main() {
  const args = process.argv.slice(2), repairOnly = args.includes("--repair-only");
  const publish = args.includes("--publish") || repairOnly;
  try {
    const result = await runDailyHistory({ publish, repairOnly, count: Number(argumentValue(args, "--count") || 6) });
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
  } catch (error) {
    console.error("KOROVA DAILY HISTORY ERROR:", String(error?.stack || error?.message || error));
    process.exitCode = 1;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
