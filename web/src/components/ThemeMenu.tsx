import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, Monitor, Moon, Sun } from "lucide-react";

import { tUi } from "../i18n/ui";
import { useDesk } from "../state/DeskContext";
import type { ThemePreference } from "../state/types";
import styles from "./Header.module.css";

interface ThemeMenuProps {
  onSelectTheme?: (pref: ThemePreference) => void | Promise<void>;
}

export function ThemeMenu({ onSelectTheme }: ThemeMenuProps) {
  const { locale, theme, themePreference, saveThemePreference } = useDesk();

  const currentLabel =
    themePreference === "light"
      ? tUi(locale, "cfgThemeLight")
      : themePreference === "dark"
        ? tUi(locale, "cfgThemeDark")
        : tUi(locale, "cfgThemeSystem");

  const radioValue = themePreference || "system";

  const handleChange = (value: string) => {
    const next: ThemePreference = value === "light" || value === "dark" ? value : "";
    if (onSelectTheme) {
      void onSelectTheme(next);
    } else {
      void saveThemePreference(next);
    }
  };

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="btn quiet"
          aria-label={`${tUi(locale, "theme")}: ${currentLabel}`}
          title={`${tUi(locale, "theme")}: ${currentLabel}`}
          data-testid="theme-trigger"
        >
          {theme === "dark" ? <Moon size={16} aria-hidden="true" /> : <Sun size={16} aria-hidden="true" />}
          <ChevronDown size={14} className={styles.langChevron} aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content className={styles.langMenu} align="end" sideOffset={8}>
          <DropdownMenu.RadioGroup value={radioValue} onValueChange={handleChange}>
            <DropdownMenu.RadioItem className={styles.langItem} value="system">
              <span className={styles.checkSlot}>
                <DropdownMenu.ItemIndicator>
                  <Check size={14} aria-hidden="true" />
                </DropdownMenu.ItemIndicator>
              </span>
              <Monitor size={14} aria-hidden="true" />
              <span>{tUi(locale, "cfgThemeSystem")}</span>
            </DropdownMenu.RadioItem>
            <DropdownMenu.RadioItem className={styles.langItem} value="light">
              <span className={styles.checkSlot}>
                <DropdownMenu.ItemIndicator>
                  <Check size={14} aria-hidden="true" />
                </DropdownMenu.ItemIndicator>
              </span>
              <Sun size={14} aria-hidden="true" />
              <span>{tUi(locale, "cfgThemeLight")}</span>
            </DropdownMenu.RadioItem>
            <DropdownMenu.RadioItem className={styles.langItem} value="dark">
              <span className={styles.checkSlot}>
                <DropdownMenu.ItemIndicator>
                  <Check size={14} aria-hidden="true" />
                </DropdownMenu.ItemIndicator>
              </span>
              <Moon size={14} aria-hidden="true" />
              <span>{tUi(locale, "cfgThemeDark")}</span>
            </DropdownMenu.RadioItem>
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
