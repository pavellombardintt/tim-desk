import type {
  ConfigFieldDef,
  ConfigGroup,
  PostmanCandidate,
  ScenarioData,
  ScenarioKey,
  VariantKey,
} from "./types";

export const VARIANTS: readonly { key: VariantKey; name: string; subtitle: string }[] = [
  { key: "a", name: "Sezioni a tab", subtitle: "4 schede per compito + barra Salva in basso" },
  { key: "b", name: "Indice + Ricerca", subtitle: "Indice laterale, ricerca globale e matrice segreti" },
  { key: "c", name: "Panoramica + Pannello", subtitle: "Riepilogo compatto + modifica contestuale a destra" },
  { key: "d", name: "Indice accessibile (B+)", subtitle: "B rifinita: indice comprimibile, scope espliciti, matrice responsiva, barra Salva" },
];

export const GROUP_LABELS: Record<ConfigGroup, string> = {
  level1: "1° livello",
  level2: "2° livello",
  corporate_network: "Rete aziendale",
  collaudo: "Collaudo",
  produzione: "Produzione",
  clients: "Client",
  personal: "Personale",
};

export const GROUP_DESCRIPTIONS: Record<ConfigGroup, string> = {
  level1: "Accesso IPsec con PSK e OTP PingID, base per tutta la rete TIM.",
  level2: "Accesso su 1° livello per GitLab, GKE e console Google.",
  corporate_network: "URL del PAC aziendale per il traffico fuori dai due livelli.",
  collaudo: "Host consentiti nella corsia agente e indirizzo di Kibana evo.",
  produzione: "Host di produzione soggetti alle regole della guardia e indirizzo di Kibana green.",
  clients: "Indirizzo GitLab TIM e contesti Kubernetes esposti tramite il Desk.",
  personal: "Matricola, cartelle locali, browser e lingua della pagina.",
};

