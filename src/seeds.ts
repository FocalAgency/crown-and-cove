// Ranked offline with the actual terrain engine and building checks.
// Keep custom seeds and the opening island independent of these suggestions.
const landscapes: Record<string, number[]> = {
  'Village sites': [
    291752, 84573, 803162, 884346, 147214, 278023, 353026, 445264, 566386, 687508, 698503, 737728, 817604,
    824439, 15751, 32986,
  ],
  'Dense woodland': [
    507905, 699929, 877452, 651017, 991026, 104542, 612446, 906395, 362000, 861584, 602164, 752229, 551885,
    930465, 94973, 633128,
  ],
  'Broad beaches': [
    218116, 463866, 333057, 399858, 840248, 776953, 50221, 458280, 194046, 165816, 358494, 16464, 470701,
    838227, 759777, 69477,
  ],
  'High peaks': [
    189945, 568407, 916677, 658624, 56402, 933199, 901522, 640735, 573221, 444551, 591110, 657257, 483776,
    696423, 86712, 790087,
  ],
}

export const curatedSeeds: readonly number[] = Object.values(landscapes).flat()
export function seedHighlight(seed: number): string {
  return Object.entries(landscapes).find(([, seeds]) => seeds.includes(seed))?.[0] ?? ''
}

// Draw without replacement across dialog opens and rerolls in the same session.
let remaining: number[] = []
let last = 0
export function suggestSeed(current: number): number {
  if (!remaining.some((s) => s !== current)) remaining = [...curatedSeeds]
  const options = remaining.filter((s) => s !== current && s !== last)
  last = options[Math.floor(Math.random() * options.length)]
  remaining.splice(remaining.indexOf(last), 1)
  return last
}
