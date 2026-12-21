import { msg, msgParts } from '@nb/i18n';
import { markupName } from '../i18n/names';
import { keyed } from '../i18n/keyed';
import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { boundsOf, drawMarkup, isTextType, onImageLoad, writeBhx, writeBlx, type Dropped, type Markup } from '@nb/markup';
import { toolLabel, type Tool } from '../markup/MarkupTools';
import { importRevuFiles, isRevuLibraryFile, REVU_LIBRARY_ACCEPT } from '../toolchest/revuLibraries';
import { revuToolSetFile, toolSetFile } from '../toolchest/toolSets';
import { toolComment, toolMarkupLabel } from '../toolchest/toolColumns';
import { previewStyle, samplePoints, toolBadge, toolPreviewText, type ToolBadge } from '../toolchest/toolPreview';
import { RECENT_TOOLS_ID, renameToolItem, updateWorkspace, useWorkspace, type ToolChestItem, type ToolSet } from '../workspace/profiles';
import { ContextMenu, type ContextMenuState, type MenuEntry } from './ContextMenu';
import { useSettings } from '../settings/settings';
import { InlineName } from './InlineName';
import { MARKUP_TOOLS, MEASURE_TOOLS } from './ToolBar';

/** Saves `blob` as a download named after `name` (characters a file name cannot hold become _). */
function download(blob: Blob, name: string, ext: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name.replace(/[\\/:*?"<>|]+/g, '_')}.${ext}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** `Exported Gas.blx.` and what it left out, for the panel's message line. */
const exported = (file: string, dropped: Dropped[]) =>
  msg('Exported {file}.', { file }) + (dropped.length ? ' ' + msg('Not exported: {items}.', { items: dropped.map((d) => `${d.item} (${d.reason})`).join('; ') }) : '');

/** Drag data type for a Tool Library tool dragged onto a page (the value is the tool's id). */
export const TOOL_DRAG_TYPE = 'application/x-nb-tool';

/** Draws saved markups scaled to fit a 40×40 box, as they will be placed. */
function drawTemplate(ctx: CanvasRenderingContext2D, template: readonly Markup[]) {
  const b = boundsOf(template.flatMap((m) => m.points));
  // Text boxes and single points have little extent of their own; give them some room.
  const w = Math.max(b.w, 1);
  const h = Math.max(b.h, 1);
  const k = Math.min(32 / w, 32 / h, 4);
  ctx.save();
  ctx.translate(20, 20);
  ctx.scale(k, k);
  ctx.translate(-(b.x + w / 2), -(b.y + h / 2));
  for (const m of template) {
    // Strokes keep a readable on-screen width however far the shape is scaled down.
    const width = Math.min(Math.max(m.style.width * k, m.type === 'highlighter' ? 3 : 1), m.type === 'highlighter' ? 10 : 3) / k;
    drawMarkup(ctx, { ...m, style: { ...m.style, width, showLabel: false } }, k);
  }
  ctx.restore();
}

/** The badge in a preview's corner: a 13×13 tile with a glyph for the kind of tool, in the 40×40 box. */
function drawBadge(ctx: CanvasRenderingContext2D, badge: ToolBadge) {
  ctx.save();
  ctx.translate(26.5, 26.5);
  const measure = badge === 'length' || badge === 'area' || badge === 'volume' || badge === 'count' || badge === 'angle';
  ctx.fillStyle = measure ? '#0f766e' : '#3f4652';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.roundRect(0, 0, 13, 13, 2.5);
  ctx.fill();
  ctx.beginPath();
  switch (badge) {
    case 'length':
      ctx.moveTo(2.5, 6.5);
      ctx.lineTo(10.5, 6.5);
      ctx.moveTo(2.5, 4);
      ctx.lineTo(2.5, 9);
      ctx.moveTo(10.5, 4);
      ctx.lineTo(10.5, 9);
      break;
    case 'area':
      ctx.rect(3, 3, 7, 7);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(3, 3, 7, 7);
      break;
    case 'volume':
      ctx.rect(2.5, 4.5, 6, 6);
      ctx.moveTo(2.5, 4.5);
      ctx.lineTo(4.5, 2.5);
      ctx.lineTo(10.5, 2.5);
      ctx.lineTo(10.5, 8.5);
      ctx.lineTo(8.5, 10.5);
      ctx.moveTo(8.5, 4.5);
      ctx.lineTo(10.5, 2.5);
      break;
    case 'count':
      ctx.fillStyle = '#fff';
      ctx.arc(6.5, 6.5, 2.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'angle':
      ctx.moveTo(10.5, 3);
      ctx.lineTo(2.5, 10.5);
      ctx.lineTo(10.5, 10.5);
      ctx.moveTo(6.5, 6.8);
      ctx.arc(2.5, 10.5, 5, -Math.PI / 4, 0);
      break;
    case 'text':
      ctx.moveTo(3, 3.5);
      ctx.lineTo(10, 3.5);
      ctx.moveTo(6.5, 3.5);
      ctx.lineTo(6.5, 10.5);
      break;
    case 'cloud':
      ctx.arc(4, 7.5, 2, Math.PI, 0);
      ctx.arc(6.5, 6, 2.2, Math.PI, 0);
      ctx.arc(9, 7.5, 2, Math.PI, 0);
      ctx.lineTo(2, 7.5);
      break;
    case 'line':
      ctx.moveTo(3, 10);
      ctx.lineTo(10, 3);
      break;
    case 'ink':
      ctx.moveTo(2.5, 8);
      ctx.bezierCurveTo(4.5, 3, 6, 11, 8, 6);
      ctx.lineTo(10.5, 4);
      break;
    case 'picture':
      ctx.rect(2.5, 3, 8, 7);
      ctx.moveTo(3, 9.5);
      ctx.lineTo(5.5, 6.5);
      ctx.lineTo(7, 8);
      ctx.lineTo(8.5, 6.5);
      ctx.lineTo(10.5, 9.5);
      break;
    default:
      ctx.rect(3, 3.5, 7, 6);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * A tool's look drawn small from its stored markup properties: its colour, line style, fill, text,
 * cloud, line endings and callout, or its saved markup (a stamp or picture keeps its image).
 * `badge` adds the kind of tool in the corner, as the Tool Chest's icon view shows it.
 */
export function ToolPreview({ item, size = 40, badge = false }: { item: Pick<ToolChestItem, 'type' | 'style' | 'image' | 'markups' | 'comment' | 'tool'>; size?: number; badge?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext('2d')!;
    const draw = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const k = (size / 40) * dpr;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      const finish = () => {
        if (badge) drawBadge(ctx, toolBadge(item));
      };
      if (item.markups?.length && item.type !== 'signature' && item.type !== 'count') {
        drawTemplate(ctx, item.markups);
        finish();
        return;
      }
      const customCount = item.type === 'count' && !!item.style.countSymbol;
      const text = toolPreviewText(item);
      const style = previewStyle(item, text);
      const points = samplePoints(item.type, customCount);
      const m: Markup = {
        id: 'preview',
        type: item.type,
        pageIndex: 0,
        points,
        style,
        status: 'none',
        author: '',
        createdAt: 0,
        modifiedAt: 0,
        ...(isTextType(item.type) ? { text: text ?? 'Aa' } : {}),
        ...(item.image ? { image: item.image } : {}),
      };
      if (item.type === 'signature' && item.image) {
        const img = new Image();
        img.onload = () => {
          const aspect = img.naturalWidth / img.naturalHeight || 3;
          const w = aspect >= 1 ? 36 : 36 * aspect;
          const h = w / aspect;
          ctx.drawImage(img, 20 - w / 2, 20 - h / 2, w, h);
          finish();
        };
        img.src = item.image;
        return;
      }
      drawMarkup(ctx, m, 4);
      finish();
    };
    draw();
    // Pictures load after the first paint; redraw the preview once they are decoded.
    return onImageLoad(draw);
  }, [item, size, badge]);
  return <canvas ref={ref} className="tool-preview" style={{ width: size, height: size }} aria-hidden="true" />;
}

interface Props {
  tool: Tool;
  presetId: string | null;
  enabled: boolean;
  /** Arms a tool: `copy` places the exact saved markup, `style` draws new markups in its look. */
  onUse: (item: ToolChestItem, mode?: 'copy' | 'style') => void;
  /** Called when a saved tool is renamed, so an already-armed preset updates its subject immediately. */
  onRenameItem?: (itemId: string, name: string) => void;
  onSetTool: (tool: Tool) => void;
  /** Saves the selected markup's look into a tool set (null when nothing is selected). */
  onAddSelected: ((setId: string) => void) | null;
}


/**
 * The Tool Library: collapsible tool sets of saved tools, each drawn as a
 * preview of its look. Click a tool to draw with it. Right-click a markup on the page or in the
 * list → Add to Tool Library to save its look here.
 */
export function ToolChestPanel({ tool, presetId, enabled, onUse, onRenameItem, onSetTool, onAddSelected }: Props) {
  const ws = useWorkspace();
  const prefs = useSettings();
  const [menu, setMenu] = useState<ContextMenuState | null>(null);
  const [naming, setNaming] = useState<{ setId: string | 'new'; itemId?: string } | null>(null);
  const [standardOpen, setStandardOpen] = useState(true);
  const [dragItem, setDragItem] = useState<{ setId: string; itemId: string } | null>(null);
  const [fileDrag, setFileDrag] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const importFiles = (files: File[]) => void importRevuFiles(files).then(setMessage);
  const closeMenu = useCallback(() => setMenu(null), []);

  const editSet = (id: string, fn: (s: ToolSet) => ToolSet | null) =>
    updateWorkspace((w) => ({ ...w, toolChests: w.toolChests.map((t) => (t.id === id ? fn(t) : t)).filter((t): t is ToolSet => !!t) }));

  const moveSet = (id: string, by: -1 | 1) =>
    updateWorkspace((w) => {
      const list = [...w.toolChests];
      const i = list.findIndex((t) => t.id === id);
      const j = i + by;
      if (i < 0 || j < 0 || j >= list.length) return w;
      [list[i], list[j]] = [list[j]!, list[i]!];
      return { ...w, toolChests: list };
    });

  const moveItem = (from: string, itemId: string, to: string, before?: string) =>
    updateWorkspace((w) => {
      const item = w.toolChests.find((t) => t.id === from)?.items.find((i) => i.id === itemId);
      if (!item) return w;
      return {
        ...w,
        toolChests: w.toolChests.map((t) => {
          let items = t.id === from ? t.items.filter((i) => i.id !== itemId) : t.items;
          if (t.id === to) {
            const copy = from === to ? item : { ...item, id: crypto.randomUUID() };
            const at = before ? items.findIndex((i) => i.id === before) : -1;
            items = at < 0 ? [...items, copy] : [...items.slice(0, at), copy, ...items.slice(at)];
          }
          return { ...t, items };
        }),
      };
    });

  const setMenuFor = (e: ReactMouseEvent, set: ToolSet, index: number) => {
    e.preventDefault();
    e.stopPropagation();
    const isRecent = set.id === RECENT_TOOLS_ID;
    setMenu({
      x: e.clientX,
      y: e.clientY,
      items: [
        { label: msg('Icon View'), checked: set.view !== 'detail', onClick: () => editSet(set.id, (s) => ({ ...s, view: 'icon' })) },
        { label: msg('Detail View'), checked: set.view === 'detail', onClick: () => editSet(set.id, (s) => ({ ...s, view: 'detail' })) },
        { sep: true },
        { label: msg('Add Selected Markup'), disabled: !onAddSelected || isRecent, onClick: () => onAddSelected?.(set.id) },
        { label: msg('Rename…'), disabled: isRecent, onClick: () => setNaming({ setId: set.id }) },
        {
          label: msg('Scale Tools to Page Scale'),
          checked: !!set.scaleToPage,
          disabled: isRecent,
          onClick: () => editSet(set.id, (s) => ({ ...s, scaleToPage: !s.scaleToPage || undefined })),
        },
        {
          label: msg('Export Tool Set…'),
          disabled: !set.items.length,
          onClick: () => download(toolSetFile(set), set.name, 'json'),
        },
        {
          label: msg('Export for Revu (.btx)…'),
          disabled: !set.items.length,
          onClick: () =>
            void revuToolSetFile(set).then(({ blob, dropped }) => {
              download(blob, set.name, 'btx');
              setMessage(exported(`${set.name}.btx`, dropped));
            }),
        },
        { label: msg('Move Up'), disabled: index === 0, onClick: () => moveSet(set.id, -1) },
        { label: msg('Move Down'), disabled: index === ws.toolChests.length - 1, onClick: () => moveSet(set.id, 1) },
        { label: msg('Hide Tool Set'), onClick: () => editSet(set.id, (s) => ({ ...s, hidden: true })) },
        { sep: true },
        isRecent
          ? { label: msg('Clear Recent Tools'), disabled: !set.items.length, onClick: () => editSet(set.id, (s) => ({ ...s, items: [] })) }
          : {
              label: msg('Delete Tool Set…'),
              danger: true,
              onClick: () => {
                if (confirm(msg('Delete the tool set "{name}" and its {count, plural, one {# tool} other {# tools}}?', { name: set.name, count: set.items.length }))) editSet(set.id, () => null);
              },
            },
      ],
    });
  };

  const itemMenu = (e: ReactMouseEvent, set: ToolSet, item: ToolChestItem) => {
    e.preventDefault();
    e.stopPropagation();
    const others = ws.toolChests.filter((t) => t.id !== set.id && t.id !== RECENT_TOOLS_ID);
    // The mode chosen here sticks to the tool: later clicks on it use it too.
    const mode = item.mode ?? prefs.toolChestMode;
    const useMode = (m: 'copy' | 'style') => {
      if (m !== item.mode) editSet(set.id, (s) => ({ ...s, items: s.items.map((i) => (i.id === item.id ? { ...i, mode: m } : i)) }));
      onUse({ ...item, mode: m }, m);
    };
    const copyTo: MenuEntry[] = others.length ? others.map((t) => ({ label: t.name, onClick: () => moveItem(set.id, item.id, t.id) })) : [{ label: msg('No other tool sets'), disabled: true }];
    setMenu({
      x: e.clientX,
      y: e.clientY,
      items: [
        ...(item.markups?.length && item.type !== 'signature'
          ? [
              { label: msg('Place Copy'), checked: mode === 'copy', disabled: !enabled, onClick: () => useMode('copy') },
              { label: msg('Draw with Style'), checked: mode === 'style', disabled: !enabled, onClick: () => useMode('style') },
            ]
          : [{ label: msg('Use Tool'), disabled: !enabled, onClick: () => onUse(item) }]),
        { label: msg('Rename…'), onClick: () => setNaming({ setId: set.id, itemId: item.id }) },
        { label: set.id === RECENT_TOOLS_ID ? msg('Save to Tool Set') : msg('Move to Tool Set'), items: copyTo },
        {
          label: msg('Duplicate'),
          disabled: set.id === RECENT_TOOLS_ID,
          onClick: () => editSet(set.id, (s) => ({ ...s, items: [...s.items, { ...item, id: crypto.randomUUID(), label: msg('{label} (copy)', { label: item.label }) }] })),
        },
        { sep: true },
        { label: msg('Delete Tool'), danger: true, onClick: () => editSet(set.id, (s) => ({ ...s, items: s.items.filter((i) => i.id !== item.id) })) },
      ],
    });
  };

  const finishNaming = (name: string | null) => {
    const n = naming;
    setNaming(null);
    if (!n || !name) return;
    if (n.setId === 'new') {
      updateWorkspace((w) => ({ ...w, toolChests: [...w.toolChests, { id: crypto.randomUUID(), name, collapsed: false, view: 'icon', items: [] }] }));
    } else if (n.itemId) {
      editSet(n.setId, (s) => ({ ...s, items: s.items.map((i) => (i.id === n.itemId ? renameToolItem(i, name) : i)) }));
      onRenameItem?.(n.itemId, name);
    } else {
      editSet(n.setId, (s) => ({ ...s, name }));
    }
  };

  const hidden = ws.toolChests.filter((t) => t.hidden);

  return (
    <div
      className={`toolchest${fileDrag ? ' drag' : ''}`}
      onDragOver={(e) => {
        if ([...e.dataTransfer.items].some((i) => i.kind === 'file')) {
          e.preventDefault();
          setFileDrag(true);
        }
      }}
      onDragLeave={() => setFileDrag(false)}
      onDrop={(e) => {
        const files = [...e.dataTransfer.files].filter((f) => isRevuLibraryFile(f.name));
        setFileDrag(false);
        if (!files.length) return;
        e.preventDefault();
        importFiles(files);
      }}
    >
      <div className="toolchest-bar">
        <button className="btn small" onClick={() => setNaming({ setId: 'new' })} title={msg('Create a new tool set')}>
          {msg('+ New Tool Set')}
        </button>
        <button className="btn small" onClick={() => fileRef.current?.click()} title={msg('Import tool sets (Bluebeam® Revu® .btx, or redcolumn .json) line style sets (.blx) and hatch sets (.bhx), or drop them here')}>
          {msg('Import…')}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept={REVU_LIBRARY_ACCEPT}
          multiple
          hidden
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = '';
            if (files.length) importFiles(files);
          }}
        />
        {hidden.length > 0 && (
          <button
            className="btn small flat"
            onClick={(e) =>
              setMenu({
                x: e.clientX,
                y: e.clientY,
                items: hidden.map((t) => ({ label: msg('Show "{name}"', { name: t.name }), onClick: () => editSet(t.id, (s) => ({ ...s, hidden: false })) })),
              })
            }
          >
            {msg('{count} hidden', { count: hidden.length })}
          </button>
        )}
      </div>
      {(ws.lineSets.length > 0 || ws.hatchSets.length > 0) && (
        <div className="toolchest-libs" aria-label={msg('Imported libraries')}>
          {ws.lineSets.map((s) => (
            <span key={`l:${s.title}`} className="toolchest-lib" title={msg('{count, plural, one {# line style} other {# line styles}}, in the Line style pickers', { count: s.styles.length })}>
              {keyed(msgParts('{title} · lines{button}{button2}', { title: s.title, button: <button type="button" aria-label={msg('Export the line style set {title} for Revu', { title: s.title })} title={msg('Export for Revu (.blx)')} onClick={() => { const dropped: Dropped[] = []; void writeBlx(s, dropped).then((xml) => { download(new Blob([xml], { type: 'application/xml' }), s.title, 'blx'); setMessage(exported(`${s.title}.blx`, dropped)); }); }} > ⤓ </button>, button2: <button type="button" aria-label={msg('Remove the line style set {title}', { title: s.title })} onClick={() => updateWorkspace((w) => ({ ...w, lineSets: w.lineSets.filter((x) => x !== s) }))}> × </button> }))}
            </span>
          ))}
          {ws.hatchSets.map((s) => (
            <span key={`h:${s.title}`} className="toolchest-lib" title={msg('{count, plural, one {# hatch} other {# hatches}}, in the Hatch pickers', { count: s.hatches.length })}>
              {keyed(msgParts('{title} · hatches{button}{button2}', { title: s.title, button: <button type="button" aria-label={msg('Export the hatch set {title} for Revu', { title: s.title })} title={msg('Export for Revu (.bhx)')} onClick={() => { const dropped: Dropped[] = []; void writeBhx(s, dropped).then((xml) => { download(new Blob([xml], { type: 'application/xml' }), s.title, 'bhx'); setMessage(exported(`${s.title}.bhx`, dropped)); }); }} > ⤓ </button>, button2: <button type="button" aria-label={msg('Remove the hatch set {title}', { title: s.title })} onClick={() => updateWorkspace((w) => ({ ...w, hatchSets: w.hatchSets.filter((x) => x !== s) }))}> × </button> }))}
            </span>
          ))}
        </div>
      )}
      {message && (
        <p className="toolchest-message" onClick={() => setMessage(null)}>
          {message}
        </p>
      )}
      {naming?.setId === 'new' && (
        <div className="toolset">
          <div className="toolset-head">
            <InlineName initial="" placeholder={msg('Tool set name')} onDone={finishNaming} />
          </div>
        </div>
      )}
      {ws.toolChests.map((set, index) => {
        if (set.hidden) return null;
        const isRecent = set.id === RECENT_TOOLS_ID;
        return (
          <section
            key={set.id}
            className="toolset"
            onDragOver={(e) => {
              if (dragItem && !isRecent) e.preventDefault();
            }}
            onDrop={(e) => {
              if (!dragItem || isRecent) return;
              e.preventDefault();
              moveItem(dragItem.setId, dragItem.itemId, set.id);
              setDragItem(null);
            }}
          >
            <div className="toolset-head" onContextMenu={(e) => setMenuFor(e, set, index)}>
              {naming?.setId === set.id && !naming.itemId ? (
                <InlineName initial={set.name} placeholder={msg('Tool set name')} onDone={finishNaming} />
              ) : (
                <>
                  <button className="toolset-toggle" aria-expanded={!set.collapsed} onClick={() => editSet(set.id, (s) => ({ ...s, collapsed: !s.collapsed }))}>
                    <span className="caret">{set.collapsed ? '▸' : '▾'}</span>
                    <span className="toolset-name">{set.name}</span>
                    <span className="count">{set.items.length}</span>
                  </button>
                  <button className="toolset-menu" title={msg('Tool set options')} aria-label={msg('Tool set options')} onClick={(e) => setMenuFor(e, set, index)}>
                    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                      <path
                        fill="currentColor"
                        fillRule="evenodd"
                        d="M6.9 1h2.2l.4 1.9 1.2.5 1.6-1.1 1.6 1.6-1.1 1.6.5 1.2 1.9.4v2.2l-1.9.4-.5 1.2 1.1 1.6-1.6 1.6-1.6-1.1-1.2.5-.4 1.9H6.9l-.4-1.9-1.2-.5-1.6 1.1-1.6-1.6 1.1-1.6-.5-1.2L1 9.1V6.9l1.9-.4.5-1.2-1.1-1.6 1.6-1.6 1.6 1.1 1.2-.5zM8 5.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8z"
                      />
                    </svg>
                  </button>
                </>
              )}
            </div>
            {!set.collapsed && (
              <div className={`toolset-items ${set.view === 'detail' ? 'detail' : 'icons'}`}>
                {set.view === 'detail' && set.items.length > 0 && (
                  <div className="tool-head" aria-hidden="true">
                    <span>{msg('Subject')}</span>
                    <span>{msg('Comment')}</span>
                    <span>{msg('Label')}</span>
                  </div>
                )}
                {set.items.map((item) => {
                  const active = presetId === item.id;
                  return naming?.itemId === item.id ? (
                    <div key={item.id} className="tool-item editing">
                      <InlineName initial={set.view === 'detail' ? item.subject || item.label : item.label} placeholder={msg('Tool name')} onDone={finishNaming} />
                    </div>
                  ) : (
                    <button
                      key={item.id}
                      className={`tool-item${active ? ' active' : ''}`}
                      aria-label={item.label}
                      disabled={!enabled}
                      title={
                        msg('{name} ({tool})', { name: item.subject && item.subject !== item.label ? `${item.label} — ${item.subject}` : item.label, tool: item.tool ? toolLabel(item.tool) : markupName(item.type) }) +
                        (item.markups?.length ? '\n' + msg('Click, then click the page to place a copy — or drag it onto the page.') : '')
                      }
                      draggable
                      onDragStart={(e) => {
                        setDragItem({ setId: set.id, itemId: item.id });
                        // Dropped on a page, the tool places a copy there (see App's dropTool).
                        e.dataTransfer.setData(TOOL_DRAG_TYPE, item.id);
                        e.dataTransfer.effectAllowed = 'copyMove';
                      }}
                      onDragEnd={() => setDragItem(null)}
                      onDragOver={(e) => {
                        if (dragItem && !isRecent) e.preventDefault();
                      }}
                      onDrop={(e) => {
                        if (!dragItem || isRecent) return;
                        e.preventDefault();
                        e.stopPropagation();
                        moveItem(dragItem.setId, dragItem.itemId, set.id, item.id);
                        setDragItem(null);
                      }}
                      onClick={() => onUse(item)}
                      onContextMenu={(e) => itemMenu(e, set, item)}
                    >
                      {set.view === 'detail' ? (
                        <>
                          <ToolPreview item={item} size={28} />
                          <span className="tool-text">
                            <span className="tool-label">{item.subject || item.label}</span>
                            <span className="tool-label">{toolComment(item)}</span>
                            <span className="tool-label">{toolMarkupLabel(item)}</span>
                          </span>
                        </>
                      ) : (
                        // Icon view: a small preview packed in rows, as Revu's Tool Chest; the name is on hover.
                        <ToolPreview item={item} size={30} badge />
                      )}
                    </button>
                  );
                })}
                {!set.items.length && (
                  <p className="toolset-empty">
                    {isRecent ? msg('Tools you draw with appear here.') : msg('Right-click a markup → Add to Tool Library, or drag a tool here.')}
                  </p>
                )}
              </div>
            )}
          </section>
        );
      })}
      <section className="toolset">
        <div className="toolset-head">
          <button className="toolset-toggle" aria-expanded={standardOpen} onClick={() => setStandardOpen((o) => !o)}>
            <span className="caret">{standardOpen ? '▾' : '▸'}</span>
            <span className="toolset-name">{msg('Standard Tools')}</span>
          </button>
        </div>
        {standardOpen && (
          <div className="toolset-items standard">
            {[...MARKUP_TOOLS, ...MEASURE_TOOLS].map(({ tool: t, icon }) => (
              <button key={t} className={`btn tool${tool === t && !presetId ? ' active' : ''}`} disabled={!enabled} title={toolLabel(t)} onClick={() => onSetTool(t)}>
                {icon}
              </button>
            ))}
          </div>
        )}
      </section>
      {menu && <ContextMenu menu={menu} onClose={closeMenu} />}
    </div>
  );
}
