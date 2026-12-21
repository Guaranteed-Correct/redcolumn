import assert from 'node:assert/strict';
import test from 'node:test';
import { railLabelsKey, readRailLabels } from './railLabels.ts';

const from = (entries: Record<string, string>) => (key: string) => entries[key] ?? null;

test('a new install starts with an icons-only rail on both sides', () => {
  assert.equal(readRailLabels('left', from({})), false);
  assert.equal(readRailLabels('right', from({})), false);
});

test('an install from before the icons-only default keeps its named rail', () => {
  assert.equal(readRailLabels('left', from({ 'nb.profiles': '{}' })), true);
  assert.equal(readRailLabels('right', from({ 'nb.settings': '{}' })), true);
});

test('a saved choice wins over the default, either way', () => {
  assert.equal(readRailLabels('left', from({ [railLabelsKey('left')]: '0', 'nb.profiles': '{}' })), false);
  assert.equal(readRailLabels('left', from({ [railLabelsKey('left')]: '1' })), true);
});

test('the right rail follows the left until it has a choice of its own', () => {
  assert.equal(readRailLabels('right', from({ [railLabelsKey('left')]: '0', 'nb.profiles': '{}' })), false);
  assert.equal(readRailLabels('right', from({ [railLabelsKey('left')]: '0', [railLabelsKey('right')]: '1' })), true);
});