export const FIELDS: readonly ConfigFieldDef[] = [
  {
    path: "shared.level1.gateway",
    part: "shared",
    group: "level1",
    label: "Gateway",
    kind: "text",
    mandatory: true,
    placeholder: "vpn1.esempio.it",
  },
  {
    path: "shared.level1.group",
    part: "shared",
    group: "level1",
    label: "Gruppo",
    kind: "text",
    mandatory: true,
    placeholder: "TIM-CORP-IPSEC",
  },
  {
    path: "shared.level1.user_domain",
    part: "shared",
    group: "level1",
    label: "Dominio dell'utente",
    kind: "text",
    placeholder: "telecomitalia.local",
  },
  {
    path: "shared.level1.domains",
    part: "shared",
    group: "level1",
    label: "Domini",
    kind: "domains",
    placeholder: "uno per riga, es. .tim.it o api-evo.esempio.it",
    hint: "Nomi raggiungibili solo con il 1° livello su (senza https://). Il profilo TIM Desk li instrada al Desk; a livello giù risponde 503.",
  },
  {
    path: "shared.level1.networks",
    part: "shared",
    group: "level1",
    label: "Reti",
    kind: "networks",
    placeholder: "uno per riga, es. 10.80.0.0/16",
    hint: "Reti CIDR raggiungibili solo con il 1° livello su (host chiamati per IP).",
  },
  {
    path: "shared.level2.server",
    part: "shared",
    group: "level2",
    label: "Server",
    kind: "text",
    mandatory: true,
    placeholder: "vpn2.esempio.it",
  },
  {
    path: "shared.level2.pins",
    part: "shared",
    group: "level2",
    label: "Pin del certificato",
    kind: "list",
    mandatory: true,
    placeholder: "pin-sha256:...",
    hint: "Impronte del certificato del server di 2° livello (una per riga).",
  },
  {
    path: "shared.level2.domains",
    part: "shared",
    group: "level2",
    label: "Domini",
    kind: "domains",
    placeholder: "uno per riga, es. gitlab.tim.it o .gke.tim.it",
    hint: "Nomi raggiungibili solo con il 2° livello su (senza https://). A livello giù la corsia utente risponde subito 503.",
  },
  {
    path: "shared.level2.networks",
    part: "shared",
    group: "level2",
    label: "Reti",
    kind: "networks",
    placeholder: "uno per riga, es. 10.81.0.0/16",
    hint: "Reti CIDR di 2° livello, es. endpoint privati dei cluster GKE.",
  },
  {
    path: "shared.pac_url",
    part: "shared",
    group: "corporate_network",
    label: "URL del PAC",
    kind: "text",
    placeholder: "http://pac.aziendale.local/proxy.pac",
  },
  {
    path: "shared.environments.collaudo.hosts",
    part: "shared",
    group: "collaudo",
    label: "Host",
    kind: "hosts",
    placeholder: "wf-*-evo.tim.it o api-evo.tim.it/cbe/wf/",
    hint: "Host riconosciuti dalla guardia in collaudo (* per parte di etichetta, .dominio per sottodomini, prefisso percorso opzionale).",
  },
  {
    path: "shared.environments.collaudo.kibana",
    part: "shared",
    group: "collaudo",
    label: "Host di Kibana",
    kind: "text",
    placeholder: "kibana-evo.tim.it:5601",
  },
  {
    path: "shared.environments.produzione.hosts",
    part: "shared",
    group: "produzione",
    label: "Host",
    kind: "hosts",
    placeholder: "wf-*-green.tim.it o api.tim.it/cbe/wf/",
    hint: "Host di produzione: la guardia consente letture e chiede conferma per scritture; gli host fuori da entrambi gli ambienti sono bloccati.",
  },
  {
    path: "shared.environments.produzione.kibana",
    part: "shared",
    group: "produzione",
    label: "Host di Kibana",
    kind: "text",
    placeholder: "kibana-green.tim.it",
  },
  {
    path: "shared.clients.gitlab",
    part: "shared",
    group: "clients",
    label: "Host del GitLab TIM",
    kind: "text",
    placeholder: "gitlab.tim.it",
  },
  {
    path: "shared.clients.kube_clusters",
    part: "shared",
    group: "clients",
    label: "Cluster Kubernetes",
    kind: "clusters",
    placeholder: "collaudo=tim-evo-prj/europe-west4/gke-evo",
    hint: "Formato nome=progetto/location/cluster: crea il contesto tim-desk-<nome>.",
  },
  {
    path: "personal.matricola",
    part: "personal",
    group: "personal",
    label: "Matricola",
    kind: "text",
    placeholder: "X012345",
  },
  {
    path: "personal.postman_folders",
    part: "personal",
    group: "personal",
    label: "Cartelle Postman",
    kind: "list",
    placeholder: "C:\\Users\\nome\\Postman\\collections",
    hint: "Cartelle lette da Chiamate (una per riga). Richiede riavvio del Desk se aggiungi nuove cartelle.",
  },
  {
    path: "personal.chat_folders",
    part: "personal",
    group: "personal",
    label: "Cartelle della chat",
    kind: "list",
    placeholder: "C:\\Users\\nome\\Projects\\wonderful-bff",
    hint: "Repository locali usati dalla chat per leggere il codice alla versione deployata.",
  },
  {
    path: "personal.chat_model",
    part: "personal",
    group: "personal",
    label: "Modello della chat",
    kind: "text",
    placeholder: "claude-sonnet-4.5",
  },
  {
    path: "personal.browser",
    part: "personal",
    group: "personal",
    label: "Browser della pagina",
    kind: "text",
    placeholder: "vuoto = predefinito Windows, oppure msedge.exe / chrome.exe",
  },
  {
    path: "personal.language",
    part: "personal",
    group: "personal",
    label: "Lingua",
    kind: "language",
  },
  {
    path: "personal.theme",
    part: "personal",
    group: "personal",
    label: "Tema",
    kind: "theme",
  },
];

