'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { CalendarEvent } from '@/lib/calendar';
import type { Doc } from '@/lib/documents';
import type { QueueStatus } from '@/lib/patchQueue';

export type Toast = { message: string; undo: () => void };
export type QuickAddDefaults = { title?: string; workspaceId?: string };

type UiState = {
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  /** Workspaces opened or closed by hand; otherwise only the current one is open. */
  workspaceOpen: Record<string, boolean>;
  setWorkspaceOpen: (id: string, open: boolean) => void;
  openTaskId: string | null;
  openTask: (id: string | null) => void;
  /** The meeting or block being added or changed. */
  openEvent: Partial<CalendarEvent> | null;
  setOpenEvent: (event: Partial<CalendarEvent> | null) => void;
  quickAdd: QuickAddDefaults | null;
  setQuickAdd: (defaults: QuickAddDefaults | null) => void;
  paletteOpen: boolean;
  setPaletteOpen: (open: boolean) => void;
  newWorkspaceOpen: boolean;
  setNewWorkspaceOpen: (open: boolean) => void;
  /** Confirms a one-click change and offers to reverse it. */
  toast: Toast | null;
  setToast: (toast: Toast | null) => void;
  /** Documents being edited, by id. */
  drafts: Record<string, Doc>;
  setDraft: (id: string, draft: Doc | null) => void;
  draggingTaskId: string | null;
  setDraggingTask: (id: string | null) => void;
  save: QueueStatus | { state: 'idle' };
  setSave: (save: QueueStatus | { state: 'idle' }) => void;
};

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      workspaceOpen: {},
      setWorkspaceOpen: (id, open) => set((s) => ({ workspaceOpen: { ...s.workspaceOpen, [id]: open } })),
      openTaskId: null,
      openTask: (openTaskId) => set({ openTaskId }),
      openEvent: null,
      setOpenEvent: (openEvent) => set({ openEvent }),
      quickAdd: null,
      setQuickAdd: (quickAdd) => set({ quickAdd }),
      paletteOpen: false,
      setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
      newWorkspaceOpen: false,
      setNewWorkspaceOpen: (newWorkspaceOpen) => set({ newWorkspaceOpen }),
      toast: null,
      setToast: (toast) => set({ toast }),
      drafts: {},
      setDraft: (id, draft) =>
        set((s) => {
          const drafts = { ...s.drafts };
          if (draft) drafts[id] = draft;
          else delete drafts[id];
          return { drafts };
        }),
      draggingTaskId: null,
      setDraggingTask: (draggingTaskId) => set({ draggingTaskId }),
      save: { state: 'idle' },
      setSave: (save) => set({ save }),
    }),
    {
      name: 'lifeos-ui',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ sidebarCollapsed: s.sidebarCollapsed, workspaceOpen: s.workspaceOpen }),
    }
  )
);
