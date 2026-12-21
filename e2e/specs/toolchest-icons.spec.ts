import { writeFileSync } from 'node:fs';
import { expect, test } from '../support/app.ts';
import { makeBtx, SAMPLE_TOOLS } from '../support/btx.ts';

// The Tool Chest's icon view: small previews of each tool's own look, packed in rows across the
// panel in the set's order, named on hover, under a header with the set's name and a gear.

test('an imported tool set shows as small previews in rows, in its own order, named on hover', async ({ app }, info) => {
  await app.page.setViewportSize({ width: 1440, height: 900 });
  await app.open('plan.pdf');
  const file = info.outputPath('Cladding.btx');
  writeFileSync(file, makeBtx('Cladding Takeoff', SAMPLE_TOOLS));
  await app.page.locator('nav.rail.left button[data-panel="toolchest"]').click();
  await app.page.locator('.toolchest-bar input[type=file]').setInputFiles(file);

  const set = app.page.locator('section.toolset').filter({ hasText: 'Cladding Takeoff' });
  await expect(set.locator('.toolset-name')).toHaveText('Cladding Takeoff');
  await expect(set.getByRole('button', { name: 'Tool set options' })).toBeVisible();
  const tools = set.locator('.toolset-items.icons .tool-item');
  await expect(tools).toHaveCount(SAMPLE_TOOLS.length);

  // In the file's order, each named for screen readers and on hover.
  expect(await tools.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')))).toEqual(SAMPLE_TOOLS.map((t) => t.name));
  await expect(tools.first()).toHaveAttribute('title', /^Wall Area/);
  // No caption under the icons.
  await expect(set.locator('.tool-caption')).toHaveCount(0);

  // Small icons, several to a row, packed from the panel's start.
  const boxes = await tools.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as { x: number; y: number; width: number; height: number }));
  for (const b of boxes) {
    expect(b.width).toBeLessThanOrEqual(36);
    expect(b.height).toBeLessThanOrEqual(36);
  }
  const firstRow = boxes.filter((b) => Math.abs(b.y - boxes[0]!.y) < 1);
  const panel = (await set.locator('.toolset-items').boundingBox())!;
  // As many as fit across the panel's width (34px each with a 2px gap, inside 3px padding).
  expect(firstRow.length).toBe(Math.min(SAMPLE_TOOLS.length, Math.floor((panel.width - 6 + 2) / 36)));
  expect(firstRow.length).toBeGreaterThan(3);
});
