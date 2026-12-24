import { t, type Locale, type MessageCode, type ParameterizedMessages } from "../../i18n";
import { tUi, type UiKey } from "../../i18n/ui";
import type { ConfigFieldDef, ConfigGroup, PostmanCandidate } from "./types";

type SimpleMessageCode = Exclude<MessageCode, keyof ParameterizedMessages>;

const GROUP_LABEL_CODES: Record<ConfigGroup, SimpleMessageCode> = {
  level1: "group.level1",
  level2: "group.level2",
  corporate_network: "group.corporate_network",
  collaudo: "group.collaudo",
  produzione: "group.produzione",
  clients: "group.clients",
  personal: "group.personal",
};

const FIELD_LABEL_CODES: Record<string, SimpleMessageCode> = {
  "shared.level1.gateway": "field.shared.level1.gateway",
  "shared.level1.group": "field.shared.level1.group",
  "shared.level1.user_domain": "field.shared.level1.user_domain",
  "shared.level1.domains": "field.shared.level1.domains",
  "shared.level1.networks": "field.shared.level1.networks",
  "shared.level2.server": "field.shared.level2.server",
  "shared.level2.pins": "field.shared.level2.pins",
  "shared.level2.domains": "field.shared.level2.domains",
  "shared.level2.networks": "field.shared.level2.networks",
  "shared.pac_url": "field.shared.pac_url",
  "shared.environments.collaudo.hosts": "field.shared.environments.collaudo.hosts",
  "shared.environments.collaudo.kibana": "field.shared.environments.collaudo.kibana",
  "shared.environments.produzione.hosts": "field.shared.environments.produzione.hosts",
  "shared.environments.produzione.kibana": "field.shared.environments.produzione.kibana",
  "shared.clients.gitlab": "field.shared.clients.gitlab",
  "shared.clients.kube_clusters": "field.shared.clients.kube_clusters",
  "personal.matricola": "field.personal.matricola",
  "personal.postman_folders": "field.personal.postman_folders",
  "personal.chat_folders": "field.personal.chat_folders",
  "personal.browser": "field.personal.browser",
  "personal.language": "field.personal.language",
  "personal.theme": "field.personal.theme",
};

export const GROUP_DESC_KEYS: Record<ConfigGroup, UiKey> = {
  level1: "cfgGroupDescLevel1",
  level2: "cfgGroupDescLevel2",
  corporate_network: "cfgGroupDescCorporate",
  collaudo: "cfgGroupDescCollaudo",
  produzione: "cfgGroupDescProduzione",
  clients: "cfgGroupDescClients",
  personal: "cfgGroupDescPersonal",
};

export function groupLabel(locale: Locale, group: ConfigGroup): string {
  return t(locale, GROUP_LABEL_CODES[group]);
}

export function groupDescription(locale: Locale, group: ConfigGroup): string {
  return tUi(locale, GROUP_DESC_KEYS[group]);
}

export function fieldLabel(locale: Locale, path: string): string {
  const code = FIELD_LABEL_CODES[path];
  return code ? t(locale, code) : path;
}

/** All Configuration fields (personal.chat_model belongs to Desk chat, not Configuration). */
export const FIELDS: readonly ConfigFieldDef[] = [
  {
    path: "shared.level1.gateway",
    part: "shared",
    group: "level1",
    kind: "text",
    mandatory: true,
    placeholder: "gateway.example.test",
  },
  {
    path: "shared.level1.group",
    part: "shared",
    group: "level1",
    kind: "text",
    mandatory: true,
    placeholder: "GROUP-IPSEC",
  },
  {
    path: "shared.level1.user_domain",
    part: "shared",
    group: "level1",
    kind: "text",
    placeholder: "corp.example.test",
  },
  {
    path: "shared.level1.domains",
    part: "shared",
    group: "level1",
    kind: "domains",
    placeholder: ".example.test",
    hintKey: "cfgHintLevel1Domains",
  },
  {
    path: "shared.level1.networks",
    part: "shared",
    group: "level1",
    kind: "networks",
    placeholder: "10.80.0.0/16",
    hintKey: "cfgHintLevel1Networks",
  },
  {
    path: "shared.level2.server",
    part: "shared",
    group: "level2",
    kind: "text",
    mandatory: true,
    placeholder: "server.example.test",
  },
  {
    path: "shared.level2.pins",
    part: "shared",
    group: "level2",
    kind: "list",
    mandatory: true,
    placeholder: "pin-sha256:...",
    hintKey: "cfgHintLevel2Pins",
  },
  {
    path: "shared.level2.domains",
    part: "shared",
    group: "level2",
    kind: "domains",
    placeholder: "gitlab.example.test",
    hintKey: "cfgHintLevel2Domains",
  },
  {
    path: "shared.level2.networks",
    part: "shared",
    group: "level2",
    kind: "networks",
    placeholder: "10.81.0.0/16",
    hintKey: "cfgHintLevel2Networks",
  },
  {
    path: "shared.pac_url",
    part: "shared",
    group: "corporate_network",
    kind: "text",
    placeholder: "http://pac.example.test/proxy.pac",
  },
  {
    path: "shared.environments.collaudo.hosts",
    part: "shared",
    group: "collaudo",
    kind: "hosts",
    placeholder: "wf-*-evo.example.test",
    hintKey: "cfgHintCollaudoHosts",
  },
  {
    path: "shared.environments.collaudo.kibana",
    part: "shared",
    group: "collaudo",
    kind: "text",
    placeholder: "kibana-evo.example.test:5601",
  },
  {
    path: "shared.environments.produzione.hosts",
    part: "shared",
    group: "produzione",
    kind: "hosts",
    placeholder: "wf-*-green.example.test",
    hintKey: "cfgHintProduzioneHosts",
  },
  {
    path: "shared.environments.produzione.kibana",
    part: "shared",
    group: "produzione",
    kind: "text",
    placeholder: "kibana-green.example.test",
  },
  {
    path: "shared.clients.gitlab",
    part: "shared",
    group: "clients",
    kind: "text",
    placeholder: "gitlab.example.test",
  },
  {
    path: "shared.clients.kube_clusters",
    part: "shared",
    group: "clients",
    kind: "clusters",
    placeholder: "collaudo=project-evo/europe-west4/gke-evo",
    hintKey: "cfgHintKubeClusters",
  },
  {
    path: "personal.matricola",
    part: "personal",
    group: "personal",
    kind: "text",
    placeholder: "X012345",
  },
  {
    path: "personal.postman_folders",
    part: "personal",
    group: "personal",
    kind: "list",
    placeholder: "C:\\Users\\user\\Postman\\collections",
    hintKey: "cfgHintPostmanFolders",
  },
  {
    path: "personal.chat_folders",
    part: "personal",
    group: "personal",
    kind: "list",
    placeholder: "C:\\Users\\user\\Projects\\repo",
    hintKey: "cfgHintChatFolders",
  },
  {
    path: "personal.browser",
    part: "personal",
    group: "personal",
    kind: "text",
    placeholder: "msedge.exe",
  },
  {
    path: "personal.language",
    part: "personal",
    group: "personal",
    kind: "language",
  },
  {
    path: "personal.theme",
    part: "personal",
    group: "personal",
    kind: "theme",
  },
];

