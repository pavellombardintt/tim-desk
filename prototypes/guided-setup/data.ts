// Three structurally different variants of Configurazione guidata, switchable via ?variant=a|b|c.
// Throwaway prototype with fake data — never merged.

export type StepId =
  | "benvenuto"
  | "condivisa"
  | "matricola"
  | "psk"
  | "level1"
  | "level2"
  | "gcloud"
  | "kibana_collaudo"
  | "kibana_produzione"
  | "client"
  | "riepilogo";

export type StepState = "todo" | "done" | "redo" | "skipped";

export type PhaseId = "preparazione" | "rete" | "facoltativi" | "chiusura";

export type ScenarioId =
  | "primo-avvio"
  | "certificato-cambiato"
  | "dati-mancanti"
  | "facoltativi"
  | "rifai";

export interface StepMeta {
  id: StepId;
  label: string;
  shortLabel: string;
  phase: PhaseId;
  mandatory: boolean;
  skippable: boolean;
  oneLiner: string;
  guideTitle: string;
  guideBullets: string[];
  checkNote?: string;
}

export const PHASES: readonly { id: PhaseId; label: string; hint: string }[] = [
  { id: "preparazione", label: "Preparazione", hint: "Dati e segreto iniziale" },
  { id: "rete", label: "Rete TIM", hint: "Accesso verificato 1° e 2° livello" },
  { id: "facoltativi", label: "Strumenti facoltativi", hint: "Si possono saltare e fare dopo" },
  { id: "chiusura", label: "Riepilogo", hint: "Controllo finale" },
];

