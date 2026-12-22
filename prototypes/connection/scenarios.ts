import type { ConnectionProtoState, LevelKey, LogLine, ProtoScenarioId, ProtoVariantId } from "./types";

export const VARIANT_META: Record<
  ProtoVariantId,
  { key: ProtoVariantId; name: string; subtitle: string }
> = {
  a: {
    key: "a",
    name: "A · Percorso verticale",
    subtitle: "Catena verticale 1° → 2° → gcloud con espansione sul passo attivo",
  },
  b: {
    key: "b",
    name: "B · Focus + Striscia",
    subtitle: "Striscia orizzontale dei 3 livelli + scheda centrale sul passo attivo",
  },
  c: {
    key: "c",
    name: "C · Cruscotto + Log",
    subtitle: "Tabella compatta + corsie copiabili + Log dei programmi affiancato",
  },
  d: {
    key: "d",
    name: "D · Sintesi verticale",
    subtitle: "Base A: percorso verticale, zero doppioni, Scollega tutto in basso, corsie copiabili e Log ad accordion",
  },
  e: {
    key: "e",
    name: "E · Sintesi orizzontale",
    subtitle: "Base B: striscia orizzontale + focus fisso al centro, zero doppioni, Scollega tutto in basso, corsie copiabili e Log ad accordion",
  },
};

export const SCENARIO_LIST: { id: ProtoScenarioId; label: string }[] = [
  { id: "otp2", label: "Attesa OTP 2° liv." },
  { id: "morning", label: "Mattina (tutto giù)" },
  { id: "all-up", label: "Tutto collegato" },
  { id: "drop-expired", label: "Caduta 2° + gcloud scaduto" },
  { id: "error-pw", label: "Errore password + log" },
  { id: "gcloud-code", label: "gcloud codice" },
  { id: "desk-down", label: "Desk spento" },
];

export const LEVEL_LABELS: Record<LevelKey, { name: string; shortRole: string; program: string }> = {
  level1: {
    name: "1° livello",
    shortRole: "Rete TIM base · Kibana · Wonderful",
    program: "strongSwan · IKEv1 + XAuth",
  },
  level2: {
    name: "2° livello",
    shortRole: "GitLab · GKE · console Google",
    program: "openconnect --protocol=pulse",
  },
  gcloud: {
    name: "gcloud",
    shortRole: "Token per kubectl, Lens e Apigee",
    program: "gcloud auth login",
  },
};

export const GCLOUD_FAKE_URL =
  "https://accounts.google.com/o/oauth2/auth?response_type=code&client_id=32555940559.apps.googleusercontent.com&redirect_uri=https%3A%2F%2Fsdk.cloud.google.com%2Fauthcode.html&scope=openid+https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fcloud-platform";

