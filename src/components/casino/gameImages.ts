/**
 * Maps active 1WIN game slugs to their crisp portrait cover artwork in /public/games/.
 */
export const GAME_IMAGE_BY_SLUG: Record<string, string> = {
  "1wintz-mines": "/games/mines.jpg",
  "1wintz-crypto-mines": "/games/crypto-mines.jpg",
  "1wintz-mines-classic": "/games/mines-classic.jpg",
  "1wintz-jet-xpress": "/games/lucky-jet.jpg",
  "1wintz-crash": "/games/crash.jpg",
  "1wintz-rocket-boost": "/games/rocket-queen.jpg",
  "1wintz-speed-n-cash": "/games/speed-n-cash.jpg",
  "1wintz-rocket-x": "/games/rocket-x.jpg",
  "1wintz-plinko": "/games/plinko.jpg",
  "1wintz-tower": "/games/towers.jpg",
  "1wintz-dice": "/games/dice.jpg",
  "1wintz-coinflip": "/games/coinflip.jpg",
  "1wintz-limbo": "/games/limbo.jpg",
  "1wintz-penalty": "/games/penalty.jpg",
  "1wintz-lucky-road": "/games/lucky-road.jpg",
  "1wintz-crypto-merge": "/games/crypto-merge.jpg",
  "1wintz-instant-double": "/games/instant-double.jpg",
  "1wintz-cash-girls": "/games/cash-girls.jpg",
  "1wintz-poker": "/games/poker.jpg",
  "1wintz-blackjack": "/games/blackjack.jpg",
  "1wintz-hilo": "/games/hilo.jpg",
  "1wintz-keno": "/games/keno.png",
};

export function getGameImagePath(slug: string): string | null {
  return GAME_IMAGE_BY_SLUG[slug.toLowerCase()] ?? null;
}
