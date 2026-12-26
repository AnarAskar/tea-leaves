import { useEffect, useRef } from "react";

// While `active`, calls `onAway` when the user taps or tabs outside `ref`.
// Scrolling a touch screen ends in `pointercancel` rather than `pointerup`, so
// swiping the page doesn't count as a tap.
export function useTapAway(ref, active, onAway) {
  const latest = useRef(onAway);
  useEffect(() => {
    latest.current = onAway;
  });

  useEffect(() => {
    if (!active) return;
    const isOutside = (target) => !ref.current?.contains(target);
    let pressedOutside = false;
    const onDown = (e) => {
      pressedOutside = isOutside(e.target);
    };
    const onUp = (e) => {
      if (pressedOutside && isOutside(e.target)) latest.current();
    };
    const onFocusIn = (e) => {
      if (isOutside(e.target)) latest.current();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [ref, active]);
}
