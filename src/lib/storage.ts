import { readProject } from './project';
import type { Project } from './types';
import type { Unit } from './units';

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

const OPEN = 'studwall:open';

/** Remembers which wall or room was on screen, so a reload comes back to it. */
export function saveOpenSheet(id: string | null): void {
  try {
    if (id === null) store()?.removeItem(OPEN);
    else store()?.setItem(OPEN, id);
  } catch {
    // Only a convenience: the first wall opens instead.
  }
}

export function loadOpenSheet(): string | null {
  try {
    return store()?.getItem(OPEN) ?? null;
  } catch {
    return null;
  }
}

const UNITS = 'studwall:units';
/** Keeps choices working for the visit when the browser won't store them. */
const chosen: Record<string, Unit> = {};

function savedUnits(): Record<string, unknown> {
  try {
    const saved: unknown = JSON.parse(store()?.getItem(UNITS) ?? '{}');
    return typeof saved === 'object' && saved !== null
      ? (saved as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function loadUnit(field: string, fallback: Unit): Unit {
  const unit = chosen[field] ?? savedUnits()[field];
  return unit === 'in' || unit === 'ft' ? unit : fallback;
}

export function saveUnit(field: string, unit: Unit): void {
  try {
    const s = store();
    if (s) s.setItem(UNITS, JSON.stringify({ ...savedUnits(), [field]: unit }));
    else chosen[field] = unit;
  } catch {
    chosen[field] = unit;
  }
}