export const STEPS: readonly StepMeta[] = [
  {
    id: "benvenuto",
    label: "Benvenuto",
    shortLabel: "Benvenuto",
    phase: "preparazione",
    mandatory: false,
    skippable: false,
    oneLiner: "Cosa tenere a portata di mano prima di iniziare.",
    guideTitle: "Prima di partire",
    guideBullets: [
      "Scollega FortiClient: il 1° livello accetta una sola sessione per utente.",
      "I passi obbligatori sono 5 e portano su 1° e 2° livello in pochi minuti.",
      "Gli ultimi 4 passi (gcloud, Kibana, Client) si possono saltare ora e fare dopo.",
    ],
  },
  {
    id: "condivisa",
    label: "Configurazione condivisa",
    shortLabel: "Condivisa",
    phase: "preparazione",
    mandatory: true,
    skippable: false,
    oneLiner: "Gateway, server e PAC: importa il file di un collega o compila a mano.",
    guideTitle: "Dove trovare i valori",
    guideBullets: [
      "File condiviso: chiedi a un collega di cliccare Esporta in Configurazione (contiene solo dati di rete, zero segreti).",
      "1° livello: in FortiClient apri il profilo VPN (Modifica) → Remote Gateway e Advanced Settings › Phase 1 › Local ID.",
      "2° livello: in Ivanti Secure Access copia il Server URL (senza https://).",
      "PAC aziendale: Impostazioni Windows › Rete e Internet › Proxy › Usa script di installazione.",
    ],
    checkNote: "Il pin del certificato del 2° livello non va cercato a mano: lo legge il Desk al passo 2° livello.",
  },
  {
    id: "matricola",
    label: "Matricola",
    shortLabel: "Matricola",
    phase: "preparazione",
    mandatory: true,
    skippable: false,
    oneLiner: "La tua matricola TIM, usata come utente per entrambi i livelli.",
    guideTitle: "Come viene usata",
    guideBullets: [
      "È l'utente del 1° livello, del 2° livello e di Kibana produzione.",
      "Resta nella configurazione personale: non esce mai quando esporti la configurazione condivisa.",
    ],
  },
  {
    id: "psk",
    label: "PSK del 1° livello",
    shortLabel: "PSK",
    phase: "preparazione",
    mandatory: true,
    skippable: false,
    oneLiner: "Segreto di rete salvato nel Desk (PSK_1_LIVELLO) una volta sola.",
    guideTitle: "Segreto di rete",
    guideBullets: [
      "È la Pre-Shared Key del profilo 1° livello in FortiClient.",
      "Il Desk la salva nei segreti locali (PSK_1_LIVELLO): l'agente non la vede mai.",
    ],
  },
  {
    id: "level1",
    label: "1° livello",
    shortLabel: "1° livello",
    phase: "rete",
    mandatory: true,
    skippable: false,
    oneLiner: "Verifica gratuita del gateway, poi accesso con OTP PingID.",
    guideTitle: "Accesso in due tempi",
    guideBullets: [
      "1. Verifica gratuita: controlla che il nome del gateway si risolva senza consumare un'OTP.",
      "2. OTP PingID: avvia la VPN del 1° livello e scarica il PAC aziendale se configurato.",
      "Nel prototipo: digita 000000 per simulare un'OTP rifiutata; qualsiasi altro codice di 6 cifre collega.",
    ],
    checkNote: "FortiClient deve essere chiuso o scollegato prima di premere Collega.",
  },
  {
    id: "level2",
    label: "2° livello",
    shortLabel: "2° livello",
    phase: "rete",
    mandatory: true,
    skippable: false,
    oneLiner: "Verifica porta 443, conferma certificato del server, password e nuova OTP.",
    guideTitle: "Certificato e credenziali",
    guideBullets: [
      "1. Verifica gratuita: raggiunge il server sulla porta 443 dentro il 1° livello e legge il pin del certificato.",
      "2. Certificato: confermalo una sola volta; il Desk lo salva e rifiuterà certificati diversi.",
      "3. Accesso: password del 2° livello (salvata solo se accettata) + una nuova OTP PingID.",
      "Nel prototipo: digita 000000 per simulare un rifiuto.",
    ],
    checkNote: "Usa una nuova OTP PingID, diversa da quella usata per il 1° livello.",
  },
  {
    id: "gcloud",
    label: "gcloud",
    shortLabel: "gcloud",
    phase: "facoltativi",
    mandatory: false,
    skippable: true,
    oneLiner: "Login Google aziendale per kubectl, Lens e Apigee.",
    guideTitle: "Quando serve gcloud",
    guideBullets: [
      "Serve per interrogare GKE (kubectl, Lens) e Apigee.",
      "Se salti questo passo puoi avviare il login in qualsiasi momento da Collegamento.",
    ],
  },
  {
    id: "kibana_collaudo",
    label: "Kibana collaudo",
    shortLabel: "Kibana evo",
    phase: "facoltativi",
    mandatory: false,
    skippable: true,
    oneLiner: "Host e API key di collaudo, provati con una chiamata di stato.",
    guideTitle: "Verifica leggera",
    guideBullets: [
      "Il Desk chiama /api/status su Kibana collaudo usando il segreto KIBANA_API_KEY.",
      "Nel prototipo: scrivi '401' come API key per simulare una chiave rifiutata.",
      "Puoi saltare e configurarlo più tardi in Configurazione.",
    ],
  },
  {
    id: "kibana_produzione",
    label: "Kibana produzione",
    shortLabel: "Kibana prod",
    phase: "facoltativi",
    mandatory: false,
    skippable: true,
    oneLiner: "Host e password TIM di produzione, provati con la tua matricola.",
    guideTitle: "Verifica leggera",
    guideBullets: [
      "Il Desk chiama /api/status con la tua matricola e il segreto PASSWORD_TIM.",
      "Nel prototipo: scrivi '401' per simulare credenziali rifiutate.",
      "Puoi saltare e configurarlo più tardi in Configurazione.",
    ],
  },
  {
    id: "client",
    label: "Client",
    shortLabel: "Client",
    phase: "facoltativi",
    mandatory: false,
    skippable: true,
    oneLiner: "GitLab TIM, cluster Kubernetes e strumenti sul PC attraverso la corsia utente.",
    guideTitle: "Corsia utente (127.0.0.1:8481)",
    guideBullets: [
      "I tuoi client (git, kubectl, Lens, browser, Postman) passano dalla corsia utente senza conferme.",
      "Browser: il profilo TIM Desk instrada solo i domini TIM e 10.*; il resto esce come sempre.",
      "Postman: proxy HTTP/HTTPS 127.0.0.1:8481 e SSL verification disattivata (certificati interni).",
    ],
    checkNote: "L'aiutante sull'host esegue scripts\\desk-clients.ps1 direttamente da questa scheda.",
  },
  {
    id: "riepilogo",
    label: "Riepilogo",
    shortLabel: "Riepilogo",
    phase: "chiusura",
    mandatory: false,
    skippable: false,
    oneLiner: "Stato finale di ogni passo e apertura di Collegamento.",
    guideTitle: "Tutto pronto",
    guideBullets: [
      "I livelli già collegati restano attivi: completare la configurazione guidata non li scollega.",
      "Puoi sempre rifare la configurazione guidata da Configurazione per completare i passi saltati.",
    ],
  },
];

