import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { FONTS, PACE } from "../theme/paceline";

type ToastType = "success" | "error" | "info";

type ToastEntry = {
  id: number;
  message: string;
  type: ToastType;
};

type ToastContextValue = {
  showToast: (message: string, type?: ToastType) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const DEFAULT_DURATION_MS = 3000;

type TimeoutHandle = ReturnType<typeof setTimeout>;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const nextId = useRef(1);
  const pendingTimers = useRef<Set<TimeoutHandle>>(new Set());

  const showToast = useCallback((message: string, type: ToastType = "info") => {
    const id = nextId.current++;
    setToasts((prev) => [...prev, { id, message, type }]);
    const handle = setTimeout(() => {
      pendingTimers.current.delete(handle);
      setToasts((prev) => prev.filter((entry) => entry.id !== id));
    }, DEFAULT_DURATION_MS);
    pendingTimers.current.add(handle);
  }, []);

  useEffect(() => {
    const timers = pendingTimers.current;
    return () => {
      for (const handle of timers) clearTimeout(handle);
      timers.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <View pointerEvents="none" style={styles.host} accessibilityLiveRegion="polite">
        {toasts.map((toast) => (
          <View key={toast.id} style={[styles.toast, toastStyle(toast.type)]}>
            <View style={[styles.bar, toastBarStyle(toast.type)]} />
            <Text style={[styles.text, { color: toastTextColor(toast.type) }]}>{toast.message}</Text>
          </View>
        ))}
      </View>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}

function toastStyle(type: ToastType) {
  if (type === "success") return styles.success;
  if (type === "error") return styles.error;
  return styles.info;
}

function toastBarStyle(type: ToastType) {
  if (type === "success") return { backgroundColor: PACE.teal };
  if (type === "error") return { backgroundColor: PACE.danger };
  return { backgroundColor: PACE.orange };
}

function toastTextColor(type: ToastType) {
  if (type === "success") return PACE.teal;
  if (type === "error") return "#FF7A7A";
  return PACE.text;
}

const styles = StyleSheet.create({
  host: {
    position: "absolute",
    top: 60,
    left: 16,
    right: 16,
    gap: 8,
    zIndex: 9999,
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: PACE.surface,
    borderColor: PACE.borderHi,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 12,
    shadowColor: "#000",
    shadowOpacity: 0.45,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 18,
    elevation: 10,
  },
  bar: { width: 3, height: 22, borderRadius: 2 },
  text: {
    fontFamily: FONTS.monoBold,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    flexShrink: 1,
  },
  success: { borderColor: "rgba(61,214,140,0.4)" },
  error: { borderColor: "rgba(255,77,77,0.4)" },
  info: { borderColor: "rgba(255,107,26,0.4)" },
});
