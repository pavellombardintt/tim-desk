import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronRight,
  Compass,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileJson,
  KeyRound,
  Laptop,
  Plus,
  RefreshCw,
  RotateCcw,
  Share2,
  ShieldAlert,
  Trash2,
  Upload,
  User,
  X,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";

import { FIELDS, GROUP_DESCRIPTIONS, GROUP_LABELS } from "./data";
import { FieldControl } from "./FieldControl";
import { AddSecretDialog, PostmanImportDialog, SharedImportDialog } from "./SharedDialogs";
import type { ConfigGroup, DeskSecretItem } from "./types";
import { slotKey, type ConfigPrototypeState } from "./useConfigPrototypeState";
import styles from "./VariantC.module.css";

type Selection =
  | { kind: "secret"; name: string }
  | { kind: "group"; group: ConfigGroup }
  | { kind: "clients" }
  | null;

const SHARED_GROUPS: readonly ConfigGroup[] = [
  "level1",
  "level2",
  "collaudo",
  "produzione",
  "corporate_network",
  "clients",
];

function countLines(raw: string | undefined): number {
  if (!raw) return 0;
  return raw
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean).length;
}

function summarizeGroup(group: ConfigGroup, values: Record<string, string>): { digest: string; missing: string[] } {
  const fields = FIELDS.filter((f) => f.group === group);
  const missing = fields.filter((f) => f.mandatory && !(values[f.path] ?? "").trim()).map((f) => f.label);

  if (group === "level1") {
    const gw = values["shared.level1.gateway"] || "gateway non impostato";
    const grp = values["shared.level1.group"];
    const doms = countLines(values["shared.level1.domains"]);
    const nets = countLines(values["shared.level1.networks"]);
    return { digest: [gw, grp, `${doms} domini`, `${nets} reti`].filter(Boolean).join(" · "), missing };
  }
  if (group === "level2") {
    const srv = values["shared.level2.server"] || "server non impostato";
    const pins = countLines(values["shared.level2.pins"]);
    const doms = countLines(values["shared.level2.domains"]);
    const nets = countLines(values["shared.level2.networks"]);
    return { digest: `${srv} · ${pins} pin · ${doms} domini · ${nets} reti`, missing };
  }
  if (group === "collaudo") {
    const hosts = countLines(values["shared.environments.collaudo.hosts"]);
    const kib = values["shared.environments.collaudo.kibana"] || "Kibana non impostato";
    return { digest: `${hosts} host guardia · ${kib}`, missing };
  }
  if (group === "produzione") {
    const hosts = countLines(values["shared.environments.produzione.hosts"]);
    const kib = values["shared.environments.produzione.kibana"] || "Kibana non impostato";
    return { digest: `${hosts} host guardia · ${kib}`, missing };
  }
  if (group === "corporate_network") {
    return { digest: values["shared.pac_url"] || "Nessun URL del PAC impostato", missing };
  }
  if (group === "clients") {
    const gl = values["shared.clients.gitlab"] || "GitLab non impostato";
    const cl = countLines(values["shared.clients.kube_clusters"]);
    return { digest: `${gl} · ${cl} cluster Kubernetes`, missing };
  }
  const mat = values["personal.matricola"] || "matricola mancante";
  const pm = countLines(values["personal.postman_folders"]);
  const chat = countLines(values["personal.chat_folders"]);
  const lang = values["personal.language"] ? values["personal.language"].toUpperCase() : "Auto";
  return { digest: `${mat} · ${pm} cartelle Postman · ${chat} chat · lingua ${lang}`, missing };
}

interface VariantCProps {
  state: ConfigPrototypeState;
}