export const FIELD_HELP: Record<string, string> = {
  "shared.level1.gateway":
    "FortiClient → Modifica profilo 1° livello → Remote Gateway (es. vpn.tim.example.it).",
  "shared.level1.group":
    "FortiClient → Advanced Settings › Phase 1 › Local ID (una parola, di solito maiuscola).",
  "shared.level1.user_domain":
    "Se in FortiClient l'utente è DOMINIO\\matricola, scrivi solo DOMINIO; altrimenti lascia vuoto.",
  "shared.level2.server":
    "Ivanti Secure Access → Server URL della connessione 2° livello, senza https://.",
  "shared.pac_url":
    "Impostazioni Windows › Rete e Internet › Proxy › Usa script di installazione (facoltativo).",
  "shared.clients.gitlab":
    "Host del GitLab TIM senza https://: git usa la corsia utente solo per lui.",
  "shared.clients.kube_clusters":
    "Uno per riga nel formato nome=progetto/location/cluster (crea il contesto tim-desk-<nome>).",
};

export interface SecretMeta {
  set: boolean;
  setAt: string | null;
  rejected?: boolean;
}

export interface HostClientItem {
  name: string;
  label: string;
  description: string;
  installed: boolean;
  canAdd: boolean;
}

export interface SetupConfigValues {
  level1Gateway: string;
  level1Group: string;
  level1UserDomain: string;
  level1Domains: string[];
  level2Server: string;
  level2Pins: string[];
  level2Domains: string[];
  pacUrl: string;
  kibanaCollaudo: string;
  kibanaProduzione: string;
  gitlabHost: string;
  kubeClusters: string;
  matricola: string;
}

export interface LevelRuntime {
  level1Up: boolean;
  level1Checked: boolean;
  level1Address: string | null;
  level1FreeCheck: boolean;
  pacAt: string | null;
  pacError: string | null;
  level2Up: boolean;
  level2Checked: boolean;
  level2Address: string | null;
  level2FreeCheck: boolean;
  level2ServerPin: string | null;
  gcloudUp: boolean;
  gcloudAccount: string | null;
  gcloudAuthUrl: string | null;
}

export interface SetupScenario {
  id: ScenarioId;
  label: string;
  description: string;
  initialStep: StepId;
  completedAt: string | null;
  missingReason: string[];
  config: SetupConfigValues;
  secrets: {
    psk: SecretMeta;
    password2: SecretMeta;
    kibanaCollaudo: SecretMeta;
    kibanaProduzione: SecretMeta;
  };
  kibanaTested: {
    collaudo: boolean;
    produzione: boolean;
  };
  runtime: LevelRuntime;
  skipped: StepId[];
  hostClients: HostClientItem[];
  helperPresent: boolean;
}

export const SAMPLE_SHARED_JSON: Partial<SetupConfigValues> = {
  level1Gateway: "vpn.tim.example.it",
  level1Group: "TIM_REMOTE_L1",
  level1UserDomain: "TELECOMITALIA",
  level1Domains: [".tim.example.it", ".intranet.example.it"],
  level2Server: "10.120.4.12",
  level2Domains: [".gitlab.tim.example.it", ".gke.tim.example.it"],
  pacUrl: "http://pac.corp.example.it/proxy.pac",
  kibanaCollaudo: "https://kibana-evo.tim.example.it:5601",
  kibanaProduzione: "https://kibana-prod.tim.example.it:5601",
  gitlabHost: "gitlab.tim.example.it",
  kubeClusters:
    "collaudo=prj-example-evo/europe-west8/gke-evo-01\nproduzione=prj-example-prod/europe-west8/gke-prod-01",
};

