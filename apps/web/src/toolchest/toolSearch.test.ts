import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toolMatches } from './toolSearch.ts';

const item = { label: 'MCM1 fascia', subject: 'ACM Panel', markupLabel: 'Wall', comment: '6in REF A6/A105' };

test('an empty query matches every tool', () => {
  assert.equal(toolMatches(item, ''), true);
  assert.equal(toolMatches(item, '   '), true);
});

test('matches name, subject, label and comment in any case', () => {
  assert.equal(toolMatches(item, 'fascia'), true);
  assert.equal(toolMatches(item, 'acm'), true);
  assert.equal(toolMatches(item, 'WALL'), true);
  assert.equal(toolMatches(item, 'a105'), true);
});

test('every word must match somewhere', () => {
  assert.equal(toolMatches(item, 'mcm1 panel'), true);
  assert.equal(toolMatches(item, 'mcm1 soffit'), false);
});

test('a tool with only a name', () => {
  assert.equal(toolMatches({ label: 'Count' }, 'count'), true);
  assert.equal(toolMatches({ label: 'Count' }, 'area'), false);
});
