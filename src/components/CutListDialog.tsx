import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { buildCutList, cutListText, type CutRow } from '../lib/cutlist';
import type { Project, Wall } from '../lib/types';
import { formatLength } from '../lib/units';
import { Modal } from './Modal';

interface Props {
  project: Project;
  wall: Wall;
  onClose: () => void;
}

export function CutListDialog({ project, wall, onClose }: Props) {
  const [all, setAll] = useState(false);
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null);
  const list = buildCutList(all ? project.walls : [wall]);
  const title = all ? project.name : `${project.name}: ${wall.name}`;
  const empty = list.lumber.length + list.other.length === 0;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(cutListText(title, list));
      setCopied('yes');
    } catch {
      setCopied('failed');
    }
  };

  return (
    <Modal title="Cut list" onClose={onClose}>
      {project.walls.length > 1 && (
        <div className="segmented" role="group" aria-label="Walls to include">
          <button type="button" aria-pressed={!all} onClick={() => setAll(false)}>
            {wall.name}
          </button>
          <button type="button" aria-pressed={all} onClick={() => setAll(true)}>
            All walls
          </button>
        </div>
      )}
      {empty ? (
        <p>Nothing to cut yet. Add some parts to the wall first.</p>
      ) : (
        <>
          <Rows rows={list.lumber} caption="Lumber" />
          <Rows rows={list.other} caption="Everything else" />
          {list.totals.length > 0 && (
            <p>
              Total length:{' '}
              {list.totals
                .map((t) => `${formatLength(t.inches)} of ${t.stock}`)
                .join(', ')}
            </p>
          )}
          <p className="hint">
            Each part counts once, as drawn. Headers are usually built from two or more
            boards, so multiply those. No allowance is made for waste.
          </p>
          <button type="button" className="button primary wide" onClick={copy}>
            {copied === 'yes' ? <Check size={16} /> : <Copy size={16} />}
            {copied === 'yes' ? 'Copied' : 'Copy cut list'}
          </button>
          {copied === 'failed' && (
            <p className="field-error">
              Your browser blocked copying. Select the list and copy it by hand.
            </p>
          )}
        </>
      )}
    </Modal>
  );
}

function Rows({ rows, caption }: { rows: CutRow[]; caption: string }) {
  if (rows.length === 0) return null;
  return (
    <table>
      <caption>{caption}</caption>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key}>
            <td className="count">{r.count}</td>
            <td>
              {r.name} {r.material && <span className="muted">{r.material}</span>}
            </td>
            <td className="size">{r.size}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
