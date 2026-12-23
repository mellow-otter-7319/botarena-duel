import assert from 'node:assert';
import { runDuel, generateOrders, validateBid } from '../game/src/duel-engine.js';
import { BOT_REGISTRY, botById } from '../game/src/bots.js';
import { roundRobinLeaderboard, compareBotVersions } from '../game/src/leaderboard-compare.js';
import { exportDuelLogJSON, importDuelLogJSON } from '../game/src/duel-log-io.js';

// orders: 30, size 1-5, ceiling 8-28
const orders = generateOrders('4242');
assert.equal(orders.length, 30);
for (const o of orders) { assert.ok(o.size >= 1 && o.size <= 5); assert.ok(o.ceiling >= 8 && o.ceiling <= 28); }
assert.deepEqual(generateOrders('4242'), orders, 'same seed, same orders');

// bid validity: above cost (3/unit), at/below ceiling, enough capacity
assert.equal(validateBid(9, { size: 3, ceiling: 20 }, 24).valid, false, 'bid == cost invalid');
assert.equal(validateBid(10, { size: 3, ceiling: 20 }, 24).valid, true);
assert.equal(validateBid(21, { size: 3, ceiling: 20 }, 24).valid, false, 'above ceiling');
assert.equal(validateBid(10, { size: 3, ceiling: 20 }, 2).valid, false, 'not enough capacity');
assert.equal(validateBid(null, { size: 3, ceiling: 20 }, 24).valid, false, 'pass');

// determinism + hash + seat swap + capacity reset
const a = runDuel('4242', botById('taktik-v2'), botById('sprint'));
const b = runDuel('4242', botById('taktik-v2'), botById('sprint'));
assert.equal(JSON.stringify(a), JSON.stringify(b), 'identical log for same seed+bots');
assert.match(a.hash, /^[0-9a-f]{12}$/);
assert.equal(a.legs[0].seatA, 'taktik-v2'); assert.equal(a.legs[1].seatA, 'sprint', 'seats swapped');
assert.equal(a.legs[0].rows.length + a.legs[1].rows.length, 60);
for (const leg of a.legs) for (const r of leg.rows) {
  assert.ok(r.capacityAfter[r.seatA] >= 0 && r.capacityAfter[r.seatB] >= 0);
  if (r.winner) assert.equal(r.profit, r.bids[r.winner].bid - r.cost);
  const va = r.bids[r.seatA], vb = r.bids[r.seatB];
  if (va.valid && vb.valid && va.bid === vb.bid) assert.equal(r.winner, r.seatA, 'Seat A tie priority');
  if (!va.valid && !vb.valid) assert.equal(r.winner, null, 'no valid bid, nobody wins');
}
assert.equal(a.totals['taktik-v2'], a.legs[0].score['taktik-v2'] + a.legs[1].score['taktik-v2']);

// every built-in bot is deterministic across all pairings
for (const x of BOT_REGISTRY) for (const y of BOT_REGISTRY)
  assert.equal(runDuel('7', x, y).hash, runDuel('7', x, y).hash);
assert.ok(BOT_REGISTRY.length >= 4);

// leaderboard: 6 bots, 12 seeds => 180 duels, 60 played each, points = 3W + D
const { rows, duels } = roundRobinLeaderboard(BOT_REGISTRY, Array.from({ length: 12 }, (_, i) => String(101 + i)));
assert.equal(duels.length, 180);
for (const r of rows) { assert.equal(r.played, 60); assert.equal(r.points, 3 * r.wins + r.draws); assert.equal(r.wins + r.draws + r.losses, 60); }

// version comparison: identical opponents/seeds, changed orders listed
const c = compareBotVersions(botById('taktik-v1'), botById('taktik-v2'),
  ['sprint', 'marge', 'zufall-fix'].map(botById), ['201', '202', '203']);
assert.equal(c.runs.length, 9);
assert.equal(c.diff, c.totalY - c.totalX);
for (const o of c.changedOrders) assert.notEqual(o.outX, o.outY);

// JSON export/import round-trip + tamper rejection
const round = importDuelLogJSON(exportDuelLogJSON(a));
assert.equal(round.hash, a.hash);
assert.throws(() => importDuelLogJSON(exportDuelLogJSON(a).replace('"profit": 1', '"profit": 9')), /Hash mismatch/);

console.log('all BotArena engine tests passed');
console.log('sample duel seed 4242 totals', a.totals, 'hash', a.hash, 'winner', a.winner);
console.log('leaderboard', rows.map((r) => `${r.name}:${r.points}pts`).join(' '));
console.log('compare v1->v2 diff (3 seeds)', c.diff, 'changed orders', c.changedOrders.length);
