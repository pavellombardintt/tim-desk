import rawCatalog from "../../../tim_desk/static/messages.json";

export type Locale = "it" | "en";

type ItCode = keyof typeof rawCatalog.it;
type EnCode = keyof typeof rawCatalog.en;

type Assert<T extends true> = T;
type _CatalogKeysMatch = Assert<
  Exclude<ItCode, EnCode> extends never
    ? Exclude<EnCode, ItCode> extends never
      ? true
      : false
    : false
>;
export type _CheckCatalogKeys = _CatalogKeysMatch;

export type MessageCode = ItCode & EnCode;

export type MessageParamValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | CodedMessage
  | readonly MessageParamValue[];

export interface CodedMessage<C extends string = string> {
  readonly code: C;
  readonly params: Readonly<Record<string, MessageParamValue>>;
}

export interface ParameterizedMessages {
  raw: { text: MessageParamValue };
  config_field_full: { group: MessageParamValue; label: MessageParamValue };
  page_unknown_section: { section: MessageParamValue };
  config_changed: { fields: MessageParamValue };
  config_expect_text: { field: MessageParamValue };
  config_expect_list: { field: MessageParamValue };
  config_invalid_network: { field: MessageParamValue; value: MessageParamValue };
  config_invalid_cluster: { field: MessageParamValue; value: MessageParamValue };
  config_invalid_domain: { field: MessageParamValue; value: MessageParamValue };
  config_invalid_host: { field: MessageParamValue; value: MessageParamValue };
  config_invalid_language: { field: MessageParamValue; value: MessageParamValue };
  config_invalid_theme: { field: MessageParamValue; value: MessageParamValue };
  secret_missing_ref: { name: MessageParamValue };
  secret_set: { name: MessageParamValue };
  secret_set_env: { name: MessageParamValue; environment: MessageParamValue };
  secret_changed: { name: MessageParamValue };
  secret_changed_env: { name: MessageParamValue; environment: MessageParamValue };
  secret_deleted: { name: MessageParamValue };
  secret_deleted_env: { name: MessageParamValue; environment: MessageParamValue };
  secret_no_value: { name: MessageParamValue };
  secret_no_value_env: { name: MessageParamValue; environment: MessageParamValue };
  secret_network_no_env: { name: MessageParamValue };
  secret_allowed_envs: { name: MessageParamValue; environments: MessageParamValue };
  confirm_produzione_read: { host: MessageParamValue };
  confirm_produzione_write: { host: MessageParamValue };
  guard_detail_produzione: { host: MessageParamValue };
  guard_detail_kibana_produzione_read: { method: MessageParamValue; path: MessageParamValue };
  guard_detail_kibana_produzione_write: { method: MessageParamValue; path: MessageParamValue };
  guard_detail_kibana_write: { method: MessageParamValue; path: MessageParamValue };
  guard_detail_es_write: { method: MessageParamValue; path: MessageParamValue };
  agent_lane_secret_missing: { name: MessageParamValue; environment: MessageParamValue };
  agent_lane_kibana_auth_replaced: { environment: MessageParamValue; secret: MessageParamValue };
  agent_lane_request: {
    method: MessageParamValue;
    url: MessageParamValue;
    verdict: MessageParamValue;
    status: MessageParamValue;
    duration: MessageParamValue;
  };
  agent_lane_request_reason: {
    method: MessageParamValue;
    url: MessageParamValue;
    verdict: MessageParamValue;
    status: MessageParamValue;
    duration: MessageParamValue;
    reason: MessageParamValue;
  };
  user_lane_connection: {
    client: MessageParamValue;
    target: MessageParamValue;
    outcome: MessageParamValue;
    bytes_out: MessageParamValue;
    bytes_in: MessageParamValue;
    duration: MessageParamValue;
  };
  outcome_opened_proxy: { proxy: MessageParamValue };
  outcome_status: { status: MessageParamValue };
  outcome_unreachable_detail: { detail: MessageParamValue };
  outcome_proxy_status: { status: MessageParamValue };
  outcome_level_down: { level: MessageParamValue };
  outcome_gcloud_error: { detail: MessageParamValue };
  outcome_kube_clusters_many: { count: MessageParamValue };
  outcome_error: { detail: MessageParamValue };
  connection_missing_config: { fields: MessageParamValue };
  connection_missing_field: { field: MessageParamValue };
  connection_cannot_ask_otp: { level: MessageParamValue };
  connection_level_not_up: { level: MessageParamValue };
  connection_level_not_up_detail: { level: MessageParamValue; detail: MessageParamValue };
  connection_level_not_connected: { level: MessageParamValue; detail: MessageParamValue };
  connection_level1_up: { address: MessageParamValue };
  connection_level2_session_killed: { address: MessageParamValue };
  connection_level2_session_killed_opened: { opened_ago: MessageParamValue; address: MessageParamValue };
  connection_gcloud_start_failed: { detail: MessageParamValue };
  connection_gcloud_failed: { detail: MessageParamValue };
  connection_gcloud_failed_activity: { detail: MessageParamValue };
  connection_gcloud_up: { account: MessageParamValue };
  connection_gcloud_expired: { detail: MessageParamValue };
  connection_step_not_up: { step: MessageParamValue };
  connection_level_down: { level: MessageParamValue; why: MessageParamValue };
  connection_gcloud_logout: { why: MessageParamValue };
  connection_gcloud_logout_local_only: { why: MessageParamValue };
  pac_download_failed: { url: MessageParamValue; detail: MessageParamValue };
  pac_download_failed_activity: { url: MessageParamValue; detail: MessageParamValue };
  levels_dns_timeout: { gateway: MessageParamValue; seconds: MessageParamValue };
  levels_dns_failed: { gateway: MessageParamValue; detail: MessageParamValue };
  levels_port443_timeout: { server: MessageParamValue; seconds: MessageParamValue };
  levels_port443_failed: { server: MessageParamValue; detail: MessageParamValue };
  levels_no_certificate: { server: MessageParamValue };
  levels_swanctl_load_failed: { detail: MessageParamValue };
  levels_level2_timeout: { seconds: MessageParamValue };
  levels_gcloud_no_link: { seconds: MessageParamValue };
  levels_gcloud_timeout: { seconds: MessageParamValue };
  levels_gcloud_no_cluster: { cluster: MessageParamValue };
  levels_gcloud_not_json: { command: MessageParamValue };
  levels_tun_no_address: { interface: MessageParamValue };
  levels_invalid_config_value: { field: MessageParamValue; value: MessageParamValue };
  levels_command_timeout: { command: MessageParamValue; seconds: MessageParamValue };
  setup_incomplete: { steps: MessageParamValue };
  setup_check_failed: { level: MessageParamValue; detail: MessageParamValue };
  setup_check_failed_activity: { level: MessageParamValue; detail: MessageParamValue };
  setup_free_check_first: { level: MessageParamValue };
  setup_unknown_level: { level: MessageParamValue };
  setup_unknown_kibana: { environment: MessageParamValue };
  setup_kibana_missing_host: { environment: MessageParamValue };
  setup_kibana_unreachable: { environment: MessageParamValue; detail: MessageParamValue };
  setup_kibana_rejected: { environment: MessageParamValue; secret: MessageParamValue };
  setup_kibana_rejected_activity: { environment: MessageParamValue; secret: MessageParamValue };
  setup_kibana_status: { environment: MessageParamValue; status: MessageParamValue };
  setup_kibana_status_activity: { environment: MessageParamValue; status: MessageParamValue };
  setup_kibana_ok: { environment: MessageParamValue };
  host_unknown_action: { action: MessageParamValue };
  host_helper_timeout: { seconds: MessageParamValue };
  host_clients_configured: { clients: MessageParamValue };
  host_clients_configure_failed: { clients: MessageParamValue };
  host_clients_removed: { clients: MessageParamValue };
  host_clients_remove_failed: { clients: MessageParamValue };
  calls_env_not_found: { name: MessageParamValue };
  calls_invalid_path: { path: MessageParamValue };
  calls_saved: { name: MessageParamValue; file: MessageParamValue };
  calls_file_imported: { file: MessageParamValue };
  calls_values_reset: { name: MessageParamValue };
  calls_sent: {
    method: MessageParamValue;
    url: MessageParamValue;
    status: MessageParamValue;
    duration: MessageParamValue;
  };
  calls_sent_tx: {
    method: MessageParamValue;
    url: MessageParamValue;
    status: MessageParamValue;
    duration: MessageParamValue;
    transaction: MessageParamValue;
  };
  calls_sent_error: {
    method: MessageParamValue;
    url: MessageParamValue;
    status: MessageParamValue;
    duration: MessageParamValue;
    error: MessageParamValue;
  };
  calls_sent_tx_error: {
    method: MessageParamValue;
    url: MessageParamValue;
    status: MessageParamValue;
    duration: MessageParamValue;
    transaction: MessageParamValue;
    error: MessageParamValue;
  };
  runtime_not_started: { detail: MessageParamValue };
  runtime_timeout: { seconds: MessageParamValue };
  runtime_exited: { code: MessageParamValue; detail: MessageParamValue };
  tx_unknown_window: { window: MessageParamValue };
  tx_find_minutes_range: { max: MessageParamValue };
  tx_not_a_record: { key: MessageParamValue };
  tx_record_not_found: { environment: MessageParamValue; key: MessageParamValue };
  tx_kibana_not_configured: { environment: MessageParamValue };
  tx_level_down: { level: MessageParamValue; environment: MessageParamValue };
  tx_kibana_missing_secret: { environment: MessageParamValue; detail: MessageParamValue };
  tx_kibana_unreachable: { environment: MessageParamValue; detail: MessageParamValue };
  tx_kibana_rejected: { environment: MessageParamValue; secret: MessageParamValue };
  tx_kibana_status: { environment: MessageParamValue; status: MessageParamValue; detail: MessageParamValue };
  tx_unknown_environment: { environment: MessageParamValue };
  tx_gateway_refused: { code: MessageParamValue };
  tx_bff_missing: { bff: MessageParamValue };
  fmt_ago_minutes: { minutes: MessageParamValue };
  fmt_ago_hours: { hours: MessageParamValue; minutes: MessageParamValue };
  fmt_duration_seconds: { seconds: MessageParamValue };
  fmt_duration_minutes: { minutes: MessageParamValue; seconds: MessageParamValue };
  fmt_seconds: { value: MessageParamValue };
  fmt_bytes: { value: MessageParamValue; unit: MessageParamValue };
}

