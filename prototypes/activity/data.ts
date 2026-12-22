/**
 * Throwaway prototype data & helpers for the Activity ("Registro") section (#31).
 * Static fake data matching the exact structured fields emitted by tim_desk/activity.py,
 * agent_lane.py, user_lane.py, calls.py, connection.py, guided_setup.py, and page.py.
 */

export type ActivityKind = "desk" | "agent lane" | "user lane" | "call";

export type GuardVerdict = "allow" | "confirmed" | "deny" | "refused" | "expired" | "offline";

export type EnvironmentTag = "collaudo" | "produzione" | "rete";

export type Severity = "info" | "ok" | "warn" | "error";

export interface ActivityEntry {
  id: number;
  /** Unix timestamp in seconds */
  at: number;
  kind: ActivityKind;
  /** Human-readable Italian sentence (as formatted by messages.json) */
  summary: string;
  severity: Severity;
  environment?: EnvironmentTag;

  // agent lane fields
  method?: string;
  url?: string;
  verdict?: GuardVerdict;
  status?: number | null;
  reason?: string;
  rule?: string;
  duration?: number;
  confirmationId?: number;

  // user lane fields
  client?: string;
  target?: string;
  outcome?: string;
  bytesOut?: number;
  bytesIn?: number;

  // call fields
  callId?: number;
  callName?: string;
  postmanEnvironment?: string;
  destination?: "collaudo" | "produzione" | null;
  transaction?: string;

  // desk fields
  deskCategory?: "rete" | "configurazione" | "segreti" | "corsia" | "chiamate" | "client";
  detail?: string;
}

export type ScenarioId = "giornata" | "anomalie" | "live" | "da-conferme" | "vuoto";

export interface ScenarioMeta {
  id: ScenarioId;
  label: string;
  description: string;
  focusRowId?: number;
  autoStream?: boolean;
}

export const SCENARIOS: readonly ScenarioMeta[] = [
  {
    id: "giornata",
    label: "Giornata tipo",
    description: "Mix realistico di eventi del Desk, corsia agente, chiamate e corsia utente (nascosta di default).",
  },
  {
    id: "anomalie",
    label: "Incidenti e blocchi",
    description: "Cadute di livello, blocchi della guardia, conferme scadute/rifiutate, segreti mancanti e 502/503.",
  },
  {
    id: "live",
    label: "Agente attivo (live)",
    description: "Flusso continuo di nuove righe ogni 2,5 s per provare auto-follow, pausa e avviso nuove righe.",
    autoStream: true,
  },
  {
    id: "da-conferme",
    label: "Arrivo da Conferme",
    description: "Simula il salto da «Vedi nel Registro» nel pannello Conferme su una richiesta specifica.",
    focusRowId: 14,
  },
  {
    id: "vuoto",
    label: "Avvio pulito",
    description: "Desk appena avviato con una sola riga, utile per valutare gli stati vuoti.",
  },
];

export const KIND_META: Record<
  ActivityKind,
  { label: string; shortLabel: string; defaultOn: boolean; hint: string }
> = {
  desk: {
    label: "Eventi del Desk",
    shortLabel: "Desk",
    defaultOn: true,
    hint: "Avvio, livelli VPN, gcloud, configurazione e segreti",
  },
  "agent lane": {
    label: "Corsia agente",
    shortLabel: "Corsia agente",
    defaultOn: true,
    hint: "Richieste dell'agente valutate dalla guardia",
  },
  call: {
    label: "Chiamate",
    shortLabel: "Chiamate",
    defaultOn: true,
    hint: "Chiamate HTTP inviate dalla sezione Chiamate",
  },
  "user lane": {
    label: "Corsia utente",
    shortLabel: "Corsia utente",
    defaultOn: false,
    hint: "Connessioni di git, kubectl, Lens e profilo TIM Desk (spenta di default)",
  },
};

export const KIND_ORDER: readonly ActivityKind[] = ["desk", "agent lane", "call", "user lane"];

export const RULE_LABEL: Record<string, string> = {
  collaudo: "collaudo",
  produzione: "produzione",
  kibana: "kibana",
  unknown_host: "host sconosciuto",
  path: "percorso",
  https: "https",
  loopback: "loopback",
};

