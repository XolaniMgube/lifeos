import { describe, expect, it } from 'vitest';
import { groupProjects, openTasksByProject, toUrl, type Project } from './projects';
import { moveToWorkspace } from './tasks';
import type { Task } from '@/store/useStore';

const project = (name: string, status: Project['status']): Project => ({ id: name, workspaceId: 'w', userId: 'me', name, status });

it('groups projects by what they need, work in progress first', () => {
  const groups = groupProjects([
    project('Old', 'dropped'),
    project('Zed', 'active'),
    project('Live', 'maintenance'),
    project('Alpha', 'waiting'),
    project('Beta', 'active'),
  ]);
  expect(groups.map((g) => [g.key, g.projects.map((p) => p.name)])).toEqual([
    ['working', ['Beta', 'Zed', 'Alpha']],
    ['maintenance', ['Live']],
    ['paused', ['Old']],
  ]);
});

it('counts only open tasks that belong to a project', () => {
  const task = (patch: Partial<Task>) => ({ status: 'open', ...patch }) as Task;
  expect([...openTasksByProject([task({ projectId: 'a' }), task({ projectId: 'a', status: 'done' }), task({})])]).toEqual([['a', 1]]);
});

describe('toUrl', () => {
  it('completes an address typed without https', () => {
    expect(toUrl(' example.co.za/shop ')).toBe('https://example.co.za/shop');
    expect(toUrl('http://example.co.za')).toBe('http://example.co.za');
  });
  it('refuses anything that is not a web address', () => {
    for (const bad of ['', 'not a site', 'localhost', 'javascript:alert(1)', 'mailto:me@example.com']) expect(toUrl(bad)).toBeUndefined();
  });
});

it('moving a task clears its project only when it has one', () => {
  expect(moveToWorkspace({ projectId: 'p' } as Task, 'w2')).toHaveProperty('projectId', undefined);
  expect('projectId' in moveToWorkspace({} as Task, 'w2')).toBe(false);
});
