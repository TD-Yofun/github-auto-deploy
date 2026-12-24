/** Pinning a repository to the dashboard's own "Pinned" list (not a GitHub star). */
import { addFavorite, addTag, getTags, isFavorite, removeFavorite } from '../../core/favorites';
import { confirmDialog } from '../confirm';

/** Pin it, or unpin it; unpinning also drops its tags, so that is confirmed when it has any. */
export async function togglePin(name: string, tag: string | null = null): Promise<void> {
  if (!isFavorite(name)) {
    if (addFavorite(name) && tag) addTag(name, tag);
    return;
  }
  const tags = getTags(name);
  if (tags.length) {
    const ok = await confirmDialog({
      title: 'Unpin this repository?',
      message: `${name} will be removed from your pinned repositories.`,
      detail: `Its ${tags.length === 1 ? 'tag' : 'tags'} (${tags.join(', ')}) will be removed too.`,
      confirmLabel: 'Unpin',
    });
    if (!ok) return;
  }
  removeFavorite(name);
}
