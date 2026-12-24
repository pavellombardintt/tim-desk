import { ExternalLink } from "lucide-react";

import { t } from "../i18n";
import { tUi } from "../i18n/ui";
import { OLD_PAGE_HASH, type SectionId } from "../router";
import { useDesk } from "../state/DeskContext";
import styles from "./SectionPlaceholder.module.css";

interface SectionPlaceholderProps {
  section: Exclude<SectionId, "chat">;
}

export function SectionPlaceholder({ section }: SectionPlaceholderProps) {
  const { locale } = useDesk();
  const title =
    section === "guided-setup"
      ? t(locale, "section.guided_setup")
      : t(locale, `section.${section}`);
  const oldHref = OLD_PAGE_HASH[section];

  return (
    <section data-testid={`section-${section}`}>
      <div className={styles.head}>
        <h1>{title}</h1>
      </div>
      <div className={styles.card}>
        <h2>{tUi(locale, "sectionNotPortedTitle")}</h2>
        <p>{tUi(locale, "sectionNotPortedBody")}</p>
        <a className="btn primary" href={oldHref}>
          <ExternalLink size={16} aria-hidden="true" />
          {tUi(locale, "openInCurrentPage")}
        </a>
      </div>
    </section>
  );
}
