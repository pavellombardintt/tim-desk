import { AlertCircle, HelpCircle } from "lucide-react";
import { useState } from "react";

import type { ConfigFieldDef } from "./types";
import styles from "./SharedControls.module.css";

interface FieldControlProps {
  field: ConfigFieldDef;
  value: string;
  dirty?: boolean;
  error?: string;
  onChange: (value: string) => void;
  idPrefix?: string;
}

export function FieldControl({ field, value, dirty, error, onChange, idPrefix = "cfg" }: FieldControlProps) {
  const [hintOpen, setHintOpen] = useState(false);
  const inputId = `${idPrefix}-${field.path}`;
  const isMono =
    field.kind === "domains" ||
    field.kind === "networks" ||
    field.kind === "hosts" ||
    field.kind === "clusters" ||
    field.path.endsWith(".gateway") ||
    field.path.endsWith(".server") ||
    field.path.endsWith(".kibana") ||
    field.path.endsWith(".pac_url") ||
    field.path.endsWith(".gitlab") ||
    field.path.endsWith(".matricola") ||
    field.path.endsWith(".browser");

  const isMissingMandatory = Boolean(field.mandatory && !value.trim());

  return (
    <div className={styles.field}>
      <div className={styles.labelRow}>
        <label htmlFor={inputId}>{field.label}</label>
        {field.mandatory ? (
          <span className={styles.reqBadge}>{isMissingMandatory ? "Mancante" : "Obbligatorio"}</span>
        ) : null}
        {dirty ? <span className={styles.dirtyDot} title="Modificato" aria-label="Modificato" /> : null}
        {field.hint ? (
          <button
            type="button"
            className={styles.hintToggle}
            aria-expanded={hintOpen}
            onClick={() => setHintOpen((o) => !o)}
          >
            <HelpCircle size={13} aria-hidden="true" />
            <span>{hintOpen ? "Nascondi nota" : "Sintassi"}</span>
          </button>
        ) : null}
      </div>

      {field.kind === "language" ? (
        <select
          id={inputId}
          className={styles.select}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">Automatica (browser)</option>
          <option value="it">Italiano</option>
          <option value="en">English</option>
        </select>
      ) : field.kind === "theme" ? (
        <select
          id={inputId}
          className={styles.select}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">Sistema</option>
          <option value="light">Chiaro</option>
          <option value="dark">Scuro</option>
        </select>
      ) : field.kind === "text" ? (
        <input
          id={inputId}
          type="text"
          className={`${styles.input} ${isMono ? styles.inputMono : ""} ${error ? styles.inputInvalid : ""}`}
          value={value}
          placeholder={field.placeholder}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <textarea
          id={inputId}
          className={`${styles.textarea} ${error ? styles.inputInvalid : ""}`}
          value={value}
          rows={3}
          placeholder={field.placeholder ?? "uno per riga"}
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      )}

      {hintOpen && field.hint ? <div className={styles.hintBox}>{field.hint}</div> : null}

      {error ? (
        <div className={styles.errorMsg} role="alert">
          <AlertCircle size={13} aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}
    </div>
  );
}
