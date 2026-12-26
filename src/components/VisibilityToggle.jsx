import { useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useTapAway } from "../hooks/useTapAway";

// A double tap on the label must not reach the confirm button.
const CONFIRM_DELAY_MS = 500;

// Live/Hidden label in the item list. The first tap only asks; the item changes
// when the question is confirmed. Tapping elsewhere cancels.
export default function VisibilityToggle({ name, visible, onSave }) {
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const openedAt = useRef(0);
  const boxRef = useRef(null);

  const cancel = () => {
    if (!savingRef.current) setAsking(false);
  };
  useTapAway(boxRef, asking, cancel);

  if (!asking) {
    const Icon = visible ? Eye : EyeOff;
    return (
      <button
        type="button"
        className="admin-visibility-btn"
        onClick={() => {
          openedAt.current = Date.now();
          setAsking(true);
        }}
        aria-label={
          visible
            ? `${name} is live. Hide from customers`
            : `${name} is hidden. Show to customers`
        }
        title={visible ? "Hide from customers" : "Show to customers"}
      >
        <span
          className={`admin-badge ${visible ? "admin-badge-live" : "admin-badge-hidden"}`}
        >
          <Icon size={13} aria-hidden="true" />
          {visible ? "Live" : "Hidden"}
        </span>
      </button>
    );
  }

  const confirm = async () => {
    if (savingRef.current || Date.now() - openedAt.current < CONFIRM_DELAY_MS) {
      return;
    }
    savingRef.current = true;
    setSaving(true);
    const saved = await onSave(!visible);
    savingRef.current = false;
    setSaving(false);
    if (saved) setAsking(false);
  };

  const question = visible
    ? `Hide ${name} from customers?`
    : `Show ${name} to customers?`;

  return (
    <div
      ref={boxRef}
      className="admin-visibility-ask"
      role="group"
      aria-label={question}
      onKeyDown={(e) => {
        if (e.key === "Escape") cancel();
      }}
    >
      <div className="admin-visibility-question">{question}</div>
      <div className="admin-visibility-actions">
        <button
          type="button"
          className={`admin-btn ${visible ? "admin-btn-danger" : "admin-btn-primary"}`}
          onClick={confirm}
          disabled={saving}
        >
          {saving ? "Saving…" : visible ? "Yes, hide it" : "Yes, show it"}
        </button>
        <button
          type="button"
          className="admin-btn admin-btn-secondary"
          onClick={cancel}
          disabled={saving}
          autoFocus
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