export const VERDICT_META: Record<
  GuardVerdict,
  { label: string; tone: "ok" | "accent" | "bad" | "warn" }
> = {
  allow: { label: "Consentita", tone: "ok" },
  confirmed: { label: "Confermata", tone: "accent" },
  deny: { label: "Bloccata", tone: "bad" },
  refused: { label: "Rifiutata", tone: "bad" },
  expired: { label: "Scaduta", tone: "warn" },
  offline: { label: "Rete giù", tone: "warn" },
};

// Fixed reference clock so timestamps stay clean and deterministic on reload: 2026-12-22 09:52:00 local
export const BASE_NOW = new Date(2026, 11, 22, 9, 52, 0).getTime() / 1000;

function ago(minutes: number, seconds = 0): number {
  return BASE_NOW - minutes * 60 - seconds;
}

export function buildScenarioRows(scenario: ScenarioId): ActivityEntry[] {
  if (scenario === "vuoto") {
    return [
      {
        id: 1,
        at: ago(0, 12),
        kind: "desk",
        summary: "Desk avviato",
        severity: "ok",
        environment: "rete",
        deskCategory: "rete",
        detail: "Container in ascolto su corsia agente (127.0.0.1:8480) e corsia utente (127.0.0.1:8481).",
      },
    ];
  }

  if (scenario === "anomalie") {
    return [
      {
        id: 1,
        at: ago(42, 10),
        kind: "desk",
        summary: "Desk avviato",
        severity: "ok",
        environment: "rete",
        deskCategory: "rete",
      },
      {
        id: 2,
        at: ago(41, 15),
        kind: "desk",
        summary: "1° livello su (10.184.22.91)",
        severity: "ok",
        environment: "rete",
        deskCategory: "rete",
      },
      {
        id: 3,
        at: ago(40, 28),
        kind: "desk",
        summary: "2° livello: OTP rifiutato",
        severity: "warn",
        environment: "rete",
        deskCategory: "rete",
        detail: "PingID ha respinto il codice; nuovo tentativo richiesto su Collegamento.",
      },
      {
        id: 4,
        at: ago(39, 44),
        kind: "desk",
        summary: "2° livello su",
        severity: "ok",
        environment: "rete",
        deskCategory: "rete",
      },
      {
        id: 5,
        at: ago(24, 18),
        kind: "agent lane",
        summary: "POST https://kibana-evo.example.internal/internal/search/es · allow · 200 · 0,6 s",
        severity: "ok",
        environment: "collaudo",
        method: "POST",
        url: "https://kibana-evo.example.internal/internal/search/es",
        verdict: "allow",
        status: 200,
        rule: "kibana",
        duration: 0.6,
      },
      {
        id: 6,
        at: ago(19, 5),
        kind: "desk",
        summary: "Corsia agente: segnaposto {{secret:TOKEN_MAILBOT}} senza valore per collaudo",
        severity: "error",
        environment: "collaudo",
        deskCategory: "segreti",
        detail: "Imposta il segreto TOKEN_MAILBOT per collaudo nella sezione Configurazione.",
      },
      {
        id: 7,
        at: ago(19, 4),
        kind: "agent lane",
        summary:
          "POST https://api-evo.example.internal/cbe/wf/v2/mailbot/messages · deny · 403 · 0,0 s · {{secret:TOKEN_MAILBOT}}: non ha un valore per collaudo",
        severity: "error",
        environment: "collaudo",
        method: "POST",
        url: "https://api-evo.example.internal/cbe/wf/v2/mailbot/messages",
        verdict: "deny",
        status: 403,
        rule: "collaudo",
        reason: "{{secret:TOKEN_MAILBOT}}: non ha un valore per collaudo",
        duration: 0.02,
      },
      {
        id: 8,
        at: ago(15, 42),
        kind: "agent lane",
        summary:
          "GET https://admin-internal.example.internal/actuator/env · deny · 403 · 0,0 s · host non in configurazione",
        severity: "error",
        environment: "rete",
        method: "GET",
        url: "https://admin-internal.example.internal/actuator/env",
        verdict: "deny",
        status: 403,
        rule: "unknown_host",
        reason: "admin-internal.example.internal non appartiene a nessun ambiente configurato",
        duration: 0.01,
      },
      {
        id: 9,
        at: ago(11, 20),
        kind: "agent lane",
        summary:
          "POST https://api-green.example.internal/cbe/wf/v2/orders/retry · expired · 403 · 120,0 s · nessuna risposta entro 2 minuti",
        severity: "warn",
        environment: "produzione",
        method: "POST",
        url: "https://api-green.example.internal/cbe/wf/v2/orders/retry",
        verdict: "expired",
        status: 403,
        rule: "produzione",
        reason: "produzione (api-green.example.internal): nessuna risposta dell'utente entro 2 minuti",
        duration: 120.0,
        confirmationId: 40,
      },
      {
        id: 10,
        at: ago(8, 30),
        kind: "desk",
        summary: "2° livello caduto · gateway chiuso",
        severity: "error",
        environment: "rete",
        deskCategory: "rete",
        detail: "Riconnessione richiesta manualmente dalla sezione Collegamento.",
      },
      {
        id: 11,
        at: ago(8, 12),
        kind: "desk",
        summary: "gcloud scaduto · token revocato o non più valido",
        severity: "warn",
        environment: "rete",
        deskCategory: "rete",
      },
      {
        id: 12,
        at: ago(6, 55),
        kind: "user lane",
        summary: "kubectl · gke-collaudo.example.internal:443 · 503 2° livello giù · 0 B inviati, 0 B ricevuti · 0 s",
        severity: "error",
        environment: "collaudo",
        client: "kubectl",
        target: "gke-collaudo.example.internal:443",
        outcome: "503 2° livello giù",
        bytesOut: 0,
        bytesIn: 0,
        duration: 0.03,
      },
      {
        id: 13,
        at: ago(5, 18),
        kind: "user lane",
        summary:
          "git · gitlab.example.internal:443 · 502 il proxy aziendale chiede le credenziali · 0 B inviati, 0 B ricevuti · 0 s",
        severity: "error",
        environment: "rete",
        client: "git",
        target: "gitlab.example.internal:443",
        outcome: "502 il proxy aziendale chiede le credenziali",
        bytesOut: 0,
        bytesIn: 0,
        duration: 0.14,
      },
      {
        id: 14,
        at: ago(3, 40),
        kind: "agent lane",
        summary:
          "GET https://api-evo.example.internal/cbe/wf/v2/customers/393351200011 · offline · 503 · 0,0 s · 2° livello giù",
        severity: "warn",
        environment: "collaudo",
        method: "GET",
        url: "https://api-evo.example.internal/cbe/wf/v2/customers/393351200011",
        verdict: "offline",
        status: 503,
        rule: "collaudo",
        reason: "2° livello giù: ricollega dalla sezione Collegamento",
        duration: 0.01,
      },
      {
        id: 15,
        at: ago(1, 50),
        kind: "call",
        summary: "POST https://api-evo.example.internal/cbe/wf/v2/activation/check · errore · 15,0 s · ETIMEDOUT",
        severity: "error",
        environment: "collaudo",
        method: "POST",
        url: "https://api-evo.example.internal/cbe/wf/v2/activation/check",
        status: null,
        duration: 15.0,
        callId: 109,
        callName: "Verifica attivazione linea",
        postmanEnvironment: "EVO",
        destination: "collaudo",
        reason: "Connessione scaduta dopo 15 s (ETIMEDOUT)",
      },
      {
        id: 16,
        at: ago(0, 35),
        kind: "agent lane",
        summary:
          "GET https://api-evo.example.internal/cbe/wf/v2/../../etc/passwd · deny · 403 · 0,0 s · percorso non ammesso",
        severity: "error",
        environment: "collaudo",
        method: "GET",
        url: "https://api-evo.example.internal/cbe/wf/v2/../../etc/passwd",
        verdict: "deny",
        status: 403,
        rule: "path",
        reason: "Percorso con segmenti relativi (..) bloccato dalla guardia",
        duration: 0.01,
      },
    ];
  }

  // Standard rich workday ("giornata", "da-conferme", and initial seed for "live")
  const rows: ActivityEntry[] = [
    {
      id: 1,
      at: ago(68, 14),
      kind: "desk",
      summary: "Desk avviato",
      severity: "ok",
      environment: "rete",
      deskCategory: "rete",
      detail: "Corsia agente 127.0.0.1:8480 e corsia utente 127.0.0.1:8481 in ascolto.",
    },
    {
      id: 2,
      at: ago(67, 42),
      kind: "desk",
      summary: "1° livello su (10.184.22.91)",
      severity: "ok",
      environment: "rete",
      deskCategory: "rete",
    },
    {
      id: 3,
      at: ago(67, 38),
      kind: "desk",
      summary: "PAC aziendale scaricato",
      severity: "info",
      environment: "rete",
      deskCategory: "rete",
    },
    {
      id: 4,
      at: ago(66, 51),
      kind: "desk",
      summary: "2° livello su",
      severity: "ok",
      environment: "rete",
      deskCategory: "rete",
    },
    {
      id: 5,
      at: ago(65, 19),
      kind: "desk",
      summary: "gcloud collegato (m.rossi@example.internal)",
      severity: "ok",
      environment: "rete",
      deskCategory: "rete",
    },
    {
      id: 6,
      at: ago(58, 12),
      kind: "user lane",
      summary: "git · gitlab.example.internal:443 · aperta, diretta · 4,8 kB inviati, 182,4 kB ricevuti · 2 s",
      severity: "info",
      environment: "rete",
      client: "git",
      target: "gitlab.example.internal:443",
      outcome: "aperta, diretta",
      bytesOut: 4820,
      bytesIn: 182400,
      duration: 2.1,
    },
    {
      id: 7,
      at: ago(55, 30),
      kind: "user lane",
      summary: "kubectl · gke-collaudo.example.internal:443 · 200 token gcloud · 0 B inviati, 1,9 kB ricevuti · 0 s",
      severity: "ok",
      environment: "collaudo",
      client: "kubectl",
      target: "gke-collaudo.example.internal:443",
      outcome: "200 token gcloud",
      bytesOut: 0,
      bytesIn: 1920,
      duration: 0.4,
    },
    {
      id: 8,
      at: ago(54, 48),
      kind: "user lane",
      summary: "kube collaudo · 10.210.4.12:443 · aperta, inoltro · 12,1 kB inviati, 94,6 kB ricevuti · 18 s",
      severity: "info",
      environment: "collaudo",
      client: "kube collaudo",
      target: "10.210.4.12:443",
      outcome: "aperta, inoltro",
      bytesOut: 12100,
      bytesIn: 94600,
      duration: 18.2,
    },
    {
      id: 9,
      at: ago(44, 5),
      kind: "call",
      summary:
        "POST https://api-evo.example.internal/cbe/wf/v2/auth/login · 200 · 0,4 s · transaction 20261222-090755-8c1b02",
      severity: "ok",
      environment: "collaudo",
      method: "POST",
      url: "https://api-evo.example.internal/cbe/wf/v2/auth/login",
      status: 200,
      duration: 0.4,
      callId: 101,
      callName: "Login Mailbot (sequenza)",
      postmanEnvironment: "EVO",
      destination: "collaudo",
      transaction: "20261222-090755-8c1b02",
    },
    {
      id: 10,
      at: ago(38, 12),
      kind: "desk",
      summary: "Chiamata salvata: Verifica stato ordine (wonderful-evo.postman_collection.json)",
      severity: "info",
      environment: "collaudo",
      deskCategory: "chiamate",
    },
    {
      id: 11,
      at: ago(34, 40),
      kind: "user lane",
      summary: "Lens · 10.210.4.12:443 · aperta, inoltro · 28,4 kB inviati, 412,0 kB ricevuti · 45 s",
      severity: "info",
      environment: "collaudo",
      client: "Lens",
      target: "10.210.4.12:443",
      outcome: "aperta, inoltro",
      bytesOut: 28400,
      bytesIn: 412000,
      duration: 45.0,
    },
    {
      id: 12,
      at: ago(26, 15),
      kind: "agent lane",
      summary: "POST https://kibana-evo.example.internal/internal/search/es · allow · 200 · 0,8 s",
      severity: "ok",
      environment: "collaudo",
      method: "POST",
      url: "https://kibana-evo.example.internal/internal/search/es",
      verdict: "allow",
      status: 200,
      rule: "kibana",
      duration: 0.8,
    },
    {
      id: 13,
      at: ago(25, 58),
      kind: "agent lane",
      summary:
        "GET https://api-evo.example.internal/cbe/wf/v2/orders/9841203?channel=BOT&key={{secret:API_KEY_EVO}} · allow · 200 · 0,3 s",
      severity: "ok",
      environment: "collaudo",
      method: "GET",
      url: "https://api-evo.example.internal/cbe/wf/v2/orders/9841203?channel=BOT&key={{secret:API_KEY_EVO}}",
      verdict: "allow",
      status: 200,
      rule: "collaudo",
      duration: 0.3,
    },
    {
      id: 14,
      at: ago(18, 22),
      kind: "agent lane",
      summary:
        "POST https://kibana-green.example.internal/internal/search/es · confirmed · 200 · 1,4 s",
      severity: "ok",
      environment: "produzione",
      method: "POST",
      url: "https://kibana-green.example.internal/internal/search/es",
      verdict: "confirmed",
      status: 200,
      rule: "kibana",
      duration: 1.4,
      confirmationId: 41,
      detail: "Confermata dall'utente (lettura Kibana produzione · Discover).",
    },
    {
      id: 15,
      at: ago(17, 50),
      kind: "user lane",
      summary:
        "profilo TIM Desk · kibana-evo.example.internal:443 · aperta via proxy-corp:8080 · 3,2 kB inviati, 64,8 kB ricevuti · 12 s",
      severity: "info",
      environment: "collaudo",
      client: "profilo TIM Desk",
      target: "kibana-evo.example.internal:443",
      outcome: "aperta via proxy-corp:8080",
      bytesOut: 3200,
      bytesIn: 64800,
      duration: 12.0,
    },
    {
      id: 16,
      at: ago(14, 9),
      kind: "call",
      summary:
        "POST https://api-evo.example.internal/cbe/wf/v2/orders/verify · 500 · 1,9 s · transaction 20261222-093751-a4f8c1",
      severity: "error",
      environment: "collaudo",
      method: "POST",
      url: "https://api-evo.example.internal/cbe/wf/v2/orders/verify",
      status: 500,
      duration: 1.9,
      callId: 102,
      callName: "Verifica stato ordine",
      postmanEnvironment: "EVO",
      destination: "collaudo",
      transaction: "20261222-093751-a4f8c1",
    },
    {
      id: 17,
      at: ago(12, 34),
      kind: "desk",
      summary: "Corsia agente: Authorization verso Kibana collaudo sostituito con KIBANA_API_KEY",
      severity: "info",
      environment: "collaudo",
      deskCategory: "corsia",
    },
    {
      id: 18,
      at: ago(12, 33),
      kind: "agent lane",
      summary: "POST https://kibana-evo.example.internal/internal/search/es · allow · 200 · 0,5 s",
      severity: "ok",
      environment: "collaudo",
      method: "POST",
      url: "https://kibana-evo.example.internal/internal/search/es",
      verdict: "allow",
      status: 200,
      rule: "kibana",
      duration: 0.5,
    },
    {
      id: 19,
      at: ago(11, 2),
      kind: "user lane",
      summary: "git · gitlab.example.internal:443 · aperta, diretta · 1,4 kB inviati, 28,9 kB ricevuti · 1 s",
      severity: "info",
      environment: "rete",
      client: "git",
      target: "gitlab.example.internal:443",
      outcome: "aperta, diretta",
      bytesOut: 1400,
      bytesIn: 28900,
      duration: 1.1,
    },
    {
      id: 20,
      at: ago(9, 44),
      kind: "agent lane",
      summary:
        "DELETE https://api-green.example.internal/cbe/wf/v2/cache/orders/9841203 · refused · 403 · 14,2 s · l'utente ha risposto No",
      severity: "error",
      environment: "produzione",
      method: "DELETE",
      url: "https://api-green.example.internal/cbe/wf/v2/cache/orders/9841203",
      verdict: "refused",
      status: 403,
      rule: "produzione",
      reason: "produzione (api-green.example.internal): l'utente ha risposto No",
      duration: 14.2,
      confirmationId: 42,
    },
    {
      id: 21,
      at: ago(7, 15),
      kind: "user lane",
      summary: "Lens · 10.210.4.12:443 · aperta, inoltro · 6,5 kB inviati, 148,2 kB ricevuti · 22 s",
      severity: "info",
      environment: "collaudo",
      client: "Lens",
      target: "10.210.4.12:443",
      outcome: "aperta, inoltro",
      bytesOut: 6500,
      bytesIn: 148200,
      duration: 22.0,
    },
    {
      id: 22,
      at: ago(5, 10),
      kind: "desk",
      summary: "Segreto API_KEY_EVO cambiato per collaudo",
      severity: "info",
      environment: "collaudo",
      deskCategory: "segreti",
    },
    {
      id: 23,
      at: ago(4, 20),
      kind: "agent lane",
      summary:
        "GET https://metrics-external.example.org/api/v1/query · deny · 403 · 0,0 s · host sconosciuto",
      severity: "error",
      environment: "rete",
      method: "GET",
      url: "https://metrics-external.example.org/api/v1/query",
      verdict: "deny",
      status: 403,
      rule: "unknown_host",
      reason: "metrics-external.example.org non appartiene a nessun ambiente configurato",
      duration: 0.01,
    },
    {
      id: 24,
      at: ago(3, 18),
      kind: "user lane",
      summary: "kubectl · 10.210.4.12:443 · aperta, inoltro · 2,1 kB inviati, 19,4 kB ricevuti · 1 s",
      severity: "info",
      environment: "collaudo",
      client: "kubectl",
      target: "10.210.4.12:443",
      outcome: "aperta, inoltro",
      bytesOut: 2100,
      bytesIn: 19400,
      duration: 1.0,
    },
    {
      id: 25,
      at: ago(2, 41),
      kind: "call",
      summary:
        "POST https://api-evo.example.internal/cbe/wf/v2/orders/verify · 200 · 0,5 s · transaction 20261222-094919-d92e04",
      severity: "ok",
      environment: "collaudo",
      method: "POST",
      url: "https://api-evo.example.internal/cbe/wf/v2/orders/verify",
      status: 200,
      duration: 0.5,
      callId: 103,
      callName: "Verifica stato ordine",
      postmanEnvironment: "EVO",
      destination: "collaudo",
      transaction: "20261222-094919-d92e04",
    },
    {
      id: 26,
      at: ago(1, 52),
      kind: "agent lane",
      summary: "GET https://api-evo.example.internal/cbe/wf/v2/customers/393351200011/lines · allow · 200 · 0,2 s",
      severity: "ok",
      environment: "collaudo",
      method: "GET",
      url: "https://api-evo.example.internal/cbe/wf/v2/customers/393351200011/lines",
      verdict: "allow",
      status: 200,
      rule: "collaudo",
      duration: 0.2,
    },
    {
      id: 27,
      at: ago(1, 8),
      kind: "user lane",
      summary:
        "profilo TIM Desk · console.cloud.google.com:443 · aperta via proxy-corp:8080 · 14,2 kB inviati, 286,5 kB ricevuti · 9 s",
      severity: "info",
      environment: "rete",
      client: "profilo TIM Desk",
      target: "console.cloud.google.com:443",
      outcome: "aperta via proxy-corp:8080",
      bytesOut: 14200,
      bytesIn: 286500,
      duration: 9.0,
    },
    {
      id: 28,
      at: ago(0, 18),
      kind: "agent lane",
      summary: "POST https://kibana-evo.example.internal/internal/search/es · allow · 200 · 0,4 s",
      severity: "ok",
      environment: "collaudo",
      method: "POST",
      url: "https://kibana-evo.example.internal/internal/search/es",
      verdict: "allow",
      status: 200,
      rule: "kibana",
      duration: 0.4,
    },
  ];

  if (scenario === "live") {
    return rows.slice(-14);
  }
  return rows;
}