export const RESTART_REQUIRED_PATHS = new Set<string>([
  "shared.clients.kube_clusters",
  "personal.postman_folders",
  "personal.chat_folders",
]);

const CLUSTER_RE = /^[a-z0-9][a-z0-9-]*=[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*$/;
const DOMAIN_RE = /^\.?[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/;
const HOST_RE = /^(\.?[a-z0-9*]([a-z0-9*-]*[a-z0-9*])?(\.[a-z0-9*]([a-z0-9*-]*[a-z0-9*])?)*)(\/\S*)?$/;
const CIDR_RE = /^(\d{1,3}\.){3}\d{1,3}(\/(\d|[12]\d|3[0-2]))?$/;

export function validateField(field: ConfigFieldDef, rawValue: string, locale: Locale): string | null {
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
          return tUi(locale, "cfgValInvalidDomain", { value: token });
        }
      }
    }
  } else if (field.kind === "networks") {
    for (const line of lines) {
      if (!CIDR_RE.test(line)) {
        return tUi(locale, "cfgValInvalidCidr", { value: line });
      }
      const octets = line.split("/")[0]?.split(".").map(Number) ?? [];
      if (octets.some((n) => n < 0 || n > 255)) {
        return tUi(locale, "cfgValInvalidOctets", { value: line });
      }
    }
  } else if (field.kind === "hosts") {
    for (const line of lines) {
      const rest = line.replace(/^https?:\/\//i, "");
      const slash = rest.indexOf("/");
      const normalized =
        slash === -1 ? rest.toLowerCase() : `${rest.slice(0, slash).toLowerCase()}${rest.slice(slash)}`;
      if (!HOST_RE.test(normalized)) {
        return tUi(locale, "cfgValInvalidHostRule", { value: line });
      }
    }
  } else if (field.kind === "clusters") {
    for (const line of lines) {
      if (!CLUSTER_RE.test(line)) {
        return tUi(locale, "cfgValInvalidCluster", { value: line });
      }
    }
  }
  return null;
}

export function flattenConfigDoc(doc: Record<string, unknown>): Record<string, string> {
  const flat: Record<string, string> = {};
  for (const f of FIELDS) {
    const val = f.path.split(".").reduce<unknown>((acc, key) => {
      if (acc && typeof acc === "object") return (acc as Record<string, unknown>)[key];
      return undefined;
    }, doc);
    if (Array.isArray(val)) flat[f.path] = val.map(String).join("\n");
    else if (typeof val === "string") flat[f.path] = val;
    else flat[f.path] = "";
  }
  return flat;
}

export function buildConfigPayload(
  draft: Record<string, string>,
  onlyPaths?: readonly string[],
): { shared?: Record<string, unknown>; personal?: Record<string, unknown> } {
  const target = onlyPaths ? FIELDS.filter((f) => onlyPaths.includes(f.path)) : FIELDS;
  const root: Record<string, unknown> = {};
  for (const f of target) {
    const keys = f.path.split(".");
    let cursor = root;
    for (let i = 0; i < keys.length - 1; i++) {
      const k = keys[i]!;
      cursor[k] = (cursor[k] as Record<string, unknown>) ?? {};
      cursor = cursor[k] as Record<string, unknown>;
    }
    const raw = draft[f.path] ?? "";
    cursor[keys[keys.length - 1]!] =
      f.kind === "text" || f.kind === "language" || f.kind === "theme"
        ? raw.trim()
        : raw
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean);
  }
  return root as { shared?: Record<string, unknown>; personal?: Record<string, unknown> };
}

export function parsePostmanJsonFile(rawText: string, fileName: string, locale: Locale): PostmanCandidate[] | null {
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

  scanPairs(doc.variable, locale === "it" ? "variabili" : "variables", "");
  const walk = (items: unknown[], trail: string[]) => {
    for (const raw of items) {
      const item = raw as Record<string, unknown>;
      const nextTrail = [...trail, String(item.name || "?")];
      const where = nextTrail.join(" / ");
      const prefix = nextTrail.length > 1 ? nextTrail[nextTrail.length - 2]! : nextTrail[0]!;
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
