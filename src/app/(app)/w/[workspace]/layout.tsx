'use client';

import Link from 'next/link';
import { Empty, Page } from '@/components/ui/Page';
import { useCurrentWorkspace } from '@/hooks/useWorkspaces';

/** Pages below may assume the workspace exists and the user belongs to it. */
export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const workspace = useCurrentWorkspace();
  if (!workspace) {
    return (
      <Page>
        <div className="card">
          <Empty title="This workspace does not exist, or you do not have access to it.">
            <Link href="/" className="btn btn-quiet">Go to My Day</Link>
          </Empty>
        </div>
      </Page>
    );
  }
  // Remount per workspace so filters and drafts never carry over.
  return <div key={workspace.id}>{children}</div>;
}
