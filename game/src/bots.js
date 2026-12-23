// bots.js — built-in deterministic bots and the bot interface.
// Bot interface: { id, name, tagline, bid(state) -> integer bid | null }
// state = { seed, leg, orderIndex, ordersLeft, order:{size,ceiling}, cost, capacityLeft, random }
// `random` is a seeded draw in [0,1) fixed by (seed, bot, leg, order), so replays match.
const clampBid = (state, bid) => {
  if (state.capacityLeft < state.order.size) return null;
  const b = Math.round(bid);
  return b > state.cost && b <= state.order.ceiling ? b : null;
};
export const createSprintBot = () => ({
  id: 'sprint', name: 'Sprint', tagline: 'Bids cost+1, wins volume',
  bid: (s) => clampBid(s, s.cost + 1),
});
export const createMargeBot = () => ({
  id: 'marge', name: 'Marge', tagline: 'Bids for 65% of the margin',
  bid: (s) => clampBid(s, s.cost + Math.max(1, Math.ceil((s.order.ceiling - s.cost) * 0.65))),
});
export const createTaktikBot = (version = 1) => ({
  id: `taktik-v${version}`, name: `Taktik v${version}`,
  tagline: version === 1 ? 'Adapts to capacity & orders left' : 'v2: scarcity-aware, endgame dump',
  bid: (s) => {
    if (s.capacityLeft < s.order.size) return null;
    const headroom = s.order.ceiling - s.cost;
    if (headroom <= 0) return null;
    const scarcity = s.capacityLeft / Math.max(1, s.ordersLeft); // units per order left
    let share;
    if (version === 1) share = scarcity < 0.8 ? 0.55 : scarcity < 1.4 ? 0.35 : 0.18;
    else share = s.ordersLeft <= 6 && s.capacityLeft >= 8 ? 0.08
      : scarcity < 0.6 ? 0.7 : scarcity < 1.0 ? 0.45 : scarcity < 1.6 ? 0.25 : 0.12;
    // Skip thin orders when capacity is precious (v2 is pickier).
    if (version === 2 && scarcity < 0.7 && headroom < 4) return null;
    return clampBid(s, s.cost + Math.max(1, Math.round(headroom * share)));
  },
});
export const createZufallFixBot = () => ({
  id: 'zufall-fix', name: 'Zufall-fix', tagline: 'Seeded pseudo-random bid',
  bid: (s) => {
    if (s.capacityLeft < s.order.size || s.order.ceiling <= s.cost) return null;
    return s.cost + 1 + Math.floor(s.random * (s.order.ceiling - s.cost));
  },
});
export const createSniperBot = () => ({
  id: 'sniper', name: 'Sniper', tagline: 'Passes unless margin ≥ 6',
  bid: (s) => (s.order.ceiling - s.cost >= 6 ? clampBid(s, s.cost + 3) : null),
});
export const BOT_REGISTRY = [
  createSprintBot(), createMargeBot(), createTaktikBot(1),
  createTaktikBot(2), createZufallFixBot(), createSniperBot(),
];
export const botById = (id) => BOT_REGISTRY.find((b) => b.id === id) ?? BOT_REGISTRY[0];
export const BOT_INTERFACE_EXAMPLE = `// A bot is a plain object with a bid function.
// It sees the order and its OWN capacity only.
export const myBot = {
  id: 'my-bot', name: 'MyBot',
  bid(state) {
    // state: { order:{size,ceiling}, cost,
    //   capacityLeft, ordersLeft, random }
    if (state.capacityLeft < state.order.size) return null; // pass
    return state.cost + 2; // integer, > cost, <= ceiling
  },
};
// Add it to BOT_REGISTRY in game/src/bots.js
// and it appears in every screen.`;
