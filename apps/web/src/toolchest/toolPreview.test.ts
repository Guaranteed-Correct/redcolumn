import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_STYLES, type MarkupType } from '@nb/markup';
import { previewStyle, samplePoints, toolBadge, toolPreviewText } from './toolPreview.ts';

const tool = (type: MarkupType, extra: object = {}) => ({ type, style: { ...DEFAULT_STYLES[type] }, ...extra });

test('each kind of tool gets the badge for what it does', () => {
  assert.equal(toolBadge(tool('length')), 'length');
  assert.equal(toolBadge(tool('polylength')), 'length');
  assert.equal(toolBadge(tool('perimeter')), 'length');
  assert.equal(toolBadge(tool('area')), 'area');
  assert.equal(toolBadge(tool('volume')), 'volume');
  assert.equal(toolBadge(tool('count')), 'count');
  assert.equal(toolBadge(tool('angle')), 'angle');
  assert.equal(toolBadge(tool('text')), 'text');
  assert.equal(toolBadge(tool('callout')), 'text');
  assert.equal(toolBadge(tool('cloud')), 'cloud');
  assert.equal(toolBadge(tool('rect', { tool: 'cloudPlus' })), 'cloud');
  assert.equal(toolBadge(tool('arrow')), 'line');
  assert.equal(toolBadge(tool('pen')), 'ink');
  assert.equal(toolBadge(tool('stamp')), 'picture');
  assert.equal(toolBadge(tool('image')), 'picture');
  assert.equal(toolBadge(tool('rect')), 'shape');
});

test('a text tool previews the words it places, cut to fit', () => {
  assert.equal(toolPreviewText(tool('text', { comment: 'MCM1' })), 'MCM1');
  // Six characters at most: five and an ellipsis.
  assert.equal(toolPreviewText(tool('text', { comment: 'SEE DETAIL' })), 'SEE D…');
  // A callout's box is smaller.
  assert.equal(toolPreviewText(tool('callout', { comment: 'SEE DETAIL' })), 'SEE…');
  // Only the first line.
  assert.equal(toolPreviewText(tool('typewriter', { comment: 'A1\nsecond line' })), 'A1');
  assert.equal(toolPreviewText(tool('text')), 'Aa');
  assert.equal(toolPreviewText(tool('rect', { comment: 'not drawn' })), null);
});

test('the preview keeps the tool colours, line style and endings, sized to fit', () => {
  const style = { ...DEFAULT_STYLES.arrow, stroke: '#1a8019', width: 8, dash: 'dashed' as const, endCap: 'openArrow' as const, capScale: 2 };
  const s = previewStyle({ type: 'arrow', style }, null);
  assert.equal(s.stroke, '#1a8019');
  assert.equal(s.dash, 'dashed');
  assert.equal(s.endCap, 'openArrow');
  assert.equal(s.width, 3);
  assert.equal(s.capScale, 0.6);
  assert.equal(s.showLabel, false);
  // A measurement's dimension arrows are kept smaller still.
  assert.equal(previewStyle(tool('length'), null).capScale, 0.45);
});

test('a faint fill is given enough body to see; an unset fill opacity is left alone', () => {
  const faint = previewStyle({ type: 'area', style: { ...DEFAULT_STYLES.area, fill: '#ffcccc', fillOpacity: 0.1 } }, null);
  assert.equal(faint.fill, '#ffcccc');
  assert.equal(faint.fillOpacity, 0.35);
  const solid = previewStyle({ type: 'rect', style: { ...DEFAULT_STYLES.rect, fill: '#eecc44', fillOpacity: undefined } }, null);
  assert.equal(solid.fillOpacity, undefined);
});

test('sample geometry stays inside the 40-point box', () => {
  for (const type of Object.keys(DEFAULT_STYLES) as MarkupType[]) {
    for (const [x, y] of samplePoints(type)) assert.ok(x >= 0 && x <= 40 && y >= 0 && y <= 40, `${type}: ${x},${y}`);
  }
});