export function VariantC({ state }: VariantCProps) {
  const [selection, setSelection] = useState<Selection>(() => {
    const alertSecret = state.secrets.find((s) => s.values.some((v) => v.lastRejected || v.missing));
    return alertSecret ? { kind: "secret", name: alertSecret.name } : { kind: "secret", name: "KIBANA_API_KEY" };
  });
  const [addOpen, setAddOpen] = useState(false);
  const [pmOpen, setPmOpen] = useState(false);
  const [impOpen, setImpOpen] = useState(false);
  const [editInputs, setEditInputs] = useState<Record<string, string>>({});
  const [editErr, setEditErr] = useState<Record<string, string>>({});

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelection(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const selectedSecret: DeskSecretItem | null =
    selection?.kind === "secret" ? state.secrets.find((s) => s.name === selection.name) ?? null : null;

  const selectedGroupFields =
    selection?.kind === "group" ? FIELDS.filter((f) => f.group === selection.group) : [];
  const selectedGroupPaths = selectedGroupFields.map((f) => f.path);
  const selectedGroupDirty = selectedGroupPaths.some((p) => state.dirtyPaths.includes(p));

  const installedCount = state.clients.filter((c) => c.installed).length;
  const drawerOpen = Boolean(
    selection && (selection.kind !== "secret" || selectedSecret !== null),
  );

  return (
    <div className={`${styles.workspace} ${drawerOpen ? styles.workspaceOpen : ""}`}>
      <div className={styles.overview}>
        {/* Top setup & sharing strip */}
        <section className={`${styles.statusStrip} ${state.setup.open ? styles.statusStripWarn : ""}`}>
          <div className={styles.statusLeft}>
            {state.setup.open ? (
              <AlertTriangle size={18} style={{ color: "var(--warn)", flexShrink: 0 }} aria-hidden="true" />
            ) : (
              <CheckCircle2 size={18} style={{ color: "var(--ok)", flexShrink: 0 }} aria-hidden="true" />
            )}
            <div>
              <div className={styles.statusTitle}>
                {state.setup.open
                  ? "Configurazione guidata da completare"
                  : `Configurazione guidata completata (${state.setup.completedAt})`}
              </div>
              <div className={styles.statusSub}>
                {state.setup.open
                  ? `Manca: ${state.setup.missing.join(" · ")}`
                  : "Clicca una riga qui sotto per modificare solo quel gruppo o segreto nel pannello a destra."}
              </div>
            </div>
          </div>

          <div className={styles.stripActions}>
            {state.setup.open ? (
              <button
                type="button"
                className={`btn primary ${styles.btnSm}`}
                onClick={() => state.openGuidedSetup("resume")}
              >
                <Compass size={14} aria-hidden="true" />
                <span>Riprendi guidata</span>
              </button>
            ) : (
              <button
                type="button"
                className={`btn quiet ${styles.btnSm}`}
                onClick={() => state.openGuidedSetup("restart")}
              >
                <Compass size={14} aria-hidden="true" />
                <span>Rifai guidata</span>
              </button>
            )}
            <button type="button" className={`btn ${styles.btnSm}`} onClick={state.exportShared}>
              <Download size={14} aria-hidden="true" />
              <span>Esporta condivisa</span>
            </button>
            <button type="button" className={`btn ${styles.btnSm}`} onClick={() => setImpOpen(true)}>
              <Upload size={14} aria-hidden="true" />
              <span>Importa…</span>
            </button>
          </div>
        </section>

        {/* Secrets overview (prioritized at top) */}
        <section className={styles.block}>
          <div className={styles.blockHead}>
            <div className={styles.blockTitleWrap}>
              <KeyRound size={16} aria-hidden="true" />
              <div>
                <div className={styles.blockTitle}>Segreti del Desk ({state.secrets.length})</div>
                <div className={styles.blockSub}>
                  Nel volume <code>tim-desk-secrets</code> · l&apos;agente usa i segnaposto{" "}
                  <code>{"{{secret:NOME}}"}</code>
                </div>
              </div>
            </div>
            <div className={styles.stripActions}>
              <button type="button" className={`btn ${styles.btnSm}`} onClick={() => setPmOpen(true)}>
                <FileJson size={14} aria-hidden="true" />
                <span>Importa da Postman…</span>
              </button>
              <button type="button" className={`btn primary ${styles.btnSm}`} onClick={() => setAddOpen(true)}>
                <Plus size={14} aria-hidden="true" />
                <span>Nuovo</span>
              </button>
            </div>
          </div>

          <div className={styles.rowList}>
            {state.secrets.map((s) => {
              const isSelected = selection?.kind === "secret" && selection.name === s.name;
              const copied = state.copiedKey === s.name;
              return (
                <div
                  key={s.name}
                  role="button"
                  tabIndex={0}
                  className={`${styles.summaryRow} ${isSelected ? styles.summaryRowSelected : ""}`}
                  onClick={() => setSelection({ kind: "secret", name: s.name })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelection({ kind: "secret", name: s.name });
                    }
                  }}
                >
                  <div className={styles.rowPrimary}>
                    <div className={styles.rowHeading}>
                      <code className={styles.mono}>{s.name}</code>
                      {!s.network ? (
                        <button
                          type="button"
                          className={styles.copyMini}
                          title={`Copia {{secret:${s.name}}}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            state.copyPlaceholder(s.name);
                          }}
                        >
                          {copied ? <Check size={11} aria-hidden="true" /> : <Copy size={11} aria-hidden="true" />}
                          <span>{copied ? "Copiato" : "segnaposto"}</span>
                        </button>
                      ) : null}
                    </div>
                    <div className={styles.rowDigest}>{s.purpose}</div>
                  </div>

                  <div className={styles.rowChips}>
                    {s.values.map((slot) => {
                      const envLabel = slot.environment ?? "rete";
                      if (slot.lastRejected) {
                        return (
                          <span key={envLabel} className={`${styles.chip} ${styles.chipBad}`}>
                            <XCircle size={11} aria-hidden="true" />
                            <span>{envLabel}: rifiutato</span>
                          </span>
                        );
                      }
                      if (slot.set) {
                        return (
                          <span key={envLabel} className={`${styles.chip} ${styles.chipOk}`}>
                            <Check size={11} aria-hidden="true" />
                            <span>{envLabel}</span>
                          </span>
                        );
                      }
                      if (slot.missing) {
                        return (
                          <span key={envLabel} className={`${styles.chip} ${styles.chipWarn}`}>
                            <AlertTriangle size={11} aria-hidden="true" />
                            <span>{envLabel}: manca</span>
                          </span>
                        );
                      }
                      return (
                        <span key={envLabel} className={styles.chip}>
                          <span>{envLabel}: —</span>
                        </span>
                      );
                    })}
                  </div>

                  <ChevronRight size={16} className={styles.chevron} aria-hidden="true" />
                </div>
              );
            })}
          </div>
        </section>

        {/* Shared configuration scannable summary */}
        <section className={styles.block}>
          <div className={styles.blockHead}>
            <div className={styles.blockTitleWrap}>
              <Share2 size={16} aria-hidden="true" />
              <div>
                <div className={styles.blockTitle}>Configurazione condivisa</div>
                <div className={styles.blockSub}>Uguale per tutti i colleghi · l&apos;unica parte esportata</div>
              </div>
            </div>
          </div>

          <div className={styles.rowList}>
            {SHARED_GROUPS.map((group) => {
              const { digest, missing } = summarizeGroup(group, state.savedValues);
              const isSelected = selection?.kind === "group" && selection.group === group;
              const isDirty = state.dirtyGroups.has(group);
              return (
                <button
                  key={group}
                  type="button"
                  className={`${styles.summaryRow} ${isSelected ? styles.summaryRowSelected : ""}`}
                  onClick={() => setSelection({ kind: "group", group })}
                >
                  <div className={styles.rowPrimary}>
                    <div className={styles.rowHeading}>
                      <span>{GROUP_LABELS[group]}</span>
                      {isDirty ? <span className={`${styles.chip} ${styles.chipWarn}`}>Non salvato</span> : null}
                      {missing.length > 0 ? (
                        <span className={`${styles.chip} ${styles.chipWarn}`}>
                          <AlertTriangle size={11} aria-hidden="true" />
                          <span>Manca: {missing.join(", ")}</span>
                        </span>
                      ) : null}
                    </div>
                    <div className={styles.rowDigest}>{digest}</div>
                  </div>
                  <ChevronRight size={16} className={styles.chevron} aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </section>

        {/* Personal configuration scannable summary */}
        <section className={styles.block}>
          <div className={styles.blockHead}>
            <div className={styles.blockTitleWrap}>
              <User size={16} aria-hidden="true" />
              <div>
                <div className={styles.blockTitle}>Configurazione personale</div>
                <div className={styles.blockSub}>Solo tua · mai inclusa in Esporta</div>
              </div>
            </div>
          </div>
          <div className={styles.rowList}>
            {(() => {
              const { digest } = summarizeGroup("personal", state.savedValues);
              const isSelected = selection?.kind === "group" && selection.group === "personal";
              const isDirty = state.dirtyGroups.has("personal");
              return (
                <button
                  type="button"
                  className={`${styles.summaryRow} ${isSelected ? styles.summaryRowSelected : ""}`}
                  onClick={() => setSelection({ kind: "group", group: "personal" })}
                >
                  <div className={styles.rowPrimary}>
                    <div className={styles.rowHeading}>
                      <span>Matricola, cartelle, chat e browser</span>
                      {isDirty ? <span className={`${styles.chip} ${styles.chipWarn}`}>Non salvato</span> : null}
                    </div>
                    <div className={styles.rowDigest}>{digest}</div>
                  </div>
                  <ChevronRight size={16} className={styles.chevron} aria-hidden="true" />
                </button>
              );
            })()}
          </div>
        </section>

        {/* Host clients & Page key compact 2-up */}
        <div className={styles.bottomGrid}>
          <section className={`${styles.miniCard} ${selection?.kind === "clients" ? styles.miniCardSelected : ""}`}>
            <div className={styles.miniCardHead}>
              <div className={styles.blockTitleWrap}>
                <Laptop size={16} aria-hidden="true" />
                <span className={styles.blockTitle}>Client sull&apos;host</span>
              </div>
              <button
                type="button"
                className={`btn ${styles.btnSm}`}
                onClick={() => setSelection({ kind: "clients" })}
              >
                Gestisci
              </button>
            </div>
            {!state.hostHelperPresent ? (
              <div className={`${styles.chip} ${styles.chipWarn}`} style={{ alignSelf: "flex-start" }}>
                <AlertTriangle size={12} aria-hidden="true" />
                <span>Aiutante sull&apos;host offline</span>
              </div>
            ) : (
              <>
                <div className={styles.statusSub}>
                  {installedCount} su {state.clients.length} configurati su questo PC
                </div>
                <div className={styles.pillWrap}>
                  {state.clients.map((c) => (
                    <span key={c.name} className={`${styles.chip} ${c.installed ? styles.chipOk : ""}`}>
                      {c.installed ? <Check size={11} aria-hidden="true" /> : null}
                      <span>{c.name.replace("browser-", "")}</span>
                    </span>
                  ))}
                </div>
              </>
            )}
          </section>

          <section className={styles.miniCard}>
            <div className={styles.miniCardHead}>
              <div className={styles.blockTitleWrap}>
                <ShieldAlert size={16} aria-hidden="true" />
                <span className={styles.blockTitle}>Chiave della pagina</span>
              </div>
              <button
                type="button"
                className={`btn danger ${styles.btnSm}`}
                onClick={() => void state.regeneratePageKey()}
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>Rigenera</span>
              </button>
            </div>
            <div className={styles.statusSub}>
              Sblocca il browser via <strong>Apri TIM Desk</strong> o notifiche. Rigenerarla disconnette gli altri
              browser aperti; questo resta dentro.
            </div>
            {state.pageKeyRegeneratedAt ? (
              <div className={`${styles.chip} ${styles.chipOk}`} style={{ alignSelf: "flex-start" }}>
                <CheckCircle2 size={12} aria-hidden="true" />
                <span>Rigenerata ({state.pageKeyRegeneratedAt})</span>
              </div>
            ) : null}
          </section>
        </div>
      </div>

      {/* Contextual right-hand edit panel */}
      {drawerOpen && selection ? (
        <aside className={styles.drawer} aria-label="Pannello di modifica">
          {selection.kind === "secret" && selectedSecret ? (
            <>
              <div className={styles.drawerHead}>
                <div>
                  <div className={`${styles.drawerTitle} ${styles.mono}`}>{selectedSecret.name}</div>
                  <div className={styles.drawerSub}>{selectedSecret.purpose}</div>
                </div>
                <button
                  type="button"
                  className="btn icon"
                  aria-label="Chiudi pannello"
                  onClick={() => setSelection(null)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>

              <div className={styles.drawerBody}>
                {!selectedSecret.network ? (
                  <button
                    type="button"
                    className={`btn ${styles.btnSm}`}
                    style={{ alignSelf: "flex-start" }}
                    onClick={() => state.copyPlaceholder(selectedSecret.name)}
                  >
                    {state.copiedKey === selectedSecret.name ? (
                      <Check size={14} aria-hidden="true" />
                    ) : (
                      <Copy size={14} aria-hidden="true" />
                    )}
                    <span className={styles.mono}>{`{{secret:${selectedSecret.name}}}`}</span>
                  </button>
                ) : (
                  <span className={styles.chip} style={{ alignSelf: "flex-start" }}>
                    Segreto di rete · valore unico
                  </span>
                )}

                {selectedSecret.values.map((slot) => {
                  const k = slotKey(selectedSecret.name, slot.environment);
                  const isRev = Boolean(state.revealed[k]);
                  const draftVal = editInputs[k] ?? "";
                  const hasAlert = Boolean(slot.missing || slot.lastRejected);

                  return (
                    <div key={k} className={`${styles.slotBox} ${hasAlert ? styles.slotBoxAlert : ""}`}>
                      <div className={styles.slotHeader}>
                        <strong>{slot.environment ?? "rete"}</strong>
                        {slot.lastRejected ? (
                          <span className={`${styles.chip} ${styles.chipBad}`}>
                            <XCircle size={11} aria-hidden="true" />
                            <span>Rifiutato ({slot.lastRejected})</span>
                          </span>
                        ) : slot.set ? (
                          <span className={`${styles.chip} ${styles.chipOk}`}>
                            <CheckCircle2 size={11} aria-hidden="true" />
                            <span>Impostato ({slot.setAt})</span>
                          </span>
                        ) : slot.missing ? (
                          <span className={`${styles.chip} ${styles.chipWarn}`}>Da impostare</span>
                        ) : (
                          <span className={styles.chip}>Non impostato</span>
                        )}
                      </div>

                      {slot.set ? (
                        <>
                          <div className={styles.statusSub}>
                            Ultimo uso: {slot.lastUsed ?? "mai"}
                          </div>
                          <div className={styles.slotValRow}>
                            <code className={styles.valCode}>{isRev ? slot.value : "••••••••••••"}</code>
                            <button
                              type="button"
                              className="btn icon"
                              aria-label={isRev ? "Nascondi valore" : "Mostra valore"}
                              onClick={() => state.toggleReveal(selectedSecret.name, slot.environment)}
                            >
                              {isRev ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                            </button>
                            <button
                              type="button"
                              className="btn icon"
                              aria-label="Cancella valore"
                              onClick={() => void state.deleteSecretValue(selectedSecret.name, slot.environment)}
                            >
                              <Trash2 size={15} aria-hidden="true" />
                            </button>
                          </div>
                        </>
                      ) : null}

                      <div style={{ display: "flex", gap: 8 }}>
                        <input
                          type="password"
                          className={styles.slotInput}
                          placeholder={slot.set ? "Sostituisci valore…" : "Inserisci valore…"}
                          autoComplete="new-password"
                          value={draftVal}
                          onChange={(e) => {
                            setEditInputs((prev) => ({ ...prev, [k]: e.target.value }));
                            setEditErr((prev) => ({ ...prev, [k]: "" }));
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              const err = state.setSecretValue(selectedSecret.name, slot.environment, draftVal);
                              if (err) setEditErr((prev) => ({ ...prev, [k]: err }));
                              else setEditInputs((prev) => ({ ...prev, [k]: "" }));
                            }
                          }}
                        />
                        <button
                          type="button"
                          className={`btn primary ${styles.btnSm}`}
                          onClick={() => {
                            const err = state.setSecretValue(selectedSecret.name, slot.environment, draftVal);
                            if (err) setEditErr((prev) => ({ ...prev, [k]: err }));
                            else setEditInputs((prev) => ({ ...prev, [k]: "" }));
                          }}
                        >
                          Salva
                        </button>
                      </div>
                      {editErr[k] ? <div className={styles.errText}>{editErr[k]}</div> : null}
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}

          {selection.kind === "group" ? (
            <>
              <div className={styles.drawerHead}>
                <div>
                  <div className={styles.drawerTitle}>{GROUP_LABELS[selection.group]}</div>
                  <div className={styles.drawerSub}>{GROUP_DESCRIPTIONS[selection.group]}</div>
                </div>
                <button
                  type="button"
                  className="btn icon"
                  aria-label="Chiudi pannello"
                  onClick={() => setSelection(null)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>

              <div className={styles.drawerBody}>
                {selectedGroupFields.map((f) => (
                  <FieldControl
                    key={f.path}
                    field={f}
                    value={state.draft[f.path] ?? ""}
                    dirty={(state.draft[f.path] ?? "") !== (state.savedValues[f.path] ?? "")}
                    error={state.fieldErrors[f.path]}
                    onChange={(val) => state.updateDraft(f.path, val)}
                    idPrefix="vc"
                  />
                ))}
              </div>

              <div className={styles.drawerFoot}>
                <button
                  type="button"
                  className="btn quiet"
                  disabled={!selectedGroupDirty}
                  onClick={() => state.discardDraft(selectedGroupPaths)}
                >
                  Annulla
                </button>
                <button
                  type="button"
                  className="btn primary"
                  disabled={!selectedGroupDirty}
                  onClick={() => state.saveConfig(selectedGroupPaths)}
                >
                  Salva {GROUP_LABELS[selection.group]}
                </button>
              </div>
            </>
          ) : null}

          {selection.kind === "clients" ? (
            <>
              <div className={styles.drawerHead}>
                <div>
                  <div className={styles.drawerTitle}>Client sull&apos;host</div>
                  <div className={styles.drawerSub}>
                    Eseguiti da <code>host-helper.ps1</code> (<code>desk-clients.ps1</code>)
                  </div>
                </div>
                <button
                  type="button"
                  className="btn icon"
                  aria-label="Chiudi pannello"
                  onClick={() => setSelection(null)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>

              <div className={styles.drawerBody}>
                {!state.hostHelperPresent ? (
                  <div className={styles.statusStripWarn} style={{ padding: 12, borderRadius: 8 }}>
                    <div className={styles.statusSub} style={{ color: "var(--text)" }}>
                      {state.hostHelperMessage}
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      {state.clients.map((c) => (
                        <label key={c.name} className={styles.clientCheck}>
                          <input
                            type="checkbox"
                            checked={Boolean(state.selectedClients[c.name])}
                            disabled={state.clientBusy}
                            onChange={() => state.toggleClient(c.name)}
                            style={{ marginTop: 3 }}
                          />
                          <span style={{ flex: 1 }}>
                            <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                              <strong>{c.label}</strong>
                              <span className={`${styles.chip} ${c.installed ? styles.chipOk : ""}`}>
                                {c.installed ? "Configurato" : "Non configurato"}
                              </span>
                            </span>
                            <div className={styles.statusSub} style={{ marginTop: 2 }}>
                              {c.description}
                            </div>
                          </span>
                        </label>
                      ))}
                    </div>
                    {state.clientError ? <div className={styles.errText}>{state.clientError}</div> : null}
                    {state.clientOutput ? <pre className={styles.outputPre}>{state.clientOutput}</pre> : null}
                  </>
                )}
              </div>

              {state.hostHelperPresent ? (
                <div className={styles.drawerFoot}>
                  <button
                    type="button"
                    className="btn icon"
                    title="Aggiorna stato host"
                    aria-label="Aggiorna stato host"
                    disabled={state.clientBusy}
                    onClick={state.refreshClients}
                  >
                    <RefreshCw size={15} className={state.clientBusy ? "spin" : ""} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={state.clientBusy}
                    onClick={() => void state.runHostClients("remove")}
                  >
                    Rimuovi…
                  </button>
                  <button
                    type="button"
                    className="btn primary"
                    disabled={state.clientBusy}
                    onClick={() => void state.runHostClients("add")}
                  >
                    Configura
                  </button>
                </div>
              ) : null}
            </>
          ) : null}
        </aside>
      ) : null}

      <AddSecretDialog open={addOpen} onOpenChange={setAddOpen} state={state} />
      <PostmanImportDialog open={pmOpen} onOpenChange={setPmOpen} state={state} />
      <SharedImportDialog open={impOpen} onOpenChange={setImpOpen} state={state} />
    </div>
  );
}