type _ParameterizedKeysExist = Assert<Exclude<keyof ParameterizedMessages, MessageCode> extends never ? true : false>;
export type _CheckParameterizedKeys = _ParameterizedKeysExist;

export const CATALOG: Record<Locale, Record<MessageCode, string>> = rawCatalog;

const LOCALE_TAG: Record<Locale, string> = { it: "it-IT", en: "en-GB" };
const PLACEHOLDER = /\{([a-zA-Z0-9_]+)\}/g;

export function isCodedMessage(value: unknown): value is CodedMessage {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { code?: unknown }).code === "string" &&
    typeof (value as { params?: unknown }).params === "object" &&
    (value as { params?: unknown }).params !== null
  );
}

/**
 * First time: Italian if the browser's language is Italian, English otherwise.
 * Once the user picks a language in the personal configuration, that choice wins.
 */
export function resolveLanguage(
  configured: string | null | undefined,
  browserLanguages?: readonly string[],
): Locale {
  if (configured === "it" || configured === "en") return configured;
  const langs =
    browserLanguages ??
    (typeof navigator !== "undefined"
      ? navigator.languages?.length
        ? navigator.languages
        : [navigator.language]
      : []);
  const primary = langs.find((l) => typeof l === "string" && l.trim().length > 0);
  return primary && primary.trim().toLowerCase().startsWith("it") ? "it" : "en";
}

