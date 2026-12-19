'use client';

import { useState } from 'react';
import { TextField } from '@/components/projects/Fields';
import { DeleteRecord } from '@/components/projects/RecordPage';
import { Confirm } from '@/components/ui/Confirm';
import { Markdown } from './Markdown';
import { localDate } from '@/lib/dates';
import { isChanged, type Doc } from '@/lib/documents';
import { saveDocument } from '@/store/actions';
import { useUi } from '@/store/useUi';

/**
 * Saves only when asked. The draft lives outside this screen, so looking
 * something up elsewhere in the app does not lose it.
 */
export function Editor({ saved, draft, categories, onDelete }: { saved: Doc; draft: Doc; categories: string[]; onDelete?: () => Promise<void> }) {
  const setDraft = useUi((s) => s.setDraft);
  const [preview, setPreview] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [busy, setBusy] = useState(false);
  const edit = (patch: Partial<Doc>) => setDraft(saved.id, { ...draft, ...patch });
  const close = () => setDraft(saved.id, null);

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        if (!isChanged(draft, saved) || (await saveDocument(draft))) close();
        setBusy(false);
      }}
      className="space-y-5"
    >
      <section className="card grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <TextField label="Name" required value={draft.name} onChange={(name) => edit({ name: (name ?? '').slice(0, 120) })} />
        <TextField label="Category" suggestions={categories} value={draft.category} onChange={(category) => edit({ category })} />
        <TextField label="Version" placeholder="Such as v1.1 (draft)" value={draft.version} onChange={(version) => edit({ version })} />
        <TextField label="Last reviewed" type="date" max={localDate()} value={draft.reviewedOn} onChange={(reviewedOn) => edit({ reviewedOn })} />
      </section>

      <section className="card p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div role="group" aria-label="Editor" className="segmented">
            <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)}>Write</button>
            <button type="button" aria-pressed={preview} onClick={() => setPreview(true)}>Preview</button>
          </div>
          <p className="text-right text-xs text-ink-tertiary">Never put passwords or keys in a document.</p>
        </div>
        {preview ? (
          draft.body.trim() ? <Markdown text={draft.body} /> : <p className="text-sm text-ink-tertiary">Nothing written yet.</p>
        ) : (
          <>
            <textarea
              aria-label="Text"
              rows={22}
              maxLength={200000}
              value={draft.body}
              onChange={(e) => edit({ body: e.target.value })}
              className="field leading-6"
            />
            <p className="mt-2 text-xs text-ink-tertiary">
              ## Heading · **bold** · - list · 1. numbered · - [ ] box · | table | cells |
            </p>
          </>
        )}
      </section>

      {discarding ? (
        <Confirm danger message="Close without saving your changes?" action="Discard changes" onCancel={() => setDiscarding(false)} onConfirm={close} />
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={busy || !draft.name.trim()} className="btn btn-primary">Save document</button>
          <button type="button" onClick={() => (isChanged(draft, saved) ? setDiscarding(true) : close())} className="btn btn-ghost">Cancel</button>
        </div>
      )}
      {onDelete && <DeleteRecord noun="document" keeps="Its text is lost." onDelete={onDelete} />}
    </form>
  );
}
