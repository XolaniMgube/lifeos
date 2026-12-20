'use client';

import { useEffect } from 'react';
import { DataStatusPanel } from '@/components/DataStatusPanel';
import { SaveIndicator } from '@/components/SaveIndicator';
import { Toast } from '@/components/Toast';
import { EventPanel } from '@/components/calendar/EventPanel';
import { QuickAdd } from '@/components/tasks/QuickAdd';
import { TaskPanel } from '@/components/tasks/TaskPanel';
import { Page } from '@/components/ui/Page';
import { NewWorkspaceDialog } from '@/components/workspace/NewWorkspaceDialog';
import { useCurrentWorkspace, useMounted } from '@/hooks/useWorkspaces';
import { useStore } from '@/store/useStore';
import { useUi } from '@/store/useUi';
import { CommandPalette } from './CommandPalette';
import { Header } from './Header';
import { MobileNav } from './MobileNav';
import { Sidebar } from './Sidebar';

export function AppShell({ children }: { children: React.ReactNode }) {
  const mounted = useMounted();
  const status = useStore((s) => s.dataStatus);
  const error = useStore((s) => s.dataError);
  const ready = mounted && status === 'ready';

  return (
    <div className="min-h-screen">
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-bg-raised focus:px-4 focus:py-2">
        Skip to content
      </a>
      {mounted && <Header />}
      <div className="flex md:pl-3 print:block print:p-0">
        {mounted && <Sidebar />}
        <main id="content" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
          {ready ? (
            children
          ) : (
            <Page>
              <DataStatusPanel status={mounted ? status : 'loading'} error={error} />
            </Page>
          )}
        </main>
      </div>
      {mounted && <MobileNav />}
      {ready && <Overlays />}
      <Toast />
      <SaveIndicator />
    </div>
  );
}

function Overlays() {
  const ui = useUi();
  const current = useCurrentWorkspace();
  const task = useStore((s) => (ui.openTaskId ? s.tasks.tasks.find((t) => t.id === ui.openTaskId) : undefined));
  const { setPaletteOpen, setQuickAdd } = ui;
  const workspaceId = current?.id;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Stay out of the way while another dialog is open.
      if (document.querySelector('dialog[open]')) return;
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen(true);
      } else if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === 'KeyN') {
        event.preventDefault();
        setQuickAdd({ workspaceId });
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [setPaletteOpen, setQuickAdd, workspaceId]);

  return (
    <>
      {task && <TaskPanel key={task.id} task={task} onClose={() => ui.openTask(null)} />}
      {ui.openEvent && <EventPanel event={ui.openEvent} onClose={() => ui.setOpenEvent(null)} />}
      {ui.quickAdd && <QuickAdd defaults={ui.quickAdd} onClose={() => setQuickAdd(null)} />}
      {ui.paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
      {ui.newWorkspaceOpen && <NewWorkspaceDialog onClose={() => ui.setNewWorkspaceOpen(false)} />}
    </>
  );
}
