import { useState } from 'react';
import type { AnimeSummary } from '../lib/types';
import { STATUSES } from '../lib/types';
import { useStore, useEntry } from '../stores/store';
import { scoreOptions, snapToScale, scaleLabel } from '../lib/scores';
import { ProgressControl } from './ui';

/** Add-to-list / edit-entry panel used on the detail page. */
export function EntryEditor({ anime }: { anime: AnimeSummary }) {
  const entry = useEntry(anime.id);
  const addToList = useStore((s) => s.addToList);
  const updateEntry = useStore((s) => s.updateEntry);
  const removeEntry = useStore((s) => s.removeEntry);
  const scale = useStore((s) => s.settings.scoreScale);
  const [confirmRemove, setConfirmRemove] = useState(false);

  if (!entry) {
    return (
      <div className="flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <button key={s.id} className={s.id === 'plan' ? 'btn btn-primary' : 'btn btn-soft'}
            onClick={() => addToList(anime, s.id)}>
            + {s.label}
          </button>
        ))}
      </div>
    );
  }

  const snapped = entry.score == null ? '' : String(snapToScale(entry.score, scale));
  return (
    <div className="card bg-base-200">
      <div className="card-body gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="form-control">
            <span className="label-text mb-1">Status</span>
            <select className="select select-bordered" value={entry.status}
              onChange={(e) => updateEntry(entry.animeId, { status: e.target.value as typeof entry.status })}>
              {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
          <label className="form-control">
            <span className="label-text mb-1">Your score ({scaleLabel(scale)})</span>
            <select className="select select-bordered" value={snapped}
              onChange={(e) => updateEntry(entry.animeId, { score: e.target.value === '' ? null : Number(e.target.value) })}>
              <option value="">Unrated</option>
              {scoreOptions(scale).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
          <div className="form-control">
            <span className="label-text mb-1">Progress</span>
            <ProgressControl entry={entry} />
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <label className="form-control">
            <span className="label-text mb-1">Started</span>
            <input type="date" className="input input-bordered" value={entry.startedAt ?? ''}
              onChange={(e) => updateEntry(entry.animeId, { startedAt: e.target.value || null })} />
          </label>
          <label className="form-control">
            <span className="label-text mb-1">Finished</span>
            <input type="date" className="input input-bordered" value={entry.finishedAt ?? ''}
              onChange={(e) => updateEntry(entry.animeId, { finishedAt: e.target.value || null })} />
          </label>
          <label className="form-control">
            <span className="label-text mb-1">Rewatches</span>
            <input type="number" min={0} className="input input-bordered w-24" value={entry.rewatchCount}
              onChange={(e) => updateEntry(entry.animeId, { rewatchCount: Math.max(0, Number(e.target.value) || 0) })} />
          </label>
        </div>
        <label className="form-control">
          <span className="label-text mb-1">Notes</span>
          <textarea className="textarea textarea-bordered" rows={3} value={entry.notes} placeholder="Your notes…"
            onChange={(e) => updateEntry(entry.animeId, { notes: e.target.value })} />
        </label>
        {confirmRemove ? (
          <div className="flex items-center gap-2">
            <span className="text-sm">Remove from your list?</span>
            <button className="btn btn-error btn-sm" onClick={() => removeEntry(entry.animeId)}>Remove</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setConfirmRemove(false)}>Keep</button>
          </div>
        ) : (
          <button className="btn btn-ghost btn-sm self-start text-error" onClick={() => setConfirmRemove(true)}>
            Remove from list
          </button>
        )}
      </div>
    </div>
  );
}
