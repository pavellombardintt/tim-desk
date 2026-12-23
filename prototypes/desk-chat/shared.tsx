import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  AlertTriangle,
  Box,
  Check,
  ChevronDown,
  Copy,
  Cpu,
  ExternalLink,
  FileCode2,
  FlaskConical,
  GitBranch,
  Globe,
  Loader2,
  Route,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Star,
  Terminal,
  Wrench,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import type { EnvironmentName } from "../../web/src/state/types";
import type {
  ChatMessage,
  ChatModel,
  HandOverReport,
  LinkedTransaction,
  ToolStep,
} from "./types";
import { MOCK_HOST_TRANSACTIONS } from "./mockData";
import styles from "./shared.module.css";

export function shortTxId(id: string): string {
  return id.length > 16 ? `${id.slice(0, 11)}…` : id;
}

export function EnvBadge({ env }: { env: EnvironmentName }) {
  const isProd = env === "produzione";
  return (
    <span className={`${styles.envBadge} ${isProd ? styles.envProduzione : styles.envCollaudo}`}>
      {isProd ? (
        <ShieldAlert size={12} aria-hidden="true" />
      ) : (
        <FlaskConical size={12} aria-hidden="true" />
      )}
      {isProd ? "Produzione" : "Collaudo"}
    </span>
  );
}

export function ToolIcon({ tool, size = 14 }: { tool: ToolStep["tool"]; size?: number }) {
  switch (tool) {
    case "kibana":
      return <Search size={size} aria-hidden="true" />;
    case "gitlab":
      return <FileCode2 size={size} aria-hidden="true" />;
    case "kubernetes":
      return <Box size={size} aria-hidden="true" />;
    case "http":
      return <Send size={size} aria-hidden="true" />;
    case "page":
      return <Route size={size} aria-hidden="true" />;
    default:
      return <Wrench size={size} aria-hidden="true" />;
  }
}

export function UnifiedSectionTopBar({
  title,
  slot,
  pendingCount,
  onOpenConfirmations,
  locale,
  onLocaleChange,
}: {
  title: string;
  slot?: ReactNode;
  pendingCount: number;
  onOpenConfirmations: () => void;
  locale: "it" | "en";
  onLocaleChange: (loc: "it" | "en") => void;
}) {
  return (
    <header className={styles.topBar}>
      <h1 className={styles.topBarTitle}>{title}</h1>
      <div className={styles.topBarSlot}>{slot}</div>
      <div className={styles.topBarRight}>
        <button
          type="button"
          className="btn quiet"
          onClick={onOpenConfirmations}
          aria-label={pendingCount > 0 ? `Conferme, ${pendingCount} in attesa` : "Conferme"}
        >
          <ShieldCheck size={16} aria-hidden="true" />
          <span>Conferme</span>
          {pendingCount > 0 ? <span className="badge">{pendingCount}</span> : null}
        </button>

        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button type="button" className="btn quiet" aria-label="Lingua della pagina">
              <Globe size={16} aria-hidden="true" />
              <span>{locale.toUpperCase()}</span>
              <ChevronDown size={14} aria-hidden="true" />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content className={styles.langMenu} align="end" sideOffset={6}>
              <DropdownMenu.RadioGroup
                value={locale}
                onValueChange={(v) => {
                  if (v === "it" || v === "en") onLocaleChange(v);
                }}
              >
                <DropdownMenu.RadioItem className={styles.menuItem} value="it">
                  <span className={styles.menuCheck}>
                    <DropdownMenu.ItemIndicator>
                      <Check size={14} aria-hidden="true" />
                    </DropdownMenu.ItemIndicator>
                  </span>
                  Italiano
                </DropdownMenu.RadioItem>
                <DropdownMenu.RadioItem className={styles.menuItem} value="en">
                  <span className={styles.menuCheck}>
                    <DropdownMenu.ItemIndicator>
                      <Check size={14} aria-hidden="true" />
                    </DropdownMenu.ItemIndicator>
                  </span>
                  English
                </DropdownMenu.RadioItem>
              </DropdownMenu.RadioGroup>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    </header>
  );
}

