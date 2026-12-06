import { createContext, useCallback, useContext, useRef, useState } from "react";

const ToastContext = createContext(() => {});

// toast("Saved!")  or  toast("Failed", "error")
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const id = useRef(0);

  const toast = useCallback((message, type = "success") => {
    const key = ++id.current;
    setItems((list) => [...list, { key, message, type }]);
    setTimeout(() => setItems((list) => list.map((t) => (t.key === key ? { ...t, leaving: true } : t))), 3200);
    setTimeout(() => setItems((list) => list.filter((t) => t.key !== key)), 3500);
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toast-stack" aria-live="polite">
        {items.map((t) => (
          <div key={t.key} className={`toast ${t.type}${t.leaving ? " leaving" : ""}`}>
            {t.type === "error" ? "⚠️" : "✓"} {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
