/**
 * Revu's tool sets on this computer, for the first-run offer and File › Import Revu Tool Sets…:
 * which .btx files are in which Revu version folder, what each set is called, and which of them
 * to import. Pure: the dialog does the reading (RevuToolSetsDialog.tsx).
 *
 * Revu keeps each tool set as a .btx in `%APPDATA%\Bluebeam Software\Revu\<version>\` (`21`, `20`,
 * `2019`...). The same set is often in several version folders, copied forward by each upgrade.
 */

/**
 * Newest first: two-digit versions (`21`, `20`: Revu 20 and later) above four-digit years (`2019`,
 * `2018`), which come before them; anything else (a folder picked by hand) last.
 */
export function revuVersionRank(version: string): number {
  if (/^\d{2}$/.test(version)) return 10000 + Number(version);
  if (/^\d+$/.test(version)) return Number(version);
  return -1;
}

/** A .btx found in a version folder, with the title read from it. */
export interface FoundToolSet<T = unknown> {
  version: string;
  /** Inside the version folder: `TAGS.btx`. */
  path: string;
  /** The set's own title (its <Title>), or the file's name when it has none. */
  title: string;
  /** Whatever the caller needs to read it again (an id, a File). */
  source: T;
}

export type ToolSetStatus =
  /** Not in the profile yet: imported. */
  | 'new'
  /** A set of this title is already in the profile: skipped. */
  | 'imported'
  /** A newer Revu version has a set of this title: that one is imported instead. */
  | 'older';

export interface PlannedToolSet<T = unknown> extends FoundToolSet<T> {
  status: ToolSetStatus;
}

/** Titles compare without case or surrounding space: `Tags` and `TAGS ` are one set. */
export const titleKey = (title: string) => title.trim().toLocaleLowerCase();

/** A .btx directly in a version folder (Revu keeps tool sets there, not in subfolders). */
export const isToolSetPath = (path: string) => /^[^/]+\.btx$/i.test(path);

/**
 * The sets found, newest Revu version first and by title within a version, each marked: `new`
 * to import, `imported` when the profile has a set of that title, `older` when a newer version
 * has one (so each set is imported once, from the newest Revu that has it).
 */
export function planRevuToolSets<T>(found: readonly FoundToolSet<T>[], existingTitles: readonly string[]): PlannedToolSet<T>[] {
  const have = new Set(existingTitles.map(titleKey));
  const seen = new Set<string>();
  return [...found]
    .sort((a, b) => revuVersionRank(b.version) - revuVersionRank(a.version) || a.title.localeCompare(b.title) || a.path.localeCompare(b.path))
    .map((set) => {
      const key = titleKey(set.title);
      const status: ToolSetStatus = have.has(key) ? 'imported' : seen.has(key) ? 'older' : 'new';
      seen.add(key);
      return { ...set, status };
    });
}

/** Set once the first-run offer has been made (or there was nothing to offer). */
export const REVU_TOOL_SETS_OFFERED_KEY = 'nb.revuToolSetsOffered';

/** Whether to look for Revu's tool sets at launch: on the desktop app, until offered once. */
export function shouldOfferRevuToolSets(canScan: boolean, get: (key: string) => string | null): boolean {
  return canScan && get(REVU_TOOL_SETS_OFFERED_KEY) === null;
}
