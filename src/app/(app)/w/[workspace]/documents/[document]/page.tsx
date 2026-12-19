'use client';

import { useParams, useRouter } from 'next/navigation';
import { Editor } from '@/components/documents/Editor';
import { Markdown } from '@/components/documents/Markdown';
import { BackLink, Missing } from '@/components/projects/RecordPage';
import { Empty, Page, PageHeader } from '@/components/ui/Page';
import { useCurrentWorkspace, useRole, useWorkspaceHref } from '@/hooks/useWorkspaces';
import { formatDay } from '@/lib/dates';
import { hasRole } from '@/lib/workspaces';
import { removeDocument } from '@/store/actions';
import { useStore } from '@/store/useStore';
import { useUi } from '@/store/useUi';

export default function DocumentPage() {
  const router = useRouter();
  const workspace = useCurrentWorkspace()!;
  const { document: id } = useParams<{ document: string }>();
  const list = useWorkspaceHref()(workspace, '/documents');
  const role = useRole(workspace.id);
  const userId = useStore((s) => s.userId);
  const documents = useStore((s) => s.directory.documents).filter((d) => d.workspaceId === workspace.id);
  const draft = useUi((s) => s.drafts[id]);
  const setDraft = useUi((s) => s.setDraft);
  const doc = documents.find((d) => d.id === id);
  if (!doc) return <Missing noun="document" href={list} />;

  const canEdit = hasRole(role, 'member');
  const canRemove = canEdit && (doc.userId === userId || hasRole(role, 'admin'));
  const categories = [...new Set(documents.map((d) => d.category).filter((c): c is string => Boolean(c)))].sort();
  const editing = canEdit && draft;

  return (
    <Page wide>
      <div className="print:hidden"><BackLink href={list} label="Documents" /></div>
      <PageHeader
        title={doc.name}
        subtitle={[
          doc.category,
          doc.version,
          doc.reviewedOn && `Reviewed ${formatDay(doc.reviewedOn, { day: 'numeric', month: 'long', year: 'numeric' })}`,
        ].filter(Boolean).join(' · ')}
        actions={
          !editing && (
            <div className="flex gap-2 print:hidden">
              {doc.body.trim() && <button onClick={() => window.print()} className="btn btn-quiet">Print or PDF</button>}
              {canEdit && <button onClick={() => setDraft(doc.id, doc)} className="btn btn-primary">Edit</button>}
            </div>
          )
        }
      />
      {editing ? (
        <Editor
          saved={doc}
          draft={draft}
          categories={categories}
          onDelete={
            canRemove
              ? async () => {
                  if (await removeDocument(doc.id)) router.push(list);
                }
              : undefined
          }
        />
      ) : (
        <article className="card p-5 sm:p-7 print:border-0 print:p-0 print:shadow-none">
          {doc.body.trim() ? <Markdown text={doc.body} /> : <Empty title="Nothing written yet." />}
        </article>
      )}
    </Page>
  );
}
