// duel-log-io.js — JSON export / import of a full duel log, with hash verification.
import { hashDuelLog } from './duel-engine.js';

export function exportDuelLogJSON(log) {
  return JSON.stringify(log, null, 2);
}
export function downloadDuelLogJSON(log) {
  const blob = new Blob([exportDuelLogJSON(log)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `botarena-duel-seed-${log.seed}-${log.hash}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}
export function importDuelLogJSON(text) {
  const log = JSON.parse(text);
  if (log.format !== 'botarena-duel-log/v1') throw new Error('Not a botarena-duel-log/v1 file.');
  if (!Array.isArray(log.legs) || log.legs.length !== 2 || log.legs.some((l) => l.rows?.length !== 30))
    throw new Error('Log must hold 2 legs of 30 orders.');
  const recomputed = hashDuelLog(log);
  if (recomputed !== log.hash) throw new Error(`Hash mismatch: file ${log.hash}, recomputed ${recomputed}. Log was altered.`);
  return log;
}
