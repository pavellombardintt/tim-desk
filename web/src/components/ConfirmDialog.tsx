import * as Dialog from "@radix-ui/react-dialog";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

import { tUi } from "../i18n/ui";
import { useDesk } from "../state/DeskContext";
import styles from "./ConfirmDialog.module.css";

export interface ConfirmDialogOptions {
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
}

type AskFn = (options: ConfirmDialogOptions) => Promise<boolean>;

const ConfirmDialogContext = createContext<AskFn | null>(null);

interface ActiveDialog extends ConfirmDialogOptions {
  resolve: (confirmed: boolean) => void;
}

/** Accessible in-page yes/no dialog built on Radix UI Dialog; destructive dialogs focus Cancel first. */
export function ConfirmDialogProvider({ children }: { children: ReactNode }) {
  const { locale } = useDesk();
  const [active, setActive] = useState<ActiveDialog | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const confirmRef = useRef<HTMLButtonElement | null>(null);

  const ask = useCallback<AskFn>((options) => {
    return new Promise<boolean>((resolve) => {
      setActive({ ...options, resolve });
    });
  }, []);

  const finish = useCallback(
    (result: boolean) => {
      if (!active) return;
      const done = active.resolve;
      setActive(null);
      done(result);
    },
    [active],
  );

  return (
    <ConfirmDialogContext.Provider value={ask}>
      {children}
      <Dialog.Root
        open={active !== null}
        onOpenChange={(open) => {
          if (!open) finish(false);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className={styles.overlay} />
          <Dialog.Content
            className={styles.content}
            onOpenAutoFocus={(ev) => {
              ev.preventDefault();
              if (active?.danger) {
                cancelRef.current?.focus();
              } else {
                confirmRef.current?.focus();
              }
            }}
          >
            <Dialog.Title className={styles.title}>{active?.title}</Dialog.Title>
            {active?.body ? (
              <Dialog.Description asChild>
                <div className={styles.description}>{active.body}</div>
              </Dialog.Description>
            ) : (
              <Dialog.Description className="sr-only">{active?.title}</Dialog.Description>
            )}
            <div className={styles.actions}>
              <button
                ref={cancelRef}
                type="button"
                className="btn"
                onClick={() => finish(false)}
              >
                {active?.cancelLabel ?? tUi(locale, "cancel")}
              </button>
              <button
                ref={confirmRef}
                type="button"
                className={active?.danger ? "btn danger solid" : "btn primary"}
                onClick={() => finish(true)}
              >
                {active?.confirmLabel}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </ConfirmDialogContext.Provider>
  );
}

export function useConfirmDialog(): AskFn {
  const fn = useContext(ConfirmDialogContext);
  if (!fn) {
    throw new Error("useConfirmDialog must be used inside ConfirmDialogProvider");
  }
  return fn;
}
