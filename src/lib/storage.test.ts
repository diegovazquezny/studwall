import { describe, expect, it, vi } from 'vitest';
import { buildCutList, cutListText } from './cutlist';
import { edit, push, redo, startHistory, undo } from './history';
import { createStarterProject, createWall, readProject } from './project';
import { deleteProject, listProjects, loadCurrentProject, saveProject } from './storage';

describe('storage', () => {
  it('saves, reloads and deletes a project unchanged', () => {
    const project = createStarterProject();
    expect(saveProject(project)).toBe(true);
    expect(loadCurrentProject()).toEqual(JSON.parse(JSON.stringify(project)));
    deleteProject(project.id);
    expect(listProjects()).toEqual([]);
  });

  it('opens the last project used and sorts by last edit', () => {
    const a = { ...createStarterProject(), updatedAt: 1 };
    const b = { ...createStarterProject(), updatedAt: 2 };
    saveProject(b);
    saveProject(a);
    expect(loadCurrentProject()?.id).toBe(a.id);
    expect(listProjects().map((p) => p.id)).toEqual([b.id, a.id]);
  });

  it('skips damaged entries without deleting them', () => {
    localStorage.setItem('studwall:project:bad', '{oops');
    expect(listProjects()).toEqual([]);
    expect(localStorage.getItem('studwall:project:bad')).toBe('{oops');
  });

  it('reports a full disk instead of throwing', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    expect(saveProject(createStarterProject())).toBe(false);
  });
});

describe('readProject', () => {
  it('rejects things that are not projects', () => {
    for (const bad of [null, 3, [], {}, { walls: [] }, { walls: [{ width: 'x' }] }]) {
      expect(readProject(bad)).toBeNull();
    }
  });

  it('drops malformed parts and keeps good ones', () => {
    const good = { id: 'a', kind: 'shelf', x: 1, y: 2, w: 3, h: 4 };
    const project = readProject({
      walls: [
        {
          width: 96,
          height: 96,
          items: [good, good, { ...good, id: 'b', x: NaN }, { kind: 'sofa' }],
        },
      ],
    });
    expect(project?.walls[0]?.items).toEqual([good]);
  });
});

describe('cut list', () => {
  it('groups identical pieces and totals the lumber', () => {
    const list = buildCutList([createWall({ name: 'W', width: 48, height: 97.125 })]);
    expect(list.lumber.map((r) => [r.count, r.name, r.size])).toEqual([
      [4, 'Stud', `7' 8 5/8"`],
      [1, 'Bottom plate', "4'"],
      [2, 'Top plate', "4'"],
    ]);
    expect(list.totals).toEqual([{ stock: '2×4', inches: 4 * 92.625 + 3 * 48 }]);
    expect(cutListText('My wall', list)).toContain(`4 x Stud (2×4): 7' 8 5/8"`);
  });
});

describe('history', () => {
  it('merges a drag into one undo step, always working from where it began', () => {
    const minus = (by: number) => (n: number) => n - by;
    let h = edit(startHistory(10), minus(1));
    h = edit(h, minus(6), true);
    h = edit(h, minus(2), true);
    expect(h.present).toBe(8);
    expect(undo(h).present).toBe(10);
  });

  it('undoes, redoes and forgets the future after a new edit', () => {
    let h = push(push(startHistory(1), 2), 3);
    h = undo(undo(h));
    expect(h.present).toBe(1);
    h = redo(h);
    expect(h.present).toBe(2);
    expect(redo(push(h, 9)).present).toBe(9);
  });
});
