import fs from 'node:fs';

export const beyondFootballConfig = JSON.parse(
  fs.readFileSync(new URL('./seven-types-numbers.config.json', import.meta.url), 'utf8')
);

const DAY = 24 * 60 * 60 * 1000;
const PLACEHOLDER = /\+\+\[|\bTODO\b|\bTBD\b|\bPENDING\b|example\.com|source needed|مصدر مطلوب|نص مؤقت/i;

function dateOf(value) {
  if (!value || (typeof value !== 'string' && !(value instanceof Date))) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}
function ageInDays(value, now) {
  const date = dateOf(value);
  return date ? (now.getTime() - date.getTime()) / DAY : null;
}
function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}
function httpsUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}
function hostMatches(host, allowed) {
  return host === allowed || host.endsWith('.' + allowed);
}
function add(errors, code, message) {
  errors.push({ code, message });
}
function hasScore(value) {
  return value !== null && value !== '' && Number.isFinite(Number(value));
}
function validMinute(value) {
  return (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 200)
    || (typeof value === 'string' && /^\d{1,3}(?:\+\d{1,2})?$/.test(value));
}

/**
 * Validates the final article input before any Blogger publishing step.
 * It never fetches, repairs, invents, or publishes data.
 */
export function validateBeyondFootballArticle(article, options = {}) {
  const config = options.config || beyondFootballConfig;
  const now = options.now instanceof Date ? options.now : new Date();
  const errors = [];

  if (!article || typeof article !== 'object' || Array.isArray(article)) {
    return { ok: false, errors: [{ code: 'INVALID_INPUT', message: 'Article object is required.' }] };
  }
  if (!dateOf(now)) {
    return { ok: false, errors: [{ code: 'INVALID_NOW', message: 'A valid validation date is required.' }] };
  }

  const category = text(article.category);
  const categoryRule = config.categories[category];
  if (!categoryRule) add(errors, 'UNKNOWN_CATEGORY', `Unsupported category: ${category || '(empty)'}.`);

  if (text(article.title).length < 8) add(errors, 'TITLE_REQUIRED', 'A specific title is required.');
  if (text(article.question).length < 12) add(errors, 'QUESTION_REQUIRED', 'Every article needs one clear analytical question.');

  const body = text(article.bodyHtml);
  if (body.length < config.minBodyCharacters) {
    add(errors, 'BODY_TOO_SHORT', `Original article body must contain at least ${config.minBodyCharacters} characters.`);
  }
  if (PLACEHOLDER.test(body) || PLACEHOLDER.test(text(article.title))) {
    add(errors, 'PLACEHOLDER_CONTENT', 'Placeholder or unfinished markup is not publishable.');
  }

  const scope = article.scope && typeof article.scope === 'object' ? article.scope : {};
  const dataAsOf = dateOf(scope.dataAsOf);
  if (!dataAsOf) {
    add(errors, 'DATA_DATE_REQUIRED', 'scope.dataAsOf must be a valid date.');
  } else if (dataAsOf > now) {
    add(errors, 'DATA_DATE_FUTURE', 'scope.dataAsOf cannot be in the future.');
  }

  if (categoryRule?.historical) {
    if (scope.mode !== 'historical') add(errors, 'HISTORICAL_MODE_REQUIRED', 'Historical categories must declare scope.mode=historical.');
    if (!text(scope.period)) add(errors, 'HISTORICAL_PERIOD_REQUIRED', 'Historical articles must name the era or period.');
  } else if (categoryRule) {
    if (scope.mode !== 'current') add(errors, 'CURRENT_MODE_REQUIRED', 'Non-historical articles must declare scope.mode=current.');
    if (scope.season !== config.currentSeason) {
      add(errors, 'STALE_SEASON', `Current articles must use season ${config.currentSeason}; received ${scope.season || '(empty)'}.`);
    }
    const age = ageInDays(scope.dataAsOf, now);
    if (age !== null && age > categoryRule.maxDataAgeDays) {
      add(errors, 'STALE_DATA', `Data is too old for ${category}; maximum age is ${categoryRule.maxDataAgeDays} days.`);
    }
  }

  const sources = Array.isArray(article.sources) ? article.sources : [];
  if (!sources.length) add(errors, 'SOURCES_REQUIRED', 'At least one explicit source is required.');
  sources.forEach((source, index) => {
    const type = text(source?.type);
    const rule = config.sources[type];
    if (!rule) {
      add(errors, 'UNKNOWN_SOURCE_TYPE', `Source ${index}: unsupported type ${type || '(empty)'}.`);
      return;
    }
    if (!rule.approved) add(errors, 'SOURCE_NOT_APPROVED', `Source ${index}: ${type} is not approved for publishing.`);
    const url = httpsUrl(source?.url);
    if (!url) {
      add(errors, 'SOURCE_URL_INVALID', `Source ${index}: a valid HTTPS URL is required.`);
    } else {
      if (rule.hosts.length && !rule.hosts.some(allowed => hostMatches(url.hostname.toLowerCase(), allowed))) {
        add(errors, 'SOURCE_HOST_REJECTED', `Source ${index}: host ${url.hostname} is not allowed for ${type}.`);
      }
      if (type === 'statsbomb_open' && /(^|\.)github\.com$|raw\.githubusercontent\.com/.test(url.hostname)) {
        if (!/^\/(hudl|statsbomb)\/open-data(?:\/|$)/.test(url.pathname)) {
          add(errors, 'SOURCE_PATH_REJECTED', `Source ${index}: only the official StatsBomb open-data repository is allowed.`);
        }
      }
    }
    const retrievedAt = dateOf(source?.retrievedAt);
    if (!retrievedAt) {
      add(errors, 'RETRIEVAL_DATE_REQUIRED', `Source ${index}: retrievedAt is required.`);
    } else {
      if (retrievedAt > now) add(errors, 'RETRIEVAL_DATE_FUTURE', `Source ${index}: retrievedAt cannot be in the future.`);
      const retrievalAge = ageInDays(source.retrievedAt, now);
      if (retrievalAge !== null && retrievalAge > config.maxSourceRetrievalAgeDays) {
        add(errors, 'STALE_RETRIEVAL', `Source ${index}: data must be retrieved again before publishing.`);
      }
    }
    if (source?.publishedAt) {
      const publishedAt = dateOf(source.publishedAt);
      if (!publishedAt) add(errors, 'SOURCE_PUBLISHED_DATE_INVALID', `Source ${index}: publishedAt is invalid.`);
      else if (publishedAt > now) add(errors, 'SOURCE_PUBLISHED_DATE_FUTURE', `Source ${index}: publishedAt cannot be in the future.`);
    }
  });

  const claims = Array.isArray(article.claims) ? article.claims : [];
  if (!claims.length) add(errors, 'CLAIMS_REQUIRED', 'Article claims must be declared for review.');
  claims.forEach((claim, index) => {
    if (!text(claim?.text)) add(errors, 'CLAIM_TEXT_REQUIRED', `Claim ${index}: text is required.`);
    if (!['fact', 'analysis', 'prediction'].includes(claim?.kind)) {
      add(errors, 'CLAIM_KIND_INVALID', `Claim ${index}: kind must be fact, analysis, or prediction.`);
      return;
    }
    if (claim.kind === 'prediction') {
      if (!text(claim.scenario)) add(errors, 'PREDICTION_SCENARIO_REQUIRED', `Prediction ${index}: a scenario or condition is required.`);
      return;
    }
    const evidence = claim.evidence;
    const sourceIndex = evidence?.sourceIndex;
    if (!evidence || !Number.isInteger(sourceIndex) || !sources[sourceIndex] || !text(evidence.locator)) {
      add(errors, 'CLAIM_EVIDENCE_REQUIRED', `Claim ${index}: fact/analysis needs evidence with a valid sourceIndex and locator.`);
    }
  });

  const statistics = Array.isArray(article.statistics) ? article.statistics : [];
  const statisticProviders = new Set();
  statistics.forEach((stat, index) => {
    if (!text(stat?.name) || stat?.value === undefined || stat?.value === null || stat?.value === '') {
      add(errors, 'STAT_REQUIRED_FIELDS', `Statistic ${index}: name and value are required.`);
    }
    const provider = text(stat?.provider);
    const sourceIndex = stat?.sourceIndex;
    if (!provider || !Number.isInteger(sourceIndex) || !sources[sourceIndex]) {
      add(errors, 'STAT_SOURCE_REQUIRED', `Statistic ${index}: provider and valid sourceIndex are required.`);
      return;
    }
    statisticProviders.add(provider);
    if (sources[sourceIndex].type !== provider) {
      add(errors, 'STAT_PROVIDER_MISMATCH', `Statistic ${index}: provider does not match its source.`);
    }
    if (provider === 'opta_definitions') {
      add(errors, 'DEFINITIONS_NOT_DATA', `Statistic ${index}: a definitions page is not a match-data source.`);
    }
    if (categoryRule?.workerOnly && !(categoryRule.statsProviders || ['worker']).includes(provider)) {
      add(errors, 'WORKER_STATS_ONLY', `Statistic ${index}: match files must use Worker or approved match-page statistics only.`);
    }
  });
  if (statisticProviders.size > 1) {
    add(errors, 'MIXED_STAT_PROVIDERS', 'Do not mix multiple statistics providers in one article.');
  }

  if (category === 'match_file') {
    if (!['pre', 'post'].includes(article.phase)) add(errors, 'MATCH_PHASE_REQUIRED', 'Match file phase must be pre or post.');
    const match = article.match && typeof article.match === 'object' ? article.match : {};
    const matchId = text(String(match.matchId ?? ''));
    if (!matchId) add(errors, 'MATCH_ID_REQUIRED', 'match.matchId is required.');
    if (!text(match.home) || !text(match.away) || match.home === match.away) {
      add(errors, 'MATCH_TEAMS_REQUIRED', 'Distinct home and away teams are required.');
    }
    const statsProvider = match.statsProvider;
    if (match.provider !== 'worker' || !(categoryRule?.statsProviders || ['worker']).includes(statsProvider)) {
      add(errors, 'WORKER_MATCH_ONLY', 'match.provider must be worker and match.statsProvider an approved statistics provider.');
    }
    if (statistics.some(stat => stat?.provider !== statsProvider)) {
      add(errors, 'STATS_PROVIDER_MISMATCH', 'Every statistic must come from match.statsProvider.');
    }
    if (statsProvider === 'fotmob') {
      const statsUrl = `https://www.fotmob.com/match/${match.statsMatchId}`;
      if (!/^\d+$/.test(String(match.statsMatchId || '')) || match.statsUrl !== statsUrl ||
          !sources.some(source => source?.type === 'fotmob' && source.url === statsUrl)) {
        add(errors, 'FOTMOB_SOURCE_MISSING', 'FotMob statistics need the FotMob match page among the sources.');
      }
    }
    const matchUrl = httpsUrl(match.url);
    if (!matchUrl || !(config.sources.worker.hosts.includes(matchUrl.hostname)) || matchUrl.searchParams.get('type') !== 'details' || matchUrl.searchParams.get('matchId') !== matchId) {
      add(errors, 'MATCH_URL_MISMATCH', 'match.url must be the site Worker details URL for the same matchId.');
    }
    const workerSource = sources.some(source => {
      const url = httpsUrl(source?.url);
      return source?.type === 'worker' && url && url.hostname === matchUrl?.hostname && config.sources.worker.hosts.includes(url.hostname) && url.searchParams.get('type') === 'details' && url.searchParams.get('matchId') === matchId;
    });
    if (!workerSource) add(errors, 'WORKER_SOURCE_MISSING', 'sources must include the Worker details URL for the same matchId.');
    const fetchedAt = dateOf(match.fetchedAt);
    if (!fetchedAt) add(errors, 'MATCH_FETCH_DATE_REQUIRED', 'match.fetchedAt is required.');
    else {
      if (fetchedAt > now) add(errors, 'MATCH_FETCH_DATE_FUTURE', 'match.fetchedAt cannot be in the future.');
      const fetchAge = ageInDays(match.fetchedAt, now);
      if (fetchAge !== null && fetchAge > categoryRule.maxDataAgeDays) {
        add(errors, 'STALE_MATCH_FETCH', 'Worker match data must be refreshed before publishing.');
      }
    }
    if (article.phase === 'post' && (!hasScore(match.homeScore) || !hasScore(match.awayScore))) {
      add(errors, 'MATCH_SCORE_REQUIRED', 'Post-match files require Worker homeScore and awayScore.');
    }
    if (match.substitutions !== undefined && !Array.isArray(match.substitutions)) {
      add(errors, 'SUBSTITUTIONS_INVALID', 'match.substitutions must be an array when present.');
    }
    (Array.isArray(match.substitutions) ? match.substitutions : []).forEach((sub, index) => {
      if (!validMinute(sub?.minute) || !text(sub?.playerIn) || !text(sub?.playerOut) || !text(sub?.team)) {
        add(errors, 'SUBSTITUTION_FIELDS_REQUIRED', `Substitution ${index}: minute, playerIn, playerOut and team are required.`);
      } else if (![match.home, match.away].includes(sub.team)) {
        add(errors, 'SUBSTITUTION_TEAM_MISMATCH', `Substitution ${index}: team must match home or away.`);
      }
    });
  }

  return { ok: errors.length === 0, errors };
}
