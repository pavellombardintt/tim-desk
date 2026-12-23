import type { ConfirmationItem } from "../../web/src/state/types";
import type {
  ChatModel,
  HandOverReport,
  LinkedTransaction,
  SavedChat,
  ScenarioId,
} from "./types";

export const CHAT_MODELS: ChatModel[] = [
  { id: "claude-sonnet-4.5", label: "Claude Sonnet 4.5", note: "Bilanciato" },
  { id: "claude-opus-4.5", label: "Claude Opus 4.5", note: "Diagnosi complesse" },
  { id: "gpt-5.3-codex", label: "GPT-5.3 Codex", note: "Analisi codice GitLab" },
  { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", note: "Contesto esteso" },
];

export const SCENARIO_META: Record<ScenarioId, { label: string; short: string }> = {
  "diagnosi-completa": {
    label: "Diagnosi con codice (Collaudo)",
    short: "Diagnosi completa",
  },
  "versione-mancante-e-tag": {
    label: "Versione mancante + tag riscritto (Produzione)",
    short: "Versione / tag",
  },
  "attesa-conferma-e-stream": {
    label: "Streaming + conferma in attesa",
    short: "Stream + Conferme",
  },
  "nuova-chat-e-cambio-tx": {
    label: "Nuova chat + cambio transaction",
    short: "Vuota + cambio tx",
  },
  "copilot-scollegato": {
    label: "Copilot CLI non collegato",
    short: "Collega Copilot",
  },
  "repo-non-trovato": {
    label: "Hand-over solo report B (repo locale assente)",
    short: "Hand-over solo B",
  },
};

export const TX_COLLAUDO_ORDER: LinkedTransaction = {
  id: "tx-9f2a81c4-7b10-4e33-a812-0c4d9e1120af",
  environment: "collaudo",
  bff: "wf-order-bff",
  deployedVersion: "v2.14.3",
  recordCount: 7,
  firstBadSummary: "ext_response 504 su provider-billing (tentativo 2/2)",
  atLabel: "11:42:18",
  proxy: "wf-order-proxy",
};

export const TX_PROD_BILLING: LinkedTransaction = {
  id: "tx-4c110e88-22a9-41f0-9b30-771e5a0041cc",
  environment: "produzione",
  bff: "wf-billing-bff",
  deployedVersion: null,
  recordCount: 2,
  firstBadSummary: "Gateway 502 · nessuna riga di wf-traffic in Kibana",
  atLabel: "09:40:05",
  proxy: "wf-billing-proxy",
};

export const TX_PROD_LEGACY: LinkedTransaction = {
  id: "tx-77bb1201-5e40-4c99-8821-ff019c883210",
  environment: "produzione",
  bff: "wf-legacy-gateway",
  deployedVersion: "v1.9.0",
  recordCount: 5,
  firstBadSummary: "us_response 422 · campo fiscalCode mancante",
  atLabel: "10:15:44",
  proxy: "wf-customer-proxy",
};

export const MOCK_HOST_TRANSACTIONS: LinkedTransaction[] = [
  TX_COLLAUDO_ORDER,
  TX_PROD_LEGACY,
  TX_PROD_BILLING,
];

export const STARTER_PROMPTS_WITH_TX = [
  "Spiega il primo record andato male",
  "Controlla il codice della versione deployata",
  "Verifica lo stato dei pod in Kubernetes",
  "Prepara i punti principali per Continua in locale",
];

export const STARTER_PROMPTS_FREE = [
  "Cerca gli ultimi errori 504 di wf-order-bff in collaudo",
  "Controlla se ci sono pod riavviati su wf-billing-bff",
  "Spiega il codice di errore GW013 del gateway",
];

const ORDER_HANDOVER: HandOverReport = {
  goal: "Capire perché il retry verso provider-billing non rispetta il timeout totale e chiude la chiamata con 502 in collaudo.",
  facts: [
    { label: "Transaction", value: TX_COLLAUDO_ORDER.id, mono: true },
    { label: "Ambiente", value: "Collaudo (evo)" },
    { label: "Primo / ultimo record", value: "11:42:18.104 → 11:42:28.612 (7 record)" },
    { label: "BFF", value: "wf-order-bff", mono: true },
    { label: "Progetto GitLab", value: "wonderful/bff/wf-order-bff", mono: true },
    { label: "Versione deployata (tag)", value: "v2.14.3", mono: true },
    { label: "Copia locale (git describe)", value: "v2.14.3-4-g8b1c2d0 (branch fix/retry-budget)", mono: true },
  ],
  findings: [
    {
      claim: "Il primo errore è ext_response 504 da provider-billing dopo 5012 ms al tentativo 1 e 5008 ms al tentativo 2.",
      evidence: "Kibana record #3 e #5 (wf-order-bff, 11:42:23 e 11:42:28)",
    },
    {
      claim: "OrderTimeoutPolicy usa un timeout per tentativo di 5000 ms, ma il gateway chiude a 10000 ms complessivi.",
      evidence: "OrderTimeoutPolicy.java:142 @ v2.14.3",
    },
    {
      claim: "Il pod wf-order-bff-7c9d4f-x82k1 è Running senza OOM o riavvii.",
      evidence: "GKE namespace evo-wf · 0 restart",
    },
  ],
  hypotheses: [
    {
      text: "Il secondo tentativo supera il budget di 10 s del gateway quando il primo fallisce per timeout pieno.",
      check: "Verificare retryBudgetMs e perAttemptTimeoutMs in OrderTimeoutPolicy.java:138-156 e application-evo.yml.",
    },
    {
      text: "L'eccezione ReadTimeoutException non azzera il backoff di 300 ms prima del tentativo 2.",
      check: "Controllare BillingClient.java:89 sul ramo di retry.",
    },
  ],
  openQuestions: [
    "Il budget del gateway in produzione è 10 s come in collaudo o 15 s?",
  ],
  firstStep:
    "Porta la copia locale al tag v2.14.3 (o confronta il diff corrente), poi verifica ogni ipotesi; concluso quando ognuna è confermata o smentita con file:riga.",
  reportPath: "%TEMP%\\tim-desk\\hand-over\\tx-9f2a81c4\\report.md",
  transcriptPath: "%TEMP%\\tim-desk\\hand-over\\tx-9f2a81c4\\transcript.md",
  localRepoFound: true,
  localRepoName: "wf-order-bff",
  localRepoPath: "C:\\Users\\palombar\\Projects\\TIM\\wf-order-bff",
  localGitDescribe: "v2.14.3-4-g8b1c2d0",
  cliForkAvailable: true,
  cliCommand:
    'copilot --resume fork-9f2a81c4-7b10 -C "C:\\Users\\palombar\\Projects\\TIM\\wf-order-bff"',
};

const LEGACY_HANDOVER_B_ONLY: HandOverReport = {
  goal: "Verificare perché la validazione del campo fiscalCode rifiuta con 422 i clienti business in produzione.",
  facts: [
    { label: "Transaction", value: TX_PROD_LEGACY.id, mono: true },
    { label: "Ambiente", value: "Produzione (green)" },
    { label: "Primo / ultimo record", value: "10:15:44.020 → 10:15:44.410 (5 record)" },
    { label: "BFF", value: "wf-legacy-gateway", mono: true },
    { label: "Progetto GitLab", value: "wonderful/legacy/wf-legacy-gateway", mono: true },
    { label: "Versione deployata (tag)", value: "v1.9.0", mono: true },
    { label: "Copia locale", value: "Non trovata nella cartella dei repository configurata" },
  ],
  findings: [
    {
      claim: "us_response restituisce HTTP 422 con codice VAL_019 (fiscalCode richiesto anche per partita IVA 11 cifre).",
      evidence: "Kibana record #4 (wf-legacy-gateway, 10:15:44)",
    },
    {
      claim: "CustomerValidator.java:64 controlla lunghezza fissa 16 caratteri senza eccezione per canale B2B.",
      evidence: "CustomerValidator.java:64 @ v1.9.0",
    },
  ],
  hypotheses: [
    {
      text: "Il flag allowVatAsFiscalCode è stato rimosso o non letto nel profilo green.",
      check: "Verificare CustomerValidator.java:58-72 e configmap green-wf-legacy.",
    },
  ],
  openQuestions: [
    "Il canale chiamante dovrebbe inviare vatNumber o valorizzare anche fiscalCode?",
  ],
  firstStep:
    "Clona o apri la copia locale di wf-legacy-gateway sul tag v1.9.0, poi verifica l'ipotesi con file:riga.",
  reportPath: "%TEMP%\\tim-desk\\hand-over\\tx-77bb1201\\report.md",
  transcriptPath: "%TEMP%\\tim-desk\\hand-over\\tx-77bb1201\\transcript.md",
  localRepoFound: false,
  cliForkAvailable: false,
};

function makeSecondarySavedChats(): SavedChat[] {
  return [
    {
      id: "chat-prod-422",
      title: "Errore 422 fiscalCode su clienti B2B",
      updatedLabel: "Ieri · 16:20",
      group: "week",
      expiresInDays: 6,
      transaction: TX_PROD_LEGACY,
      messages: [
        {
          id: "m-p1",
          role: "user",
          time: "16:18",
          text: "Perché questa chiamata in produzione ha risposto 422?",
        },
        {
          id: "m-p2",
          role: "assistant",
          time: "16:19",
          summary:
            "Il BFF wf-legacy-gateway (v1.9.0) rifiuta con VAL_019 le partite IVA a 11 cifre nel campo fiscalCode.",
          text: "Ho controllato il percorso su Kibana e il validatore in GitLab alla versione deployata v1.9.0: il record #4 registra un rifiuto di validazione sul campo `fiscalCode`.",
          bullets: [
            "Record #4 (`us_response`): HTTP `422`, codice interno `VAL_019`.",
            "In `CustomerValidator.java:64` (`v1.9.0`) il controllo richiede esattamente 16 caratteri alfanumerici.",
          ],
          codeBlock: {
            file: "src/main/java/it/tim/wf/CustomerValidator.java",
            line: 64,
            tag: "v1.9.0",
            code: `if (fiscalCode == null || fiscalCode.length() != 16) {\n  throw new ValidationException("VAL_019", "fiscalCode non valido");\n}`,
          },
          steps: [
            {
              id: "sp1",
              tool: "kibana",
              label: "Percorso su Kibana",
              detail: "5 record trovati in Produzione · 1° errore su record #4 (422)",
              durationMs: 410,
              status: "done",
              evidenceId: "ev-leg-1",
            },
            {
              id: "sp2",
              tool: "gitlab",
              label: "Codice GitLab · v1.9.0",
              detail: "CustomerValidator.java:58-76",
              durationMs: 320,
              status: "done",
              evidenceId: "ev-leg-2",
            },
          ],
        },
      ],
      evidence: [
        {
          id: "ev-leg-1",
          kind: "kibana",
          title: "Record #4 · us_response 422",
          subtitle: "wf-legacy-gateway · Produzione · 10:15:44",
          versionTag: "v1.9.0",
          snippet: `{"status":422,"errorCode":"VAL_019","field":"fiscalCode","len":11}`,
          messageId: "m-p2",
        },
        {
          id: "ev-leg-2",
          kind: "gitlab",
          title: "CustomerValidator.java:64",
          subtitle: "wonderful/legacy/wf-legacy-gateway",
          versionTag: "v1.9.0",
          snippet: `if (fiscalCode == null || fiscalCode.length() != 16) {\n  throw new ValidationException("VAL_019", "fiscalCode non valido");\n}`,
          messageId: "m-p2",
        },
      ],
      handOver: LEGACY_HANDOVER_B_ONLY,
    },
    {
      id: "chat-free-gw013",
      title: "Codici errore GW013 sul gateway",
      updatedLabel: "3 giorni fa",
      group: "week",
      expiresInDays: 4,
      transaction: null,
      messages: [
        {
          id: "m-f1",
          role: "user",
          time: "14:05",
          text: "Quando il gateway restituisce GW013 senza log del BFF, quali sono le cause più frequenti?",
        },
        {
          id: "m-f2",
          role: "assistant",
          time: "14:06",
          summary:
            "GW013 indica un rifiuto prima del BFF: token scaduto, header obbligatorio assente o route non abilitata sul proxy.",
          text: "Un rifiuto `GW013` nasce sul gateway prima che la richiesta raggiunga il BFF, quindi è normale non trovare righe di `wf-traffic` in Kibana.",
          bullets: [
            "Token di login scaduto o revocato sul profilo chiamante.",
            "Header `X-Channel-Id` mancante o non ammesso per quel proxy.",
            "Politica di rate-limit superata in collaudo durante test di carico.",
          ],
        },
      ],
      evidence: [],
      handOver: null,
    },
    {
      id: "chat-expiring",
      title: "Timeout sporadico su wf-cart-bff",
      updatedLabel: "6 giorni fa",
      group: "week",
      expiresInDays: 1,
      transaction: {
        id: "tx-110a99b2-3c14-4d01-8f20-aa9100bc4412",
        environment: "collaudo",
        bff: "wf-cart-bff",
        deployedVersion: "v2.9.1",
        recordCount: 4,
        firstBadSummary: "ext_response 503 su provider-inventory",
        atLabel: "17:09:31",
      },
      messages: [
        {
          id: "m-e1",
          role: "user",
          time: "17:12",
          text: "Il carrello ha dato 503, era un riavvio del pod?",
        },
        {
          id: "m-e2",
          role: "assistant",
          time: "17:13",
          summary: "Nessun riavvio del BFF: il 503 arriva da provider-inventory durante la finestra di deploy.",
          text: "Il pod di `wf-cart-bff` non si è riavviato; il `503` proviene direttamente da `provider-inventory` (durata 180 ms, rientrato al minuto successivo).",
        },
      ],
      evidence: [],
      handOver: null,
    },
  ];
}

export interface ScenarioData {
  chats: SavedChat[];
  activeChatId: string;
  pageTransaction: LinkedTransaction | null;
  copilotConnected: boolean;
  isStreaming: boolean;
  pendingConfirmations: ConfirmationItem[];
}

export function buildScenario(scenario: ScenarioId): ScenarioData {
  const secondary = makeSecondarySavedChats();

  if (scenario === "diagnosi-completa") {
    const mainChat: SavedChat = {
      id: "chat-order-502",
      title: "502 su wf-order-bff dopo doppio retry",
      updatedLabel: "Oggi · 11:45",
      group: "today",
      expiresInDays: 7,
      transaction: TX_COLLAUDO_ORDER,
      messages: [
        {
          id: "m1",
          role: "user",
          time: "11:43",
          text: "Spiega il primo record andato male di questa transaction e controlla il codice della versione deployata.",
        },
        {
          id: "m2",
          role: "assistant",
          time: "11:44",
          summary:
            "Il gateway chiude con 502 dopo 10 s perché wf-order-bff (v2.14.3) esegue due tentativi da 5 s ciascuno verso provider-billing senza budget complessivo.",
          text: "Ho letto il percorso in collaudo (7 record) e il codice di `wf-order-bff` al tag **`v2.14.3`**. Il problema parte sul **record #3** (`ext_response 504` da `provider-billing` dopo 5012 ms): il BFF ritenta una seconda volta, che va ancora in timeout a 5008 ms, superando il limite di 10 s del gateway.",
          bullets: [
            "**1° errore (record #3)**: `POST /billing/v2/reserve` → `504` dopo `5012 ms` (`tentativo 1`).",
            "**Retry (record #5)**: nuovo timeout `504` dopo `5008 ms` + `300 ms` di backoff; il gateway taglia a `10000 ms` con `502`.",
            "**Kubernetes**: `wf-order-bff-7c9d4f-x82k1` è `Running` con `0` riavvii e CPU/memoria nella norma.",
          ],
          codeBlock: {
            file: "src/main/java/it/tim/wf/order/OrderTimeoutPolicy.java",
            line: 142,
            tag: "v2.14.3",
            code: `// Tag v2.14.3 — manca il cap rispetto al timeout del gateway (10s)\nDuration perAttempt = Duration.ofMillis(5000);\nint maxAttempts = 2; // 2 * 5000ms + 300ms backoff > 10000ms`,
          },
          steps: [
            {
              id: "st1",
              tool: "kibana",
              label: "Percorso su Kibana",
              detail: "7 record in Collaudo · 1° errore su record #3 (ext_response 504)",
              durationMs: 420,
              status: "done",
              evidenceId: "ev-1",
            },
            {
              id: "st2",
              tool: "kibana",
              label: "Dettaglio record #3 e #5",
              detail: "Estratta versione deployata v2.14.3 dall'immagine del container",
              durationMs: 260,
              status: "done",
              evidenceId: "ev-2",
            },
            {
              id: "st3",
              tool: "gitlab",
              label: "Codice GitLab · v2.14.3",
              detail: "OrderTimeoutPolicy.java:132-160 (commit coerente con la data del record)",
              durationMs: 390,
              status: "done",
              evidenceId: "ev-3",
            },
            {
              id: "st4",
              tool: "kubernetes",
              label: "Pod GKE · evo-wf",
              detail: "wf-order-bff-7c9d4f-x82k1 · Running · 0 restart",
              durationMs: 310,
              status: "done",
              evidenceId: "ev-4",
            },
          ],
        },
        {
          id: "m3",
          role: "user",
          time: "11:45",
          text: "Conviene ridurre il timeout per tentativo o disattivare il retry su 504?",
        },
        {
          id: "m4",
          role: "assistant",
          time: "11:45",
          summary:
            "Con un gateway a 10 s conviene mantenere un solo retry solo se il timeout del primo tentativo scende a 3500 ms; altrimenti su 504 conviene fallire subito.",
          text: "Dipende dal p99 reale di `provider-billing`, ma lato codice in `OrderTimeoutPolicy.java:142` la causa è chiara: due tentativi da 5 s sforano sempre il gateway. Se vuoi applicare la modifica sul repo locale `wf-order-bff`, puoi usare **Continua in locale** qui sotto.",
          bullets: [
            "**Opzione 1**: portare `perAttempt` a `3500 ms` e introdurre un `totalBudget = 8500 ms`.",
            "**Opzione 2**: non ritentare su `ReadTimeoutException` per le chiamate `POST /reserve` non idempotenti.",
          ],
        },
      ],
      evidence: [
        {
          id: "ev-1",
          kind: "kibana",
          title: "Record #3 · ext_response 504",
          subtitle: "wf-order-bff · tentativo 1/2 · 5012 ms",
          versionTag: "v2.14.3",
          snippet: `{"type":"ext_response","target":"provider-billing","status":504,"elapsedMs":5012,"attempt":1}`,
          messageId: "m2",
        },
        {
          id: "ev-2",
          kind: "kibana",
          title: "Record #5 · ext_response 504",
          subtitle: "wf-order-bff · tentativo 2/2 · 5008 ms",
          versionTag: "v2.14.3",
          snippet: `{"type":"ext_response","target":"provider-billing","status":504,"elapsedMs":5008,"attempt":2,"gatewayClosed":true}`,
          messageId: "m2",
        },
        {
          id: "ev-3",
          kind: "gitlab",
          title: "OrderTimeoutPolicy.java:142",
          subtitle: "wonderful/bff/wf-order-bff",
          versionTag: "v2.14.3",
          snippet: `Duration perAttempt = Duration.ofMillis(5000);\nint maxAttempts = 2; // manca cap rispetto al gateway`,
          messageId: "m2",
        },
        {
          id: "ev-4",
          kind: "kubernetes",
          title: "Pod wf-order-bff-7c9d4f-x82k1",
          subtitle: "GKE evo-wf · Running · 0 restart",
          snippet: `READY: 1/1\nSTATUS: Running\nRESTARTS: 0\nAGE: 3d\nCPU: 42m\nMEM: 318Mi`,
          messageId: "m2",
        },
      ],
      handOver: ORDER_HANDOVER,
    };

    return {
      chats: [mainChat, ...secondary],
      activeChatId: mainChat.id,
      pageTransaction: TX_COLLAUDO_ORDER,
      copilotConnected: true,
      isStreaming: false,
      pendingConfirmations: [],
    };
  }

  if (scenario === "versione-mancante-e-tag") {
    const prodTxWithWarning: LinkedTransaction = {
      ...TX_PROD_BILLING,
      deployedVersion: null,
      tagRewrittenWarning:
        "Il tag v3.8.1 punta a un commit successivo alla data del record (11:18 vs 09:40).",
    };

    const chat: SavedChat = {
      id: "chat-prod-version",
      title: "502 senza log BFF · scelta versione deployata",
      updatedLabel: "Oggi · 09:48",
      group: "today",
      expiresInDays: 7,
      transaction: prodTxWithWarning,
      messages: [
        {
          id: "mv1",
          role: "user",
          time: "09:46",
          text: "Controlla perché il gateway ha dato 502 su questa transaction in produzione e guarda il codice del BFF.",
        },
        {
          id: "mv2",
          role: "assistant",
          time: "09:47",
          summary:
            "Il percorso ha solo 2 righe del gateway e nessuna versione deployata: serve scegliere quale tag di wf-billing-bff leggere.",
          text: "In Kibana questa transaction ha solo i record del gateway (`wf-billing-proxy`, HTTP `502`): il BFF `wf-billing-bff` non ha scritto log, quindi il record **non porta nessuna versione deployata**. Ho trovato però l'ultimo record di `wf-billing-bff` in **Produzione**, che gira su **`v3.8.1`**. Come vuoi procedere?",
          steps: [
            {
              id: "sv1",
              tool: "kibana",
              label: "Percorso su Kibana (Produzione)",
              detail: "Solo 2 record gateway (502) · nessuna riga wf-traffic",
              durationMs: 490,
              status: "warning",
              evidenceId: "ev-v1",
            },
            {
              id: "sv2",
              tool: "kibana",
              label: "Ultima versione deployata in Produzione",
              detail: "wf-billing-bff · ultimo record 42 min fa → tag v3.8.1",
              durationMs: 310,
              status: "done",
              evidenceId: "ev-v2",
            },
          ],
          versionPrompt: {
            bff: "wf-billing-bff",
            environment: "produzione",
            proposedVersion: "v3.8.1",
            proposedSeenLabel: "ultimo record di wf-billing-bff in produzione (42 min fa)",
          },
        },
        {
          id: "mv3",
          role: "assistant",
          time: "09:48",
          summary:
            "Avviso sul tag v3.8.1: il commit del tag è più recente del record, quindi il codice potrebbe essere stato riscritto.",
          warning:
            "Attenzione: il commit del tag v3.8.1 (oggi 11:18) è successivo al record (oggi 09:40). Il tag potrebbe essere stato riscritto e il codice letto potrebbe non coincidere con quello che ha girato.",
          text: "Prima di aprire i sorgenti su `v3.8.1`, segnalo che la data del commit su GitLab è **successiva** all'orario del record in Kibana. Seleziona sopra se vuoi comunque ispezionare `v3.8.1` oppure indicare un altro tag o commit.",
          steps: [
            {
              id: "sv3",
              tool: "gitlab",
              label: "Verifica tag v3.8.1 su GitLab",
              detail: "Commit del tag (11:18) successivo al record (09:40) · possibile tag riscritto",
              durationMs: 240,
              status: "warning",
              evidenceId: "ev-v3",
            },
          ],
        },
      ],
      evidence: [
        {
          id: "ev-v1",
          kind: "kibana",
          title: "Record #2 · Gateway 502",
          subtitle: "wf-billing-proxy · Produzione · 09:40:05",
          snippet: `{"proxy":"wf-billing-proxy","status":502,"upstream":"wf-billing-bff","note":"no wf-traffic record"}`,
          messageId: "mv2",
        },
        {
          id: "ev-v2",
          kind: "kibana",
          title: "Ultimo record noto · wf-billing-bff",
          subtitle: "Produzione · 42 min fa · versione v3.8.1",
          versionTag: "v3.8.1",
          snippet: `{"app":"wf-billing-bff","image":"registry.tim/wf-billing-bff:v3.8.1"}`,
          messageId: "mv2",
        },
        {
          id: "ev-v3",
          kind: "gitlab",
          title: "Avviso tag v3.8.1 riscritto",
          subtitle: "Commit 11:18 > Record 09:40",
          versionTag: "v3.8.1",
          snippet: `tag v3.8.1 -> commit 7e91a04 (2026-12-23 11:18) > record timestamp (09:40)`,
          messageId: "mv3",
        },
      ],
      handOver: null,
    };

    return {
      chats: [chat, ...secondary],
      activeChatId: chat.id,
      pageTransaction: prodTxWithWarning,
      copilotConnected: true,
      isStreaming: false,
      pendingConfirmations: [],
    };
  }

  if (scenario === "attesa-conferma-e-stream") {
    const now = Math.floor(Date.now() / 1000);
    const pendingConf: ConfirmationItem = {
      id: 904,
      rev: 1,
      asked_at: now - 18,
      expires_at: now + 102,
      sentence: "La chat chiede di chiamare POST /api/v1/cache/refresh su wf-order-bff in collaudo",
      technical: "POST https://evo.tim.internal/wf-order-bff/api/v1/cache/refresh",
      request: {
        method: "POST",
        url: "https://evo.tim.internal/wf-order-bff/api/v1/cache/refresh",
        headers: {
          "Content-Type": "application/json",
          "X-Caller": "desk-chat",
        },
        body: JSON.stringify({ scope: "billing-routing", dryRun: true }, null, 2),
        rule: "collaudo-write-needs-confirmation",
        caller: "desk-chat",
      },
      closed: null,
      closed_at: null,
      result: null,
    };

    const chat: SavedChat = {
      id: "chat-streaming-conf",
      title: "Verifica cache routing · in attesa di conferma",
      updatedLabel: "Ora",
      group: "today",
      expiresInDays: 7,
      transaction: TX_COLLAUDO_ORDER,
      messages: [
        {
          id: "ms1",
          role: "user",
          time: "12:01",
          text: "Verifica se il dry-run del refresh cache su wf-order-bff in collaudo restituisce ancora il vecchio endpoint.",
        },
        {
          id: "ms2",
          role: "assistant",
          time: "12:01",
          streaming: true,
          summary:
            "Richiesta POST trattenuta dalla guardia: serve il tuo sì o no nel pannello Conferme per proseguire.",
          text: "Ho letto la configurazione del pod in collaudo. Per verificare il dry-run devo inviare una chiamata `POST` su `wf-order-bff`: la **guardia** l'ha trattenuta e attende la tua decisione in **Conferme**…",
          pageUpdateNote: "Ha aggiornato la transaction in esame sulla pagina (tx-9f2a81c4…)",
          steps: [
            {
              id: "ss1",
              tool: "page",
              label: "Transaction in esame aggiornata",
              detail: "Caricata tx-9f2a81c4… (Collaudo) nella sezione Transaction",
              durationMs: 120,
              status: "done",
            },
            {
              id: "ss2",
              tool: "kubernetes",
              label: "ConfigMap GKE · evo-wf",
              detail: "Letta billing-routing-cfg · endpoint primario evo-billing-02",
              durationMs: 340,
              status: "done",
              evidenceId: "ev-s1",
            },
            {
              id: "ss3",
              tool: "http",
              label: "In attesa di conferma in Conferme",
              detail: "POST /api/v1/cache/refresh · trattenuta dalla guardia (scade fra 1:42)",
              status: "waiting_confirmation",
              confirmationId: 904,
            },
          ],
        },
      ],
      evidence: [
        {
          id: "ev-s1",
          kind: "kubernetes",
          title: "ConfigMap billing-routing-cfg",
          subtitle: "GKE evo-wf · Collaudo",
          snippet: `primaryEndpoint: https://evo-billing-02.tim.internal\nfallbackTimeoutMs: 5000`,
          messageId: "ms2",
        },
      ],
      handOver: null,
    };

    return {
      chats: [chat, ...secondary],
      activeChatId: chat.id,
      pageTransaction: TX_COLLAUDO_ORDER,
      copilotConnected: true,
      isStreaming: true,
      pendingConfirmations: [pendingConf],
    };
  }

  if (scenario === "nuova-chat-e-cambio-tx") {
    const emptyChat: SavedChat = {
      id: "chat-fresh",
      title: "Nuova chat",
      updatedLabel: "Ora",
      group: "today",
      expiresInDays: 7,
      transaction: TX_COLLAUDO_ORDER,
      messages: [],
      evidence: [],
      handOver: null,
      pageTransactionMismatch: TX_PROD_LEGACY,
    };

    return {
      chats: [emptyChat, ...secondary],
      activeChatId: emptyChat.id,
      pageTransaction: TX_PROD_LEGACY,
      copilotConnected: true,
      isStreaming: false,
      pendingConfirmations: [],
    };
  }

  if (scenario === "copilot-scollegato") {
    const emptyChat: SavedChat = {
      id: "chat-unlinked",
      title: "Nuova chat",
      updatedLabel: "Ora",
      group: "today",
      expiresInDays: 7,
      transaction: TX_COLLAUDO_ORDER,
      messages: [],
      evidence: [],
      handOver: null,
    };

    return {
      chats: [emptyChat],
      activeChatId: emptyChat.id,
      pageTransaction: TX_COLLAUDO_ORDER,
      copilotConnected: false,
      isStreaming: false,
      pendingConfirmations: [],
    };
  }

  // scenario === "repo-non-trovato"
  const legacyChat = secondary[0];
  return {
    chats: [legacyChat, ...secondary.slice(1)],
    activeChatId: legacyChat.id,
    pageTransaction: TX_PROD_LEGACY,
    copilotConnected: true,
    isStreaming: false,
    pendingConfirmations: [],
  };
}
