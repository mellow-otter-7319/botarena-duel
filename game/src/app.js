// app.js — BotArena screens: arena, replay, leaderboard, version comparison, developer.
import { runDuel, explainOrder, START_CAPACITY } from './duel-engine.js';
import { BOT_REGISTRY, botById, BOT_INTERFACE_EXAMPLE } from './bots.js';
import { roundRobinLeaderboard, compareBotVersions } from './leaderboard-compare.js';
import { exportDuelLogJSON, downloadDuelLogJSON, importDuelLogJSON } from './duel-log-io.js';

const q = new URLSearchParams(location.search);
const state = {
  screen: q.get('shot') || 'arena',
  botA: q.get('a') || 'taktik-v2', botB: q.get('b') || 'sprint',
  seed: q.get('seed') || '4242', step: Number(q.get('step') ?? 16), playing: false, timer: null,
  cmpX: 'taktik-v1', cmpY: 'taktik-v2', imported: null, devMsg: '',
};
const app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const botOptions = (sel) => BOT_REGISTRY.map((b) =>
  `<option value="${b.id}" ${b.id === sel ? 'selected' : ''}>${b.name} — ${b.tagline}</option>`).join('');
const currentLog = () => state.imported ?? runDuel(state.seed, botById(state.botA), botById(state.botB));
const nameOf = (log) => (id) => log.bots.find((b) => b.id === id)?.name ?? id;