export function buildScenario(id: ProtoScenarioId, nowSec: number): ConnectionProtoState {
  const t = (agoSec: number) => Math.round(nowSec - agoSec);

  const l1Logs: LogLine[] = [
    { id: 1, at: t(7500), level: "info", source: "strongSwan", text: "[IKE] initiating Main Mode IKE_SA level1[1] to 194.243.136.12" },
    { id: 2, at: t(7498), level: "info", source: "strongSwan", text: "[IKE] XAuth authentication of 'u012345@telecomitalia.it' successful" },
    { id: 3, at: t(7497), level: "info", source: "strongSwan", text: "[IKE] installing new virtual IP 10.214.18.42" },
    { id: 4, at: t(7496), level: "info", source: "strongSwan", text: "[IKE] CHILD_SA level1{1} established with SPIs c4a10e2b_i 8f3109ad_o" },
  ];

  const l2Logs: LogLine[] = [
    { id: 5, at: t(7450), level: "info", source: "openconnect", text: "POST https://vpn2.telecomitalia.it/dana-na/auth/url_default/login.cgi" },
    { id: 6, at: t(7448), level: "info", source: "openconnect", text: "Connected to 10.180.4.20:443 (Pulse Secure, pin sha256 verified)" },
    { id: 7, at: t(7446), level: "info", source: "openconnect", text: "ESP session established with server; tun0 up (10.244.71.9)" },
  ];

  const gcloudLogs: LogLine[] = [
    { id: 8, at: t(7410), level: "info", source: "gcloud", text: "Using corporate PAC proxy http://proxy-pac.telecomitalia.it:8080 for oauth2.googleapis.com" },
    { id: 9, at: t(7395), level: "info", source: "gcloud", text: "You are now logged in as [mario.rossi@tim.it]." },
  ];

  switch (id) {
    case "morning":
      return {
        container: "up",
        deskStartedAt: t(180),
        levels: {
          level1: { state: "down", since: null },
          level2: { state: "down", since: null },
          gcloud: { state: "down", since: null },
        },
        step: null,
        errorText: null,
        pac: { state: "pending", at: null, errorText: null },
        savedPsk: true,
        savedPassword2: true,
        logs: [],
        logOpen: false,
        busy: false,
      };

    case "otp2":
      return {
        container: "up",
        deskStartedAt: t(7800),
        levels: {
          level1: { state: "up", since: t(7496), address: "10.214.18.42" },
          level2: { state: "down", since: null },
          gcloud: { state: "down", since: null },
        },
        step: { name: "level2", passwordNeeded: false },
        errorText: null,
        pac: { state: "ok", at: t(7495), errorText: null },
        savedPsk: true,
        savedPassword2: true,
        logs: l1Logs,
        logOpen: false,
        busy: false,
      };

    case "all-up":
      return {
        container: "up",
        deskStartedAt: t(8100),
        levels: {
          level1: { state: "up", since: t(7496), address: "10.214.18.42" },
          level2: { state: "up", since: t(7446) },
          gcloud: { state: "up", since: t(7395), account: "mario.rossi@tim.it" },
        },
        step: null,
        errorText: null,
        pac: { state: "ok", at: t(7495), errorText: null },
        savedPsk: true,
        savedPassword2: true,
        logs: [...l1Logs, ...l2Logs, ...gcloudLogs],
        logOpen: false,
        busy: false,
      };

    case "drop-expired":
      return {
        container: "up",
        deskStartedAt: t(19200),
        levels: {
          level1: { state: "up", since: t(18600), address: "10.214.18.42" },
          level2: { state: "down", since: null, dropped: true },
          gcloud: {
            state: "expired",
            since: null,
            account: "mario.rossi@tim.it",
            errorText: "Token scaduto: refresh rifiutato da Google",
          },
        },
        step: null,
        errorText: null,
        pac: { state: "ok", at: t(18598), errorText: null },
        savedPsk: true,
        savedPassword2: true,
        logs: [
          ...l1Logs,
          ...l2Logs,
          { id: 10, at: t(920), level: "warn", source: "openconnect", text: "Dead Peer Detection failed after 3 probes; gateway closed tunnel (caduta)" },
          { id: 11, at: t(918), level: "warn", source: "openconnect", text: "Session terminated by peer (idle timeout)" },
          { id: 12, at: t(410), level: "warn", source: "gcloud", text: "Reauthentication failed: invalid_grant (Token has been expired or revoked)" },
        ],
        logOpen: false,
        busy: false,
      };

    case "error-pw":
      return {
        container: "up",
        deskStartedAt: t(3600),
        levels: {
          level1: { state: "up", since: t(3420), address: "10.214.18.42" },
          level2: { state: "down", since: null },
          gcloud: { state: "down", since: null },
        },
        step: { name: "level2", passwordNeeded: true },
        errorText: "Il 2° livello ha rifiutato la password: riscrivila, con una nuova OTP.",
        pac: { state: "ok", at: t(3418), errorText: null },
        savedPsk: true,
        savedPassword2: false,
        logs: [
          ...l1Logs,
          { id: 20, at: t(42), level: "info", source: "openconnect", text: "POST https://vpn2.telecomitalia.it/dana-na/auth/url_default/login.cgi" },
          { id: 21, at: t(40), level: "warn", source: "openconnect", text: "Server returned auth challenge: Invalid username or password (code 1004)" },
          { id: 22, at: t(40), level: "error", source: "openconnect", text: "Failed to complete authentication on 2nd level (password rejected)" },
        ],
        logOpen: false,
        busy: false,
      };

    case "gcloud-code":
      return {
        container: "up",
        deskStartedAt: t(5400),
        levels: {
          level1: { state: "up", since: t(5100), address: "10.214.18.42" },
          level2: { state: "up", since: t(5020) },
          gcloud: { state: "down", since: null },
        },
        step: { name: "gcloud", url: GCLOUD_FAKE_URL },
        errorText: null,
        pac: { state: "ok", at: t(5099), errorText: null },
        savedPsk: true,
        savedPassword2: true,
        logs: [
          ...l1Logs,
          ...l2Logs,
          { id: 30, at: t(18), level: "info", source: "gcloud", text: "Starting gcloud auth login --no-launch-browser via corporate PAC proxy" },
          { id: 31, at: t(17), level: "info", source: "gcloud", text: "Waiting for authorization verification code…" },
        ],
        logOpen: false,
        busy: false,
      };

    case "desk-down":
      return {
        container: "down",
        deskStartedAt: null,
        levels: {
          level1: { state: "down", since: null },
          level2: { state: "down", since: null },
          gcloud: { state: "down", since: null },
        },
        step: null,
        errorText: null,
        pac: { state: "pending", at: null, errorText: null },
        savedPsk: true,
        savedPassword2: true,
        logs: [],
        logOpen: false,
        busy: false,
      };
  }
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h} h ${m} min`;
  if (m > 0) return `${m} min`;
  return `${s} s`;
}

export function formatClock(epochSec: number): string {
  return new Date(epochSec * 1000).toTimeString().slice(0, 8);
}

export function stepLevelOf(stepName: string | undefined): LevelKey | null {
  if (stepName === "psk" || stepName === "otp1") return "level1";
  if (stepName === "level2") return "level2";
  if (stepName === "gcloud") return "gcloud";
  return null;
}

export function nextLevelToConnect(state: ConnectionProtoState): LevelKey | null {
  if (state.container !== "up") return null;
  for (const k of ["level1", "level2", "gcloud"] as const) {
    if (state.levels[k].state !== "up") return k;
  }
  return null;
}

export function hasAnythingToDisconnect(state: ConnectionProtoState): boolean {
  if (state.container !== "up") return false;
  return (
    state.levels.level1.state !== "down" ||
    state.levels.level2.state !== "down" ||
    state.levels.gcloud.state === "up" ||
    state.levels.gcloud.state === "expired"
  );
}

export function gcloudWaitingFor(state: ConnectionProtoState): string | null {
  if (state.levels.gcloud.state !== "up") return null;
  if (state.levels.level1.state !== "up") return "1° livello";
  if (state.levels.level2.state !== "up") return "2° livello";
  return null;
}

export function comeBackSummary(state: ConnectionProtoState, keys: LevelKey[]): string {
  const otps = (["level1", "level2"] as const).filter(
    (k) => keys.includes(k) && state.levels[k].state === "up",
  ).length;
  const parts: string[] = [];
  if (otps > 0) parts.push(`${otps} OTP`);
  if (
    keys.includes("gcloud") &&
    (state.levels.gcloud.state === "up" || state.levels.gcloud.state === "expired")
  ) {
    parts.push("un nuovo codice gcloud");
  }
  return parts.length > 0 ? `Per tornare: ${parts.join(" e ")}.` : "";
}