const BASE_HOST_CLIENTS: HostClientItem[] = [
  {
    name: "start-menu",
    label: "Collegamenti nel menu Start",
    description: "Start › TIM Desk: Avvia TIM Desk, Arresta TIM Desk e Apri TIM Desk.",
    installed: true,
    canAdd: true,
  },
  {
    name: "git",
    label: "Proxy git per GitLab TIM",
    description: "Instrada solo l'host del GitLab TIM sulla corsia utente; gli altri remote restano invariati.",
    installed: false,
    canAdd: true,
  },
  {
    name: "kube",
    label: "Contesti kube attraverso il Desk",
    description: "Crea un contesto tim-desk-<nome> per ogni cluster (kubectl e Lens, con token gcloud).",
    installed: false,
    canAdd: true,
  },
  {
    name: "skills",
    label: "Skill dell'agente",
    description: "Copia le skill di TIM Desk per usare la rete TIM solo attraverso la corsia agente.",
    installed: false,
    canAdd: true,
  },
  {
    name: "browser-edge",
    label: "Profilo TIM Desk di Edge",
    description: "Profilo Edge separato con collegamento nel menu Start; manda al Desk solo i domini TIM e 10.*.",
    installed: false,
    canAdd: true,
  },
  {
    name: "browser-chrome",
    label: "Profilo TIM Desk di Chrome",
    description: "Profilo Chrome separato; i profili di tutti i giorni e il proxy di sistema non cambiano.",
    installed: false,
    canAdd: true,
  },
];

export const SERVER_PIN_STANDARD =
  "pin-sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08";
export const SERVER_PIN_ROTATED =
  "pin-sha256:4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a";

