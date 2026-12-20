import {
  BoxSelect,
  FolderOpen,
  Image as ImageIcon,
  ListChecks,
  Maximize,
  Plus,
  Redo2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Canvas } from './components/Canvas';
import { CutListDialog } from './components/CutListDialog';
import { Inspector } from './components/Inspector';
import { Modal } from './components/Modal';
import { NewWallForm } from './components/NewWallForm';
import { PartsPanel } from './components/PartsPanel';
import { ProjectsDialog } from './components/ProjectsDialog';
import { WallPanel, type Settings } from './components/WallPanel';
import { download, fileName, projectBlob, wallImage } from './lib/export';
import {
  applyEdit,
  frameOpening,
  frameWall,
  resizeWall,
  unframeOpening,
} from './lib/framing';
import { bounds, keepInside } from './lib/geometry';
import { edit, redo, startHistory, undo, type History } from './lib/history';
import { PARTS, uid } from './lib/parts';
import {
  addPart,
  createProject,
  createStarterProject,
  createWall,
  duplicateItems,
  findFreeSpot,
  placePart,
  readProject,
} from './lib/project';
import {
  deleteProject,
  listProjects,
  loadCurrentProject,
  saveProject,
} from './lib/storage';
import type { Item, Kind, Point, Project, Wall } from './lib/types';
import { formatLength } from './lib/units';
import { fitView, RULER, toWall, zoomAt, type View } from './lib/view';

type DialogName = 'projects' | 'cutlist' | 'new-wall';

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.matches('input, select, textarea');