const CLUSTER_RE = /^[a-z0-9][a-z0-9-]*=[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*$/;
const DOMAIN_RE = /^\.?[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/;
const HOST_RE = /^(\.?[a-z0-9*]([a-z0-9*-]*[a-z0-9*])?(\.[a-z0-9*]([a-z0-9*-]*[a-z0-9*])?)*)(\/\S*)?$/;
const CIDR_RE = /^(\d{1,3}\.){3}\d{1,3}(\/(\d|[12]\d|3[0-2]))?$/;

export function validateField(field: ConfigFieldDef, rawValue: string): string | null {
  const trimmed = rawValue.trim();
  if (field.kind === "text" || field.kind === "language" || field.kind === "theme") {
    return null;
  }
  const lines = rawValue
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (field.kind === "domains") {
    for (const line of lines) {
      for (const token of line.split(/[\s,;]+/).filter(Boolean)) {
        const cleaned = token.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").split(/[/:?#]/)[0]?.toLowerCase() ?? "";
        if (!DOMAIN_RE.test(cleaned)) {
          return `"${token}" non è un dominio valido (es. gitlab.esempio.it o .esempio.it).`;
        }
      }
    }
  } else if (field.kind === "networks") {
    for (const line of lines) {
      if (!CIDR_RE.test(line)) {
        return `"${line}" non è una rete valida (es. 10.81.0.0/16).`;
      }
      const octets = line.split("/")[0]?.split(".").map(Number) ?? [];
      if (octets.some((n) => n < 0 || n > 255)) {
        return `"${line}" contiene ottetti IP fuori intervallo.`;
      }
    }
  } else if (field.kind === "hosts") {
    for (const line of lines) {
      const rest = line.replace(/^https?:\/\//i, "");
      const slash = rest.indexOf("/");
      const normalized =
        slash === -1 ? rest.toLowerCase() : `${rest.slice(0, slash).toLowerCase()}${rest.slice(slash)}`;
      if (!HOST_RE.test(normalized)) {
        return `"${line}" non è un host valido (es. wf-*-evo.tim.it o api.tim.it/cbe/wf/).`;
      }
    }
  } else if (field.kind === "clusters") {
    for (const line of lines) {
      if (!CLUSTER_RE.test(line)) {
        return `"${line}" non rispetta nome=progetto/location/cluster.`;
      }
    }
  }
  return null;
}

export const SAMPLE_SHARED_IMPORT: Record<string, string> = {
  "shared.level1.gateway": "vpn1-mi.corp.tim.it",
  "shared.level1.group": "TIM-DEV-IPSEC",
  "shared.level1.user_domain": "telecomitalia.local",
  "shared.level1.domains": ".evo.tim.it\n.green.tim.it\nkibana-evo.tim.it\nkibana-green.tim.it",
  "shared.level1.networks": "10.80.0.0/16\n10.84.12.0/24",
  "shared.level2.server": "ivanti-gw2.tim.it",
  "shared.level2.pins": "pin-sha256:9f4c82ab10de77b1a0c5192e0d4131c49f8a7c11e3",
  "shared.level2.domains": "gitlab.tim.it\n.gke.internal.tim.it\nconsole.cloud.google.com",
  "shared.level2.networks": "10.92.0.0/16",
  "shared.pac_url": "http://pac.corp.tim.it/tim-proxy.pac",
  "shared.environments.collaudo.hosts": "wf-*-evo.tim.it\napi-evo.tim.it/cbe/wf/\nmailbot-evo.tim.it",
  "shared.environments.collaudo.kibana": "kibana-evo.tim.it:5601",
  "shared.environments.produzione.hosts": "wf-*-green.tim.it\napi.tim.it/cbe/wf/",
  "shared.environments.produzione.kibana": "kibana-green.tim.it",
  "shared.clients.gitlab": "gitlab.tim.it",
  "shared.clients.kube_clusters":
    "collaudo=tim-wf-evo/europe-west4/gke-wf-evo\nproduzione=tim-wf-prod/europe-west4/gke-wf-prod",
};

export const SAMPLE_POSTMAN_CANDIDATES: PostmanCandidate[] = [
  {
    id: "pm-1",
    where: "Mailbot_EVO.postman_environment.json › client_secret",
    key: "client_secret",
    value: "mb_evo_9481a9c2f01e7b44",
    name: "CLIENT_SECRET_MAILBOT",
    environment: "collaudo",
    also: 2,
    selected: true,
  },
  {
    id: "pm-2",
    where: "Wonderful_CRM.postman_collection.json › Auth / OAuth Token › consumerSecret",
    key: "consumerSecret",
    value: "crm_cs_00481bf9a2c49e1081",
    name: "CONSUMER_SECRET_CRM",
    environment: "collaudo",
    also: 0,
    selected: true,
  },
  {
    id: "pm-3",
    where: "DCC_Green.postman_environment.json › api_key",
    key: "api_key",
    value: "dcc_prod_k91f02a4981d7e22c10",
    name: "API_KEY_DCC",
    environment: "produzione",
    also: 1,
    selected: false,
  },
  {
    id: "pm-4",
    where: "Wonderful_CRM.postman_collection.json › Billing / Verifica › x-api-key",
    key: "x-api-key",
    value: "bill_key_8812d7e0",
    name: "X_API_KEY_BILLING",
    environment: "collaudo",
    also: 0,
    selected: false,
  },
];

const BASE_VALUES: Record<string, string> = {
  ...SAMPLE_SHARED_IMPORT,
  "personal.matricola": "X012345",
  "personal.postman_folders": "C:\\Users\\palombar\\Postman\\wonderful\nC:\\Users\\palombar\\Postman\\mailbot",
  "personal.chat_folders": "C:\\Users\\palombar\\Projects\\wf-bff-mailbot\nC:\\Users\\palombar\\Projects\\wf-bff-dcc",
  "personal.chat_model": "claude-sonnet-4.5",
  "personal.browser": "msedge.exe",
  "personal.language": "it",
  "personal.theme": "",
};

const BASE_CLIENTS = [
  {
    name: "menu",
    label: "Collegamenti nel menu Start",
    description: "Start > TIM Desk: Avvia TIM Desk, Arresta TIM Desk e Apri TIM Desk (scheda già sbloccata).",
    installed: true,
    canAdd: true,
  },
  {
    name: "git",
    label: "Proxy git per GitLab TIM",
    description: "Instrada git sulla corsia utente solo per l'host GitLab TIM configurato; gli altri remote restano invariati.",
    installed: true,
    canAdd: true,
  },
  {
    name: "kube",
    label: "Contesti kube attraverso il Desk",
    description: "Crea tim-desk-<nome> per ogni cluster (inoltro TCP + token gcloud via kube-token.ps1) per kubectl e Lens.",
    installed: true,
    canAdd: true,
  },
  {
    name: "skills",
    label: "Skill dell'agente",
    description: "Copia le skill di TIM Desk (tim-access, trace-request) nella cartella utente dell'agente.",
    installed: true,
    canAdd: true,
  },
  {
    name: "browser-edge",
    label: "Profilo TIM Desk di Edge",
    description: "Profilo Edge separato con collegamento Start > TIM Desk - Edge: invia al Desk solo i domini dei due livelli.",
    installed: true,
    canAdd: true,
  },
  {
    name: "browser-chrome",
    label: "Profilo TIM Desk di Chrome",
    description: "Profilo Chrome separato per la rete TIM; i profili di tutti i giorni non cambiano.",
    installed: false,
    canAdd: true,
  },
  {
    name: "browser-firefox",
    label: "Profilo TIM Desk di Firefox (legacy)",
    description: "Profilo creato da una versione precedente: può solo essere rimosso.",
    installed: true,
    canAdd: false,
  },
];

export const SCENARIOS: Record<ScenarioKey, ScenarioData> = {
  normale: {
    key: "normale",
    label: "Operativa",
    summary: "Configurazione completa, 4 segreti noti + 3 applicativi, aiutante sull'host attivo",
    setup: {
      completedAt: "14 dic 2026, 09:18",
      open: false,
      resumeStep: "benvenuto",
      missing: [],
    },
    values: { ...BASE_VALUES },
    secrets: [
      {
        name: "PSK_1_LIVELLO",
        purpose: "PSK del 1° livello",
        network: true,
        mandatory: true,
        values: [
          {
            environment: null,
            set: true,
            missing: false,
            setAt: "14 dic, 09:05",
            lastUsed: "oggi, 08:42",
            lastRejected: null,
            value: "T1m-IpSec#Psk9921!",
          },
        ],
      },
      {
        name: "PASSWORD_2_LIVELLO",
        purpose: "Password del 2° livello",
        network: true,
        mandatory: true,
        values: [
          {
            environment: null,
            set: true,
            missing: false,
            setAt: "14 dic, 09:11",
            lastUsed: "oggi, 08:43",
            lastRejected: null,
            value: "Ivanti$Pass2026!",
          },
        ],
      },
      {
        name: "KIBANA_API_KEY",
        purpose: "API key di Kibana evo",
        network: false,
        mandatory: true,
        values: [
          {
            environment: "collaudo",
            set: true,
            missing: false,
            setAt: "14 dic, 09:14",
            lastUsed: "oggi, 11:20",
            lastRejected: null,
            value: "VnlXNEVZNEJrOXBfZGVtb19ldm9fa2V5",
          },
        ],
      },
      {
        name: "PASSWORD_TIM",
        purpose: "Password TIM, con la matricola, per Kibana green",
        network: false,
        mandatory: true,
        values: [
          {
            environment: "produzione",
            set: true,
            missing: false,
            setAt: "14 dic, 09:16",
            lastUsed: "ieri, 17:04",
            lastRejected: null,
            value: "TimDomain#Pwd88",
          },
        ],
      },
      {
        name: "CLIENT_SECRET_MAILBOT",
        purpose: "OAuth2 client secret del BFF Mailbot",
        network: false,
        mandatory: false,
        values: [
          {
            environment: "collaudo",
            set: true,
            missing: false,
            setAt: "15 dic, 14:22",
            lastUsed: "oggi, 11:12",
            lastRejected: null,
            value: "mb_evo_9481a9c2f01e7b44",
          },
          {
            environment: "produzione",
            set: true,
            missing: false,
            setAt: "15 dic, 14:23",
            lastUsed: "18 dic, 16:40",
            lastRejected: null,
            value: "mb_prod_77c4e01b88a91f30",
          },
        ],
      },
      {
        name: "CLIENT_SECRET_DCC",
        purpose: "Credenziale OAuth2 per servizi DCC",
        network: false,
        mandatory: false,
        values: [
          {
            environment: "collaudo",
            set: true,
            missing: false,
            setAt: "16 dic, 10:05",
            lastUsed: "ieri, 15:31",
            lastRejected: null,
            value: "dcc_evo_4410f92b7e1c",
          },
          {
            environment: "produzione",
            set: false,
            missing: false,
            setAt: null,
            lastUsed: null,
            lastRejected: null,
          },
        ],
      },
      {
        name: "API_KEY_CRM",
        purpose: "Chiave API gateway CRM Wonderful",
        network: false,
        mandatory: false,
        values: [
          {
            environment: "collaudo",
            set: true,
            missing: false,
            setAt: "17 dic, 16:48",
            lastUsed: "oggi, 09:55",
            lastRejected: null,
            value: "crm_evo_ak_51089d3e",
          },
          {
            environment: "produzione",
            set: true,
            missing: false,
            setAt: "17 dic, 16:49",
            lastUsed: null,
            lastRejected: null,
            value: "crm_prod_ak_99210c4a",
          },
        ],
      },
    ],
    hostHelperPresent: true,
    hostHelperMessage: "",
    clients: BASE_CLIENTS.map((c) => ({ ...c })),
  },

  attenzioni: {
    key: "attenzioni",
    label: "Segreto rifiutato",
    summary: "KIBANA_API_KEY rifiutato oggi, PASSWORD_TIM da impostare, kube non configurato",
    setup: {
      completedAt: "14 dic 2026, 09:18",
      open: false,
      resumeStep: "kibana_produzione",
      missing: [],
    },
    values: { ...BASE_VALUES },
    secrets: [
      {
        name: "PSK_1_LIVELLO",
        purpose: "PSK del 1° livello",
        network: true,
        mandatory: true,
        values: [
          {
            environment: null,
            set: true,
            missing: false,
            setAt: "14 dic, 09:05",
            lastUsed: "oggi, 08:42",
            lastRejected: null,
            value: "T1m-IpSec#Psk9921!",
          },
        ],
      },
      {
        name: "PASSWORD_2_LIVELLO",
        purpose: "Password del 2° livello",
        network: true,
        mandatory: true,
        values: [
          {
            environment: null,
            set: true,
            missing: false,
            setAt: "02 nov, 09:11",
            lastUsed: "oggi, 08:43",
            lastRejected: "ieri, 18:10",
            value: "OldIvanti#2026",
          },
        ],
      },
      {
        name: "KIBANA_API_KEY",
        purpose: "API key di Kibana evo",
        network: false,
        mandatory: true,
        values: [
          {
            environment: "collaudo",
            set: true,
            missing: false,
            setAt: "01 ott, 11:00",
            lastUsed: "oggi, 10:14",
            lastRejected: "oggi, 10:14",
            value: "ZXhwaXJlZF9ldm9fa2V5",
          },
        ],
      },
      {
        name: "PASSWORD_TIM",
        purpose: "Password TIM, con la matricola, per Kibana green",
        network: false,
        mandatory: true,
        values: [
          {
            environment: "produzione",
            set: false,
            missing: true,
            setAt: null,
            lastUsed: null,
            lastRejected: null,
          },
        ],
      },
      {
        name: "CLIENT_SECRET_MAILBOT",
        purpose: "OAuth2 client secret del BFF Mailbot",
        network: false,
        mandatory: false,
        values: [
          {
            environment: "collaudo",
            set: true,
            missing: false,
            setAt: "15 dic, 14:22",
            lastUsed: "oggi, 11:12",
            lastRejected: null,
            value: "mb_evo_9481a9c2f01e7b44",
          },
          {
            environment: "produzione",
            set: false,
            missing: false,
            setAt: null,
            lastUsed: null,
            lastRejected: null,
          },
        ],
      },
    ],
    hostHelperPresent: true,
    hostHelperMessage: "",
    clients: BASE_CLIENTS.filter((c) => c.name !== "browser-firefox").map((c) =>
      c.name === "kube" ? { ...c, installed: false } : { ...c },
    ),
  },

  "primo-uso": {
    key: "primo-uso",
    label: "Incompleta",
    summary: "Configurazione guidata non completata, campi obbligatori e segreti di rete mancanti",
    setup: {
      completedAt: null,
      open: true,
      resumeStep: "condivisa",
      missing: ["1° livello · Gateway", "2° livello · Pin del certificato", "Segreto PSK_1_LIVELLO"],
    },
    values: {
      "shared.level1.gateway": "",
      "shared.level1.group": "TIM-DEV-IPSEC",
      "shared.level1.user_domain": "",
      "shared.level1.domains": "",
      "shared.level1.networks": "",
      "shared.level2.server": "ivanti-gw2.tim.it",
      "shared.level2.pins": "",
      "shared.level2.domains": "",
      "shared.level2.networks": "",
      "shared.pac_url": "",
      "shared.environments.collaudo.hosts": "",
      "shared.environments.collaudo.kibana": "",
      "shared.environments.produzione.hosts": "",
      "shared.environments.produzione.kibana": "",
      "shared.clients.gitlab": "",
      "shared.clients.kube_clusters": "",
      "personal.matricola": "",
      "personal.postman_folders": "",
      "personal.chat_folders": "",
      "personal.chat_model": "",
      "personal.browser": "",
      "personal.language": "",
      "personal.theme": "",
    },
    secrets: [
      {
        name: "PSK_1_LIVELLO",
        purpose: "PSK del 1° livello",
        network: true,
        mandatory: true,
        values: [{ environment: null, set: false, missing: true, setAt: null, lastUsed: null, lastRejected: null }],
      },
      {
        name: "PASSWORD_2_LIVELLO",
        purpose: "Password del 2° livello",
        network: true,
        mandatory: true,
        values: [{ environment: null, set: false, missing: true, setAt: null, lastUsed: null, lastRejected: null }],
      },
      {
        name: "KIBANA_API_KEY",
        purpose: "API key di Kibana evo",
        network: false,
        mandatory: true,
        values: [{ environment: "collaudo", set: false, missing: true, setAt: null, lastUsed: null, lastRejected: null }],
      },
      {
        name: "PASSWORD_TIM",
        purpose: "Password TIM, con la matricola, per Kibana green",
        network: false,
        mandatory: true,
        values: [{ environment: "produzione", set: false, missing: true, setAt: null, lastUsed: null, lastRejected: null }],
      },
    ],
    hostHelperPresent: true,
    hostHelperMessage: "",
    clients: BASE_CLIENTS.filter((c) => c.canAdd).map((c) => ({ ...c, installed: false })),
  },

  "senza-aiutante": {
    key: "senza-aiutante",
    label: "Host offline",
    summary: "L'aiutante sull'host (host-helper.ps1) non risponde; resto operativo",
    setup: {
      completedAt: "14 dic 2026, 09:18",
      open: false,
      resumeStep: "benvenuto",
      missing: [],
    },
    values: { ...BASE_VALUES },
    secrets: [
      {
        name: "PSK_1_LIVELLO",
        purpose: "PSK del 1° livello",
        network: true,
        mandatory: true,
        values: [
          {
            environment: null,
            set: true,
            missing: false,
            setAt: "14 dic, 09:05",
            lastUsed: "oggi, 08:42",
            lastRejected: null,
            value: "T1m-IpSec#Psk9921!",
          },
        ],
      },
      {
        name: "PASSWORD_2_LIVELLO",
        purpose: "Password del 2° livello",
        network: true,
        mandatory: true,
        values: [
          {
            environment: null,
            set: true,
            missing: false,
            setAt: "14 dic, 09:11",
            lastUsed: "oggi, 08:43",
            lastRejected: null,
            value: "Ivanti$Pass2026!",
          },
        ],
      },
      {
        name: "KIBANA_API_KEY",
        purpose: "API key di Kibana evo",
        network: false,
        mandatory: true,
        values: [
          {
            environment: "collaudo",
            set: true,
            missing: false,
            setAt: "14 dic, 09:14",
            lastUsed: "oggi, 11:20",
            lastRejected: null,
            value: "VnlXNEVZNEJrOXBfZGVtb19ldm9fa2V5",
          },
        ],
      },
      {
        name: "PASSWORD_TIM",
        purpose: "Password TIM, con la matricola, per Kibana green",
        network: false,
        mandatory: true,
        values: [
          {
            environment: "produzione",
            set: true,
            missing: false,
            setAt: "14 dic, 09:16",
            lastUsed: "ieri, 17:04",
            lastRejected: null,
            value: "TimDomain#Pwd88",
          },
        ],
      },
      {
        name: "CLIENT_SECRET_MAILBOT",
        purpose: "OAuth2 client secret del BFF Mailbot",
        network: false,
        mandatory: false,
        values: [
          {
            environment: "collaudo",
            set: true,
            missing: false,
            setAt: "15 dic, 14:22",
            lastUsed: "oggi, 11:12",
            lastRejected: null,
            value: "mb_evo_9481a9c2f01e7b44",
          },
          {
            environment: "produzione",
            set: true,
            missing: false,
            setAt: "15 dic, 14:23",
            lastUsed: "18 dic, 16:40",
            lastRejected: null,
            value: "mb_prod_77c4e01b88a91f30",
          },
        ],
      },
    ],
    hostHelperPresent: false,
    hostHelperMessage:
      "L'aiutante sull'host non è attivo: avvia TIM Desk dallo script start-desk.ps1 (o dal menu Start) per configurare i client da questa pagina.",
    clients: [],
  },
};

export function parsePostmanJsonFile(rawText: string, fileName: string): PostmanCandidate[] | null {
  let doc: Record<string, unknown>;
  try {
    doc = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    return null;
  }
  const secretKeyRe = /secret|password|pwd|token|api[-_]?key|assertion|jwt|authorization|cookie/i;
  const toName = (...parts: string[]) =>
    parts
      .filter(Boolean)
      .join("_")
      .toUpperCase()
      .replace(/[^A-Z0-9_.-]+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 64);

  const found: PostmanCandidate[] = [];
  let seq = 0;

  const pushIfSecret = (where: string, key: string, value: unknown, name: string, env: "collaudo" | "produzione") => {
    if (typeof value !== "string" || !value.trim() || value.includes("{{")) return;
    seq += 1;
    found.push({
      id: `file-${seq}-${name}`,
      where: `${fileName} › ${where}`,
      key,
      value,
      name,
      environment: env,
      also: 0,
      selected: false,
    });
  };

  if (Array.isArray(doc.values)) {
    const envName = typeof doc.name === "string" ? doc.name : fileName;
    const env: "collaudo" | "produzione" = /prod|green/i.test(envName) ? "produzione" : "collaudo";
    for (const entry of doc.values as Array<Record<string, unknown>>) {
      if (entry && entry.enabled !== false && typeof entry.key === "string" && secretKeyRe.test(entry.key)) {
        pushIfSecret(`${envName} › ${entry.key}`, entry.key, entry.value, toName(entry.key), env);
      }
    }
    return found;
  }

  if (!Array.isArray(doc.item)) return null;

  const scanPairs = (list: unknown, where: string, prefix: string) => {
    if (!Array.isArray(list)) return;
    for (const p of list as Array<Record<string, unknown>>) {
      if (p && !p.disabled && typeof p.key === "string" && secretKeyRe.test(p.key)) {
        pushIfSecret(`${where} › ${p.key}`, p.key, p.value, toName(p.key, prefix), "collaudo");
      }
    }
  };

  scanPairs(doc.variable, "variabili", "");
  const walk = (items: unknown[], trail: string[]) => {
    for (const raw of items) {
      const item = raw as Record<string, unknown>;
      const nextTrail = [...trail, String(item.name || "?")];
      const where = nextTrail.join(" / ");
      const prefix = nextTrail.length > 1 ? nextTrail[nextTrail.length - 2] : nextTrail[0];
      if (Array.isArray(item.item)) {
        walk(item.item, nextTrail);
        continue;
      }
      const req = (item.request ?? {}) as Record<string, unknown>;
      const body = (req.body ?? {}) as Record<string, unknown>;
      scanPairs(req.header, where, prefix);
      scanPairs(body.urlencoded, where, prefix);
      if (body.mode === "raw" && typeof body.raw === "string") {
        try {
          const parsed = JSON.parse(body.raw) as Record<string, unknown>;
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            scanPairs(
              Object.entries(parsed).map(([key, value]) => ({ key, value })),
              where,
              prefix,
            );
          }
        } catch {
          // Ignore non-JSON raw bodies.
        }
      }
    }
  };
  walk(doc.item, []);
  return found;
}
