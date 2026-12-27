import { Download, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import type { WallOptions } from '../lib/project';
import type { Project } from '../lib/types';
import { Modal } from './Modal';
import { NewWallForm } from './NewWallForm';

interface Props {
  current: Project;
  projects: Project[];
  onClose: () => void;
  onOpen: (project: Project) => void;
  onRename: (name: string) => void;
  onDelete: (id: string) => void;
  onCreate: (name: string, wall: Omit<WallOptions, 'name'>) => void;
  onBackup: () => void;
  onRestore: (file: File) => void;
}

export function ProjectsDialog(props: Props) {
  const { current, projects } = props;
  const [creating, setCreating] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  if (creating) {
    return (
      <Modal title="New project" onClose={props.onClose}>
        <NewWallForm
          nameLabel="Project name"
          defaultName="Untitled project"
          action="Create project"
          onCreate={props.onCreate}
        />
      </Modal>
    );
  }

  return (
    <Modal title="Projects" onClose={props.onClose}>
      <label className="field">
        Name of this project
        <input
          defaultValue={current.name}
          maxLength={60}
          onBlur={(e) => {
            const name = e.target.value.trim();
            if (name && name !== current.name) props.onRename(name);
            else e.target.value = current.name;
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
      </label>
      <ul className="project-list">
        {projects.map((p) => (
          <li key={p.id} aria-current={p.id === current.id || undefined}>
            <button type="button" className="project" onClick={() => props.onOpen(p)}>
              <strong>{p.name}</strong>
              <span>
                {p.walls.length === 1 ? '1 wall' : `${p.walls.length} walls`}
                {p.rooms.length > 0 &&
                  (p.rooms.length === 1 ? ', 1 room' : `, ${p.rooms.length} rooms`)}
                , edited{' '}
                {new Date(p.updatedAt).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
            </button>
            {confirming === p.id ? (
              <button
                type="button"
                className="button danger"
                onClick={() => {
                  setConfirming(null);
                  props.onDelete(p.id);
                }}
              >
                Delete for good
              </button>
            ) : (
              <button
                type="button"
                className="icon danger"
                aria-label={`Delete ${p.name}`}
                onClick={() => setConfirming(p.id)}
              >
                <Trash2 size={18} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="button primary wide"
        onClick={() => setCreating(true)}
      >
        New project
      </button>
      <div className="row">
        <button type="button" className="button" onClick={props.onBackup}>
          <Download size={16} /> Save backup file
        </button>
        <button type="button" className="button" onClick={() => file.current?.click()}>
          <Upload size={16} /> Open backup file
        </button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const picked = e.target.files?.[0];
            if (picked) props.onRestore(picked);
            e.target.value = '';
          }}
        />
      </div>
      <p className="hint">
        Projects are saved in this browser only. Save a backup file to move one to another
        device or keep it safe if you clear your browser data.
      </p>
    </Modal>
  );
}
