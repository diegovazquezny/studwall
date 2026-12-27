import { BoxSelect, Maximize, ZoomIn, ZoomOut } from 'lucide-react';
import { RULER, zoomAt, type Size, type View } from '../lib/view';

interface Props {
  view: View;
  size: Size;
  /** Null goes back to keeping everything in view. */
  onView: (view: View | null) => void;
  selectMany: boolean;
  onSelectMany: (on: boolean) => void;
  fitLabel: string;
}

export function ViewTools(props: Props) {
  const { view, size, onView, selectMany, onSelectMany, fitLabel } = props;
  const middle = { x: (size.width + RULER) / 2, y: (size.height + RULER) / 2 };
  const zoom = (factor: number) => onView(zoomAt(view, middle, factor));
  return (
    <div className="view-tools" role="group" aria-label="View">
      <button
        type="button"
        aria-label="Select several"
        title="Select several"
        aria-pressed={selectMany}
        onClick={() => onSelectMany(!selectMany)}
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
        aria-label={fitLabel}
        title={fitLabel}
        onClick={() => onView(null)}
      >
        <Maximize size={20} />
      </button>
    </div>
  );
}