const LIVE_TEMPLATES: Array<(id: number, at: number) => ActivityEntry> = [
  (id, at) => ({
    id,
    at,
    kind: "agent lane",
    summary: "POST https://kibana-evo.example.internal/internal/search/es · allow · 200 · 0,5 s",
    severity: "ok",
    environment: "collaudo",
    method: "POST",
    url: "https://kibana-evo.example.internal/internal/search/es",
    verdict: "allow",
    status: 200,
    rule: "kibana",
    duration: 0.5,
  }),
  (id, at) => ({
    id,
    at,
    kind: "agent lane",
    summary: "GET https://api-evo.example.internal/cbe/wf/v2/orders/9841299/history · allow · 200 · 0,3 s",
    severity: "ok",
    environment: "collaudo",
    method: "GET",
    url: "https://api-evo.example.internal/cbe/wf/v2/orders/9841299/history",
    verdict: "allow",
    status: 200,
    rule: "collaudo",
    duration: 0.3,
  }),
  (id, at) => ({
    id,
    at,
    kind: "user lane",
    summary: "kubectl · 10.210.4.12:443 · aperta, inoltro · 1,8 kB inviati, 34,2 kB ricevuti · 1 s",
    severity: "info",
    environment: "collaudo",
    client: "kubectl",
    target: "10.210.4.12:443",
    outcome: "aperta, inoltro",
    bytesOut: 1800,
    bytesIn: 34200,
    duration: 1.0,
  }),
  (id, at) => ({
    id,
    at,
    kind: "agent lane",
    summary:
      "POST https://api-green.example.internal/cbe/wf/v2/orders/sync · refused · 403 · 8,4 s · l'utente ha risposto No",
    severity: "error",
    environment: "produzione",
    method: "POST",
    url: "https://api-green.example.internal/cbe/wf/v2/orders/sync",
    verdict: "refused",
    status: 403,
    rule: "produzione",
    reason: "produzione (api-green.example.internal): l'utente ha risposto No",
    duration: 8.4,
    confirmationId: 44,
  }),
  (id, at) => ({
    id,
    at,
    kind: "call",
    summary:
      "GET https://api-evo.example.internal/cbe/wf/v2/customers/393351200011 · 200 · 0,3 s · transaction 20261222-095310-f10a3b",
    severity: "ok",
    environment: "collaudo",
    method: "GET",
    url: "https://api-evo.example.internal/cbe/wf/v2/customers/393351200011",
    status: 200,
    duration: 0.3,
    callId: 104,
    callName: "Anagrafica cliente EVO",
    postmanEnvironment: "EVO",
    destination: "collaudo",
    transaction: "20261222-095310-f10a3b",
  }),
  (id, at) => ({
    id,
    at,
    kind: "desk",
    summary: "Configurazione cambiata: Personale · Modello della chat",
    severity: "info",
    environment: "rete",
    deskCategory: "configurazione",
  }),
];

