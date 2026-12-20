'use client';

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

import type { CalendarEvent } from '@/lib/calendar';
import type { Doc } from '@/lib/documents';
import type { Goal } from '@/lib/goals';
import type { Lead, Outreach } from '@/lib/leads';
import type { Payment, RunningCost } from '@/lib/money';
import type { Client, Project } from '@/lib/projects';
import type { Routine, RoutineCheck } from '@/lib/routines';
import type { Area, Member, Profile, Workspace } from '@/lib/workspaces';

// === Tasks slice types ===
export type TaskPriority = 'high' | 'medium' | 'low';
export type TaskStatus = 'open' | 'done' | 'cancelled';

export type Task = {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate?: string;      // 'YYYY-MM-DD' local date
  completedAt?: string;  // ISO datetime
  createdAt: string;     // ISO datetime
  estimateMinutes?: number;
  notes?: string;
  goalId?: string;
  userId: string;        // author
  workspaceId: string;
  areaId?: string;
  projectId?: string;
  assigneeId?: string;
};

export type TasksSlice = {
  tasks: Task[];
  hydrate: (tasks: Task[]) => void;
  addTask: (task: Task) => void;
  updateTask: (id: string, patch: Partial<Task>) => void;
  deleteTask: (id: string) => void;
};

// === Gym slice types ===
export type SetEntry = {
  weight?: number;
  reps?: number;
  duration?: number;
};

export type ExerciseLog = {
  exerciseId: string;
  sets: SetEntry[];
  notes?: string;
};

export type SessionLog = {
  id: string;
  cycleNumber: number;
  dayNumber: number;
  date: string;
  exercises: ExerciseLog[];
  durationMinutes?: number;
  feeling?: 'great' | 'good' | 'tough' | 'rough';
};

export type GymSlice = {
  sessions: SessionLog[];
  currentCycle: number;
  hydrate: (sessions: SessionLog[]) => void;
  saveSession: (session: SessionLog) => void;
  deleteSession: (id: string) => void;
};

// === Workspace slice types ===
export type WorkspacesSlice = {
  workspaces: Workspace[];
  members: Member[];
  profiles: Profile[];
  areas: Area[];
  clients: Client[];
  projects: Project[];
  payments: Payment[];
  costs: RunningCost[];
  leads: Lead[];
  outreach: Outreach[];
  documents: Doc[];
  events: CalendarEvent[];
  goals: Goal[];
  routines: Routine[];
  routineChecks: RoutineCheck[];
};

export const EMPTY_DIRECTORY: WorkspacesSlice = {
  workspaces: [],
  members: [],
  profiles: [],
  areas: [],
  clients: [],
  projects: [],
  payments: [],
  costs: [],
  leads: [],
  outreach: [],
  documents: [],
  events: [],
  goals: [],
  routines: [],
  routineChecks: [],
};

// === App-wide state ===
type AppState = {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  dataStatus: 'loading' | 'ready' | 'error';
  dataError: string | null;
  setDataStatus: (status: 'loading' | 'ready' | 'error', error?: string | null) => void;
  userId: string | null;
  userEmail: string | null;
  setUserId: (id: string | null) => void;
  setUserEmail: (email: string | null) => void;
  // Modules
  gym: GymSlice;
  tasks: TasksSlice;
  directory: WorkspacesSlice;
  setDirectory: (patch: Partial<WorkspacesSlice>) => void;
};

function computeCurrentCycle(sessions: SessionLog[]): number {
  if (sessions.length === 0) return 1;
  const maxCycle = Math.max(...sessions.map((s) => s.cycleNumber));
  for (let cycle = maxCycle; cycle >= 1; cycle--) {
    const days = new Set(sessions.filter((s) => s.cycleNumber === cycle).map((s) => s.dayNumber));
    if (days.size < 4) return cycle;
  }
  return maxCycle + 1;
}

