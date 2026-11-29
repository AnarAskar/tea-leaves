// "Staff iPad" mode: a café-owned iPad that moves between tables. Staff turn
// the mode on once (open /?staff=1 and enter the PIN); after that they set the
// table from the menu header without the PIN. The device flag and the chosen
// table live in localStorage, so they survive reloads. There's deliberately no
// "turn off" button (too easy to tap by accident); to reset a device, clear
// the site's data (iOS: Settings → Safari → Advanced → Website Data).
//
// VITE_STAFF_PIN is baked into the client bundle like every VITE_ variable,
// so it only stops other devices from turning themselves into the staff iPad.
// It is not a security boundary: the order API accepts any table number.
export const STAFF_PIN = String(import.meta.env.VITE_STAFF_PIN || "").trim();
export const staffModeAvailable = STAFF_PIN !== "";

const DEVICE_KEY = "tl_staff_device";
const TABLE_KEY = "tl_staff_table";

// Old Safari private browsing throws on localStorage access.
function read(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Not persisted; the mode still works until the page reloads.
  }
}

export function checkStaffPin(pin) {
  return staffModeAvailable && String(pin).trim() === STAFF_PIN;
}

export function loadStaffDevice() {
  return staffModeAvailable && read(DEVICE_KEY) === "1";
}

export function saveStaffDevice(on) {
  write(DEVICE_KEY, on ? "1" : null);
  if (!on) write(TABLE_KEY, null);
}

export function loadStaffTable() {
  const n = Number(read(TABLE_KEY));
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function saveStaffTable(n) {
  write(TABLE_KEY, n ? String(n) : null);
}