export function nextSimulatedRow(prevRows: ActivityEntry[], tickIndex: number): ActivityEntry {
  const maxId = prevRows.reduce((m, r) => Math.max(m, r.id), 0);
  const lastAt = prevRows.reduce((m, r) => Math.max(m, r.at), BASE_NOW);
  const fn = LIVE_TEMPLATES[tickIndex % LIVE_TEMPLATES.length];
  return fn(maxId + 1, lastAt + 3);
}

// ---- Formatting & filtering utilities ----

const IT_DEC = new Intl.NumberFormat("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function formatTime(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function formatFullDateTime(unixSec: number): string {
  return new Date(unixSec * 1000).toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function formatSeconds(seconds?: number): string {
  if (seconds === undefined || seconds === null) return "—";
  if (seconds < 0.05) return "< 0,1 s";
  if (seconds >= 60) {
    const m = Math.floor(seconds / 60);
    const s = Math.round(seconds % 60);
    return `${m} min ${s} s`;
  }
  return `${IT_DEC.format(seconds)} s`;
}

export function formatBytes(bytes?: number): string {
  if (bytes === undefined || bytes === null) return "0 B";
  if (bytes < 1000) return `${Math.round(bytes)} B`;
  let n = bytes;
  for (const unit of ["kB", "MB", "GB"]) {
    n /= 1000;
    if (n < 1000 || unit === "GB") {
      return `${IT_DEC.format(n)} ${unit}`;
    }
  }
  return `${bytes} B`;
}

export function isAnomaly(entry: ActivityEntry): boolean {
  if (entry.severity === "error" || entry.severity === "warn") return true;
  if (entry.verdict && ["deny", "refused", "expired", "offline"].includes(entry.verdict)) return true;
  if (entry.kind === "call" && (entry.status === null || (entry.status !== undefined && entry.status >= 400))) {
    return true;
  }
  return false;
}

export type TimePreset = "all" | "5m" | "15m" | "1h" | "custom";

export interface ActivityFilters {
  kinds: Record<ActivityKind, boolean>;
  query: string;
  onlyAnomalies: boolean;
  timePreset: TimePreset;
  fromTime: string; // HH:MM or HH:MM:SS
  toTime: string;
  outcomeGroup?: "all" | "ok" | "blocked" | "error";
  envFilter?: "all" | EnvironmentTag;
}

export function defaultFilters(): ActivityFilters {
  return {
    kinds: {
      desk: true,
      "agent lane": true,
      call: true,
      "user lane": false,
    },
    query: "",
    onlyAnomalies: false,
    timePreset: "all",
    fromTime: "",
    toTime: "",
    outcomeGroup: "all",
    envFilter: "all",
  };
}

export function matchesOutcomeGroup(entry: ActivityEntry, group: ActivityFilters["outcomeGroup"]): boolean {
  if (!group || group === "all") return true;
  const isBlocked = entry.verdict === "deny" || entry.verdict === "refused" || entry.verdict === "expired";
  if (group === "blocked") {
    return isBlocked;
  }
  if (group === "error") {
    return !isBlocked && isAnomaly(entry);
  }
  // ok
  return !isAnomaly(entry);
}

export function rowSearchHaystack(entry: ActivityEntry): string {
  return [
    entry.summary,
    entry.url,
    entry.method,
    entry.reason,
    entry.rule && RULE_LABEL[entry.rule],
    entry.client,
    entry.target,
    entry.outcome,
    entry.callName,
    entry.postmanEnvironment,
    entry.transaction,
    entry.detail,
    entry.verdict,
    entry.status != null ? String(entry.status) : "",
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function filterEntries(rows: ActivityEntry[], filters: ActivityFilters, latestAt: number): ActivityEntry[] {
  const q = filters.query.trim().toLowerCase();
  const fromNorm = filters.fromTime ? (filters.fromTime + ":00").slice(0, 8) : "";
  const toNorm = filters.toTime ? (filters.toTime + ":59").slice(0, 8) : "";

  const cutoffSec =
    filters.timePreset === "5m"
      ? latestAt - 5 * 60
      : filters.timePreset === "15m"
        ? latestAt - 15 * 60
        : filters.timePreset === "1h"
          ? latestAt - 60 * 60
          : null;

  return rows.filter((r) => {
    if (!filters.kinds[r.kind]) return false;
    if (filters.onlyAnomalies && !isAnomaly(r)) return false;
    if (filters.outcomeGroup && filters.outcomeGroup !== "all" && !matchesOutcomeGroup(r, filters.outcomeGroup)) {
      return false;
    }
    if (filters.envFilter && filters.envFilter !== "all" && r.environment !== filters.envFilter) {
      return false;
    }
    if (cutoffSec !== null && r.at < cutoffSec) return false;
    if (filters.timePreset === "custom" || fromNorm || toNorm) {
      const hm = formatTime(r.at);
      if (fromNorm && hm < fromNorm) return false;
      if (toNorm && hm > toNorm) return false;
    }
    if (q && !rowSearchHaystack(r).includes(q)) return false;
    return true;
  });
}

export function parseUrlParts(url?: string): { host: string; path: string } {
  if (!url) return { host: "", path: "" };
  try {
    const u = new URL(url);
    return { host: u.host, path: u.pathname + u.search };
  } catch {
    return { host: "", path: url };
  }
}

export function entryToPlainLine(entry: ActivityEntry): string {
  return `[${formatTime(entry.at)}] [${KIND_META[entry.kind].label}] ${entry.summary}`;
}
