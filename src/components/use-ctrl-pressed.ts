import { useEffect, useState } from "react";

export function useCtrlPressed() {
  const [pressed, setPressed] = useState(false);
  useEffect(() => {
    const sync = (event: KeyboardEvent) => {
      setPressed(event.ctrlKey);
    };
    const clear = () => setPressed(false);
    window.addEventListener("keydown", sync, true);
    window.addEventListener("keyup", sync, true);
    window.addEventListener("blur", clear);
    window.addEventListener("focus", clear);
    document.addEventListener("visibilitychange", clear);
    return () => {
      window.removeEventListener("keydown", sync, true);
      window.removeEventListener("keyup", sync, true);
      window.removeEventListener("blur", clear);
      window.removeEventListener("focus", clear);
      document.removeEventListener("visibilitychange", clear);
    };
  }, []);
  return pressed;
}
