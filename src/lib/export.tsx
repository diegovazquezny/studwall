import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { Drawing } from '../components/Drawing';
import { RoomDrawing, type RoomDrawingOptions } from '../components/RoomDrawing';
import { WALL_THICKNESS } from './furniture';
import type { Item, Project, Room, Wall } from './types';

export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const fileName = (text: string) =>
  text.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'studwall';

export function projectBlob(project: Project): Blob {
  return new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
}

/** Redraws the wall at print size, so the picture doesn't depend on the current zoom. */
export function wallImage(wall: Wall, items: Item[], dimensions: boolean): Promise<Blob> {
  const scale = Math.max(2, Math.min(12, 1600 / wall.width, 1600 / wall.height));
  const margin = { x: 40, top: 24, bottom: 48 };
  return drawImage(
    Math.ceil(wall.width * scale + margin.x * 2),
    Math.ceil(wall.height * scale + margin.top + margin.bottom),
    <Drawing
      wall={wall}
      items={items}
      dimensions={dimensions}
      view={{ scale, x: margin.x, y: margin.top }}
    />,
  );
}

/** The same for a room, with space for its walls and any doors that swing outward. */
export function roomImage(room: Room, options: RoomDrawingOptions): Promise<Blob> {
  const around = Math.max(
    WALL_THICKNESS,
    ...room.items.filter((i) => i.outward).map((i) => i.w + WALL_THICKNESS),
  );
  const scale = Math.max(
    1.5,
    Math.min(12, 1600 / (room.width + around * 2), 1600 / (room.length + around * 2)),
  );
  const margin = around * scale + 44;
  return drawImage(
    Math.ceil(room.width * scale + margin * 2),
    Math.ceil(room.length * scale + margin * 2),
    <RoomDrawing room={room} {...options} view={{ scale, x: margin, y: margin }} />,
  );
}

async function drawImage(
  width: number,
  height: number,
  drawing: ReactNode,
): Promise<Blob> {
  const host = document.createElement('div');
  const root = createRoot(host);
  flushSync(() => {
    root.render(
      <svg xmlns="http://www.w3.org/2000/svg" width={width} height={height}>
        <rect width={width} height={height} fill="#ffffff" />
        {drawing}
      </svg>,
    );
  });
  const svg = new XMLSerializer().serializeToString(host.firstElementChild as Element);
  root.unmount();

  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  const density = width * 2 <= 4096 && height * 2 <= 4096 ? 2 : 1;
  canvas.width = width * density;
  canvas.height = height * density;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No image'))), 'image/png');
  });
}
