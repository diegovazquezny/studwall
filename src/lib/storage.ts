import { readProject } from './project';
import type { Project } from './types';

/** Each project has its own key, so two open tabs don't overwrite each other's work. */
const PREFIX = 'studwall:project:';
const CURRENT = 'studwall:current';

function store(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null; // Blocked by the browser, e.g. in a strict private window.
  }
}

/** Returns false when the browser refuses to save. */
export function saveProject(project: Project): boolean {
  try {
    const s = store();
    if (!s) return false;
    s.setItem(PREFIX + project.id, JSON.stringify(project));
    s.setItem(CURRENT, project.id);
    return true;
  } catch {
    return false;
  }
}

/** All saved projects, most recently edited first. Unreadable entries are skipped. */
export function listProjects(): Project[] {
  const projects: Project[] = [];
  try {
    const s = store();
    if (!s) return [];
    for (let i = 0; i < s.length; i += 1) {
      const key = s.key(i);
      if (!key?.startsWith(PREFIX)) continue;
      try {
        const project = readProject(JSON.parse(s.getItem(key) ?? ''));
        if (project) projects.push(project);
      } catch {
        // Leave the damaged entry alone; it may still be recoverable by hand.
      }
    }
  } catch {
    return [];
  }
  return projects.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function loadCurrentProject(): Project | null {
  const projects = listProjects();
  let id: string | null = null;
  try {
    id = store()?.getItem(CURRENT) ?? null;
  } catch {
    id = null;
  }
  return projects.find((p) => p.id === id) ?? projects[0] ?? null;
}

export function deleteProject(id: string): void {
  try {
    store()?.removeItem(PREFIX + id);
  } catch {
    // Nothing was stored, so there is nothing to remove.
  }
}
