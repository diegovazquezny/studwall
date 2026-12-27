import { WALL_THICKNESS } from './furniture';
import type { Extent, Point, Rect, Wall } from './types';

/** Where the wall's top-left corner sits on screen, and how many pixels an inch takes. */
export interface View {
  scale: number;
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export const RULER = 30;
export const ZOOM = { min: 0.3, max: 60 };

/** Leaves room for the tapes, the dimensions and the view buttons. */
export function fitView(wall: Extent, size: Size): View {
  // On a phone held sideways the buttons stack on the right instead of along the bottom.
  const short = size.height < 360;
  const PADDING = {
    left: RULER + 16,
    top: RULER + 16,
    right: short ? 84 : 30,
    bottom: short ? 36 : 68,
  };
  const w = Math.max(40, size.width - PADDING.left - PADDING.right);
  const h = Math.max(40, size.height - PADDING.top - PADDING.bottom);
  const scale = Math.min(w / wall.width, h / wall.height, 24);
  return {
    scale,
    x: PADDING.left + (w - wall.width * scale) / 2,
    y: PADDING.top + (h - wall.height * scale) / 2,
  };
}

export function toWall(view: View, wall: Wall, p: Point): Point {
  return {
    x: (p.x - view.x) / view.scale,
    y: wall.height - (p.y - view.y) / view.scale,
  };
}

export function toScreen(view: View, wall: Wall, r: Rect): Rect {
  return {
    x: view.x + r.x * view.scale,
    y: view.y + (wall.height - r.y - r.h) * view.scale,
    w: r.w * view.scale,
    h: r.h * view.scale,
  };
}

/** Zooms by a factor while keeping the point under the cursor or fingers still. */
export function zoomAt(view: View, at: Point, factor: number): View {
  const scale = Math.max(ZOOM.min, Math.min(ZOOM.max, view.scale * factor));
  const k = scale / view.scale;
  return { scale, x: at.x - (at.x - view.x) * k, y: at.y - (at.y - view.y) * k };
}

/** Like `fitView`, for a room: leaves room for the thickness of its walls all round. */
export function fitRoom(room: Extent, size: Size): View {
  const t = WALL_THICKNESS;
  const outer = { width: room.width + t * 2, height: room.height + t * 2 };
  const view = fitView(outer, size);
  return { ...view, x: view.x + t * view.scale, y: view.y + t * view.scale };
}
