import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, test } from '../support/app.ts';
import { makeBtx, SAMPLE_TOOLS } from '../support/btx.ts';

// File › Migrate from Revu: a Revu settings folder picked by hand (the desktop app finds none in
// its test APPDATA, so both projects pick it), listed by kind, and imported in one click.

const SHIFT = 0x10000;

function revuFolder(root: string) {
  const files: Record<string, string> = {
    // Cloud on O instead of C; Line stays on L.
    '21/KeyboardShortcuts.xml': `<?xml version="1.0" encoding="utf-8"?>\n<KeyboardShortcuts Version="1">\n  <Shortcut><Keys>79</Keys><Feature>Markup.Cloud</Feature></Shortcut>\n  <Shortcut><Keys>76</Keys><Feature>Markup.Line</Feature></Shortcut>\n  <Shortcut><Keys>${SHIFT | 86}</Keys><Feature>Pan</Feature></Shortcut>\n</KeyboardShortcuts>\n`,
    '21/Kestrel Sheets.xml': `<?xml version="1.0" encoding="utf-8"?>\n<root>\n  <bookmark dname="Cover Sheet" manual="1" />\n  <bookmark dname="Plans" manual="0">\n    <bookmark dname="Plan 1" manual="1" />\n  </bookmark>\n</root>\n`,
    '21/Categories/Kestrel.xml': `<?xml version="1.0" encoding="utf-8"?>\n<?categories version="1"?>\n<Kestrel_x0020_Roads>\n  <Category>\n    <Discipline>Roads</Discipline>\n    <Abbrev>R</Abbrev>\n  </Category>\n</Kestrel_x0020_Roads>\n`,
    // Never offered.
    '21/DigitalIDs.xml': '<?xml version="1.0"?><DigitalIDs><ID thumbprint="00"/></DigitalIDs>',
    '21/Templates/rfi.pdf': '%PDF-1.7',
  };
  for (const [name, text] of Object.entries(files)) {
    const file = join(root, 'Revu', name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
  return join(root, 'Revu');
}

test('Migrate from Revu imports a picked settings folder in one click', async ({ app }, info) => {
  const folder = revuFolder(info.outputPath('revu'));
  await app.cmd('file.migrateRevu');
  const dialog = app.page.locator('.revu-migration');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: /Choose Folder/ })).toBeVisible();

  const input = dialog.locator('input[type=file]');
  await input.evaluate((el) => el.setAttribute('webkitdirectory', ''));
  await input.setInputFiles(folder);

  await expect(dialog.getByText('Keyboard shortcuts', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Bookmark templates', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Sets categories', { exact: true })).toBeVisible();
  await expect(dialog).not.toContainText('DigitalIDs');
  await dialog.getByRole('button', { name: 'Import 3 Items' }).click();

  await expect(dialog.locator('.revu-results')).toBeVisible();
  await expect(dialog).toContainText('Imported the bookmark template Kestrel Sheets');
  await expect(dialog).toContainText('Imported the Sets category template Kestrel Roads');
  await expect(dialog).toContainText('Imported Revu shortcuts: 2 commands changed');
  await expect(dialog.locator('.failed')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Done' }).click();

  const shortcuts = await app.page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('nb.profiles') ?? '{}') as { profiles: { id: string; state: { shortcuts: Record<string, string[]> } }[]; activeId: string };
    return saved.profiles.find((p) => p.id === saved.activeId)!.state.shortcuts;
  });
  expect(shortcuts['tool.cloud']).toEqual(['O']);
  expect(shortcuts['edit.offset']).toEqual([]);
});

// File › Import Revu Tool Sets: every .btx in Revu's version folders, by its own title, newest
// version first; imported in one step, each once, keeping titles and tool order; skipped next time.

test('Import Revu Tool Sets lists sets newest version first and imports each once, in Revu order', async ({ app }, info) => {
  const root = join(info.outputPath('revu-tools'), 'Revu');
  const write = (rel: string, xml: string) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), xml);
  };
  // The file name is not the set's name: its <Title> is.
  write('21/TAGS.btx', makeBtx('Site Tags', [
    { name: 'Tag B', type: 'Bluebeam.PDF.Annotations.AnnotationSquare', raw: '<</Subtype/Square/C[0 0 1]/Subj(Tag B)>>', index: 1 },
    { name: 'Tag C', type: 'Bluebeam.PDF.Annotations.AnnotationSquare', raw: '<</Subtype/Square/C[0 1 0]/Subj(Tag C)>>', index: 2 },
    { name: 'Tag A', type: 'Bluebeam.PDF.Annotations.AnnotationSquare', raw: '<</Subtype/Square/C[1 0 0]/Subj(Tag A)>>', index: 0 },
  ]));
  write('21/QRGOYETREOFCJYJO.btx', makeBtx('Cladding Takeoff', SAMPLE_TOOLS));
  // An older copy of the same set, and a set only the older version has.
  write('20/TAGS.btx', makeBtx('Site Tags', SAMPLE_TOOLS.slice(0, 1)));
  write('20/Legacy.btx', makeBtx('Legacy Symbols', SAMPLE_TOOLS.slice(1, 2)));

  await app.cmd('file.importRevuToolSets');
  const dialog = app.page.getByRole('dialog', { name: 'Import Revu Tool Sets' });
  const input = dialog.locator('input[type=file]');
  await input.evaluate((el) => el.setAttribute('webkitdirectory', ''));
  await input.setInputFiles(root);

  const rows = dialog.locator('.revu-toolset-list li');
  await expect(rows).toHaveCount(4);
  expect(await rows.evaluateAll((els) => els.map((el) => `${el.querySelector('.name')!.textContent} | ${el.querySelector('.version')!.textContent} | ${el.getAttribute('data-status')}`))).toEqual([
    'Cladding Takeoff | Revu 21 | new',
    'Site Tags | Revu 21 | new',
    'Legacy Symbols | Revu 20 | new',
    'Site Tags | Revu 20 | older',
  ]);
  await dialog.getByRole('button', { name: 'Import 3 Tool Sets' }).click();
  await expect(dialog).toContainText('Imported 3 tool sets');
  await expect(dialog.locator('.failed')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Done' }).click();

  const sets = await app.page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('nb.profiles') ?? '{}') as { profiles: { id: string; state: { toolChests: { name: string; items: { label: string }[] }[] } }[]; activeId: string };
    return saved.profiles.find((p) => p.id === saved.activeId)!.state.toolChests.map((t) => ({ name: t.name, tools: t.items.map((i) => i.label) }));
  });
  const imported = sets.filter((s) => ['Cladding Takeoff', 'Site Tags', 'Legacy Symbols'].includes(s.name));
  expect(imported.map((s) => s.name)).toEqual(['Cladding Takeoff', 'Site Tags', 'Legacy Symbols']);
  // Revu 21's Site Tags, in the order of its tools' <Index>, not the file's.
  expect(imported[1]!.tools).toEqual(['Tag A', 'Tag B', 'Tag C']);
  expect(imported[0]!.tools).toEqual(SAMPLE_TOOLS.map((t) => t.name));

  // Looking again finds nothing new to import.
  await app.cmd('file.importRevuToolSets');
  await input.evaluate((el) => el.setAttribute('webkitdirectory', ''));
  await input.setInputFiles(root);
  await expect(dialog).toContainText('Every tool set found is already in the Tool Library.');
  await expect(dialog.locator('.revu-toolset-list li[data-status="new"]')).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Import', exact: true })).toBeDisabled();
});
