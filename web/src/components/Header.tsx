import type { ReactNode } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, Globe, ShieldCheck } from "lucide-react";

import { t, type Locale } from "../i18n";
import { tUi } from "../i18n/ui";
import { useDesk } from "../state/DeskContext";
import styles from "./Header.module.css";

interface HeaderProps {
  onOpenConfirmations: () => void;
  leftSlot?: ReactNode;
  compact?: boolean;
}

export function Header({ onOpenConfirmations, leftSlot, compact = false }: HeaderProps) {
  const { locale, setLanguage, pendingConfirmations } = useDesk();
  const pendingCount = pendingConfirmations.length;
  const confirmationsLabel = t(locale, "section.confirmations");
  const confirmationsAria =
    pendingCount > 0
      ? `${confirmationsLabel}, ${tUi(locale, "confirmationsWaiting", { count: pendingCount })}`
      : confirmationsLabel;
  const currentLangName =
    locale === "it" ? tUi(locale, "languageItalian") : tUi(locale, "languageEnglish");

  return (
    <header className={`${styles.header} ${compact ? styles.compact : ""}`}>
      {leftSlot ? <div className={styles.leftSlot}>{leftSlot}</div> : null}
      <span className={styles.grow} />

      <button
        type="button"
        className="btn quiet"
        aria-label={confirmationsAria}
        onClick={onOpenConfirmations}
      >
        <ShieldCheck size={16} aria-hidden="true" />
        <span>{confirmationsLabel}</span>
        {pendingCount > 0 ? (
          <span className="badge" aria-hidden="true" data-testid="confirmations-badge">
            {pendingCount}
          </span>
        ) : null}
      </button>

      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            className="btn quiet"
            aria-label={`${tUi(locale, "language")}: ${currentLangName}`}
            data-testid="language-trigger"
          >
            <Globe size={16} aria-hidden="true" />
            <span>{locale.toUpperCase()}</span>
            <ChevronDown size={14} className={styles.langChevron} aria-hidden="true" />
          </button>
        </DropdownMenu.Trigger>

        <DropdownMenu.Portal>
          <DropdownMenu.Content className={styles.langMenu} align="end" sideOffset={8}>
            <DropdownMenu.RadioGroup
              value={locale}
              onValueChange={(value) => {
                if (value === "it" || value === "en") {
                  void setLanguage(value as Locale);
                }
              }}
            >
              <DropdownMenu.RadioItem className={styles.langItem} value="it" lang="it">
                <span className={styles.checkSlot}>
                  <DropdownMenu.ItemIndicator>
                    <Check size={14} aria-hidden="true" />
                  </DropdownMenu.ItemIndicator>
                </span>
                {tUi(locale, "languageItalian")}
              </DropdownMenu.RadioItem>
              <DropdownMenu.RadioItem className={styles.langItem} value="en" lang="en">
                <span className={styles.checkSlot}>
                  <DropdownMenu.ItemIndicator>
                    <Check size={14} aria-hidden="true" />
                  </DropdownMenu.ItemIndicator>
                </span>
                {tUi(locale, "languageEnglish")}
              </DropdownMenu.RadioItem>
            </DropdownMenu.RadioGroup>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </header>
  );
}
