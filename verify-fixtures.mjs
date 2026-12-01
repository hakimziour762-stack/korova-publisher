/** تحقق محلي: كل fixture يمر عبر محرك التقارير الفعلي ثم البوابة. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeTacticalMatch } from './korova-tactics-engine.mjs';
import { renderTacticalArticle } from './korova-tactics-render.mjs';
import { verifyMatchArticle } from './korova-match-guard.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixtures = fs.readdirSync(path.join(here, 'fixtures')).filter(f => f.endsWith('.json'));
let failures = 0;
for (const file of fixtures) {
  const match = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', file), 'utf8')).match ?? {};
  const rendered = renderTacticalArticle(match, { sourceLookup: { status: 'not_run', results: [] }, tacticalAnalysis: null });
  const report = verifyMatchArticle({ match, html: rendered.content });
  console.log('\n====', file, '|', match.home, match.home_score, '-', match.away_score, match.away);
  for (const check of report.checks) console.log(`  [${check.pass ? 'PASS' : check.severity.toUpperCase()}] ${check.id}: ${check.detail}`);
  console.log(`  => ok=${report.ok} (fail:${report.failed}, warn:${report.warnings})`);
  if (!report.ok) failures++;
}
process.exit(failures ? 1 : 0);
