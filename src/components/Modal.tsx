import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

/** Render it to open it; unmount it to close it. */
export function Modal(props: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        props.onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <div className="modal">
        <header className="panel-head">
          <h2 id={id}>{props.title}</h2>
          <button
            type="button"
            className="icon"
            aria-label="Close"
            onClick={props.onClose}
          >
            <X size={20} />
          </button>
        </header>
        {props.children}
      </div>
    </dialog>
  );
}
