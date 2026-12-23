// duel-engine.js — the real sealed-bid engine. Every screen is driven by runDuel().
export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = 'Seat A wins ties (fixed; seats swap in leg 2)';

export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  for (const ch of String(text)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function seededRandom(seedText) { // mulberry32, deterministic
  let a = hashSeed(seedText);
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function generateOrders(seed) {
  const rnd = seededRandom(`orders:${seed}`);
  return Array.from({ length: ORDERS_PER_DUEL }, (_, i) => ({
    index: i, size: 1 + Math.floor(rnd() * 5), ceiling: 8 + Math.floor(rnd() * 21),
  }));
}
export function validateBid(bid, order, capacityLeft) {
  const cost = order.size * COST_PER_UNIT;
  if (bid === null || bid === undefined) return { valid: false, reason: 'passed' };
  if (!Number.isInteger(bid)) return { valid: false, reason: 'bid is not a whole number' };
  if (capacityLeft < order.size) return { valid: false, reason: `only ${capacityLeft} capacity left, order needs ${order.size}` };
  if (bid <= cost) return { valid: false, reason: `bid ${bid} is not above cost ${cost}` };
  if (bid > order.ceiling) return { valid: false, reason: `bid ${bid} is above ceiling ${order.ceiling}` };
  return { valid: true, reason: 'valid bid' };
}
function botRandom(seed, botId, leg, index) {
  return seededRandom(`bot:${seed}:${botId}:${leg}:${index}`)();
}
function playLeg(seed, orders, seatA, seatB, leg) {
  const cap = { [seatA.id]: START_CAPACITY, [seatB.id]: START_CAPACITY };
  const score = { [seatA.id]: 0, [seatB.id]: 0 };
  const rows = orders.map((order) => {
    const bids = {};
    for (const bot of [seatA, seatB]) {
      // Bot interface: bid(visibleState) -> integer bid or null (pass).
      // A bot sees only the order, its own capacity, and its seeded random draw.
      const state = {
        seed, leg, orderIndex: order.index, ordersLeft: ORDERS_PER_DUEL - order.index,
        order: { size: order.size, ceiling: order.ceiling },
        cost: order.size * COST_PER_UNIT, capacityLeft: cap[bot.id],
        random: botRandom(seed, bot.id, leg, order.index),
      };
      let bid = null;
      try { bid = bot.bid(state); } catch { bid = null; }
      bids[bot.id] = { bid: bid ?? null, ...validateBid(bid, order, cap[bot.id]) };
    }
    const a = bids[seatA.id], b = bids[seatB.id];
    let winner = null, why;
    if (a.valid && b.valid) {
      if (a.bid < b.bid) { winner = seatA; why = `${seatA.name} bid lower (${a.bid} < ${b.bid})`; }
      else if (b.bid < a.bid) { winner = seatB; why = `${seatB.name} bid lower (${b.bid} < ${a.bid})`; }
      else { winner = seatA; why = `equal bids ${a.bid} — Seat A priority decides`; }
    } else if (a.valid) { winner = seatA; why = `only ${seatA.name} made a valid bid (${seatB.name} ${b.reason})`; }
    else if (b.valid) { winner = seatB; why = `only ${seatB.name} made a valid bid (${seatA.name} ${a.reason})`; }
    else why = `no valid bid — order goes to nobody (${seatA.name} ${a.reason}; ${seatB.name} ${b.reason})`;
    let profit = 0;
    if (winner) {
      profit = bids[winner.id].bid - order.size * COST_PER_UNIT;
      cap[winner.id] -= order.size; score[winner.id] += profit;
    }
    return {
      leg, index: order.index, size: order.size, ceiling: order.ceiling, cost: order.size * COST_PER_UNIT,
      seatA: seatA.id, seatB: seatB.id,
      bids: { [seatA.id]: a, [seatB.id]: b },
      winner: winner ? winner.id : null, profit, why,
      capacityAfter: { ...cap }, scoreAfter: { ...score },
    };
  });
  return { leg, seatA: seatA.id, seatB: seatB.id, rows, score, capacityLeft: cap };
}
export function runDuel(seed, botX, botY) {
  const orders = generateOrders(seed);
  const legs = [playLeg(seed, orders, botX, botY, 1), playLeg(seed, orders, botY, botX, 2)];
  const totals = {
    [botX.id]: legs[0].score[botX.id] + legs[1].score[botX.id],
    [botY.id]: legs[0].score[botY.id] + legs[1].score[botY.id],
  };
  const log = {
    format: 'botarena-duel-log/v1', seed: String(seed),
    bots: [{ id: botX.id, name: botX.name }, { id: botY.id, name: botY.name }],
    rules: { orders: ORDERS_PER_DUEL, startCapacity: START_CAPACITY, costPerUnit: COST_PER_UNIT, seatPriority: SEAT_PRIORITY },
    orders, legs, totals,
    winner: totals[botX.id] === totals[botY.id] ? null : (totals[botX.id] > totals[botY.id] ? botX.id : botY.id),
  };
  log.hash = hashDuelLog(log);
  return log;
}
export function hashDuelLog(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let h1 = 2166136261 >>> 0, h2 = 42424242 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h1 ^= text.charCodeAt(i); h1 = Math.imul(h1, 16777619);
    h2 ^= text.charCodeAt(i) + i; h2 = Math.imul(h2, 2654435761);
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).slice(0, 12);
}
export function explainOrder(row, nameOf) {
  const parts = Object.entries(row.bids).map(([id, b]) =>
    `${nameOf(id)} ${b.bid === null ? 'passed' : `bid ${b.bid}`}${b.valid ? '' : ` (invalid: ${b.reason})`}`);
  return `${parts.join(' · ')}. ${row.why}.` +
    (row.winner ? ` Profit ${row.profit} = bid − cost ${row.cost}; capacity −${row.size}.` : ' Nobody spends capacity or scores.');
}
