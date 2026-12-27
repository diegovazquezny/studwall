/** Helpers for reading untrusted JSON from localStorage and backup files. */

export type Json = Record<string, unknown>;

export const isObject = (v: unknown): v is Json =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export const text = (v: unknown, fallback: string) =>
  typeof v === 'string' && v.trim() ? v.slice(0, 120) : fallback;

export function number(v: unknown, min: number, max: number): number | null {
  return typeof v === 'number' && Number.isFinite(v)
    ? Math.max(min, Math.min(max, v))
    : null;
}
