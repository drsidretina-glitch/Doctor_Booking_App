"use client";

import { useEffect } from "react";
import styles from "./staff.module.css";

export type ToastMessage = { message: string; undo?: () => void };

const TOAST_MS = 7_000;

/** `onClose` must keep its identity, or the message would stay longer. */
export function Toast({ toast, busy, onClose }: { toast: ToastMessage | null; busy: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(onClose, TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast, onClose]);

  return (
    <div role="status" className={styles.toastArea}>
      {toast && (
        <div className={styles.toast}>
          <p>{toast.message}</p>
          {toast.undo && (
            <button type="button" disabled={busy} onClick={toast.undo}>
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
