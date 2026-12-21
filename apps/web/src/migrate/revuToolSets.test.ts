import assert from 'node:assert/strict';
import test from 'node:test';
import { isToolSetPath, planRevuToolSets, REVU_TOOL_SETS_OFFERED_KEY, revuVersionRank, shouldOfferRevuToolSets, type FoundToolSet } from './revuToolSets.ts';

const found = (version: string, path: string, title: string): FoundToolSet<string> => ({ version, path, title, source: `${version}/${path}` });

test('Revu versions sort newest first: 21, 20, then the years before them, then other folders', () => {
  const versions = ['2018', 'Revu copy', '20', '2019', '21'];
  assert.deepEqual([...versions].sort((a, b) => revuVersionRank(b) - revuVersionRank(a)), ['21', '20', '2019', '2018', 'Revu copy']);
});

test('only .btx files directly in a version folder are tool sets', () => {
  assert.equal(isToolSetPath('TAGS.btx'), true);
  assert.equal(isToolSetPath('My Tools.BTX'), true);
  assert.equal(isToolSetPath('Stamps/TAGS.btx'), false);
  assert.equal(isToolSetPath('Line Styles.blx'), false);
});

test('sets are listed newest version first, by title within a version', () => {
  const plan = planRevuToolSets([found('20', 'b.btx', 'Concrete'), found('2019', 'a.btx', 'Archive'), found('21', 'z.btx', 'Takeoff'), found('21', 'TAGS.btx', 'Tags')], []);
  assert.deepEqual(
    plan.map((p) => `${p.version} ${p.title}`),
    ['21 Tags', '21 Takeoff', '20 Concrete', '2019 Archive'],
  );
  assert.ok(plan.every((p) => p.status === 'new'));
});

test('a set in several versions is imported once, from the newest; the rest are marked older', () => {
  const plan = planRevuToolSets([found('20', 'TAGS.btx', 'Tags'), found('21', 'TAGS.btx', 'Tags'), found('2019', 'tags-old.btx', 'TAGS ')], []);
  assert.deepEqual(
    plan.map((p) => [p.version, p.status]),
    [
      ['21', 'new'],
      ['20', 'older'],
      ['2019', 'older'],
    ],
  );
});

test('sets already in the profile are skipped, matched by title without case', () => {
  const plan = planRevuToolSets([found('21', 'TAGS.btx', 'Tags'), found('21', 'Cladding.btx', 'Cladding Takeoff'), found('20', 'TAGS.btx', 'Tags')], ['tags', 'My Tools']);
  assert.deepEqual(
    plan.map((p) => [p.title, p.version, p.status]),
    [
      ['Cladding Takeoff', '21', 'new'],
      ['Tags', '21', 'imported'],
      ['Tags', '20', 'imported'],
    ],
  );
});

test('the display name is the set title, not the file name', () => {
  const [only] = planRevuToolSets([found('21', 'QRGOYETREOFCJYJO.btx', 'Site Survey')], []);
  assert.equal(only!.title, 'Site Survey');
  assert.equal(only!.source, '21/QRGOYETREOFCJYJO.btx');
});

test('the first-run offer is made once, and only where Revu folders can be scanned', () => {
  const none = () => null;
  assert.equal(shouldOfferRevuToolSets(true, none), true);
  assert.equal(shouldOfferRevuToolSets(false, none), false);
  assert.equal(shouldOfferRevuToolSets(true, (k) => (k === REVU_TOOL_SETS_OFFERED_KEY ? '1' : null)), false);
});