export function App() {
  const [history, setHistory] = useState<History<Project>>(() =>
    startHistory(loadCurrentProject() ?? createStarterProject()),
  );
  const project = history.present;
  const [wallId, setWallId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [selectMany, setSelectMany] = useState(false);
  const [settings, setSettings] = useState<Settings>({
    hidden: [],
    dimensions: true,
    grid: 1 / 16,
    snapToParts: true,
  });
  const [size, setSize] = useState({ width: 800, height: 600 });
  /** Null means "keep the whole wall in view", even as the window changes size. */
  const [ownView, setOwnView] = useState<View | null>(null);
  const [placing, setPlacing] = useState<{ kind: Kind; at: Point } | null>(null);
  const [dialog, setDialog] = useState<DialogName | null>(null);
  const [tab, setTab] = useState<'parts' | 'wall'>('parts');
  const [message, setMessage] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const stage = useRef<HTMLDivElement>(null);

  const wall = project.walls.find((w) => w.id === wallId) ?? (project.walls[0] as Wall);
  const view = ownView ?? fitView(wall, size);
  const visible = (item: Item) => !settings.hidden.includes(PARTS[item.kind].layer);
  const selected = wall.items.filter((i) => picked.includes(i.id) && visible(i));
  const selection = selected.map((i) => i.id);
  const snap = {
    grid: settings.grid,
    tolerance: settings.snapToParts ? Math.min(4, 9 / view.scale) : 0,
  };

  useEffect(() => {
    // Whether the browser accepted the write is only known after trying it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaveFailed(!saveProject(project));
  }, [project]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  function editProject(change: (p: Project) => Project, merge = false) {
    setHistory((h) => edit(h, (p) => ({ ...change(p), updatedAt: Date.now() }), merge));
  }

  /** Edits the open wall from its latest state; see `edit` for what merging does. */
  function changeWall(change: (w: Wall) => Wall, merge = false) {
    const { id } = wall;
    editProject(
      (p) => ({ ...p, walls: p.walls.map((w) => (w.id === id ? change(w) : w)) }),
      merge,
    );
  }

  function editWall(next: Wall) {
    editProject((p) => ({
      ...p,
      walls: p.walls.map((w) => (w.id === next.id ? next : w)),
    }));
  }

  function openProject(next: Project) {
    setHistory(startHistory(next));
    showWall(next.walls[0]?.id ?? null);
    setDialog(null);
  }

  function showWall(id: string | null) {
    setWallId(id);
    setPicked([]);
    setOwnView(null);
  }

  /* ---------- Parts ---------- */

  const patchItem = (id: string, patch: Partial<Item>, merge?: boolean) =>
    changeWall(
      (w) =>
        applyEdit(
          w,
          w.items.map((i) => (i.id === id ? keepInside({ ...i, ...patch }, w) : i)),
        ),
      merge,
    );

  function remove() {
    if (selection.length === 0) return;
    editWall(
      applyEdit(
        wall,
        wall.items.filter((i) => !selection.includes(i.id)),
      ),
    );
    setPicked([]);
  }

  function duplicate() {
    if (selection.length === 0) return;
    const result = duplicateItems(wall, selection);
    editWall(result.wall);
    setPicked(result.ids);
  }

  function nudge(dx: number, dy: number) {
    const box = bounds(selected);
    const to = keepInside({ ...box, x: box.x + dx, y: box.y + dy }, wall);
    const ids = new Set(selection);
    editWall(
      applyEdit(
        wall,
        wall.items.map((i) =>
          ids.has(i.id) ? { ...i, x: i.x + to.x - box.x, y: i.y + to.y - box.y } : i,
        ),
      ),
    );
  }

  function add(item: Item) {
    // A part on a hidden layer would vanish on arrival, so switch the layer back on.
    const { layer } = PARTS[item.kind];
    if (settings.hidden.includes(layer)) {
      setSettings({ ...settings, hidden: settings.hidden.filter((l) => l !== layer) });
    }
    editWall(addPart(wall, item));
    setPicked([item.id]);
    setSelectMany(false);
  }

  function tapPart(kind: Kind) {
    const middle = toWall(view, wall, { x: size.width / 2, y: size.height / 2 });
    const around = {
      x: Math.max(0, Math.min(wall.width, middle.x)),
      y: Math.max(0, Math.min(wall.height, middle.y)),
    };
    add(findFreeSpot(kind, around, wall, snap));
  }

  /** Where a dragged part would land, or null while it's off the canvas. */
  function ghostAt(kind: Kind, at: Point): Item | null {
    const box = stage.current?.getBoundingClientRect();
    if (!box) return null;
    const p = { x: at.x - box.left, y: at.y - box.top };
    if (p.x < 0 || p.y < 0 || p.x > box.width || p.y > box.height) return null;
    return placePart(kind, toWall(view, wall, p), wall, snap);
  }
  const [ghost, setGhost] = useState<Item | null>(null);

  function dragPart(kind: Kind, at: Point | null) {
    setPlacing(at && { kind, at });
    setGhost(at && ghostAt(kind, at));
  }

  function dropPart(kind: Kind, at: Point) {
    dragPart(kind, null);
    const item = ghostAt(kind, at);
    if (item) add(item);
  }

  function frameOne(id: string, framed: boolean) {
    const opening = wall.items.find((i) => i.id === id);
    if (!opening) return;
    editWall(framed ? frameOpening(wall, id) : unframeOpening(wall, opening));
  }

  /* ---------- Files ---------- */

  async function saveImage() {
    try {
      const blob = await wallImage(wall, wall.items.filter(visible), settings.dimensions);
      download(blob, `${fileName(`${project.name} ${wall.name}`)}.png`);
    } catch {
      setMessage("The picture couldn't be made. Try again, or take a screenshot.");
    }
  }

  async function restore(file: File) {
    let restored: Project | null = null;
    try {
      restored = readProject(JSON.parse(await file.text()));
    } catch {
      restored = null;
    }
    if (!restored) {
      setDialog(null);
      setMessage("That file isn't a Studwall backup, so nothing was opened.");
      return;
    }
    // Opening a backup never replaces a project you already have.
    const clash = listProjects().some((p) => p.id === restored.id);
    openProject(
      clash ? { ...restored, id: uid(), name: `${restored.name} (copy)` } : restored,
    );
    setMessage('Backup opened');
  }

  function removeProject(id: string) {
    deleteProject(id);
    if (id !== project.id) {
      setDialog(null);
      setMessage('Project deleted');
      return;
    }
    openProject(listProjects()[0] ?? createStarterProject());
    setMessage('Project deleted');
  }

  /* ---------- Keyboard ---------- */

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (isTyping(e.target) || dialog) return;
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    const act = (fn: () => void) => {
      e.preventDefault();
      fn();
    };
    if (mod && key === 'z') act(() => setHistory(e.shiftKey ? redo : undo));
    else if (mod && key === 'y') act(() => setHistory(redo));
    else if (mod && key === 'd') act(duplicate);
    else if (mod && key === 'a')
      act(() => setPicked(wall.items.filter(visible).map((i) => i.id)));
    else if (key === 'escape') setPicked([]);
    else if (selection.length > 0) {
      const step = e.shiftKey ? 12 : settings.grid;
      const arrows: Record<string, [number, number]> = {
        arrowleft: [-step, 0],
        arrowright: [step, 0],
        arrowup: [0, step],
        arrowdown: [0, -step],
      };
      const arrow = arrows[key];
      if (key === 'delete' || key === 'backspace') act(remove);
      else if (arrow) act(() => nudge(...arrow));
    }
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const zoom = (factor: number) =>
    setOwnView(
      zoomAt(view, { x: (size.width + RULER) / 2, y: (size.height + RULER) / 2 }, factor),
    );

  const wallPanel = (
    <WallPanel
      wall={wall}
      canDelete={project.walls.length > 1}
      settings={settings}
      onSettings={setSettings}
      onWall={(patch) => editWall({ ...wall, ...patch })}
      onResize={(size, merge) =>
        changeWall(
          (w) => resizeWall(w, size.width ?? w.width, size.height ?? w.height),
          merge,
        )
      }
      onFrame={() => editWall(frameWall(wall))}
      onClear={() => {
        editWall({ ...wall, items: [] });
        setMessage('Wall cleared. Undo brings it back.');
      }}
      onDelete={() => {
        editProject((p) => ({ ...p, walls: p.walls.filter((w) => w.id !== wall.id) }));
        showWall(null);
        setMessage(`${wall.name} deleted. Undo brings it back.`);
      }}
      onSelectOutside={setPicked}
    />
  );

  return (
    <div className="app" data-tab={tab} data-selected={selected.length > 0 || undefined}>
      <header className="topbar">
        <button
          type="button"
          className="project-button"
          onClick={() => setDialog('projects')}
        >
          <FolderOpen size={18} aria-hidden="true" />
          <span>{project.name}</span>
        </button>
        <div className="actions">
          <button
            type="button"
            className="icon"
            aria-label="Undo"
            disabled={history.past.length === 0}
            onClick={() => setHistory(undo)}
          >
            <Undo2 size={20} />
          </button>
          <button
            type="button"
            className="icon"
            aria-label="Redo"
            disabled={history.future.length === 0}
            onClick={() => setHistory(redo)}
          >
            <Redo2 size={20} />
          </button>
          <button
            type="button"
            className="button collapse"
            aria-label="Cut list"
            onClick={() => setDialog('cutlist')}
          >
            <ListChecks size={18} /> <span>Cut list</span>
          </button>
          <button
            type="button"
            className="button collapse"
            aria-label="Save image"
            onClick={saveImage}
          >
            <ImageIcon size={18} /> <span>Save image</span>
          </button>
        </div>
      </header>

      <nav className="walls" aria-label="Walls">
        {project.walls.map((w) => (
          <button
            key={w.id}
            type="button"
            aria-current={w.id === wall.id || undefined}
            onClick={() => showWall(w.id)}
          >
            {w.name}{' '}
            <span>
              {formatLength(w.width)} × {formatLength(w.height)}
            </span>
          </button>
        ))}
        <button type="button" className="add-wall" onClick={() => setDialog('new-wall')}>
          <Plus size={16} /> Add wall
        </button>
      </nav>

      <div className="dock-tabs" role="group" aria-label="Panel">
        <button
          type="button"
          aria-pressed={tab === 'parts'}
          onClick={() => setTab('parts')}
        >
          Parts
        </button>
        <button
          type="button"
          aria-pressed={tab === 'wall'}
          onClick={() => setTab('wall')}
        >
          Wall
        </button>
      </div>

      <aside className="side-parts" aria-label="Parts">
        <PartsPanel onTap={tapPart} onDrag={dragPart} onDrop={dropPart} />
      </aside>

      <main className="stage" ref={stage}>
        <Canvas
          key={wall.id}
          wall={wall}
          visible={visible}
          selection={selection}
          onSelect={setPicked}
          onCommit={editWall}
          view={view}
          onView={setOwnView}
          size={size}
          onSize={setSize}
          snap={{ ...snap, tolerance: Math.min(snap.tolerance, 1.5, 5 / view.scale) }}
          dimensions={settings.dimensions}
          selectMany={selectMany}
          ghost={ghost}
        />
        {wall.items.length === 0 && !ghost && (
          <div className="empty">
            <p>This wall is bare. Drag a part onto it, or start with the framing.</p>
            <button
              type="button"
              className="button primary"
              onClick={() => editWall(frameWall(wall))}
            >
              Frame wall
            </button>
          </div>
        )}
        <div className="view-tools" role="group" aria-label="View">
          <button
            type="button"
            aria-label="Select several"
            title="Select several"
            aria-pressed={selectMany}
            onClick={() => setSelectMany(!selectMany)}
          >
            <BoxSelect size={20} />
          </button>
          <button type="button" aria-label="Zoom in" onClick={() => zoom(1.4)}>
            <ZoomIn size={20} />
          </button>
          <button type="button" aria-label="Zoom out" onClick={() => zoom(1 / 1.4)}>
            <ZoomOut size={20} />
          </button>
          <button
            type="button"
            aria-label="Fit wall in view"
            title="Fit wall in view"
            onClick={() => setOwnView(null)}
          >
            <Maximize size={20} />
          </button>
        </div>
        {saveFailed && (
          <p className="toast error" role="alert">
            This browser won&apos;t save your work. Open Projects and save a backup file
            before you leave.
          </p>
        )}
        {message && !saveFailed && (
          <p className="toast" role="status">
            {message}
          </p>
        )}
      </main>

      <aside className="side-details" aria-label="Details">
        {selected.length > 0 ? (
          <Inspector
            wall={wall}
            items={selected}
            step={settings.grid}
            onChange={patchItem}
            onFrame={frameOne}
            onDuplicate={duplicate}
            onDelete={remove}
            onClose={() => setPicked([])}
          />
        ) : (
          wallPanel
        )}
      </aside>

      {placing && !ghost && (
        <div
          className="drag-chip"
          style={{ transform: `translate(${placing.at.x}px, ${placing.at.y}px)` }}
        >
          {PARTS[placing.kind].name}
        </div>
      )}

      {dialog === 'projects' && (
        <ProjectsDialog
          current={project}
          projects={listProjects()}
          onClose={() => setDialog(null)}
          onOpen={openProject}
          onRename={(name) => editProject((p) => ({ ...p, name }))}
          onDelete={removeProject}
          onCreate={(name, options) =>
            openProject(createProject(name, { ...options, name: 'Wall 1' }))
          }
          onBackup={() =>
            download(projectBlob(project), `${fileName(project.name)}.studwall.json`)
          }
          onRestore={restore}
        />
      )}
      {dialog === 'cutlist' && (
        <CutListDialog project={project} wall={wall} onClose={() => setDialog(null)} />
      )}
      {dialog === 'new-wall' && (
        <Modal title="Add wall" onClose={() => setDialog(null)}>
          <NewWallForm
            nameLabel="Wall name"
            defaultName={`Wall ${project.walls.length + 1}`}
            action="Add wall"
            onCreate={(name, options) => {
              const next = createWall({ ...options, name });
              editProject((p) => ({ ...p, walls: [...p.walls, next] }));
              showWall(next.id);
              setDialog(null);
            }}
          />
        </Modal>
      )}
    </div>
  );
}