export function ModelSelector({
  models,
  activeModelId,
  defaultModelId,
  onSelectModel,
  onSetDefaultModel,
  compact = false,
}: {
  models: ChatModel[];
  activeModelId: string;
  defaultModelId: string;
  onSelectModel: (id: string) => void;
  onSetDefaultModel: (id: string) => void;
  compact?: boolean;
}) {
  const current = models.find((m) => m.id === activeModelId) ?? models[0];
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={`${styles.modelTrigger} ${compact ? styles.modelTriggerCompact : ""}`}
          aria-label={`Modello della chat: ${current.label}`}
          title="Modello della chat (salvato nella configurazione personale)"
        >
          <Cpu size={13} aria-hidden="true" />
          <span>{current.label}</span>
          <ChevronDown size={13} aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className={styles.menuContent} align="start" sideOffset={6}>
          <div className={styles.menuLabel}>Modello della chat</div>
          {models.map((m) => {
            const isSelected = m.id === activeModelId;
            const isDefault = m.id === defaultModelId;
            return (
              <DropdownMenu.Item
                key={m.id}
                className={styles.menuItem}
                onSelect={() => onSelectModel(m.id)}
              >
                <span className={styles.menuCheck}>
                  {isSelected ? <Check size={14} aria-hidden="true" /> : null}
                </span>
                <span className={styles.menuItemMain}>
                  <span>{m.label}</span>
                  <span className={styles.menuItemNote}>{m.note}</span>
                </span>
                {isDefault ? (
                  <span className={styles.defaultPill}>
                    <Star size={10} aria-hidden="true" />
                    Predefinito
                  </span>
                ) : (
                  <button
                    type="button"
                    className={styles.setDefaultBtn}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      onSetDefaultModel(m.id);
                    }}
                  >
                    Imposta
                  </button>
                )}
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

const CODE_KEYWORDS = new Set([
  "if",
  "else",
  "for",
  "while",
  "return",
  "throw",
  "new",
  "int",
  "long",
  "boolean",
  "void",
  "final",
  "public",
  "private",
  "const",
  "let",
  "var",
  "true",
  "false",
  "null",
]);

const CODE_TYPES = new Set([
  "Duration",
  "ValidationException",
  "ReadTimeoutException",
  "Running",
  "READY",
  "STATUS",
  "RESTARTS",
  "AGE",
  "CPU",
  "MEM",
]);

function formatMaybeJson(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      return JSON.stringify(JSON.parse(trimmed), null, 2);
    } catch {
      return raw;
    }
  }
  return raw;
}

function renderHighlightedLine(line: string, lineIdx: number): ReactNode {
  const tokens: ReactNode[] = [];
  const regex =
    /(\/\/.*$)|("(?:\\.|[^"\\])*"(?=\s*:))|("(?:\\.|[^"\\])*")|(\b[A-Za-z_][A-Za-z0-9_]*\b(?=\s*:))|(\b[A-Za-z_][A-Za-z0-9_]*\b(?=\s*\())|(\b\d+(?:\.\d+)?(?:ms|s|m|d|Mi|Gi)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)|([{}[\]():,;]|==|!=|<=|>=|\|\||&&|[=+\-*<>])/g;

  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = regex.exec(line)) !== null) {
    if (match.index > last) {
      tokens.push(<span key={`${lineIdx}-t-${key++}`}>{line.slice(last, match.index)}</span>);
    }
    const [full, comment, jsonKey, str, yamlKey, methodCall, num, ident, punct] = match;
    if (comment) {
      tokens.push(
        <span key={`${lineIdx}-c-${key++}`} className={styles.tokComment}>
          {full}
        </span>,
      );
    } else if (jsonKey || yamlKey) {
      tokens.push(
        <span key={`${lineIdx}-k-${key++}`} className={styles.tokKey}>
          {full}
        </span>,
      );
    } else if (str) {
      tokens.push(
        <span key={`${lineIdx}-s-${key++}`} className={styles.tokString}>
          {full}
        </span>,
      );
    } else if (methodCall) {
      if (CODE_KEYWORDS.has(methodCall)) {
        tokens.push(
          <span key={`${lineIdx}-kw-${key++}`} className={styles.tokKeyword}>
            {full}
          </span>,
        );
      } else if (CODE_TYPES.has(methodCall)) {
        tokens.push(
          <span key={`${lineIdx}-ty-${key++}`} className={styles.tokType}>
            {full}
          </span>,
        );
      } else {
        tokens.push(
          <span key={`${lineIdx}-fn-${key++}`} className={styles.tokMethod}>
            {full}
          </span>,
        );
      }
    } else if (num) {
      tokens.push(
        <span key={`${lineIdx}-n-${key++}`} className={styles.tokNumber}>
          {full}
        </span>,
      );
    } else if (ident) {
      if (CODE_KEYWORDS.has(ident)) {
        tokens.push(
          <span key={`${lineIdx}-kw-${key++}`} className={styles.tokKeyword}>
            {full}
          </span>,
        );
      } else if (CODE_TYPES.has(ident)) {
        tokens.push(
          <span key={`${lineIdx}-ty-${key++}`} className={styles.tokType}>
            {full}
          </span>,
        );
      } else {
        tokens.push(<span key={`${lineIdx}-id-${key++}`}>{full}</span>);
      }
    } else if (punct) {
      tokens.push(
        <span key={`${lineIdx}-p-${key++}`} className={styles.tokPunct}>
          {full}
        </span>,
      );
    }
    last = regex.lastIndex;
  }
  if (last < line.length) {
    tokens.push(<span key={`${lineIdx}-end`}>{line.slice(last)}</span>);
  }
  return tokens;
}

