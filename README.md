# BotArena — a replayable duel arena for autonomous bots

![make.fun](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)
![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/mellow-otter-7319/botarena-duel/rank.svg)
![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/mellow-otter-7319/botarena-duel/reward.svg)

Built for the [make.fun BotArena bounty](https://make.fun/c/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b).

Two autonomous bot strategies duel over sealed-bid delivery orders. Watch a duel
order by order, replay a loss move by move, and compare two versions of your own
bot on identical tasks.

## Open the app

Static files, no build step, no network requests. Serve `game/` with any static
server (ES modules do not load from `file://` in Chrome):

```sh
node serve.ts        # then open http://localhost:8080
# or: python3 -m http.server --directory game
```

## The duel rules (exactly as briefed)

- A duel is **30 delivery orders**, each needing **1–5 capacity units** with a
  **price ceiling of 8–28 points**. Each bot starts with **24 capacity units**.
- On every order both bots see the order size, the ceiling and their own
  remaining capacity, and submit one hidden integer bid, or pass.
- A bid is valid only if it is **above the bot's cost (3 points per unit)**,
  **not above the ceiling**, and the bot has **enough capacity** left.
- The **lowest valid bid wins**; on equal bids **Seat A has fixed priority**
  (shown on screen). An order with no valid bid goes to nobody.
- The winner spends the capacity and earns **its bid minus its cost**.
- The same order sequence is played **twice with seats swapped** (each bot
  restarts at 24 capacity), so each bot gets Seat-A priority for one leg.
  Higher total score wins; equal totals are a draw.

## Screens

1. **Arena** — choose bot A, bot B and a seed; play / pause / step forward and
   back through all 60 orders with both bids, winner, capacity and score live.
2. **Replay** — reopen any finished duel from its seed, step through every
   order, read why each order was won or lost. Seed and duel-log hash are shown
   large; same seed + same bots ⇒ byte-identical log.
3. **Leaderboard** — round-robin of all built-in bots: every pair on the same
   12 seeds, both seat orders in every duel, wins/draws/losses, league points
   (3 per win, 1 per draw) and average score.
4. **Version comparison** — run version X and version Y against the same three
   opponents on the same seeds; see the total difference and every order whose
   result changed.
5. **Developer** — the bot interface, plus JSON export/import of a full duel
   log (import recomputes the hash and rejects altered logs).

Built-in deterministic bots: **Sprint** (bids low, wins volume), **Marge**
(bids for margin), **Taktik v1 / v2** (adapt to remaining capacity and orders
left), **Zufall-fix** (seeded pseudo-random), **Sniper** (passes unless the
margin is fat).

## Bot interface — add your own bot

A bot is a plain JavaScript object with a `bid(state)` function. It receives
only the visible state and returns an integer bid, or `null` to pass:

```js
export const myBot = {
  id: 'my-bot', name: 'MyBot',
  bid(state) {
    // state: { seed, leg, orderIndex, ordersLeft,
    //          order: { size, ceiling }, cost,
    //          capacityLeft, random }  // random: seeded draw in [0,1)
    if (state.capacityLeft < state.order.size) return null; // pass
    return state.cost + 2; // integer, > cost, <= ceiling
  },
};
```

Add it to `BOT_REGISTRY` in `game/src/bots.js` and it appears in every screen
(arena, replay, leaderboard, comparison). Keep it deterministic — use
`state.random`, never `Math.random()` — or replays will not match.

## Layout

- `game/index.html`, `game/src/` — the app: `duel-engine.js` (rules, seeded
  orders, log hash), `bots.js`, `leaderboard-compare.js`, `duel-log-io.js`
  (JSON export/import), `app.js` (screens), `style.css`.
- `main.ts` — Node 22 program that copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library.
- `test/engine.test.mjs` — engine tests: `node test/engine.test.mjs`.

MIT licensed. No real money, tokens, wallets, sign-in, tracking or network
requests anywhere in the app.
