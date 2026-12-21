import type { ToolChestItem } from '../workspace/profiles';

/**
 * The Tool Library's search box, as Revu's Tool Chest search: a tool matches when every word of the
 * query is in its name, subject, label or comment (any case). An empty query matches every tool.
 */
export function toolMatches(item: Pick<ToolChestItem, 'label' | 'subject' | 'markupLabel' | 'comment'>, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = [item.label, item.subject, item.markupLabel, item.comment].filter(Boolean).join(' ').toLowerCase();
  return words.every((w) => text.includes(w));
}
