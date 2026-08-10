import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type PointerEventHandler, type RefObject } from "react";

interface WindowsErrorDialogProps {
  open: boolean;
  onInsert: () => void;
  onCancel: () => void;
}

interface DialogPosition { x: number; y: number }

function DialogContents({ ghost = false, onInsert, onCancel, insertButton, onPointerDown, onPointerMove, onPointerUp, onPointerCancel }: {
  ghost?: boolean;
  onInsert?: () => void;
  onCancel?: () => void;
  insertButton?: RefObject<HTMLButtonElement>;
  onPointerDown?: PointerEventHandler<HTMLElement>;
  onPointerMove?: PointerEventHandler<HTMLElement>;
  onPointerUp?: PointerEventHandler<HTMLElement>;
  onPointerCancel?: PointerEventHandler<HTMLElement>;
}) {
  return (
    <>
      <header
        className="win98-dialog__titlebar"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        <strong id={ghost ? undefined : "win98-error-title"}>Heroes III</strong>
        <button onClick={onCancel} aria-label="Закрыть" tabIndex={ghost ? -1 : undefined}>×</button>
      </header>
      <div className="win98-dialog__body">
        <span className="win98-error-icon" aria-hidden="true"><i /><i /></span>
        <p id={ghost ? undefined : "win98-error-message"}>Вставьте оригинальный CD Heroes III, чтобы играть</p>
      </div>
      <div className="win98-dialog__actions">
        <button ref={insertButton} className="win98-dialog__ok" onClick={onInsert} tabIndex={ghost ? -1 : undefined}>Вставить диск</button>
        <button className="win98-dialog__ok" onClick={onCancel} tabIndex={ghost ? -1 : undefined}>Отмена</button>
      </div>
    </>
  );
}

export function WindowsErrorDialog({ open, onInsert, onCancel }: WindowsErrorDialogProps) {
  const insertButton = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLElement>(null);
  const drag = useRef<{ pointerId: number; offsetX: number; offsetY: number } | null>(null);
  const onCancelRef = useRef(onCancel);
  const [position, setPosition] = useState<DialogPosition | null>(null);
  const [trails, setTrails] = useState<DialogPosition[]>([]);

  useEffect(() => { onCancelRef.current = onCancel; }, [onCancel]);

  useEffect(() => {
    if (!open) return;
    const width = dialog.current?.offsetWidth ?? Math.min(430, window.innerWidth - 28);
    const height = dialog.current?.offsetHeight ?? 190;
    setPosition({ x: Math.max(14, (window.innerWidth - width) / 2), y: Math.max(14, (window.innerHeight - height) / 2) });
    setTrails([]);
    insertButton.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancelRef.current();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  const startDrag = (event: ReactPointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("button") || !position) return;
    drag.current = { pointerId: event.pointerId, offsetX: event.clientX - position.x, offsetY: event.clientY - position.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveDialog = (event: ReactPointerEvent<HTMLElement>) => {
    if (drag.current?.pointerId !== event.pointerId || !position) return;
    const width = dialog.current?.offsetWidth ?? 430;
    const height = dialog.current?.offsetHeight ?? 190;
    const next = {
      x: Math.max(0, Math.min(window.innerWidth - width, event.clientX - drag.current.offsetX)),
      y: Math.max(0, Math.min(window.innerHeight - height, event.clientY - drag.current.offsetY)),
    };
    if (Math.hypot(next.x - position.x, next.y - position.y) >= 5) {
      setTrails((current) => [...current.slice(-13), position]);
      setPosition(next);
    }
  };

  const stopDrag = (event: ReactPointerEvent<HTMLElement>) => {
    if (drag.current?.pointerId === event.pointerId) drag.current = null;
  };

  if (!open) return null;

  return (
    <div className="win98-modal-layer">
      {trails.map((trail, index) => (
        <div key={index} className="win98-dialog win98-dialog--ghost" style={{ left: trail.x, top: trail.y }} aria-hidden="true">
          <DialogContents ghost />
        </div>
      ))}
      <section
        ref={dialog}
        className="win98-dialog"
        style={position ? { left: position.x, top: position.y } : undefined}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="win98-error-title"
        aria-describedby="win98-error-message"
      >
        <DialogContents
          onInsert={onInsert}
          onCancel={onCancel}
          insertButton={insertButton}
          onPointerDown={startDrag}
          onPointerMove={moveDialog}
          onPointerUp={stopDrag}
          onPointerCancel={stopDrag}
        />
      </section>
    </div>
  );
}
