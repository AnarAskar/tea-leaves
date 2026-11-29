import { useState, useEffect } from "react";
import { supabase, supabaseConfigured } from "../utils/supabaseClient";
import { checkStaffPin } from "../utils/staffDevice";
import { NUM_TABLES } from "../constants/config";

const range = (n) => Array.from({ length: n }, (_, i) => i + 1);

// Content of the staff modal in MenuApp: PIN (first time only), then the table list.
// Styling (m-*, staff-*) lives in MenuApp's stylesheet.
// The PIN is asked once, when the device is turned into the staff iPad
// (`unlocked` is false). After that the table list opens straight away.
export default function StaffTablePicker({ t, currentTable, unlocked, onUnlock, onPick }) {
  const [step, setStep] = useState(unlocked ? "tables" : "pin"); // "pin" | "tables"
  const [pin, setPin] = useState("");
  const [wrong, setWrong] = useState(false);
  // Tables that have QR codes in the admin panel; falls back to 1..NUM_TABLES.
  const [tables, setTables] = useState(() => range(NUM_TABLES));

  useEffect(() => {
    if (!supabaseConfigured) return;
    let active = true;
    supabase
      .from("tables")
      .select("number")
      .order("number")
      .then(({ data }) => {
        if (active && data && data.length) setTables(data.map((r) => r.number));
      });
    return () => {
      active = false;
    };
  }, []);

  const submitPin = (e) => {
    e.preventDefault();
    if (checkStaffPin(pin)) {
      setWrong(false);
      onUnlock();
      setStep("tables");
    } else {
      setWrong(true);
      setPin("");
    }
  };

  if (step === "pin") {
    return (
      <form onSubmit={submitPin}>
        <div className="m-title">{t.staffPinTitle}</div>
        <input
          className="m-input"
          type="password"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          placeholder={t.staffPinPlaceholder}
          value={pin}
          onChange={(e) => {
            setPin(e.target.value);
            setWrong(false);
          }}
        />
        {wrong && <div className="staff-err">{t.staffPinWrong}</div>}
        <button className="m-send-btn" type="submit" disabled={!pin}>
          {t.staffContinue}
        </button>
      </form>
    );
  }

  return (
    <>
      <div className="m-title">{t.staffPickTable}</div>
      <div className="staff-tables">
        {tables.map((n) => (
          <button
            key={n}
            type="button"
            className={`staff-tbl${n === currentTable ? " sel" : ""}`}
            onClick={() => onPick(n)}
          >
            {n}
          </button>
        ))}
      </div>
    </>
  );
}
