import { useRef, useState } from "react";
import { Pencil } from "lucide-react";
import { useTapAway } from "../hooks/useTapAway";

const iqd = (n) => `${Number(n).toLocaleString()} IQD`;

// Price in the item list. Tapping it opens a small in-row editor; the price
// only changes when Save (or Enter) is pressed. Tapping elsewhere cancels.
export default function PriceEditor({ name, price, onSave }) {
  const [draft, setDraft] = useState(null); // null = not editing
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const formRef = useRef(null);
  const editing = draft !== null;

  const cancel = () => {
    if (!savingRef.current) setDraft(null);
  };
  useTapAway(formRef, editing, cancel);

  if (!editing) {
    return (
      <button
        type="button"
        className="admin-price admin-price-btn"
        onClick={() => setDraft(String(price))}
        aria-label={`Change price of ${name}, now ${iqd(price)}`}
        title="Change price"
      >
        {iqd(price)}
        <Pencil size={13} aria-hidden="true" />
      </button>
    );
  }

  const changed = draft !== "" && Number(draft) !== price;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!changed || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    const saved = await onSave(Number(draft));
    savingRef.current = false;
    setSaving(false);
    if (saved) setDraft(null);
  };

  return (
    <form
      ref={formRef}
      className="admin-price-edit"
      onSubmit={handleSubmit}
      onKeyDown={(e) => {
        if (e.key === "Escape") cancel();
      }}
    >
      <div className="admin-price-edit-row">
        <input
          className="admin-input"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={9}
          autoFocus
          onFocus={(e) => e.target.select()}
          value={draft}
          onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
          disabled={saving}
          aria-label={`New price for ${name} in IQD`}
        />
        <button
          type="submit"
          className="admin-btn admin-btn-primary"
          disabled={!changed || saving}
        >
          {saving ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          className="admin-btn admin-btn-secondary"
          onClick={cancel}
          disabled={saving}
        >
          Cancel
        </button>
      </div>
      <div className="admin-price-edit-hint">
        {changed ? (
          <>
            {iqd(price)} → <strong>{iqd(draft)}</strong>
          </>
        ) : (
          `Now ${iqd(price)}`
        )}
      </div>
    </form>
  );
}