export function HighlightedCode({
  code,
  compact = false,
  className,
}: {
  code: string;
  compact?: boolean;
  className?: string;
}) {
  const formatted = formatMaybeJson(code);
  const lines = formatted.split("\n");
  return (
    <pre className={`${compact ? styles.codeSurface : styles.codePre} ${className ?? ""}`}>
      {lines.map((line, i) => (
        <span key={i}>
          {renderHighlightedLine(line, i)}
          {i < lines.length - 1 ? "\n" : null}
        </span>
      ))}
    </pre>
  );
}

/** Lightweight inline markdown renderer for bold (**...**) and inline code (`...`). */
export function InlineRichText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <>
      {parts.map((part, idx) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          const inner = part.slice(2, -2);
          if (inner.startsWith("`") && inner.endsWith("`")) {
            return (
              <strong key={idx}>
                <code className={styles.inlineCode}>{inner.slice(1, -1)}</code>
              </strong>
            );
          }
          return <strong key={idx}>{inner}</strong>;
        }
        if (part.startsWith("`") && part.endsWith("`")) {
          return (
            <code key={idx} className={styles.inlineCode}>
              {part.slice(1, -1)}
            </code>
          );
        }
        return <span key={idx}>{part}</span>;
      })}
    </>
  );
}

export function MessageRichBody({
  message,
  onCopyText,
  onResolveVersionChoice,
  onOpenConfirmations,
  onOpenTransactionSection,
}: {
  message: ChatMessage;
  onCopyText: (text: string, label: string) => void;
  onResolveVersionChoice: (messageId: string, choice: string) => void;
  onOpenConfirmations: () => void;
  onOpenTransactionSection: () => void;
}) {
  const [customVersion, setCustomVersion] = useState("");
  const [askingCustom, setAskingCustom] = useState(false);

  const waitingStep = message.steps?.find((s) => s.status === "waiting_confirmation");

  return (
    <div className={styles.msgBody}>
      {message.pageUpdateNote ? (
        <div className={styles.pageUpdateNote}>
          <Route size={13} aria-hidden="true" />
          <span>{message.pageUpdateNote}</span>
          <button
            type="button"
            className={styles.pageUpdateBtn}
            onClick={onOpenTransactionSection}
          >
            Apri Transaction
          </button>
        </div>
      ) : null}

      {message.warning ? (
        <div className={styles.warningBox} role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{message.warning}</span>
        </div>
      ) : null}

      <p>
        <InlineRichText text={message.text} />
      </p>

      {message.bullets && message.bullets.length > 0 ? (
        <ul className={styles.bulletList}>
          {message.bullets.map((b, i) => (
            <li key={i}>
              <InlineRichText text={b} />
            </li>
          ))}
        </ul>
      ) : null}

      {message.codeBlock ? (
        <div className={styles.codeCard}>
          <div className={styles.codeHead}>
            <FileCode2 size={13} aria-hidden="true" />
            <span className={styles.codeFile}>
              {message.codeBlock.file}:{message.codeBlock.line}
            </span>
            <span className={styles.codeTag}>{message.codeBlock.tag}</span>
            <button
              type="button"
              className={styles.codeCopy}
              onClick={() =>
                onCopyText(
                  `${message.codeBlock!.file}:${message.codeBlock!.line} (${message.codeBlock!.tag})\n${message.codeBlock!.code}`,
                  "Codice copiato",
                )
              }
            >
              <Copy size={11} aria-hidden="true" />
              Copia
            </button>
          </div>
          <HighlightedCode code={message.codeBlock.code} />
        </div>
      ) : null}

      {message.versionPrompt ? (
        <div className={styles.versionCard}>
          <div className={styles.versionHead}>
            <GitBranch size={15} aria-hidden="true" />
            <span>
              Versione deployata assente · scelta per <code className={styles.inlineCode}>{message.versionPrompt.bff}</code>
            </span>
          </div>
          <div className={styles.versionSub}>
            Proposta: <strong>{message.versionPrompt.proposedVersion}</strong> ({message.versionPrompt.proposedSeenLabel}).
          </div>
          {message.versionPrompt.resolvedChoice ? (
            <div className={styles.versionResolved}>
              <Check size={14} aria-hidden="true" />
              Scelta confermata: {message.versionPrompt.resolvedChoice}
            </div>
          ) : (
            <>
              <div className={styles.versionActions}>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() =>
                    onResolveVersionChoice(
                      message.id,
                      `Usa ${message.versionPrompt!.proposedVersion} (ultimo record in ${message.versionPrompt!.environment})`,
                    )
                  }
                >
                  Usa {message.versionPrompt.proposedVersion}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setAskingCustom((v) => !v)}
                >
                  Indica un&apos;altra versione
                </button>
                <button
                  type="button"
                  className="btn quiet"
                  onClick={() => onResolveVersionChoice(message.id, "Procedi senza leggere il codice")}
                >
                  Procedi senza codice
                </button>
              </div>
              {askingCustom ? (
                <div className={styles.versionActions}>
                  <input
                    type="text"
                    value={customVersion}
                    onChange={(e) => setCustomVersion(e.target.value)}
                    placeholder="es. v3.7.9 o commit sha"
                    aria-label="Versione o tag GitLab"
                    style={{
                      height: 32,
                      padding: "0 10px",
                      borderRadius: 8,
                      border: "1px solid var(--border-strong)",
                      background: "var(--surface)",
                      fontSize: 13,
                    }}
                  />
                  <button
                    type="button"
                    className="btn primary"
                    disabled={!customVersion.trim()}
                    onClick={() =>
                      onResolveVersionChoice(message.id, `Usa tag ${customVersion.trim()}`)
                    }
                  >
                    Conferma
                  </button>
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      {waitingStep ? (
        <div className={styles.confirmWaitCard} role="status">
          <div className={styles.confirmWaitLeft}>
            <ShieldAlert size={17} className={styles.confirmWaitIcon} aria-hidden="true" />
            <div>
              <div className={styles.confirmWaitTitle}>{waitingStep.label}</div>
              <div className={styles.confirmWaitDetail}>{waitingStep.detail}</div>
            </div>
          </div>
          <button type="button" className="btn primary" onClick={onOpenConfirmations}>
            <ShieldCheck size={14} aria-hidden="true" />
            Apri Conferme
          </button>
        </div>
      ) : null}

      {message.streaming ? (
        <div className={styles.streamingDot}>
          <Loader2 size={13} className="spin" aria-hidden="true" />
          <span>Risposta in corso…</span>
        </div>
      ) : null}
    </div>
  );
}

export function CopilotConnectCard({
  onConnectDone,
  onCopyText,
}: {
  onConnectDone: () => void;
  onCopyText: (text: string, label: string) => void;
}) {
  const [step, setStep] = useState<"idle" | "waiting">("idle");

  return (
    <div className={styles.connectWrap}>
      <div className={styles.connectCard}>
        <div className={styles.connectIcon}>
          <Terminal size={22} aria-hidden="true" />
        </div>
        <h2 className={styles.connectTitle}>Collega Copilot per usare la chat</h2>
        <p className={styles.connectText}>
          La chat del Desk usa l&apos;accesso della Copilot CLI sul tuo PC e legge solo tramite gli
          strumenti del Desk (log, servizi TIM, Kubernetes e codice alla versione deployata), senza
          toccare i file locali.
        </p>

        {step === "idle" ? (
          <div className={styles.connectActions}>
            <button type="button" className="btn primary" onClick={() => setStep("waiting")}>
              Collega Copilot
            </button>
          </div>
        ) : (
          <>
            <div className={styles.deviceCodeBox}>
              <span className={styles.deviceCode}>TIM4-9K2P</span>
              <button
                type="button"
                className="btn"
                onClick={() => onCopyText("TIM4-9K2P", "Codice copiato")}
              >
                <Copy size={14} aria-hidden="true" />
                Copia codice
              </button>
            </div>
            <div className={styles.streamingDot}>
              <Loader2 size={14} className="spin" aria-hidden="true" />
              <span>In attesa dell&apos;autorizzazione su GitHub…</span>
            </div>
            <div className={styles.connectActions}>
              <button
                type="button"
                className="btn"
                onClick={() => onCopyText("https://github.com/login/device", "Link copiato")}
              >
                <ExternalLink size={14} aria-hidden="true" />
                Apri pagina di accesso
              </button>
              <button type="button" className="btn primary" onClick={onConnectDone}>
                <Check size={14} aria-hidden="true" />
                Simula accesso completato
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function HandOverContent({
  report,
  onLaunchVsCode,
  onCopyCli,
  onCopyText,
}: {
  report: HandOverReport;
  onLaunchVsCode: () => void;
  onCopyCli: () => void;
  onCopyText: (text: string, label: string) => void;
}) {
  const fullMarkdown = [
    `# Continua in locale`,
    `## Obiettivo\n${report.goal}`,
    `## Fatti\n${report.facts.map((f) => `- ${f.label}: ${f.value}`).join("\n")}`,
    `## Risultati\n${report.findings.map((f) => `- ${f.claim} (${f.evidence})`).join("\n")}`,
    `## Ipotesi\n${report.hypotheses.map((h) => `- ${h.text} — Verifica: ${h.check}`).join("\n")}`,
    `## Primo passo\n${report.firstStep}`,
  ].join("\n\n");

  return (
    <div className={styles.handOverWrap}>
      <p className={styles.handOverLead}>
        Passa quanto emerso a un agente sulla copia locale del repository. Questa chat resta aperta
        e puoi continuare a usarla anche dopo.
      </p>

      <div className={styles.handOverActions}>
        <button type="button" className="btn primary" onClick={onLaunchVsCode}>
          <ExternalLink size={15} aria-hidden="true" />
          {report.localRepoFound
            ? `Apri in VS Code (${report.localRepoName})`
            : "Apri il report in VS Code"}
        </button>
        {report.cliForkAvailable && report.cliCommand ? (
          <button type="button" className="btn" onClick={onCopyCli}>
            <Terminal size={15} aria-hidden="true" />
            Continua la conversazione in CLI
          </button>
        ) : null}
        <button
          type="button"
          className="btn quiet"
          onClick={() => onCopyText(fullMarkdown, "Report copiato negli appunti")}
        >
          <Copy size={14} aria-hidden="true" />
          Copia report
        </button>
      </div>

      {report.cliForkAvailable && report.cliCommand ? (
        <div className={styles.handOverModeNote}>
          <span>
            <strong>Opzione CLI</strong> (riprende la stessa conversazione sul repo locale):
          </span>
          <div className={styles.cliBox}>
            <code>{report.cliCommand}</code>
          </div>
        </div>
      ) : (
        <div className={styles.warningBox} role="note">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>
            Copia locale non trovata nella cartella repository configurata: è disponibile il
            trasferimento tramite report (opzione B). Puoi impostare la cartella in{" "}
            <strong>Configurazione → Configurazione personale</strong>.
          </span>
        </div>
      )}

      <div className={styles.hoSection}>
        <div className={styles.hoSectionTitle}>Obiettivo</div>
        <p>{report.goal}</p>
      </div>

      <div className={styles.hoSection}>
        <div className={styles.hoSectionTitle}>Fatti (compilati dal Desk)</div>
        <div className={styles.factsGrid}>
          {report.facts.map((f) => (
            <div key={f.label} style={{ display: "contents" }}>
              <span className={styles.factKey}>{f.label}</span>
              <span className={`${styles.factVal} ${f.mono ? "mono" : ""}`}>{f.value}</span>
            </div>
          ))}
        </div>
      </div>

      <div className={styles.hoSection}>
        <div className={styles.hoSectionTitle}>Risultati</div>
        <ul className={styles.hoList}>
          {report.findings.map((f, i) => (
            <li key={i}>
              {f.claim}
              <span className={styles.hoEvidence}>{f.evidence}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className={styles.hoSection}>
        <div className={styles.hoSectionTitle}>Ipotesi da verificare</div>
        <ul className={styles.hoList}>
          {report.hypotheses.map((h, i) => (
            <li key={i}>
              <strong>{h.text}</strong>
              <span className={styles.hoEvidence}>Verifica: {h.check}</span>
            </li>
          ))}
        </ul>
      </div>

      {report.openQuestions.length > 0 ? (
        <div className={styles.hoSection}>
          <div className={styles.hoSectionTitle}>Domande aperte</div>
          <ul className={styles.hoList}>
            {report.openQuestions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className={styles.hoSection}>
        <div className={styles.hoSectionTitle}>Primo passo</div>
        <div className={styles.hoFirstStep}>{report.firstStep}</div>
      </div>

      <div className={styles.hoFiles}>
        <span>Report: {report.reportPath}</span>
        <span>Trascrizione: {report.transcriptPath}</span>
        <span>Eliminati dopo 7 giorni</span>
      </div>
    </div>
  );
}

/** Realistic lightweight host Transaction section shown when Chat is docked right/bottom or closed. */
export function MockTransactionHost({
  activeTx,
  onPickTx,
}: {
  activeTx: LinkedTransaction | null;
  onPickTx: (tx: LinkedTransaction) => void;
}) {
  const shown = activeTx ?? MOCK_HOST_TRANSACTIONS[0];
  return (
    <div className={styles.hostWrap}>
      <div className={styles.hostBanner}>
        <span>
          <strong>Vista host di anteprima (Transaction)</strong> — seleziona una transaction per
          provare il legame live con la chat affiancata:
        </span>
        <div className={styles.hostTxPicker}>
          {MOCK_HOST_TRANSACTIONS.map((tx) => (
            <button
              key={tx.id}
              type="button"
              className={`${styles.hostTxChip} ${shown.id === tx.id ? styles.hostTxChipActive : ""}`}
              onClick={() => onPickTx(tx)}
            >
              <span className="mono">{shortTxId(tx.id)}</span>
              <EnvBadge env={tx.environment} />
            </button>
          ))}
        </div>
      </div>

      <div className={styles.hostCard}>
        <div className={styles.hostHead}>
          <Route size={18} aria-hidden="true" />
          <span className={styles.hostTxId}>{shown.id}</span>
          <EnvBadge env={shown.environment} />
          {shown.deployedVersion ? (
            <span className={styles.defaultPill}>versione deployata {shown.deployedVersion}</span>
          ) : (
            <span className={styles.menuItemNote}>nessuna versione deployata nei log</span>
          )}
        </div>

        <div className={styles.hostSteps}>
          <div className={styles.hostStepRow}>
            <span className={`${styles.hostStatusCode} ${styles.hostStatusOk}`}>Gateway</span>
            <strong>{shown.proxy ?? "wf-proxy"}</strong>
            <span className={styles.menuItemNote}>· {shown.atLabel} · {shown.recordCount} record</span>
          </div>
          <div className={`${styles.hostStepRow} ${styles.hostStepBad}`}>
            <span className={`${styles.hostStatusCode} ${styles.hostStatusBad}`}>1° errore</span>
            <strong>{shown.bff ?? "BFF"}</strong>
            <span>{shown.firstBadSummary}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
