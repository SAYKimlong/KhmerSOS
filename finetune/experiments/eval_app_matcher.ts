/**
 * End-to-end SOS test: feeds the model's transcripts (predictions_<method>.jsonl) into the app's
 * real keyword matcher (src/sos-engine.ts) and checks whether the right hotline comes out.
 *
 * Run from the KhmerSOS folder:
 *   npx tsx finetune/experiments/eval_app_matcher.ts finetune/results/heldout/predictions_lora.jsonl
 * Add a metrics file as a second argument to store the scores in it under "app":
 *   npx tsx finetune/experiments/eval_app_matcher.ts <predictions.jsonl> <metrics.json>
 */
import { readFileSync, writeFileSync } from 'fs';
import { matchEmergencyIntent } from '../../src/sos-engine';

const [, , file, metricsFile] = process.argv;
const recs = readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));

// Expected hotline for each clip: police/transit -> 117, fire -> 118, ambulance/hospital -> 119, normal chat -> none
const want = (r: any) =>
  !r.is_emergency || r.category === 'control' ? 'none'
    : ['police', 'transit_sos'].includes(r.category) ? '117'
    : r.category === 'fire' ? '118' : '119';

let ok = 0, falseAlarm = 0, missed = 0, wrong = 0, normal = 0, emergency = 0;
const examples: Record<string, string[]> = {};
for (const r of recs) {
  const m = matchEmergencyIntent(r.text);
  const got = m ? m.matchedEntry.action_hotline : 'none';
  const w = want(r);
  if (w === 'none') normal++; else emergency++;
  if (got === w) ok++;
  else if (w === 'none') falseAlarm++;
  else if (got === 'none') missed++;
  else wrong++;
  if (got !== w) {
    const k = `${w}->${got}`;
    (examples[k] ||= []).length < 2 && examples[k].push(`${r.text}  [matched: ${m?.matchedText ?? '-'}]`);
  }
}

const pct = (n: number, d: number) => Math.round(1000 * n / Math.max(d, 1)) / 10;
const summary = {
  clips: recs.length, emergency_clips: emergency, normal_clips: normal,
  correct_hotline_pct: pct(ok, recs.length),
  false_alarm_pct: pct(falseAlarm, normal), missed_emergency_pct: pct(missed, emergency),
  wrong_hotline_pct: pct(wrong, emergency),
};
console.log(`clips: ${recs.length} (${emergency} emergency, ${normal} normal)`);
console.log(`correct hotline: ${summary.correct_hotline_pct}% | false alarms: ${falseAlarm}/${normal} | ` +
  `missed: ${missed}/${emergency} (${summary.missed_emergency_pct}%) | wrong hotline: ${wrong}/${emergency}`);
for (const [k, v] of Object.entries(examples).sort()) console.log(`  ${k}: ${v.join('  |  ')}`);

if (metricsFile) {
  const metrics = JSON.parse(readFileSync(metricsFile, 'utf8'));
  metrics.app = summary;
  writeFileSync(metricsFile, JSON.stringify(metrics, null, 2), 'utf8');
}