function seedBanner(log) {
  return `<div class="seedbanner">
    <div><div class="lab">Seed</div><div class="big">${esc(log.seed)}</div></div>
    <div><div class="lab">Duel-log hash (same seed ⇒ same log)</div><div class="big hash">#${log.hash}</div></div>
    <div style="margin-left:auto;text-align:right"><div class="lab">Final total</div>
    <div class="big" style="font-size:34px">${log.bots.map((b) => `${esc(b.name)} ${log.totals[b.id]}`).join(' · ')}</div>
    <div>${log.winner ? `🏆 ${esc(nameOf(log)(log.winner))} wins` : '🤝 Draw'} · Seat A wins ties</div></div></div>`;
}
function duelStage(log, step) {
  const legIdx = Math.min(1, Math.floor(step / 30));
  const row = log.legs[legIdx].rows[step % 30];
  const name = nameOf(log);
  const card = (botId, cls, seat) => {
    const b = row.bids[botId], bot = BOT_REGISTRY.find((x) => x.id === botId);
    const cap = row.capacityAfter[botId], score = row.scoreAfter[botId];
    return `<section class="botcard ${cls} ${row.winner === botId ? 'winner' : ''}">
      <span class="seat">${seat}${legIdx === 1 ? ' (swapped)' : ''}</span>
      <h2>${esc(name(botId))} ${row.winner === botId ? '🏆' : ''}</h2><p class="tag">${esc(bot?.tagline ?? '')}</p>
      <div class="bid">${b.bid === null ? 'PASS' : b.bid}<small> ${b.bid === null ? '' : 'pts bid'}</small></div>
      ${b.valid ? `<div>profit if won: <b>${b.bid - row.cost}</b> (bid − cost ${row.cost})</div>` : `<div class="invalid">✗ ${esc(b.reason)}</div>`}
      <div class="meter"><i style="width:${cap / START_CAPACITY * 100}%"></i></div>
      <div class="stats"><span>Capacity <b>${cap}</b>/${START_CAPACITY}</span><span>Leg score <b>${score}</b></span></div>
    </section>`;
  };
  return `<div class="stage">${card(row.seatA, 'a', 'SEAT A · tie priority')}
    <section class="ordercard"><div class="num">Leg ${legIdx + 1} of 2 · Order ${row.index + 1} / 30</div>
      <div class="size">${row.size}</div><div class="boxes">${'📦'.repeat(row.size)}</div>
      <p>capacity units · ceiling <b>${row.ceiling} pts</b><br>cost <b>${row.cost} pts</b> (3 × ${row.size})</p>
      <div class="verdict">${row.winner ? `🏆 ${esc(name(row.winner))} wins · +${row.profit} pts` : '🚫 Nobody wins this order'}</div>
    </section>${card(row.seatB, 'b', 'SEAT B')}</div>
    <div class="why"><b>Why:</b> ${esc(explainOrder(row, name))}</div>`;
}
function transport(step, label) {
  return `<div class="transport">
    <button class="btn" data-act="back">⏮ Back</button>
    <button class="btn primary" data-act="play">${state.playing ? '⏸ Pause' : '▶ Play'}</button>
    <button class="btn" data-act="fwd">Step ⏭</button>
    <input type="range" id="stepRange" min="0" max="59" value="${step}">
    <b>${label} ${Math.floor(step / 30) + 1}·${step % 30 + 1} / 60 orders</b></div>`;
}
function controls() {
  return `<div class="controls">
    <label>Bot A<select id="botA">${botOptions(state.botA)}</select></label>
    <label>Bot B<select id="botB">${botOptions(state.botB)}</select></label>
    <label>Seed<input id="seed" value="${esc(state.seed)}" size="10"></label>
    <button class="btn primary" data-act="new">↻ New duel</button>
    <button class="btn" data-act="random">🎲 Random seed</button></div>`;
}
function renderArena() {
  const log = currentLog();
  app.innerHTML = `<h2 class="screen">🏟 Arena — live duel, order by order</h2>
    <p class="sub">Pick two bots and a seed. Both bids are revealed together; the lowest valid bid (above cost, at or below the ceiling, with capacity to spare) wins and earns bid − cost. Leg 2 replays the identical 30 orders with seats swapped.</p>
    ${controls()}${seedBanner(log)}${duelStage(log, state.step)}${transport(state.step, 'Order')}`;
  bindDuel(log);
}
function renderReplay() {
  const log = currentLog();
  const rows = log.legs.flatMap((l) => l.rows);
  app.innerHTML = `<h2 class="screen">⏪ Replay — reopen any duel from its seed</h2>
    <p class="sub">Same seed + same bots ⇒ byte-identical log, verified by the hash below. Step through all 60 orders (2 legs × 30) and read why each was won or lost.</p>
    ${controls()}${seedBanner(log)}${duelStage(log, state.step)}${transport(state.step, 'Replay')}
    <div class="scroll"><table><tr><th>Leg·#</th><th>Size</th><th>Ceiling</th><th>${esc(log.bots[0].name)} bid</th><th>${esc(log.bots[1].name)} bid</th><th>Winner</th><th>+pts</th><th>Why</th></tr>
    ${rows.map((r, i) => `<tr class="${i === state.step ? 'hl' : ''}" data-jump="${i}" style="cursor:pointer"><td>${r.leg}·${r.index + 1}</td><td>${r.size}</td><td>${r.ceiling}</td>
      <td>${r.bids[log.bots[0].id].bid ?? 'pass'}</td><td>${r.bids[log.bots[1].id].bid ?? 'pass'}</td>
      <td>${r.winner ? esc(nameOf(log)(r.winner)) : '— nobody'}</td><td>${r.profit || ''}</td><td>${esc(r.why)}</td></tr>`).join('')}
    </table></div>`;
  bindDuel(log);
  app.querySelectorAll('[data-jump]').forEach((el) => el.onclick = () => { state.step = Number(el.dataset.jump); render(); });
}
function renderLeague() {
  const seeds = Array.from({ length: 12 }, (_, i) => String(101 + i));
  const { rows, duels } = roundRobinLeaderboard(BOT_REGISTRY, seeds);
  const medals = ['🥇', '🥈', '🥉'];
  app.innerHTML = `<h2 class="screen">🏆 Leaderboard — round-robin of all built-in bots</h2>
    <p class="sub">Every pair duels on the same 12 seeds (${seeds[0]}–${seeds[11]}); each duel plays both seat orders (leg 2 swaps seats). ${duels.length} duels, fully deterministic — rerun it and the table never changes. League points: 3 per win, 1 per draw.</p>
    <table><tr><th>#</th><th>Bot</th><th>Style</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score / duel</th></tr>
    ${rows.map((r, i) => `<tr class="${i === 0 ? 'hl' : ''}"><td class="medal">${medals[i] ?? i + 1}</td><td><b>${esc(r.name)}</b></td>
      <td>${esc(botById(r.id).tagline)}</td><td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
      <td><b>${r.points}</b></td><td>${r.avgScore.toFixed(1)}</td></tr>`).join('')}</table>
    <div class="kpis"><div class="kpi"><b>${duels.length}</b><span>duels played</span></div>
    <div class="kpi"><b>${duels.length * 60}</b><span>orders judged</span></div>
    <div class="kpi"><b>${esc(rows[0].name)}</b><span>league leader</span></div></div>`;
}
function renderCompare() {
  const opponents = ['sprint', 'marge', 'zufall-fix'].map(botById)
    .filter((o) => o.id !== state.cmpX && o.id !== state.cmpY);
  const seeds = Array.from({ length: 8 }, (_, i) => String(201 + i));
  const c = compareBotVersions(botById(state.cmpX), botById(state.cmpY), opponents, seeds);
  app.innerHTML = `<h2 class="screen">⚖ Version comparison — same opponents, same seeds</h2>
    <p class="sub">Version X and version Y each face the same three opponents (${opponents.map((o) => o.name).join(', ')}) on identical seeds ${seeds[0]}–${seeds[7]}. Only the bot changed, so every changed order below is the version's doing.</p>
    <div class="controls"><label>Version X<select id="cmpX">${botOptions(state.cmpX)}</select></label>
    <label>Version Y<select id="cmpY">${botOptions(state.cmpY)}</select></label></div>
    <div class="kpis">
      <div class="kpi"><b>${c.totalX}</b><span>${esc(c.versionX.name)} total · ${c.winsX} duel wins</span></div>
      <div class="kpi"><b class="diff ${c.diff >= 0 ? 'pos' : 'neg'}">${c.diff >= 0 ? '+' : ''}${c.diff}</b><span>Y − X difference</span></div>
      <div class="kpi"><b>${c.totalY}</b><span>${esc(c.versionY.name)} total · ${c.winsY} duel wins</span></div>
      <div class="kpi"><b>${c.changedOrders.length}</b><span>orders changed</span></div></div>
    <div class="grid2"><div class="scroll"><table><tr><th>Opponent</th><th>Seed</th><th>X score</th><th>Y score</th><th>Δ</th></tr>
      ${c.runs.map((r) => `<tr><td>${esc(r.opponent.name)}</td><td>${r.seed}</td><td>${r.scoreX} (opp ${r.oppScoreX})</td><td>${r.scoreY} (opp ${r.oppScoreY})</td><td class="${r.scoreY - r.scoreX >= 0 ? 'pos' : 'neg'}"><b>${r.scoreY - r.scoreX >= 0 ? '+' : ''}${r.scoreY - r.scoreX}</b></td></tr>`).join('')}</table></div>
    <div class="scroll"><table><tr><th>Changed order</th><th>Size/ceil</th><th>X bid → result</th><th>Y bid → result</th></tr>
      ${c.changedOrders.slice(0, 40).map((o) => `<tr><td>${esc(o.opponent)} seed ${o.seed} leg ${o.leg} #${o.index + 1}</td><td>${o.size} / ${o.ceiling}</td>
        <td>${o.bidX ?? 'pass'} → ${o.outX}</td><td>${o.bidY ?? 'pass'} → ${o.outY}</td></tr>`).join('') || '<tr><td colspan="4">No order changed.</td></tr>'}
      </table></div></div>
    <p class="sub" style="margin-top:12px">🛠 Developer: a bot is <code>{ id, name, bid(state) }</code> — see the Developer tab for the interface, JSON log export/import, and how to add your own bot.</p>`;
  document.getElementById('cmpX').onchange = (e) => { state.cmpX = e.target.value; render(); };
  document.getElementById('cmpY').onchange = (e) => { state.cmpY = e.target.value; render(); };
}
function renderDev() {
  const log = currentLog();
  app.innerHTML = `<h2 class="screen">🛠 Developer — bot interface & duel-log JSON</h2>
    <p class="sub">A bot receives only the visible state (order size, ceiling, its own capacity, orders left, a seeded random draw) and returns one integer bid or <code>null</code> to pass. Invalid bids (≤ cost, &gt; ceiling, not enough capacity) simply cannot win.</p>
    <div class="grid2"><section class="panel"><h3>Bot interface — add a bot in bots.js</h3><pre>${esc(BOT_INTERFACE_EXAMPLE)}</pre></section>
    <section class="panel"><h3>Export / import a full duel log</h3>
      <p>Current duel: seed <b>${esc(log.seed)}</b> · hash <b>#${log.hash}</b> · ${log.bots.map((b) => esc(b.name)).join(' vs ')}</p>
      <div style="display:flex;gap:10px;margin-bottom:10px">
        <button class="btn primary" id="dl">⬇ Export JSON log</button>
        <button class="btn" id="show">Show JSON</button>
        <button class="btn" id="imp">⬆ Import pasted JSON</button></div>
      <textarea id="jsonBox" placeholder="Paste an exported duel log here, then Import. The hash is recomputed — altered logs are rejected."></textarea>
      <div class="msg ${state.devMsg.startsWith('✗') ? 'err' : 'ok'}">${esc(state.devMsg)}</div>
      <p class="sub">Imported logs open in Replay, hash-verified. Export includes seed, orders, every bid, winner, why, capacity and score after each order.</p>
    </section></div>`;
  document.getElementById('dl').onclick = () => downloadDuelLogJSON(log);
  document.getElementById('show').onclick = () => { document.getElementById('jsonBox').value = exportDuelLogJSON(log); };
  document.getElementById('imp').onclick = () => {
    try {
      state.imported = importDuelLogJSON(document.getElementById('jsonBox').value);
      state.devMsg = `✓ Imported seed ${state.imported.seed}, hash #${state.imported.hash} verified — opening Replay.`;
      state.screen = 'replay'; state.step = 0;
    } catch (e) { state.devMsg = `✗ ${e.message}`; }
    render();
  };
}
function bindDuel(log) {
  const set = (id, key) => { const el = document.getElementById(id); if (el) el.onchange = (e) => { state[key] = e.target.value; state.imported = null; state.step = 0; render(); }; };
  set('botA', 'botA'); set('botB', 'botB');
  app.querySelector('[data-act="new"]').onclick = () => { state.seed = document.getElementById('seed').value || '1'; state.imported = null; state.step = 0; render(); };
  app.querySelector('[data-act="random"]').onclick = () => { state.seed = String(Math.floor(Math.random() * 90000) + 1000); state.imported = null; state.step = 0; render(); };
  app.querySelector('[data-act="back"]').onclick = () => { state.step = Math.max(0, state.step - 1); render(); };
  app.querySelector('[data-act="fwd"]').onclick = () => { state.step = Math.min(59, state.step + 1); render(); };
  app.querySelector('[data-act="play"]').onclick = () => {
    state.playing = !state.playing;
    clearInterval(state.timer);
    if (state.playing) state.timer = setInterval(() => {
      if (state.step >= 59) { state.playing = false; clearInterval(state.timer); }
      else state.step++;
      render();
    }, 900);
    render();
  };
  document.getElementById('stepRange').oninput = (e) => { state.step = Number(e.target.value); render(); };
}
function render() {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.screen === state.screen));
  ({ arena: renderArena, replay: renderReplay, league: renderLeague, compare: renderCompare, dev: renderDev })[state.screen]();
}
document.querySelectorAll('#tabs button').forEach((b) => b.onclick = () => { state.screen = b.dataset.screen; state.playing = false; clearInterval(state.timer); render(); });
if (state.screen === 'replay' && !q.get('step')) state.step = 41;
render();
