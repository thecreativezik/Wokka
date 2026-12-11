"use client";
import { createContext, useCallback, useContext, useRef, useState } from "react";

type Toast = { text: string; tone: "ok" | "bad"; simulated: boolean };
const Ctx = createContext<(text: string, opts?: Partial<Omit<Toast, "text">>) => void>(() => {});

/** One toast at a time, bottom centre, gone after a few seconds. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((text: string, opts: Partial<Omit<Toast, "text">> = {}) => {
    setToast({ text, tone: opts.tone ?? "ok", simulated: opts.simulated ?? false });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 3200);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      {toast && (
        <div
          className={`toast ${toast.tone === "bad" ? "bad" : ""}`}
          role="status"
          key={toast.text}
        >
          {toast.text}
          {toast.simulated && <span className="badge t-sim">Simulated</span>}
        </div>
      )}
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
