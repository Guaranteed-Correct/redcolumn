import { msg } from '@nb/i18n';
import { readBtxTitle } from '@nb/markup';
import { importToolSets } from '../toolchest/toolSets';
import { isToolSetPath, type FoundToolSet, type PlannedToolSet } from './revuToolSets';

/** How to get a found tool set's bytes again. */
export interface ToolSetSource {
  read: () => Promise<Uint8Array>;
}

export type FoundRevuToolSet = FoundToolSet<ToolSetSource>;

/** A version folder's files: from the desktop app's scan, or a folder picked in the browser. */
export interface VersionFiles {
  version: string;
  files: { path: string; read: () => Promise<Uint8Array> }[];
}

const fileName = (path: string) => path.split('/').pop()!.replace(/\.btx$/i, '');

/**
 * The tool sets in Revu's version folders, each with its own title read from the file. A file
 * that cannot be read or is not a tool set is left out and named in `failed`.
 */
export async function findRevuToolSets(versions: readonly VersionFiles[]): Promise<{ found: FoundRevuToolSet[]; failed: string[] }> {
  const found: FoundRevuToolSet[] = [];
  const failed: string[] = [];
  for (const v of versions) {
    for (const f of v.files) {
      if (!isToolSetPath(f.path)) continue;
      try {
        const title = await readBtxTitle(new TextDecoder().decode(await f.read()), fileName(f.path));
        found.push({ version: v.version, path: f.path, title, source: { read: f.read } });
      } catch (err) {
        failed.push(`${f.path}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }
  return { found, failed };
}

/** The desktop app's scan of `%APPDATA%\Bluebeam Software\Revu`, as version folders. */
export async function scanRevuFolders(scanner: { scan(): Promise<{ version: string; files: { id: string; path: string }[] }[]>; read(id: string): Promise<Uint8Array> }): Promise<VersionFiles[]> {
  return (await scanner.scan()).map((v) => ({ version: v.version, files: v.files.map((f) => ({ path: f.path, read: () => scanner.read(f.id) })) }));
}

/**
 * Imports the sets marked `new`, in the order listed, with the Tool Library's own .btx import:
 * each keeps its title and its tools' order. Returns what was added and what failed.
 */
export async function importPlannedToolSets(plan: readonly PlannedToolSet<ToolSetSource>[]): Promise<{ sets: number; tools: number; skipped: number; failed: string[] }> {
  let sets = 0;
  let tools = 0;
  let skipped = 0;
  const failed: string[] = [];
  for (const p of plan) {
    if (p.status !== 'new') continue;
    try {
      const bytes = await p.source.read();
      // The title passed as the file's name is only the fallback for a set with no <Title>.
      const r = await importToolSets([new File([bytes.slice()], `${fileName(p.path)}.btx`)]);
      if (r.failed.length) failed.push(...r.failed.map((f) => msg('Revu {version} › {problem}', { version: p.version, problem: f })));
      else sets += 1;
      tools += r.added;
      skipped += r.skipped;
    } catch (err) {
      failed.push(msg('Revu {version} › {problem}', { version: p.version, problem: `${p.path}: ${err instanceof Error ? err.message : String(err)}` }));
    }
  }
  return { sets, tools, skipped, failed };
}
