import { useEffect, useRef } from "react";

// the browsers own dialog, so focus trapping, escape and the backdrop all come for free
export default function Dialog({ title, onClose, className = "", children }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref} className={`dialog ${className}`} aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()} // the dialog itself is only hit outside its content
    >
      <div className="dialog-body">
        <button type="button" className="close" aria-label="Close" onClick={onClose}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" /></svg>
        </button>
        {children}
      </div>
    </dialog>
  );
}
