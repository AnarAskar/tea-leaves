import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase, supabaseConfigured } from "../utils/supabaseClient";
import MenuApp from "../components/MenuApp";
import {
  staffModeAvailable,
  loadStaffDevice,
  saveStaffDevice,
  loadStaffTable,
  saveStaffTable,
} from "../utils/staffDevice";

export default function MenuPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const token = searchParams.get("t");
  const [tokenTable, setTokenTable] = useState(null);
  const [lang, setLang] = useState(searchParams.get("lang") || "en");

  // Staff iPad mode (see utils/staffDevice.js). /?staff=1 asks for the PIN
  // and, once it's right, marks this device as the staff iPad.
  const [staffDevice, setStaffDevice] = useState(loadStaffDevice);
  const [staffTable, setStaffTable] = useState(() =>
    loadStaffDevice() ? loadStaffTable() : null
  );
  const staffPrompt = staffModeAvailable && searchParams.get("staff") === "1";

  // On the staff iPad the table chosen by staff wins over any QR token.
  const tableNum = staffDevice && staffTable ? staffTable : tokenTable;

  const handleStaffUnlock = () => {
    if (!staffDevice) {
      saveStaffDevice(true);
      setStaffDevice(true);
    }
    if (searchParams.has("staff")) {
      setSearchParams((p) => { p.delete("staff"); return p; }, { replace: true });
    }
  };

  const handleStaffPickTable = (n) => {
    saveStaffTable(n);
    setStaffTable(n);
  };

  // Resolve the opaque table token to a table number. No token, an invalid
  // token, or unconfigured Supabase all leave tableNum null => browse-only.
  useEffect(() => {
    if (!token || !supabaseConfigured) return;
    let active = true;
    supabase
      .from("tables")
      .select("number")
      .eq("token", token)
      .maybeSingle()
      .then(({ data }) => {
        if (active) setTokenTable(data?.number ?? null);
      });
    return () => {
      active = false;
    };
  }, [token]);

  // Keep <html lang>/<dir> in sync with the chosen language for a11y + correct RTL.
  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = lang === "ar" || lang === "ku" ? "rtl" : "ltr";
    return () => {
      root.lang = "en";
      root.dir = "ltr";
    };
  }, [lang]);

  const handleChangeLang = (newLang) => {
    setLang(newLang);
    setSearchParams((p) => { p.set("lang", newLang); return p; }, { replace: true });
  };

  return (
    <MenuApp
      lang={lang}
      onChangeLang={handleChangeLang}
      tableNum={tableNum}
      staffMode={staffDevice}
      staffPrompt={staffPrompt}
      onStaffUnlock={handleStaffUnlock}
      onStaffPickTable={handleStaffPickTable}
    />
  );
}