// Theme is the only thing persisted to localStorage — all data comes from Supabase
export const useStore = create<AppState>()(
  persist(
    (set) => ({
      theme: 'light',
      toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
      dataStatus: 'loading',
      dataError: null,
      setDataStatus: (status, error = null) => set({ dataStatus: status, dataError: error }),
      userId: null,
      userEmail: null,
      setUserId: (id) => set({ userId: id }),
      setUserEmail: (email) => set({ userEmail: email }),

      directory: EMPTY_DIRECTORY,
      setDirectory: (patch) => set((s) => ({ directory: { ...s.directory, ...patch } })),

      gym: {
        sessions: [],
        currentCycle: 1,
        hydrate: (sessions) =>
          set((s) => ({
            gym: { ...s.gym, sessions, currentCycle: computeCurrentCycle(sessions) },
          })),
        saveSession: (session) =>
          set((s) => {
            const existing = s.gym.sessions.findIndex((x) => x.id === session.id);
            const sessions = [...s.gym.sessions];
            if (existing >= 0) sessions[existing] = session;
            else sessions.push(session);
            return {
              gym: { ...s.gym, sessions, currentCycle: computeCurrentCycle(sessions) },
            };
          }),
        deleteSession: (id) =>
          set((s) => {
            const sessions = s.gym.sessions.filter((x) => x.id !== id);
            return {
              gym: { ...s.gym, sessions, currentCycle: computeCurrentCycle(sessions) },
            };
          }),
      },

      tasks: {
        tasks: [],
        hydrate: (tasks) => set((s) => ({ tasks: { ...s.tasks, tasks } })),
        addTask: (task) =>
          set((s) => ({ tasks: { ...s.tasks, tasks: [...s.tasks.tasks, task] } })),
        updateTask: (id, patch) =>
          set((s) => ({
            tasks: {
              ...s.tasks,
              tasks: s.tasks.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
            },
          })),
        deleteTask: (id) =>
          set((s) => ({
            tasks: { ...s.tasks, tasks: s.tasks.tasks.filter((t) => t.id !== id) },
          })),
      },

    }),
    {
      name: 'lifeos-theme',
      // Version 1 made the soft light theme the default. Older saved values were
      // mostly the previous dark default, so everyone starts on light once.
      version: 1,
      migrate: () => ({ theme: 'light' as const }),
      storage: createJSONStorage(() => localStorage),
      // Only persist theme — all module data comes from Supabase
      partialize: (state) => ({ theme: state.theme }),
      merge: (persisted, current) => ({
        ...current,
        theme: (persisted as Partial<AppState> | undefined)?.theme ?? current.theme,
      }),
    }
  )
);

// === Selectors / computed ===
export const useGymStats = () => {
  const sessions = useStore((s) => s.gym.sessions);
  const currentCycle = useStore((s) => s.gym.currentCycle);

  const totalSessions = sessions.length;
  const currentCycleSessions = sessions.filter((s) => s.cycleNumber === currentCycle);
  const cycleProgress = currentCycleSessions.length;

  const sortedDates = [...sessions]
    .map((s) => new Date(s.date).toDateString())
    .filter((v, i, a) => a.indexOf(v) === i)
    .sort((a, b) => new Date(b).getTime() - new Date(a).getTime());

  let streak = 0;
  if (sortedDates.length > 0) {
    const today = new Date();
    const cursor = new Date(today);
    let lastDate: Date | null = null;
    for (const dStr of sortedDates) {
      const d = new Date(dStr);
      if (!lastDate) {
        const diff = Math.round((cursor.getTime() - d.getTime()) / 86400000);
        if (diff <= 2) { streak++; lastDate = d; } else break;
      } else {
        const diff = Math.round((lastDate.getTime() - d.getTime()) / 86400000);
        if (diff <= 3) { streak++; lastDate = d; } else break;
      }
    }
  }

  return { totalSessions, cycleProgress, streak, currentCycle };
};

export const useLastEntry = (exerciseId: string): ExerciseLog | null => {
  const sessions = useStore((s) => s.gym.sessions);
  for (let i = sessions.length - 1; i >= 0; i--) {
    const log = sessions[i].exercises.find((e) => e.exerciseId === exerciseId);
    if (log) return log;
  }
  return null;
};