function formatSpecial(locale: Locale, code: string, params: Readonly<Record<string, MessageParamValue>>): string | null {
  const tag = LOCALE_TAG[locale];
  const texts = CATALOG[locale];
  if (code === "fmt_seconds" && typeof params.seconds === "number") {
    const num = new Intl.NumberFormat(tag, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(params.seconds);
    return texts.fmt_seconds.replace("{value}", num);
  }
  if (code === "fmt_duration" && typeof params.seconds === "number") {
    const s = Math.max(0, Math.round(params.seconds));
    if (s >= 60) {
      return texts.fmt_duration_minutes
        .replace("{minutes}", String(Math.floor(s / 60)))
        .replace("{seconds}", String(s % 60));
    }
    return texts.fmt_duration_seconds.replace("{seconds}", String(s));
  }
  if (code === "fmt_ago" && typeof params.seconds === "number") {
    const m = Math.floor(Math.max(0, Math.floor(params.seconds)) / 60);
    if (m >= 60) {
      return texts.fmt_ago_hours.replace("{hours}", String(Math.floor(m / 60))).replace("{minutes}", String(m % 60));
    }
    return texts.fmt_ago_minutes.replace("{minutes}", String(m));
  }
  if (code === "fmt_bytes" && typeof params.bytes === "number") {
    let n = params.bytes;
    if (n < 1000) {
      return texts.fmt_bytes.replace("{value}", String(Math.round(n))).replace("{unit}", "B");
    }
    for (const unit of ["kB", "MB", "GB"] as const) {
      n /= 1000;
      if (n < 1000 || unit === "GB") {
        const num = new Intl.NumberFormat(tag, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n);
        return texts.fmt_bytes.replace("{value}", num).replace("{unit}", unit);
      }
    }
  }
  return null;
}

function formatParam(locale: Locale, value: MessageParamValue): string {
  if (isCodedMessage(value)) return formatMessage(locale, value);
  if (Array.isArray(value)) return value.map((item) => formatParam(locale, item)).join(", ");
  if (value === null || value === undefined) return "";
  return String(value);
}

export function formatMessage(locale: Locale, value: CodedMessage | string | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  const special = formatSpecial(locale, value.code, value.params);
  if (special !== null) return special;
  const template = (CATALOG[locale] as Record<string, string>)[value.code] ?? value.code;
  return template.replace(PLACEHOLDER, (_, key: string) => formatParam(locale, value.params[key]));
}

export function t<K extends Exclude<MessageCode, keyof ParameterizedMessages>>(locale: Locale, code: K): string;
export function t<K extends keyof ParameterizedMessages>(
  locale: Locale,
  code: K,
  params: ParameterizedMessages[K],
): string;
export function t(locale: Locale, code: MessageCode, params?: Record<string, MessageParamValue>): string {
  return formatMessage(locale, { code, params: params ?? {} });
}

export function formatDateTime(locale: Locale, epochSeconds: number): string {
  return new Intl.DateTimeFormat(LOCALE_TAG[locale], {
    dateStyle: "short",
    timeStyle: "medium",
  }).format(new Date(epochSeconds * 1000));
}

export function formatPlural(locale: Locale, count: number, forms: { one: string; other: string }): string {
  const category = new Intl.PluralRules(LOCALE_TAG[locale]).select(count);
  return category === "one" ? forms.one : forms.other;
}
