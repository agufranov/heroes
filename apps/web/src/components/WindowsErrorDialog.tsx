import { useEffect, useRef } from "react";

interface WindowsErrorDialogProps {
  open: boolean;
  onClose: () => void;
}

export function WindowsErrorDialog({ open, onClose }: WindowsErrorDialogProps) {
  const okButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    okButton.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div className="win98-modal-layer">
      <section className="win98-dialog" role="alertdialog" aria-modal="true" aria-labelledby="win98-error-title" aria-describedby="win98-error-message">
        <header className="win98-dialog__titlebar">
          <strong id="win98-error-title">Heroes III</strong>
          <button onClick={onClose} aria-label="Закрыть">×</button>
        </header>
        <div className="win98-dialog__body">
          <span className="win98-error-icon" aria-hidden="true"><i /><i /></span>
          <p id="win98-error-message">Вставьте оригинальный CD Heroes III, чтобы играть</p>
        </div>
        <button ref={okButton} className="win98-dialog__ok" onClick={onClose}>OK</button>
      </section>
    </div>
  );
}
