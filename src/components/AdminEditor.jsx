import { useEffect, useRef } from "react";

const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]';

// Pop-up editor: full screen on phones, a side panel on larger screens. It sits
// on top of the list, so the list keeps its scroll position.
export default function AdminEditor({
  title,
  subtitle,
  formId,
  submitLabel,
  submitDisabled,
  onClose,
  alerts,
  children,
}) {
  const panelRef = useRef(null);

  // Move focus in on open (to the panel, not a field, so phones don't pop up
  // the keyboard) and back to the button that opened it on close.
  useEffect(() => {
    const opener = document.activeElement;
    panelRef.current?.focus({ preventScroll: true });
    document.documentElement.classList.add("admin-editor-open");
    return () => {
      document.documentElement.classList.remove("admin-editor-open");
      opener?.focus?.({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const fields = [...panelRef.current.querySelectorAll(FOCUSABLE)].filter(
        (el) => el.getClientRects().length > 0,
      );
      if (!fields.length) return;
      const first = fields[0];
      const last = fields[fields.length - 1];
      const current = document.activeElement;
      const outside =
        current === panelRef.current || !panelRef.current.contains(current);
      if (e.shiftKey && (outside || current === first)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (outside || current === last)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="admin-editor">
      <div className="admin-editor-backdrop" onClick={onClose} />
      <div
        ref={panelRef}
        className="admin-editor-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${formId}-title`}
        tabIndex={-1}
      >
        <div className="admin-editor-head">
          <div className="admin-editor-heading">
            <h2 id={`${formId}-title`}>{title}</h2>
            <p>{subtitle}</p>
          </div>
          <button
            type="button"
            className="admin-editor-close"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </div>
        <div className="admin-editor-body">{children}</div>
        <div className="admin-editor-foot">
          {alerts}
          <div className="admin-editor-actions">
            <button
              type="button"
              className="admin-btn admin-btn-secondary"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              form={formId}
              className="admin-btn admin-btn-primary"
              disabled={submitDisabled}
            >
              {submitLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