export const SCENARIOS: Record<ScenarioId, SetupScenario> = {
  "primo-avvio": {
    id: "primo-avvio",
    label: "Primo avvio",
    description: "Desk nuovo, nessun dato salvato: percorso completo da Benvenuto.",
    initialStep: "benvenuto",
    completedAt: null,
    missingReason: [],
    config: {
      level1Gateway: "",
      level1Group: "",
      level1UserDomain: "",
      level1Domains: [],
      level2Server: "",
      level2Pins: [],
      level2Domains: [],
      pacUrl: "",
      kibanaCollaudo: "",
      kibanaProduzione: "",
      gitlabHost: "",
      kubeClusters: "",
      matricola: "",
    },
    secrets: {
      psk: { set: false, setAt: null },
      password2: { set: false, setAt: null },
      kibanaCollaudo: { set: false, setAt: null },
      kibanaProduzione: { set: false, setAt: null },
    },
    kibanaTested: { collaudo: false, produzione: false },
    runtime: {
      level1Up: false,
      level1Checked: false,
      level1Address: null,
      level1FreeCheck: false,
      pacAt: null,
      pacError: null,
      level2Up: false,
      level2Checked: false,
      level2Address: null,
      level2FreeCheck: false,
      level2ServerPin: null,
      gcloudUp: false,
      gcloudAccount: null,
      gcloudAuthUrl: null,
    },
    skipped: [],
    hostClients: BASE_HOST_CLIENTS.map((c) => ({ ...c })),
    helperPresent: true,
  },

  "certificato-cambiato": {
    id: "certificato-cambiato",
    label: "2° livello · PIN da confermare",
    description: "1° livello su, verifica 443 riuscita ma il certificato del server è diverso da quello salvato.",
    initialStep: "level2",
    completedAt: null,
    missingReason: [],
    config: {
      level1Gateway: "vpn.tim.example.it",
      level1Group: "TIM_REMOTE_L1",
      level1UserDomain: "TELECOMITALIA",
      level1Domains: [".tim.example.it"],
      level2Server: "10.120.4.12",
      level2Pins: [SERVER_PIN_STANDARD],
      level2Domains: [".gitlab.tim.example.it"],
      pacUrl: "http://pac.corp.example.it/proxy.pac",
      kibanaCollaudo: "https://kibana-evo.tim.example.it:5601",
      kibanaProduzione: "https://kibana-prod.tim.example.it:5601",
      gitlabHost: "gitlab.tim.example.it",
      kubeClusters: "collaudo=prj-example-evo/europe-west8/gke-evo-01",
      matricola: "A012345",
    },
    secrets: {
      psk: { set: true, setAt: "oggi, 09:12" },
      password2: { set: false, setAt: null },
      kibanaCollaudo: { set: false, setAt: null },
      kibanaProduzione: { set: false, setAt: null },
    },
    kibanaTested: { collaudo: false, produzione: false },
    runtime: {
      level1Up: true,
      level1Checked: true,
      level1Address: "10.24.18.42",
      level1FreeCheck: true,
      pacAt: "09:14:08",
      pacError: null,
      level2Up: false,
      level2Checked: false,
      level2Address: null,
      level2FreeCheck: true,
      level2ServerPin: SERVER_PIN_ROTATED,
      gcloudUp: false,
      gcloudAccount: null,
      gcloudAuthUrl: null,
    },
    skipped: [],
    hostClients: BASE_HOST_CLIENTS.map((c) => ({ ...c })),
    helperPresent: true,
  },

  "dati-mancanti": {
    id: "dati-mancanti",
    label: "Ripresa · Dati mancanti",
    description: "Configurazione guidata riaperta in automatico: manca la PSK del 1° livello e il 1° livello va riverificato.",
    initialStep: "psk",
    completedAt: "18 dic, 14:20",
    missingReason: ["Segreto PSK_1_LIVELLO mancante"],
    config: {
      level1Gateway: "vpn.tim.example.it",
      level1Group: "TIM_REMOTE_L1",
      level1UserDomain: "TELECOMITALIA",
      level1Domains: [".tim.example.it"],
      level2Server: "10.120.4.12",
      level2Pins: [SERVER_PIN_STANDARD],
      level2Domains: [".gitlab.tim.example.it"],
      pacUrl: "http://pac.corp.example.it/proxy.pac",
      kibanaCollaudo: "https://kibana-evo.tim.example.it:5601",
      kibanaProduzione: "https://kibana-prod.tim.example.it:5601",
      gitlabHost: "gitlab.tim.example.it",
      kubeClusters: "collaudo=prj-example-evo/europe-west8/gke-evo-01",
      matricola: "A012345",
    },
    secrets: {
      psk: { set: false, setAt: null },
      password2: { set: true, setAt: "18 dic, 14:15" },
      kibanaCollaudo: { set: true, setAt: "18 dic, 14:18" },
      kibanaProduzione: { set: false, setAt: null },
    },
    kibanaTested: { collaudo: true, produzione: false },
    runtime: {
      level1Up: true,
      level1Checked: false, // triggers "redo" state!
      level1Address: "10.24.18.42",
      level1FreeCheck: false,
      pacAt: "08:50:11",
      pacError: null,
      level2Up: false,
      level2Checked: false,
      level2Address: null,
      level2FreeCheck: false,
      level2ServerPin: null,
      gcloudUp: false,
      gcloudAccount: null,
      gcloudAuthUrl: null,
    },
    skipped: ["kibana_produzione"],
    hostClients: BASE_HOST_CLIENTS.map((c) => ({
      ...c,
      installed: c.name === "start-menu" || c.name === "git",
    })),
    helperPresent: true,
  },

  facoltativi: {
    id: "facoltativi",
    label: "Obbligatori fatti · Facoltativi",
    description: "1° e 2° livello già collegati e verificati: prova gcloud, Kibana, Client sull'host e Riepilogo.",
    initialStep: "gcloud",
    completedAt: null,
    missingReason: [],
    config: {
      level1Gateway: "vpn.tim.example.it",
      level1Group: "TIM_REMOTE_L1",
      level1UserDomain: "TELECOMITALIA",
      level1Domains: [".tim.example.it"],
      level2Server: "10.120.4.12",
      level2Pins: [SERVER_PIN_STANDARD],
      level2Domains: [".gitlab.tim.example.it"],
      pacUrl: "http://pac.corp.example.it/proxy.pac",
      kibanaCollaudo: "https://kibana-evo.tim.example.it:5601",
      kibanaProduzione: "https://kibana-prod.tim.example.it:5601",
      gitlabHost: "gitlab.tim.example.it",
      kubeClusters:
        "collaudo=prj-example-evo/europe-west8/gke-evo-01\nproduzione=prj-example-prod/europe-west8/gke-prod-01",
      matricola: "A012345",
    },
    secrets: {
      psk: { set: true, setAt: "oggi, 09:10" },
      password2: { set: true, setAt: "oggi, 09:14" },
      kibanaCollaudo: { set: false, setAt: null },
      kibanaProduzione: { set: false, setAt: null },
    },
    kibanaTested: { collaudo: false, produzione: false },
    runtime: {
      level1Up: true,
      level1Checked: true,
      level1Address: "10.24.18.42",
      level1FreeCheck: true,
      pacAt: "09:11:04",
      pacError: null,
      level2Up: true,
      level2Checked: true,
      level2Address: "172.19.8.104",
      level2FreeCheck: true,
      level2ServerPin: SERVER_PIN_STANDARD,
      gcloudUp: false,
      gcloudAccount: null,
      gcloudAuthUrl: null,
    },
    skipped: [],
    hostClients: BASE_HOST_CLIENTS.map((c) => ({ ...c })),
    helperPresent: true,
  },

  rifai: {
    id: "rifai",
    label: "Riepilogo pronto",
    description: "Riaperta da Configurazione: livelli su, alcuni facoltativi saltati, pronto a chiudere.",
    initialStep: "riepilogo",
    completedAt: "20 dic, 10:05",
    missingReason: [],
    config: {
      level1Gateway: "vpn.tim.example.it",
      level1Group: "TIM_REMOTE_L1",
      level1UserDomain: "TELECOMITALIA",
      level1Domains: [".tim.example.it"],
      level2Server: "10.120.4.12",
      level2Pins: [SERVER_PIN_STANDARD],
      level2Domains: [".gitlab.tim.example.it"],
      pacUrl: "http://pac.corp.example.it/proxy.pac",
      kibanaCollaudo: "https://kibana-evo.tim.example.it:5601",
      kibanaProduzione: "https://kibana-prod.tim.example.it:5601",
      gitlabHost: "gitlab.tim.example.it",
      kubeClusters: "collaudo=prj-example-evo/europe-west8/gke-evo-01",
      matricola: "A012345",
    },
    secrets: {
      psk: { set: true, setAt: "20 dic, 09:58" },
      password2: { set: true, setAt: "20 dic, 10:00" },
      kibanaCollaudo: { set: true, setAt: "20 dic, 10:02" },
      kibanaProduzione: { set: false, setAt: null },
    },
    kibanaTested: { collaudo: true, produzione: false },
    runtime: {
      level1Up: true,
      level1Checked: true,
      level1Address: "10.24.18.42",
      level1FreeCheck: true,
      pacAt: "09:02:19",
      pacError: null,
      level2Up: true,
      level2Checked: true,
      level2Address: "172.19.8.104",
      level2FreeCheck: true,
      level2ServerPin: SERVER_PIN_STANDARD,
      gcloudUp: true,
      gcloudAccount: "m.rossi@azienda.example.it",
      gcloudAuthUrl: null,
    },
    skipped: ["kibana_produzione"],
    hostClients: BASE_HOST_CLIENTS.map((c) => ({
      ...c,
      installed: ["start-menu", "git", "kube", "browser-edge"].includes(c.name),
    })),
    helperPresent: true,
  },
};

export const SCENARIO_LIST: readonly SetupScenario[] = [
  SCENARIOS["primo-avvio"],
  SCENARIOS["certificato-cambiato"],
  SCENARIOS["dati-mancanti"],
  SCENARIOS["facoltativi"],
  SCENARIOS["rifai"],
];

export function stepIndex(id: StepId): number {
  return STEPS.findIndex((s) => s.id === id);
}

export function nextStepId(id: StepId): StepId | null {
  const idx = stepIndex(id);
  return idx >= 0 && idx + 1 < STEPS.length ? STEPS[idx + 1].id : null;
}

export function prevStepId(id: StepId): StepId | null {
  const idx = stepIndex(id);
  return idx > 0 ? STEPS[idx - 1].id : null;
}
