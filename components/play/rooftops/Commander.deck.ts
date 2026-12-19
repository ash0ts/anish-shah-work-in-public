// Fictional fixture from visual-2026/tabletop/build.py, based on
// commander-make/tests/test_workshop.py. Prices are integer cents.
export const limit = 1600;
export const cards = {
  wickkeeper: { cents: 425, mana: null },
  oilbank: { cents: 75, mana: null },
  scout: { cents: 100, mana: 1 },
  shed: { cents: 150, mana: 2 },
  keeper: { cents: 50, mana: 3 },
  tender: { cents: 125, mana: 2 },
  bell: { cents: 225, mana: 4 },
  lamp: { cents: 675, mana: 5 },
} as const;

export const packs = {
  support: ["tender", "bell"],
  watch: ["bell", "lamp"],
} as const;
export const quotes = { listed: cards.wickkeeper.cents, free: 0, missing: null };
const start = ["wickkeeper", "oilbank", "scout", "shed", "keeper"] as const;
type Card = keyof typeof cards;

export function buildDeck(support: boolean, watch: boolean) {
  const held = new Set<Card>(start);
  if (support) for (const key of packs.support) held.add(key);
  if (watch) for (const key of packs.watch) held.add(key);

  const curve = [0, 0, 0, 0, 0, 0];
  let subtotal = 0;
  for (const key of held) {
    if (key !== "wickkeeper") subtotal += cards[key].cents;
    const mana = cards[key].mana;
    if (mana !== null) curve[mana - 1]++;
  }
  function price(quote: keyof typeof quotes) {
    const commander = quotes[quote];
    const known = subtotal + (commander ?? 0);
    return { known, balance: commander === null ? null : limit - known };
  }
  return { held, curve, price };
}

// The two native checkboxes select a precomputed result, even without JS.
// Bit 0 is support, bit 1 is watch. Toggling a bit gives the true marginal cost.
export const builds = [0, 1, 2, 3].map(index => buildDeck(Boolean(index & 1), Boolean(index & 2)));
export function change(index: number, pack: keyof typeof packs) {
  const next = index ^ (pack === "support" ? 1 : 2);
  return builds[next].price("listed").known - builds[index].price("listed").known;
}
