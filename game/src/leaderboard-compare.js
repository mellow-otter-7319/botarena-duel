// leaderboard-compare.js — round-robin league and version comparison, all via runDuel().
import { runDuel } from './duel-engine.js';

export function roundRobinLeaderboard(bots, seeds) {
  const table = new Map(bots.map((b) => [b.id, {
    id: b.id, name: b.name, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreSum: 0,
  }]));
  const duels = [];
  for (let i = 0; i < bots.length; i++) for (let j = i + 1; j < bots.length; j++) {
    for (const seed of seeds) {
      // Each duel already plays both seat orders (leg 2 swaps seats).
      const log = runDuel(seed, bots[i], bots[j]);
      duels.push(log);
      for (const bot of [bots[i], bots[j]]) {
        const row = table.get(bot.id);
        row.played++; row.scoreSum += log.totals[bot.id];
        if (log.winner === null) { row.draws++; row.points += 1; }
        else if (log.winner === bot.id) { row.wins++; row.points += 3; }
        else row.losses++;
      }
    }
  }
  const rows = [...table.values()]
    .map((r) => ({ ...r, avgScore: r.scoreSum / Math.max(1, r.played) }))
    .sort((a, b) => b.points - a.points || b.avgScore - a.avgScore || a.name.localeCompare(b.name));
  return { rows, duels, seeds };
}

export function compareBotVersions(versionX, versionY, opponents, seeds) {
  const runs = [];
  const changedOrders = [];
  let totalX = 0, totalY = 0, winsX = 0, winsY = 0;
  for (const opp of opponents) for (const seed of seeds) {
    const logX = runDuel(seed, versionX, opp);
    const logY = runDuel(seed, versionY, opp);
    totalX += logX.totals[versionX.id]; totalY += logY.totals[versionY.id];
    if (logX.winner === versionX.id) winsX++;
    if (logY.winner === versionY.id) winsY++;
    runs.push({ opponent: opp, seed, logX, logY,
      scoreX: logX.totals[versionX.id], scoreY: logY.totals[versionY.id],
      oppScoreX: logX.totals[opp.id], oppScoreY: logY.totals[opp.id] });
    for (let leg = 0; leg < 2; leg++) for (let i = 0; i < 30; i++) {
      const rx = logX.legs[leg].rows[i], ry = logY.legs[leg].rows[i];
      const outX = rx.winner === versionX.id ? `won +${rx.profit}` : rx.winner === opp.id ? 'lost' : 'nobody';
      const outY = ry.winner === versionY.id ? `won +${ry.profit}` : ry.winner === opp.id ? 'lost' : 'nobody';
      if (outX !== outY) changedOrders.push({
        opponent: opp.name, seed, leg: leg + 1, index: i, size: rx.size, ceiling: rx.ceiling,
        bidX: rx.bids[versionX.id].bid, bidY: ry.bids[versionY.id].bid,
        oppBidX: rx.bids[opp.id].bid, oppBidY: ry.bids[opp.id].bid, outX, outY,
      });
    }
  }
  return { versionX, versionY, opponents, seeds, runs, changedOrders,
    totalX, totalY, diff: totalY - totalX, winsX, winsY };
}
