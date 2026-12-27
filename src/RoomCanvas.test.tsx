import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { loadCurrentProject } from './lib/storage';
import type { RoomItem } from './lib/types';

const room = () => loadCurrentProject()?.rooms[0];
const item = () => room()?.items[0] as RoomItem;
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const field = (name: string) => screen.getByRole('textbox', { name });
const canvas = () => screen.getByRole('application');

beforeEach(() => {
  // jsdom has no layout, and the drawing is scaled to fit its box.
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
});

/** Where the drawing puts the room, read from the page. */
function view() {
  const g = canvas().querySelector('svg g g');
  const [x, y, scale] = (g?.getAttribute('transform')?.match(/-?[\d.]+/g) ?? []).map(
    Number,
  ) as [number, number, number];
  return { x, y, scale };
}

function drag(target: Element, inches: { x: number; y: number }, by: [number, number]) {
  const v = view();
  const from = { clientX: v.x + inches.x * v.scale, clientY: v.y + inches.y * v.scale };
  const mouse = { pointerId: 1, pointerType: 'mouse', button: 0 };
  fireEvent.pointerDown(target, { ...mouse, ...from });
  const to = { clientX: from.clientX + by[0], clientY: from.clientY + by[1] };
  fireEvent.pointerMove(canvas(), { ...mouse, ...to });
  fireEvent.pointerUp(canvas(), { ...mouse, ...to });
}

const handle = (name: string) =>
  canvas().querySelector(`[data-handle=${name}] circle`) as Element;

/** A point on a handle, clear of the item itself. */
const beside = () => ({ x: item().x + item().w / 2 + 14 / view().scale, y: item().y });
const inFront = () => ({ x: item().x, y: item().y + item().d / 2 + 48 / view().scale });

async function openRoom(add?: string) {
  const user = userEvent.setup();
  render(<App />);
  await user.click(button('Add room'));
  const dialog = within(screen.getByRole('dialog'));
  await user.click(dialog.getByRole('button', { name: 'Add room' }));
  if (add) await user.click(button(add));
  return user;
}

describe('dragging in a room', () => {
  it('keeps a label still being typed when the drag starts', async () => {
    const user = await openRoom('Circle');
    await user.type(field('Label'), 'Christmas tree');
    const { x } = item();
    drag(canvas(), item(), [60, 0]);
    expect(item().label).toBe('Christmas tree');
    expect(item().x).toBeGreaterThan(x);
  });

  it('resizes from a size still being typed', async () => {
    const user = await openRoom('Desk');
    await user.clear(field('Depth'));
    await user.type(field('Depth'), '40');
    drag(handle('right'), beside(), [40, 0]);
    expect(item().d).toBe(40);
    expect(item().w).toBeGreaterThan(60);
  });

  it('ignores a twitch on a handle, so exact measurements survive a click', async () => {
    const user = await openRoom('Desk');
    await user.clear(field('Width'));
    await user.type(field('Width'), '60 5/16{Enter}');
    drag(handle('right'), beside(), [1, 1]);
    drag(handle('turn'), inFront(), [1, 1]);
    expect(item()).toMatchObject({ w: 60.3125, angle: 0 });
    drag(handle('turn'), inFront(), [-200, 0]);
    expect(item().angle).toBeGreaterThan(0);

    await user.keyboard('{Escape}');
    await user.clear(field('Width'));
    await user.type(field('Width'), `12' 3 1/2"{Enter}`);
    drag(handle('width'), { x: 147.5, y: 10 }, [1, 0]);
    expect(room()?.width).toBe(147.5);
    drag(handle('width'), { x: 147.5, y: 10 }, [60, 0]);
    expect(room()?.width).toBeGreaterThan(155);
  });

  it('moves a tiny item even where a handle reaches over it', async () => {
    await openRoom('Table lamp');
    const { x, w } = item();
    drag(handle('right'), item(), [50, 0]);
    expect(item().w).toBe(w);
    expect(item().x).toBeGreaterThan(x);
  });
});

describe('details of things that are too big', () => {
  it('leaves a car its real size when its field is only visited', async () => {
    const user = await openRoom('Car');
    expect(screen.getByText("This doesn't fit in the room.")).toBeTruthy();
    await user.click(field('Depth'));
    await user.tab();
    await user.click(button('Show depth in feet'));
    expect(item().d).toBe(190);
  });

  it('says a garage door is too wide instead of narrowing it', async () => {
    const user = await openRoom('Garage door');
    expect(screen.getByText(/Too wide for this wall/)).toBeTruthy();
    await user.click(field('Width'));
    await user.click(field('From left corner'));
    await user.tab();
    expect(item().w).toBe(192);
  });
});

it('keeps redo when turning only a door, which cannot turn', async () => {
  const user = await openRoom('Door');
  await user.click(button('Desk'));
  await user.click(button('Undo'));
  await user.keyboard('{Control>}a{/Control}r');
  expect(button('Redo').disabled).toBe(false);
  await user.click(button('Redo'));
  expect(room()?.items).toHaveLength(2);
});
