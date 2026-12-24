import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { AlertTriangle, Check, CheckCircle2, ChevronDown, Globe, ShieldCheck } from "lucide-react";

import { t, type Locale } from "../../i18n";
import { tUi } from "../../i18n/ui";
import { useDesk } from "../../state/DeskContext";
import { ConfirmationsNotice } from "../ConfirmationsNotice";
import { ThemeMenu } from "../ThemeMenu";
import { useConfigurationState } from "./useConfigurationState";
import { VariantB } from "./VariantB";
import styles from "./ConfigurationSection.module.css";

interface ConfigurationSectionProps {
  onOpenConfirmations: () => void;
  chatBottomOpen?: boolean;
}

export function ConfigurationSection({
  onOpenConfirmations,
  chatBottomOpen = false,
}: ConfigurationSectionProps) {
  const { locale, pendingConfirmations } = useDesk();
  const state = useConfigurationState();

  const pendingCount = pendingConfirmations.length;
  const confirmationsLabel = t(locale, "section.confirmations");
  const confirmationsAria =
    pendingCount > 0
      ? `${confirmationsLabel}, ${tUi(locale, "confirmationsWaiting", { count: pendingCount })}`
      : confirmationsLabel;
  const currentLangName =
    locale === "it" ? tUi(locale, "languageItalian") : tUi(locale, "languageEnglish");

  const totalAlerts = state.secretAlerts.total + (state.setup.open ? state.setup.missing.length : 0);

  return (
    <div className={styles.root} data-testid="section-configuration">
      <header className={styles.topBar}>
        <h1 className={styles.title}>{t(locale, "section.configuration")}</h1>

        {state.dirtyPaths.length > 0 ? (
          <span className={`${styles.statusPill} ${styles.statusDirty}`}>
            {state.dirtyPaths.length === 1
              ? tUi(locale, "cfgStatusDirtyOne")
              : tUi(locale, "cfgStatusDirtyMany", { count: state.dirtyPaths.length })}
          </span>
        ) : totalAlerts > 0 ? (
          <span className={`${styles.statusPill} ${styles.statusWarn}`}>
            <AlertTriangle size={12} aria-hidden="true" />
            <span>
              {totalAlerts === 1
                ? tUi(locale, "cfgStatusAlertOne")
                : tUi(locale, "cfgStatusAlertMany", { count: totalAlerts })}
            </span>
          </span>
        ) : (
          <span className={`${styles.statusPill} ${styles.statusOk}`}>
            <CheckCircle2 size={12} aria-hidden="true" />
            <span>{tUi(locale, "cfgStatusReady")}</span>
          </span>
        )}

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

        <ThemeMenu onSelectTheme={state.changeThemeFromTopBar} />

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
                    void state.changeLanguageFromTopBar(value as Locale);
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

      <main className={`${styles.body} ${chatBottomOpen ? styles.bodyChatBottom : ""}`}>
        <ConfirmationsNotice onOpen={onOpenConfirmations} />
        <VariantB state={state} />
      </main>
    </div>
  );
}
