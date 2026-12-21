import { msg } from '@nb/i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { desktop } from '../desktop/host';
import { splitPickedFolder } from '../migrate/revuFolder';
import { findRevuToolSets, importPlannedToolSets, scanRevuFolders, type FoundRevuToolSet, type VersionFiles } from '../migrate/revuToolSetSources';
import { planRevuToolSets, type ToolSetStatus } from '../migrate/revuToolSets';
import { useWorkspace } from '../workspace/profiles';

type Stage = { at: 'finding' } | { at: 'choose' } | { at: 'importing' } | { at: 'done'; note: string; failed: string[] };

const versionName = (v: string) => (/^\d+$/.test(v) ? msg('Revu {version}', { version: v }) : v);

/**
 * Revu's tool sets, offered in one step: on the desktop app's first launch when it finds Revu's
 * settings folders, and from File › Import Revu Tool Sets… afterwards (a browser asks for the
 * folder). Lists every .btx set by its own title, newest Revu version first, and imports the ones
 * the profile does not have yet, keeping each set's title and its tools' order.
 */
export function RevuToolSetsDialog({ onClose, onHelp, initial }: { onClose: () => void; onHelp: () => void; initial?: FoundRevuToolSet[] }) {
  const scanner = desktop()?.revuSettings;
  const ws = useWorkspace();
  const [found, setFound] = useState<FoundRevuToolSet[]>(initial ?? []);
  const [stage, setStage] = useState<Stage>(initial || !scanner ? { at: 'choose' } : { at: 'finding' });
  const [unread, setUnread] = useState<string[]>([]);
  const [searched, setSearched] = useState(!!initial);
  const pickRef = useRef<HTMLInputElement>(null);

  const load = async (versions: VersionFiles[]) => {
    const r = await findRevuToolSets(versions);
    setFound(r.found);
    setUnread(r.failed);
    setSearched(true);
  };

  useEffect(() => {
    if (initial || !scanner) return;
    let live = true;
    scanRevuFolders(scanner)
      .then((versions) => findRevuToolSets(versions))
      .then((r) => {
        if (!live) return;
        setFound(r.found);
        setUnread(r.failed);
        setSearched(true);
        setStage({ at: 'choose' });
      })
      .catch((err: unknown) => {
        if (!live) return;
        setUnread([err instanceof Error ? err.message : String(err)]);
        setStage({ at: 'choose' });
      });
    return () => {
      live = false;
    };
  }, [initial, scanner]);

  // Titles of the sets in the profile now, so a set imported before (or just now) is skipped.
  const titles = useMemo(() => ws.toolChests.map((t) => t.name), [ws.toolChests]);
  const plan = useMemo(() => planRevuToolSets(found, titles), [found, titles]);
  const fresh = plan.filter((p) => p.status === 'new');

  const picked = (files: FileList | null) => {
    if (!files?.length) return;
    const rows = [...files].map((file) => ({ relativePath: file.webkitRelativePath || file.name, size: file.size, file }));
    const versions = splitPickedFolder(rows).map((v) => ({ version: v.version, files: v.entries.map((e) => ({ path: e.path, read: async () => new Uint8Array(await e.file.arrayBuffer()) })) }));
    void load(versions);
  };

  const start = async () => {
    setStage({ at: 'importing' });
    const r = await importPlannedToolSets(plan);
    const note = msg('Imported {sets, plural, one {# tool set} other {# tool sets}} ({tools, plural, one {# tool} other {# tools}}) into the Tool Library.', { sets: r.sets, tools: r.tools });
    const skipped = r.skipped ? ' ' + msg('{count, plural, one {# tool is} other {# tools are}} not supported yet (symbols, sounds…).', { count: r.skipped }) : '';
    setStage({ at: 'done', note: note + skipped, failed: r.failed });
  };

  const statusText = (s: ToolSetStatus) => (s === 'new' ? msg('To import') : s === 'imported' ? msg('Already imported') : msg('Newer copy above'));
  const busy = stage.at === 'finding' || stage.at === 'importing';

  return (
    <div className="modal-backdrop" onMouseDown={busy ? undefined : onClose}>
      <div
        className="modal revu-migration revu-toolsets"
        role="dialog"
        aria-label={msg('Import Revu Tool Sets')}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape' && !busy) onClose();
        }}
      >
        <h3>{msg('Import Revu Tool Sets')}</h3>
        {stage.at === 'finding' && <p className="pref-hint">{msg('Looking for Revu\'s tool sets on this computer…')}</p>}

        {stage.at === 'choose' && (
          <>
            {!plan.length && (
              <p>
                {searched
                  ? msg('No Revu tool sets were found. If Revu\'s settings are somewhere else, choose the Revu folder (or one version\'s folder, such as 21).')
                  : msg('Choose Revu\'s settings folder: %APPDATA%\\Bluebeam Software\\Revu, or one version\'s folder inside it. Only the tool sets in it are read, and nothing leaves this computer.')}
              </p>
            )}
            {plan.length > 0 && (
              <>
                <p className="pref-hint">
                  {fresh.length
                    ? msg('Found {count, plural, one {# tool set} other {# tool sets}}. Import adds the new ones to the Tool Library with their Revu names and tool order. Sets already imported are skipped; a set in several Revu versions comes from the newest.', { count: plan.length })
                    : msg('Every tool set found is already in the Tool Library.')}
                </p>
                <ul className="revu-files revu-toolset-list" aria-label={msg('Revu tool sets')}>
                  {plan.map((p) => (
                    <li key={`${p.version}/${p.path}`} className={p.status} data-status={p.status}>
                      <span className="name" title={p.path}>
                        {p.title}
                      </span>
                      <span className="version">{versionName(p.version)}</span>
                      <span className="status">{statusText(p.status)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {unread.map((u, i) => (
              <p key={i} className="pref-hint note">
                {u}
              </p>
            ))}
          </>
        )}

        {stage.at === 'importing' && <p>{msg('Importing tool sets…')}</p>}

        {stage.at === 'done' && (
          <div className="revu-results">
            <p>{stage.note}</p>
            {stage.failed.map((f, i) => (
              <p key={i} className="failed">
                {f}
              </p>
            ))}
            <p className="pref-hint">{msg('Import Revu Tool Sets… on the File menu looks again at any time.')}</p>
          </div>
        )}

        <input
          ref={pickRef}
          type="file"
          hidden
          multiple
          onChange={(e) => {
            picked(e.target.files);
            e.target.value = '';
          }}
        />
        <div className="actions">
          <button className="btn" onClick={onHelp}>
            {msg('Help')}
          </button>
          {stage.at === 'choose' && (
            <button
              className="btn"
              onClick={() => {
                pickRef.current?.setAttribute('webkitdirectory', '');
                pickRef.current?.click();
              }}
            >
              {plan.length ? msg('Choose Another Folder…') : msg('Choose Folder…')}
            </button>
          )}
          <span className="spacer" />
          {stage.at === 'done' ? (
            <button className="btn primary" onClick={onClose}>
              {msg('Done')}
            </button>
          ) : (
            <>
              <button className="btn" disabled={busy} onClick={onClose}>
                {fresh.length ? msg('Not Now') : msg('Close')}
              </button>
              <button className="btn primary" disabled={stage.at !== 'choose' || !fresh.length} onClick={() => void start()}>
                {fresh.length ? msg('Import {count, plural, one {# Tool Set} other {# Tool Sets}}', { count: fresh.length }) : msg('Import')}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
