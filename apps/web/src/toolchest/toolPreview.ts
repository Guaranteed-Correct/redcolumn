import { isTextType, type MarkupStyle, type MarkupType, type Point } from '@nb/markup';
import type { ToolChestItem } from '../workspace/profiles';
import { toolComment } from './toolColumns';

/**
 * What a Tool Chest preview draws for a tool: a small copy of the markup it makes, in its own
 * colours, line style, fill, text and line endings, on sample geometry in a 40×40 box, with a badge
 * in the corner saying what kind of tool it is. Plain logic; ToolChest.tsx draws it on a canvas.
 */

export type ToolBadge = 'length' | 'area' | 'volume' | 'count' | 'angle' | 'text' | 'cloud' | 'line' | 'ink' | 'picture' | 'shape';

const BADGE: Partial<Record<MarkupType, ToolBadge>> = {
  length: 'length',
  polylength: 'length',
  perimeter: 'length',
  diameter: 'length',
  radius: 'length',
  arcLength: 'length',
  manual: 'length',
  dimension: 'length',
  area: 'area',
  volume: 'volume',
  count: 'count',
  angle: 'angle',
  cloud: 'cloud',
  polygonCloud: 'cloud',
  line: 'line',
  arrow: 'line',
  polyline: 'line',
  arc: 'line',
  ellipticalArc: 'line',
  connector: 'line',
  pen: 'ink',
  highlighter: 'ink',
  textHighlight: 'ink',
  underline: 'ink',
  strikeout: 'ink',
  squiggly: 'ink',
  replaceText: 'ink',
  note: 'text',
  flagLabel: 'text',
  image: 'picture',
  stamp: 'picture',
  signature: 'picture',
  attachment: 'picture',
};

/** The kind of tool, for the badge in the corner of its preview. */
export function toolBadge(item: Pick<ToolChestItem, 'type' | 'tool'>): ToolBadge {
  if (item.tool === 'cloudPlus') return 'cloud';
  if (isTextType(item.type)) return 'text';
  return BADGE[item.type] ?? 'shape';
}

/** Draws the tool's own markup text rather than a placeholder. */
const TEXT_TYPES = new Set<MarkupType>(['text', 'callout', 'typewriter', 'flagLabel']);

/**
 * The words a text tool's preview shows: the first line of the text its markups place, cut to
 * `max` characters, or `Aa` when it places none. Null for a tool that draws no text.
 */
export function toolPreviewText(item: Pick<ToolChestItem, 'type' | 'comment' | 'markups'>, max = item.type === 'callout' ? 4 : 6): string | null {
  if (!TEXT_TYPES.has(item.type)) return null;
  const words = toolComment(item as ToolChestItem).split(/\r?\n|\r/)[0]!.trim();
  if (!words) return 'Aa';
  const chars = [...words];
  return chars.length > max ? chars.slice(0, max - 1).join('') + '…' : words;
}

/**
 * The tool's style, fitted to a 40×40 preview: thick lines, big line endings and large text come
 * down so the preview still reads, and a faint fill is given enough body to see. Colours, line
 * style, fill and endings are the tool's own.
 */
export function previewStyle(item: Pick<ToolChestItem, 'type' | 'style'>, text: string | null): MarkupStyle {
  const s = item.style;
  const ink = item.type === 'highlighter';
  const measure = BADGE[item.type] === 'length' || item.type === 'area' || item.type === 'volume';
  return {
    ...s,
    width: Math.min(Math.max(s.width, ink ? 4 : 0.75), ink ? 10 : 3),
    // A line ending scales with the line's width: kept to a size that fits beside the line.
    capScale: Math.min(s.capScale ?? 1, measure ? 0.45 : 0.6),
    arcRadius: item.type === 'count' ? (s.countSymbol ? 13 : 4.5) : item.type === 'cloud' || item.type === 'polygonCloud' ? 3.5 : 3,
    fontSize: text ? ([...text].length <= 3 ? 12 : 8.5) : s.fontSize,
    ...(s.fill && s.fillOpacity !== undefined ? { fillOpacity: Math.max(s.fillOpacity, 0.35) } : {}),
    showLabel: false,
    leader: undefined,
    labelOffset: undefined,
    labelRotation: undefined,
  };
}

/** Sample geometry that shows a tool's look in a 40×40 box, clear of the badge at the bottom right. */
export function samplePoints(type: MarkupType, countSymbol = false): Point[] {
  switch (type) {
    case 'count':
      return countSymbol
        ? [[18, 18]]
        : [
            [10, 11],
            [27, 13],
            [14, 27],
          ];
    case 'line':
    case 'arrow':
    case 'connector':
      return [
        [5, 31],
        [33, 7],
      ];
    case 'length':
    case 'dimension':
    case 'diameter':
    case 'radius':
    case 'manual':
      return [
        [4, 18],
        [36, 18],
      ];
    case 'pen':
      return Array.from({ length: 15 }, (_, i) => [4 + i * 2.1, 18 + Math.sin(i / 2) * 9] as Point);
    case 'highlighter':
    case 'textHighlight':
      return [
        [4, 18],
        [36, 18],
      ];
    case 'polylength':
    case 'polyline':
      return [
        [4, 30],
        [14, 8],
        [24, 26],
        [35, 7],
      ];
    case 'area':
    case 'perimeter':
    case 'polygon':
    case 'volume':
    case 'polygonCloud':
      return [
        [5, 29],
        [10, 6],
        [34, 9],
        [29, 31],
      ];
    case 'arc':
    case 'arcLength':
    case 'ellipticalArc':
      return [
        [4, 30],
        [19, 8],
        [35, 30],
      ];
    case 'angle':
      return [
        [34, 30],
        [6, 30],
        [24, 6],
      ];
    case 'callout':
      // Tip, knee, then two corners of the text box.
      return [
        [4, 36],
        [11, 25],
        [12, 5],
        [37, 22],
      ];
    case 'text':
    case 'typewriter':
    case 'flagLabel':
      return [
        [3, 9],
        [37, 29],
      ];
    case 'note':
      return [
        [9, 7],
        [29, 27],
      ];
    default:
      // Rectangles, ellipses, clouds, pictures: a box.
      return [
        [5, 7],
        [34, 30],
      ];
  }
}
