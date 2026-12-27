import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { FURNITURE, FURNITURE_GROUPS } from '../lib/furniture';
import {
  addItem,
  duplicateInRoom,
  extent,
  findSpot,
  nudgeItems,
  placeItem,
  resizeRoom,
  restack,
  turnItems,
} from '../lib/room';
import type { Point, Room, RoomItem, RoomKind } from '../lib/types';
import { fitRoom, type Size, type View } from '../lib/view';
import { FurnitureIcon } from './FurnitureShape';
import { PartsPanel } from './PartsPanel';
import { RoomCanvas } from './RoomCanvas';
import { RoomInspector } from './RoomInspector';
import { RoomPanel, type RoomSettings } from './RoomPanel';
import { ViewTools } from './ViewTools';

interface Props {
  room: Room;
  /** Edits the room from its latest state; see `edit` in history for merging. */
  onChange: (change: (room: Room) => Room, merge?: boolean) => void;
  onDelete: () => void;
  onMessage: (message: string) => void;
  picked: string[];
  onPick: (ids: string[]) => void;
  settings: RoomSettings;
  onSettings: (s: RoomSettings) => void;
  size: Size;
  onSize: (size: Size) => void;
  ownView: View | null;
  onView: (view: View | null) => void;
  /** True while a dialog is open or someone is typing, when keys mean something else. */
  ignoreKey: (e: KeyboardEvent) => boolean;
  /** Messages shown over the drawing. */
  children: ReactNode;
}

/** The furniture list, the top-down drawing and the details for one room. */
export function RoomEditor(props: Props) {
  const { room, onChange, picked, onPick, settings, onSettings, size } = props;
  const [selectMany, setSelectMany] = useState(false);
  const [placing, setPlacing] = useState<{ kind: RoomKind; at: Point } | null>(null);
  const [ghost, setGhost] = useState<RoomItem | null>(null);
  const stage = useRef<HTMLDivElement>(null);

  const view = props.ownView ?? fitRoom(extent(room), size);
  const selected = room.items.filter((i) => picked.includes(i.id));
  const selection = selected.map((i) => i.id);
  const snap = {
    grid: settings.grid,
    tolerance: settings.snapToItems ? Math.min(4, 7 / view.scale) : 0,
  };

  function add(item: RoomItem) {
    onChange((r) => addItem(r, item));
    onPick([item.id]);
    setSelectMany(false);
  }

  function tap(kind: RoomKind) {
    const inRoom = (v: number, max: number) => Math.max(0, Math.min(max, v));
    const middle = {
      x: inRoom((size.width / 2 - view.x) / view.scale, room.width),
      y: inRoom((size.height / 2 - view.y) / view.scale, room.length),
    };
    add(findSpot(kind, middle, room, snap));
  }

  /** Where a dragged item would land, or null while it's off the canvas. */
  function ghostAt(kind: RoomKind, at: Point): RoomItem | null {
    const box = stage.current?.getBoundingClientRect();
    if (!box) return null;
    const p = { x: at.x - box.left, y: at.y - box.top };
    if (p.x < 0 || p.y < 0 || p.x > box.width || p.y > box.height) return null;
    const inches = { x: (p.x - view.x) / view.scale, y: (p.y - view.y) / view.scale };
    return placeItem(kind, inches, room, snap);
  }

  function drag(kind: RoomKind, at: Point | null) {
    setPlacing(at && { kind, at });
    setGhost(at && ghostAt(kind, at));
  }

  function drop(kind: RoomKind, at: Point) {
    drag(kind, null);
    const item = ghostAt(kind, at);
    if (item) add(item);
  }

  function remove() {
    onChange((r) => ({ ...r, items: r.items.filter((i) => !selection.includes(i.id)) }));
    onPick([]);
  }

  function duplicate() {
    const result = duplicateInRoom(room, selection);
    onChange(() => result.room);
    onPick(result.ids);
  }

  const turn = () => onChange((r) => turnItems(r, selection, 90));

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (props.ignoreKey(e)) return;
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    const act = (fn: () => void) => {
      e.preventDefault();
      fn();
    };
    if (mod && key === 'a') act(() => onPick(room.items.map((i) => i.id)));
    else if (key === 'escape') onPick([]);
    else if (selection.length === 0) return;
    else if (mod && key === 'd') act(duplicate);
    else if (mod) return;
    else if (key === 'delete' || key === 'backspace') act(remove);
    else if (key === 'r') act(turn);
    else {
      const step = e.shiftKey ? 12 : settings.grid;
      const arrows: Record<string, Point> = {
        arrowleft: { x: -step, y: 0 },
        arrowright: { x: step, y: 0 },
        arrowup: { x: 0, y: -step },
        arrowdown: { x: 0, y: step },
      };
      const by = arrows[key];
      if (by) act(() => onChange((r) => nudgeItems(r, selection, by)));
    }
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  return (
    <>
      <aside className="side-parts" aria-label="Furniture">
        <PartsPanel
          groups={FURNITURE_GROUPS}
          nameOf={(kind) => FURNITURE[kind].name}
          icon={(kind) => <FurnitureIcon kind={kind} />}
          target="room"
          onTap={tap}
          onDrag={drag}
          onDrop={drop}
        />
      </aside>

      <main className="stage" ref={stage}>
        <RoomCanvas
          room={room}
          selection={selection}
          onSelect={onPick}
          onCommit={(next) => onChange(() => next)}
          view={view}
          onView={props.onView}
          size={size}
          onSize={props.onSize}
          snap={snap}
          drawing={settings}
          selectMany={selectMany}
          ghost={ghost}
        />
        {room.items.length === 0 && !ghost && (
          <div className="empty">
            <p>
              This room is empty. Drag in a door, some furniture, or a plain shape for
              anything that isn&apos;t listed.
            </p>
          </div>
        )}
        <ViewTools
          view={view}
          size={size}
          onView={props.onView}
          selectMany={selectMany}
          onSelectMany={setSelectMany}
          fitLabel="Fit room in view"
        />
        {props.children}
      </main>

      <aside className="side-details" aria-label="Details">
        {selected.length > 0 ? (
          <RoomInspector
            room={room}
            items={selected}
            step={settings.grid}
            onChange={(id, change, merge) =>
              onChange(
                (r) => ({
                  ...r,
                  items: r.items.map((i) => (i.id === id ? change(i) : i)),
                }),
                merge,
              )
            }
            onTurn={turn}
            onRestack={(to) => onChange((r) => restack(r, selection, to))}
            onDuplicate={duplicate}
            onDelete={remove}
            onClose={() => onPick([])}
          />
        ) : (
          <RoomPanel
            room={room}
            settings={settings}
            onSettings={onSettings}
            onRename={(name) => onChange((r) => ({ ...r, name }))}
            onResize={(to, merge) => onChange((r) => resizeRoom(r, to), merge)}
            onClear={() => {
              onChange((r) => ({ ...r, items: [] }));
              props.onMessage('Room cleared. Undo brings it back.');
            }}
            onDelete={props.onDelete}
            onSelect={onPick}
          />
        )}
      </aside>

      {placing && !ghost && (
        <div
          className="drag-chip"
          style={{ transform: `translate(${placing.at.x}px, ${placing.at.y}px)` }}
        >
          {FURNITURE[placing.kind].name}
        </div>
      )}
    </>
  );
}
