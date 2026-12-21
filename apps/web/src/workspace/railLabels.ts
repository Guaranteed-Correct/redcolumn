/**
 * Whether a side's panel rail shows its panels' names (File Access, Thumbnails...) or only their
 * icons, as Bluebeam Revu's panel tabs do. The choice is kept between launches.
 */

export type RailSide = 'left' | 'right';

export const railLabelsKey = (side: RailSide) => (side === 'left' ? 'nb.railLabels' : 'nb.rightRailLabels');

/** Anything saved by an earlier launch: its rail stays as that user knew it until they change it. */
const EARLIER_INSTALL_KEYS = ['nb.profiles', 'nb.settings', 'nb.layout'];

/**
 * The rail's saved state: `'1'` named, `'0'` icons only. The right rail once shared the left's
 * setting, so it starts from that until set on its own. With nothing saved, a new install starts
 * with icons only (hover or focus names each panel); an install from before this default keeps
 * the names it always had.
 */
export function readRailLabels(side: RailSide, get: (key: string) => string | null): boolean {
  const saved = get(railLabelsKey(side)) ?? get(railLabelsKey('left'));
  if (saved !== null) return saved !== '0';
  return EARLIER_INSTALL_KEYS.some((k) => get(k) !== null);
}
