/**
 * Realistic fake data for the Transaction UI prototype (#34).
 * Uses real Wonderful proxy/BFF/provider shapes from tests/test_transaction.py.
 */

import type {
  EmptySubState,
  EnvironmentName,
  FindCandidate,
  LinkedCall,
  ScenarioId,
  TimeWindowName,
  TransactionPathData,
  TransactionRecordBodies,
  TransactionRecordFields,
} from "./types";

const BASE = Date.parse("2026-12-23T09:23:49.315Z") / 1000;
const PROD_BASE = Date.parse("2026-12-23T09:40:00.000Z") / 1000;
const GW_BASE = Date.parse("2026-12-23T09:30:00.000Z") / 1000;
const LONG_BASE = Date.parse("2026-12-23T09:12:10.000Z") / 1000;
const PAR_BASE = Date.parse("2026-12-23T09:51:02.100Z") / 1000;
const DEEP_BASE = Date.parse("2026-12-23T09:55:18.000Z") / 1000;

export const SCENARIO_META: { id: ScenarioId; label: string; short: string }[] = [
  { id: "retry-200", label: "Retry con BFF 200 (Collaudo)", short: "Retry 200" },
  { id: "prod-multi-bff", label: "Multi-BFF 404 (Produzione)", short: "Prod 404" },
  { id: "parallelo", label: "Chiamate parallele (3 BFF)", short: "Parallelo" },
  { id: "catena-lunga", label: "Catena profonda (6 salti)", short: "6 salti" },
  { id: "gateway-refusal", label: "BFF assente / Gateway 504", short: "BFF assente" },
  { id: "in-arrivo", label: "In arrivo dopo chiamata", short: "In arrivo" },
  { id: "vuota-e-errori", label: "Vuota / Errori Kibana", short: "Vuota / Errori" },
  { id: "tanti-record", label: "Percorso lungo (troncato)", short: "Lungo" },
];

export const TIME_WINDOWS: { id: TimeWindowName; label: string; short: string }[] = [
  { id: "around", label: "± 5 minuti dall'ora", short: "± 5 min" },
  { id: "24h", label: "ultime 24 ore", short: "24 ore" },
  { id: "7d", label: "ultimi 7 giorni", short: "7 giorni" },
  { id: "30d", label: "ultimi 30 giorni", short: "30 giorni" },
];

export function windowLabel(win: TimeWindowName): string {
  return TIME_WINDOWS.find((w) => w.id === win)?.label ?? win;
}

export const FIND_CANDIDATES: FindCandidate[] = [
  {
    id: "A15028900548E30FA87722AF",
    at: BASE,
    environment: "collaudo",
    proxy: "WF-cbe-wf-consistency-v2-mobile-lines",
    method: "GET",
    url: "/cbe/wf/consistency/v2/mobile/lines/888/3312404843/sim",
    status: 200,
    error_code: "GWBUS_OK",
    scenarioId: "retry-200",
  },
  {
    id: "B9041C77E20194FA310088CD",
    at: PROD_BASE,
    environment: "produzione",
    proxy: "WF-cbe-wf-consistency-v2-mobile-lines",
    method: "GET",
    url: "/cbe/wf/consistency/v2/mobile/lines/888/3312404843",
    status: 404,
    error_code: "GWBUS_LINE_NOT_FOUND",
    scenarioId: "prod-multi-bff",
  },
  {
    id: "C7712A0091DF3420AA1190EE",
    at: GW_BASE,
    environment: "collaudo",
    proxy: "WF-cbe-wf-traffic-credit",
    method: "GET",
    url: "/cbe/wf/traffic/3312404843/credit",
    status: 504,
    error_code: "GWBUS_TIMEOUT",
    scenarioId: "gateway-refusal",
  },
  {
    id: "D44890EF1120BC88332177AB",
    at: LONG_BASE,
    environment: "collaudo",
    proxy: "WF-cbe-wf-offer-v3-catalog",
    method: "POST",
    url: "/cbe/wf/offer/v3/mobile/lines/3312404843/eligibility",
    status: 500,
    error_code: "GWBUS_ERR_500",
    scenarioId: "tanti-record",
  },
  {
    id: "E10982FA445109CC881200FF",
    at: BASE - 42,
    environment: "collaudo",
    proxy: "WF-cbe-wf-consistency-v2-mobile-lines",
    method: "GET",
    url: "/cbe/wf/consistency/v2/mobile/lines/888/3359811200/sim",
    status: 200,
    error_code: "GWBUS_OK",
    scenarioId: "retry-200",
  },
  {
    id: "F00238BC991044DA120987CC",
    at: PROD_BASE - 95,
    environment: "produzione",
    proxy: "WF-cbe-wf-traffic-credit",
    method: "GET",
    url: "/cbe/wf/traffic/3312404843/credit",
    status: 403,
    error_code: "GW013",
    scenarioId: "gateway-refusal",
  },
];

export function getScenarioPath(
  scenario: ScenarioId,
  options?: { incomingCompleted?: boolean; emptySubState?: EmptySubState; window?: TimeWindowName; env?: EnvironmentName },
): {
  id: string | null;
  at: number | null;
  environment: EnvironmentName;
  defaultWindow: TimeWindowName;
  data: TransactionPathData | null;
  linkedCalls: LinkedCall[];
  incoming: boolean;
  error: { kind: "level_down" | "kibana_401" | "generic"; text: string; actionLabel?: string; actionHref?: string } | null;
} {
  const win = options?.window;

  if (scenario === "retry-200") {
    const env = options?.env ?? "collaudo";
    const w = win ?? "around";
    return {
      id: "A15028900548E30FA87722AF",
      at: BASE,
      environment: env,
      defaultWindow: "around",
      incoming: false,
      error: null,
      linkedCalls: [
        {
          id: "call-412",
          at: BASE - 0.12,
          method: "GET",
          path: "/cbe/wf/consistency/v2/mobile/lines/888/3312404843/sim",
          status: 200,
          postmanEnv: "EVO",
        },
      ],
      data: {
        environment: env,
        id: "A15028900548E30FA87722AF",
        window: { name: w, from: BASE - 300, to: BASE + 300 },
        total: 11,
        cut: false,
        first_bad: "evo-svc/ext-m2nt-1-res",
        messages: [],
        missing: [],
        wider: null,
        exchanges: [
          {
            kind: "gateway",
            name: "WF-cbe-wf-consistency-v2-mobile-lines",
            rows: [
              {
                at: BASE,
                who: "bot → gateway",
                what: "GET /cbe/wf/consistency/v2/mobile/lines/888/3312404843/sim",
                attempt: null,
                status: 200,
                error_code: "GWBUS_OK",
                elapsed: 2901,
                level: "INFO",
                records: ["evo-gw/agw-req", "evo-gw/agw-res"],
                bad: false,
                logTypes: ["agw_request", "agw_response"],
              },
            ],
          },
          {
            kind: "bff",
            name: "wf-consistency",
            deployedVersion: "2.18.4-rc2",
            rows: [
              {
                at: BASE + 0.024,
                who: "gateway → wf-consistency",
                what: "getSimInfo",
                attempt: null,
                status: 200,
                error_code: null,
                elapsed: 2875,
                level: "INFO",
                records: ["evo-svc/us-req", "evo-svc/us-res"],
                bad: false,
                logTypes: ["us_request", "us_response"],
                deployedVersion: "2.18.4-rc2",
              },
              {
                at: BASE + 0.025,
                who: "wf-consistency → CSBHTTPCLIENT",
                what: "loginByLine",
                attempt: 1,
                status: 200,
                error_code: null,
                elapsed: 159,
                level: "INFO",
                records: ["evo-svc/ext-csb-req", "evo-svc/ext-csb-res"],
                bad: false,
                logTypes: ["ext_request", "ext_response"],
              },
              {
                at: BASE + 0.671,
                who: "wf-consistency → EASYAPIHTTPCLIENT",
                what: "mobile2NetworkTwin",
                attempt: 1,
                status: 502,
                error_code: "ERROR",
                elapsed: 61,
                level: "ERROR",
                records: ["evo-svc/ext-m2nt-1-req", "evo-svc/ext-m2nt-1-res"],
                bad: true,
                logTypes: ["ext_request", "ext_response"],
              },
              {
                at: BASE + 2.733,
                who: "wf-consistency → EASYAPIHTTPCLIENT",
                what: "mobile2NetworkTwin",
                attempt: 2,
                status: 502,
                error_code: "ERROR",
                elapsed: 161,
                level: "ERROR",
                records: ["evo-svc/ext-m2nt-2-req", "evo-svc/ext-m2nt-2-res"],
                bad: true,
                logTypes: ["ext_request", "ext_response"],
              },
              {
                at: BASE + 2.895,
                who: "wf-consistency",
                what: "Unable to fetch M2NT for line, returning null",
                attempt: null,
                status: null,
                error_code: null,
                elapsed: null,
                level: "WARN",
                records: ["evo-svc/us-int-warn"],
                bad: false,
                logTypes: ["us_internal"],
              },
            ],
          },
        ],
      },
    };
  }

  if (scenario === "prod-multi-bff") {
    const env = options?.env ?? "produzione";
    const w = win ?? "24h";
    return {
      id: "B9041C77E20194FA310088CD",
      at: PROD_BASE,
      environment: env,
      defaultWindow: "24h",
      incoming: false,
      error: null,
      linkedCalls: [],
      data: {
        environment: env,
        id: "B9041C77E20194FA310088CD",
        window: { name: w, from: PROD_BASE - 86400, to: PROD_BASE },
        total: 9,
        cut: false,
        first_bad: "green-svc/bu-kc-err",
        messages: [],
        missing: [],
        wider: null,
        exchanges: [
          {
            kind: "gateway",
            name: "WF-cbe-wf-consistency-v2-mobile-lines",
            rows: [
              {
                at: PROD_BASE,
                who: "bot → gateway",
                what: "GET /cbe/wf/consistency/v2/mobile/lines/888/3312404843",
                attempt: null,
                status: 404,
                error_code: "GWBUS_LINE_NOT_FOUND",
                elapsed: 82,
                level: "ERROR",
                records: ["green-gw/agw-req", "green-gw/agw-res"],
                bad: true,
                logTypes: ["agw_request", "agw_response"],
              },
            ],
          },
          {
            kind: "bff",
            name: "wf-consistency",
            deployedVersion: "2.17.1",
            rows: [
              {
                at: PROD_BASE + 0.01,
                who: "gateway → wf-consistency",
                what: "getLines",
                attempt: null,
                status: 404,
                error_code: "LINE_NOT_FOUND",
                elapsed: 60,
                level: "ERROR",
                records: ["green-svc/wfc-req", "green-svc/wfc-res"],
                bad: true,
                logTypes: ["us_request", "us_response"],
                deployedVersion: "2.17.1",
              },
              {
                at: PROD_BASE + 0.02,
                who: "wf-consistency → WFLOGINHTTPCLIENT",
                what: "checkLine",
                attempt: 1,
                status: 404,
                error_code: "LINE_NOT_FOUND",
                elapsed: 40,
                level: "ERROR",
                records: ["green-svc/wfc-ext-req", "green-svc/wfc-ext-res"],
                bad: true,
                logTypes: ["ext_request", "ext_response"],
              },
            ],
          },
          {
            kind: "bff",
            name: "wf-login",
            deployedVersion: "1.9.0",
            rows: [
              {
                at: PROD_BASE + 0.03,
                who: "wf-consistency → wf-login",
                what: "checkLine",
                attempt: null,
                status: 404,
                error_code: "LINE_NOT_FOUND",
                elapsed: 20,
                level: "ERROR",
                records: ["green-svc/wfl-req", "green-svc/wfl-res"],
                bad: true,
                logTypes: ["us_request", "us_response"],
                deployedVersion: "1.9.0",
              },
            ],
          },
          {
            kind: "provider",
            name: "bu-kc-login",
            rows: [
              {
                at: PROD_BASE + 0.04,
                who: "bu-kc-login",
                what: "user not found for msisdn 3312404843 in realm tim-consumer",
                attempt: null,
                status: null,
                error_code: "KC_USER_MISSING",
                elapsed: null,
                level: "ERROR",
                records: ["green-svc/bu-kc-err"],
                bad: true,
                logTypes: ["us_internal"],
              },
            ],
          },
        ],
      },
    };
  }

  if (scenario === "parallelo") {
    const env = options?.env ?? "collaudo";
    const w = win ?? "around";
    return {
      id: "P8831FA00492BC1109E442AA",
      at: PAR_BASE,
      environment: env,
      defaultWindow: "around",
      incoming: false,
      error: null,
      linkedCalls: [
        {
          id: "call-511",
          at: PAR_BASE - 0.04,
          method: "GET",
          path: "/cbe/wf/dashboard/v2/lines/3312404843/overview",
          status: 500,
          postmanEnv: "EVO",
        },
      ],
      data: {
        environment: env,
        id: "P8831FA00492BC1109E442AA",
        window: { name: w, from: PAR_BASE - 300, to: PAR_BASE + 300 },
        total: 19,
        cut: false,
        first_bad: "evo-svc/bill-ext-1-res",
        messages: [],
        missing: [],
        wider: null,
        exchanges: [
          {
            kind: "gateway",
            name: "WF-cbe-wf-dashboard-overview",
            rows: [
              {
                at: PAR_BASE,
                who: "bot → gateway",
                what: "GET /cbe/wf/dashboard/v2/lines/3312404843/overview",
                attempt: null,
                status: 500,
                error_code: "GWBUS_ERR_500",
                elapsed: 1240,
                level: "ERROR",
                records: ["evo-gw/par-agw-req", "evo-gw/par-agw-res"],
                bad: true,
                logTypes: ["agw_request", "agw_response"],
              },
            ],
          },
          {
            kind: "bff",
            name: "wf-dashboard",
            deployedVersion: "1.6.2",
            rows: [
              {
                at: PAR_BASE + 0.015,
                who: "gateway → wf-dashboard",
                what: "getLineOverview",
                attempt: null,
                status: 500,
                error_code: "DASHBOARD_AGGREGATION_FAIL",
                elapsed: 1210,
                level: "ERROR",
                records: ["evo-svc/wfd-req", "evo-svc/wfd-res"],
                bad: true,
                logTypes: ["us_request", "us_response"],
                deployedVersion: "1.6.2",
              },
              {
                at: PAR_BASE + 0.03,
                who: "wf-dashboard → WFCONSISTENCYCLIENT",
                what: "getSimInfo",
                attempt: 1,
                status: 200,
                error_code: null,
                elapsed: 320,
                level: "INFO",
                records: ["evo-svc/wfd-c1-req", "evo-svc/wfd-c1-res"],
                bad: false,
                logTypes: ["ext_request", "ext_response"],
              },
              {
                at: PAR_BASE + 0.032,
                who: "wf-dashboard → WFTRAFFICCLIENT",
                what: "getCounters",
                attempt: 1,
                status: 200,
                error_code: null,
                elapsed: 410,
                level: "INFO",
                records: ["evo-svc/wfd-c2-req", "evo-svc/wfd-c2-res"],
                bad: false,
                logTypes: ["ext_request", "ext_response"],
              },
              {
                at: PAR_BASE + 0.035,
                who: "wf-dashboard → WFBILLINGCLIENT",
                what: "getBalance",
                attempt: 1,
                status: 503,
                error_code: "SAP_UNAVAILABLE",
                elapsed: 1160,
                level: "ERROR",
                records: ["evo-svc/wfd-c3-req", "evo-svc/wfd-c3-res"],
                bad: true,
                logTypes: ["ext_request", "ext_response"],
              },
            ],
          },
          {
            kind: "bff",
            name: "wf-consistency",
            deployedVersion: "2.18.4-rc2",
            rows: [
              {
                at: PAR_BASE + 0.04,
                who: "wf-dashboard → wf-consistency",
                what: "getSimInfo",
                attempt: null,
                status: 200,
                error_code: null,
                elapsed: 295,
                level: "INFO",
                records: ["evo-svc/us-req", "evo-svc/us-res"],
                bad: false,
                logTypes: ["us_request", "us_response"],
                deployedVersion: "2.18.4-rc2",
              },
              {
                at: PAR_BASE + 0.055,
                who: "wf-consistency → CSBHTTPCLIENT",
                what: "loginByLine",
                attempt: 1,
                status: 200,
                error_code: null,
                elapsed: 145,
                level: "INFO",
                records: ["evo-svc/ext-csb-req", "evo-svc/ext-csb-res"],
                bad: false,
                logTypes: ["ext_request", "ext_response"],
              },
            ],
          },
          {
            kind: "bff",
            name: "wf-traffic",
            deployedVersion: "2.4.0",
            rows: [
              {
                at: PAR_BASE + 0.045,
                who: "wf-dashboard → wf-traffic",
                what: "getCounters",
                attempt: null,
                status: 200,
                error_code: null,
                elapsed: 380,
                level: "INFO",
                records: ["evo-svc/wft-req", "evo-svc/wft-res"],
                bad: false,
                logTypes: ["us_request", "us_response"],
                deployedVersion: "2.4.0",
              },
              {
                at: PAR_BASE + 0.07,
                who: "wf-traffic → OCSCLIENT",
                what: "queryBundles",
                attempt: 1,
                status: 200,
                error_code: null,
                elapsed: 260,
                level: "INFO",
                records: ["evo-svc/wft-ocs-req", "evo-svc/wft-ocs-res"],
                bad: false,
                logTypes: ["ext_request", "ext_response"],
              },
            ],
          },
          {
            kind: "bff",
            name: "wf-billing",
            deployedVersion: "1.4.8",
            rows: [
              {
                at: PAR_BASE + 0.05,
                who: "wf-dashboard → wf-billing",
                what: "getBalance",
                attempt: null,
                status: 503,
                error_code: "SAP_UNAVAILABLE",
                elapsed: 1120,
                level: "ERROR",
                records: ["evo-svc/bill-us-req", "evo-svc/bill-us-res"],
                bad: true,
                logTypes: ["us_request", "us_response"],
                deployedVersion: "1.4.8",
              },
              {
                at: PAR_BASE + 0.075,
                who: "wf-billing → SAPCREDITHTTP",
                what: "checkStanding",
                attempt: 1,
                status: 503,
                error_code: "SAP_UNAVAILABLE",
                elapsed: 510,
                level: "ERROR",
                records: ["evo-svc/bill-ext-1-req", "evo-svc/bill-ext-1-res"],
                bad: true,
                logTypes: ["ext_request", "ext_response"],
              },
              {
                at: PAR_BASE + 0.65,
                who: "wf-billing → SAPCREDITHTTP",
                what: "checkStanding",
                attempt: 2,
                status: 503,
                error_code: "SAP_UNAVAILABLE",
                elapsed: 480,
                level: "ERROR",
                records: ["evo-svc/bill-ext-2-req", "evo-svc/bill-ext-2-res"],
                bad: true,
                logTypes: ["ext_request", "ext_response"],
              },
            ],
          },
        ],
      },
    };
  }

  if (scenario === "catena-lunga") {
    const env = options?.env ?? "collaudo";
    const w = win ?? "24h";
    return {
      id: "L6601DE99821AA774410BB22",
      at: DEEP_BASE,
      environment: env,
      defaultWindow: "24h",
      incoming: false,
      error: null,
      linkedCalls: [],
      data: {
        environment: env,
        id: "L6601DE99821AA774410BB22",
        window: { name: w, from: DEEP_BASE - 86400, to: DEEP_BASE },
        total: 15,
        cut: false,
        first_bad: "evo-svc/bu-stock-err",
        messages: [],
        missing: [],
        wider: null,
        exchanges: [
          {
            kind: "gateway",
            name: "WF-cbe-wf-channel-order",
            rows: [
              {
                at: DEEP_BASE,
                who: "bot → gateway",
                what: "POST /cbe/wf/channel/v1/orders/sim-swap",
                attempt: null,
                status: 409,
                error_code: "GWBUS_SIM_LOCKED",
                elapsed: 980,
                level: "ERROR",
                records: ["evo-gw/deep-agw-req", "evo-gw/deep-agw-res"],
                bad: true,
              },
            ],
          },
          {
            kind: "bff",
            name: "wf-channel-orch",
            deployedVersion: "4.2.0",
            rows: [
              {
                at: DEEP_BASE + 0.02,
                who: "gateway → wf-channel-orch",
                what: "orchestrateSimSwap",
                attempt: null,
                status: 409,
                error_code: "SIM_LOCKED",
                elapsed: 940,
                level: "ERROR",
                records: ["evo-svc/deep-1-req", "evo-svc/deep-1-res"],
                bad: true,
              },
              {
                at: DEEP_BASE + 0.04,
                who: "wf-channel-orch → WFORDERCLIENT",
                what: "createSwapOrder",
                attempt: 1,
                status: 409,
                error_code: "SIM_LOCKED",
                elapsed: 890,
                level: "ERROR",
                records: ["evo-svc/deep-1e-req", "evo-svc/deep-1e-res"],
                bad: true,
              },
            ],
          },
          {
            kind: "bff",
            name: "wf-order",
            deployedVersion: "2.9.3",
            rows: [
              {
                at: DEEP_BASE + 0.06,
                who: "wf-channel-orch → wf-order",
                what: "createSwapOrder",
                attempt: null,
                status: 409,
                error_code: "SIM_LOCKED",
                elapsed: 840,
                level: "ERROR",
                records: ["evo-svc/deep-2-req", "evo-svc/deep-2-res"],
                bad: true,
              },
              {
                at: DEEP_BASE + 0.08,
                who: "wf-order → WFOFFERCLIENT",
                what: "validateConstraints",
                attempt: 1,
                status: 409,
                error_code: "SIM_LOCKED",
                elapsed: 780,
                level: "ERROR",
                records: ["evo-svc/deep-2e-req", "evo-svc/deep-2e-res"],
                bad: true,
              },
            ],
          },
          {
            kind: "bff",
            name: "wf-offer",
            deployedVersion: "3.11.0",
            rows: [
              {
                at: DEEP_BASE + 0.1,
                who: "wf-order → wf-offer",
                what: "validateConstraints",
                attempt: null,
                status: 409,
                error_code: "SIM_LOCKED",
                elapsed: 720,
                level: "ERROR",
                records: ["evo-svc/deep-3-req", "evo-svc/deep-3-res"],
                bad: true,
              },
              {
                at: DEEP_BASE + 0.12,
                who: "wf-offer → WFCONSISTENCYCLIENT",
                what: "checkLineLock",
                attempt: 1,
                status: 409,
                error_code: "SIM_LOCKED",
                elapsed: 640,
                level: "ERROR",
                records: ["evo-svc/deep-3e-req", "evo-svc/deep-3e-res"],
                bad: true,
              },
            ],
          },
          {
            kind: "bff",
            name: "wf-consistency",
            deployedVersion: "2.18.4-rc2",
            rows: [
              {
                at: DEEP_BASE + 0.14,
                who: "wf-offer → wf-consistency",
                what: "checkLineLock",
                attempt: null,
                status: 409,
                error_code: "SIM_LOCKED",
                elapsed: 580,
                level: "ERROR",
                records: ["evo-svc/deep-4-req", "evo-svc/deep-4-res"],
                bad: true,
              },
              {
                at: DEEP_BASE + 0.16,
                who: "wf-consistency → WFINVENTORYCLIENT",
                what: "reserveIccid",
                attempt: 1,
                status: 409,
                error_code: "SIM_LOCKED",
                elapsed: 490,
                level: "ERROR",
                records: ["evo-svc/deep-4e-req", "evo-svc/deep-4e-res"],
                bad: true,
              },
            ],
          },
          {
            kind: "bff",
            name: "wf-inventory",
            deployedVersion: "1.3.5",
            rows: [
              {
                at: DEEP_BASE + 0.19,
                who: "wf-consistency → wf-inventory",
                what: "reserveIccid",
                attempt: null,
                status: 409,
                error_code: "SIM_LOCKED",
                elapsed: 410,
                level: "ERROR",
                records: ["evo-svc/deep-5-req", "evo-svc/deep-5-res"],
                bad: true,
              },
            ],
          },
          {
            kind: "provider",
            name: "bu-sim-stock",
            rows: [
              {
                at: DEEP_BASE + 0.25,
                who: "bu-sim-stock",
                what: "ICCID 8939010000184429103 already locked by pending order ORD-99214",
                attempt: null,
                status: null,
                error_code: "SIM_LOCKED",
                elapsed: null,
                level: "ERROR",
                records: ["evo-svc/bu-stock-err"],
                bad: true,
              },
            ],
          },
        ],
      },
    };
  }

  if (scenario === "gateway-refusal") {
    const env = options?.env ?? "collaudo";
    const w = win ?? "24h";
    const isProdRefusal = env === "produzione";
    return {
      id: isProdRefusal ? "F00238BC991044DA120987CC" : "C7712A0091DF3420AA1190EE",
      at: GW_BASE,
      environment: env,
      defaultWindow: "24h",
      incoming: false,
      error: null,
      linkedCalls: [],
      data: {
        environment: env,
        id: isProdRefusal ? "F00238BC991044DA120987CC" : "C7712A0091DF3420AA1190EE",
        window: { name: w, from: GW_BASE - 86400, to: GW_BASE },
        total: 2,
        cut: false,
        first_bad: "evo-gw/traffic-res",
        messages: isProdRefusal
          ? [{ kind: "gateway_refused", text: "il gateway ha rifiutato la chiamata: GW013" }]
          : [{ kind: "bff_missing", text: "nessuna riga di wf-traffic in Kibana" }],
        missing: isProdRefusal ? [] : ["wf-traffic"],
        wider: null,
        exchanges: [
          {
            kind: "gateway",
            name: "WF-cbe-wf-traffic-credit",
            rows: [
              {
                at: GW_BASE,
                who: "bot → gateway",
                what: "GET /cbe/wf/traffic/3312404843/credit",
                attempt: null,
                status: isProdRefusal ? 403 : 504,
                error_code: isProdRefusal ? "GW013" : "GWBUS_TIMEOUT",
                elapsed: isProdRefusal ? 14 : 15003,
                level: "ERROR",
                records: ["evo-gw/traffic-req", "evo-gw/traffic-res"],
                bad: true,
                logTypes: ["agw_request", "agw_response"],
              },
            ],
          },
        ],
      },
    };
  }

  if (scenario === "in-arrivo") {
    const env = options?.env ?? "collaudo";
    const w = win ?? "around";
    if (options?.incomingCompleted) {
      return getScenarioPath("retry-200", { env, window: w });
    }
    return {
      id: "A15028900548E30FA87722AF",
      at: BASE,
      environment: env,
      defaultWindow: "around",
      incoming: true,
      error: null,
      linkedCalls: [
        {
          id: "call-419",
          at: BASE,
          method: "GET",
          path: "/cbe/wf/consistency/v2/mobile/lines/888/3312404843/sim",
          status: 200,
          postmanEnv: "EVO",
        },
      ],
      data: {
        environment: env,
        id: "A15028900548E30FA87722AF",
        window: { name: w, from: BASE - 300, to: BASE + 300 },
        total: 2,
        cut: false,
        first_bad: null,
        messages: [],
        missing: [],
        wider: null,
        exchanges: [
          {
            kind: "gateway",
            name: "WF-cbe-wf-consistency-v2-mobile-lines",
            rows: [
              {
                at: BASE,
                who: "bot → gateway",
                what: "GET /cbe/wf/consistency/v2/mobile/lines/888/3312404843/sim",
                attempt: null,
                status: null,
                error_code: null,
                elapsed: null,
                level: "INFO",
                records: ["evo-gw/agw-req"],
                bad: false,
                logTypes: ["agw_request"],
              },
            ],
          },
          {
            kind: "bff",
            name: "wf-consistency",
            deployedVersion: "2.18.4-rc2",
            rows: [
              {
                at: BASE + 0.024,
                who: "gateway → wf-consistency",
                what: "getSimInfo",
                attempt: null,
                status: null,
                error_code: null,
                elapsed: null,
                level: "INFO",
                records: ["evo-svc/us-req"],
                bad: false,
                logTypes: ["us_request"],
                deployedVersion: "2.18.4-rc2",
              },
            ],
          },
        ],
      },
    };
  }

  if (scenario === "vuota-e-errori") {
    const sub: EmptySubState = options?.emptySubState ?? "no-records";
    const env = options?.env ?? "collaudo";
    const w = win ?? "around";
    if (sub === "no-tx") {
      return {
        id: null,
        at: null,
        environment: env,
        defaultWindow: "24h",
        incoming: false,
        error: null,
        linkedCalls: [],
        data: null,
      };
    }
    if (sub === "level-down") {
      return {
        id: "A15028900548E30FA87722AF",
        at: BASE,
        environment: env,
        defaultWindow: "24h",
        incoming: false,
        linkedCalls: [],
        data: null,
        error: {
          kind: "level_down",
          text: `1° livello giù: ricollegalo da Collegamento per Kibana ${env}`,
          actionLabel: "Vai a Collegamento",
          actionHref: "#/connection",
        },
      };
    }
    if (sub === "kibana-401") {
      const secret = env === "collaudo" ? "KIBANA_API_KEY" : "PASSWORD_TIM";
      return {
        id: "A15028900548E30FA87722AF",
        at: BASE,
        environment: env,
        defaultWindow: "24h",
        incoming: false,
        linkedCalls: [],
        data: null,
        error: {
          kind: "kibana_401",
          text: `Kibana ${env} ha rifiutato ${secret} (401): cambialo in Configurazione`,
          actionLabel: "Apri Configurazione",
          actionHref: "#/configuration",
        },
      };
    }
    const nextWider: TimeWindowName | null = w === "around" ? "24h" : w === "24h" ? "7d" : w === "7d" ? "30d" : null;
    return {
      id: "99887766554433221100AABB",
      at: BASE,
      environment: env,
      defaultWindow: "around",
      incoming: false,
      error: null,
      linkedCalls: [],
      data: {
        environment: env,
        id: "99887766554433221100AABB",
        window: { name: w, from: BASE - 300, to: BASE + 300 },
        total: 0,
        cut: false,
        first_bad: null,
        messages: [],
        missing: [],
        wider: nextWider,
        exchanges: [],
      },
    };
  }

  // scenario === "tanti-record"
  const env = options?.env ?? "collaudo";
  const w = win ?? "24h";
  return {
    id: "D44890EF1120BC88332177AB",
    at: LONG_BASE,
    environment: env,
    defaultWindow: "24h",
    incoming: false,
    error: null,
    linkedCalls: [
      {
        id: "call-388",
        at: LONG_BASE - 0.05,
        method: "POST",
        path: "/cbe/wf/offer/v3/mobile/lines/3312404843/eligibility",
        status: 500,
        postmanEnv: "EVO Direct",
      },
    ],
    data: {
      environment: env,
      id: "D44890EF1120BC88332177AB",
      window: { name: w, from: LONG_BASE - 86400, to: LONG_BASE },
      total: 1248,
      cut: true,
      first_bad: "evo-svc/bill-ext-1-res",
      messages: [],
      missing: [],
      wider: null,
      exchanges: [
        {
          kind: "gateway",
          name: "WF-cbe-wf-offer-v3-catalog",
          rows: [
            {
              at: LONG_BASE,
              who: "bot → gateway",
              what: "POST /cbe/wf/offer/v3/mobile/lines/3312404843/eligibility",
              attempt: null,
              status: 500,
              error_code: "GWBUS_ERR_500",
              elapsed: 4120,
              level: "ERROR",
              records: ["evo-gw/long-agw-req", "evo-gw/long-agw-res"],
              bad: true,
              logTypes: ["agw_request", "agw_response"],
            },
          ],
        },
        {
          kind: "bff",
          name: "wf-offer",
          deployedVersion: "3.11.0",
          rows: [
            {
              at: LONG_BASE + 0.018,
              who: "gateway → wf-offer",
              what: "checkOfferEligibility",
              attempt: null,
              status: 500,
              error_code: "ELIGIBILITY_UPSTREAM_FAIL",
              elapsed: 4088,
              level: "ERROR",
              records: ["evo-svc/wfo-req", "evo-svc/wfo-res"],
              bad: true,
              logTypes: ["us_request", "us_response"],
              deployedVersion: "3.11.0",
            },
            {
              at: LONG_BASE + 0.03,
              who: "wf-offer → CATALOGCLIENT",
              what: "getActiveOffers",
              attempt: 1,
              status: 200,
              error_code: null,
              elapsed: 142,
              level: "INFO",
              records: ["evo-svc/wfo-cat-req", "evo-svc/wfo-cat-res"],
              bad: false,
              logTypes: ["ext_request", "ext_response"],
            },
            {
              at: LONG_BASE + 0.19,
              who: "wf-offer → WFCONSISTENCYCLIENT",
              what: "getCustomerProfile",
              attempt: 1,
              status: 200,
              error_code: null,
              elapsed: 410,
              level: "INFO",
              records: ["evo-svc/wfo-cons-req", "evo-svc/wfo-cons-res"],
              bad: false,
              logTypes: ["ext_request", "ext_response"],
            },
            {
              at: LONG_BASE + 0.65,
              who: "wf-offer → WFBILLINGCLIENT",
              what: "evaluateCreditLimit",
              attempt: 1,
              status: 500,
              error_code: "BILLING_500",
              elapsed: 3390,
              level: "ERROR",
              records: ["evo-svc/wfo-bill-req", "evo-svc/wfo-bill-res"],
              bad: true,
              logTypes: ["ext_request", "ext_response"],
            },
          ],
        },
        {
          kind: "bff",
          name: "wf-consistency",
          deployedVersion: "2.18.4-rc2",
          rows: [
            {
              at: LONG_BASE + 0.21,
              who: "wf-offer → wf-consistency",
              what: "getCustomerProfile",
              attempt: null,
              status: 200,
              error_code: null,
              elapsed: 365,
              level: "INFO",
              records: ["evo-svc/us-req", "evo-svc/us-res"],
              bad: false,
              logTypes: ["us_request", "us_response"],
              deployedVersion: "2.18.4-rc2",
            },
            {
              at: LONG_BASE + 0.23,
              who: "wf-consistency → CRMCLIENT",
              what: "findAccountByMsisdn",
              attempt: 1,
              status: 200,
              error_code: null,
              elapsed: 188,
              level: "INFO",
              records: ["evo-svc/ext-csb-req", "evo-svc/ext-csb-res"],
              bad: false,
              logTypes: ["ext_request", "ext_response"],
            },
            {
              at: LONG_BASE + 0.43,
              who: "wf-consistency → SIMINVENTORY",
              what: "getSimState",
              attempt: 1,
              status: 200,
              error_code: null,
              elapsed: 112,
              level: "INFO",
              records: ["evo-svc/ext-csb-req", "evo-svc/ext-csb-res"],
              bad: false,
              logTypes: ["ext_request", "ext_response"],
            },
          ],
        },
        {
          kind: "bff",
          name: "wf-billing",
          deployedVersion: "1.4.8",
          rows: [
            {
              at: LONG_BASE + 0.67,
              who: "wf-offer → wf-billing",
              what: "evaluateCreditLimit",
              attempt: null,
              status: 500,
              error_code: "BILLING_500",
              elapsed: 3340,
              level: "ERROR",
              records: ["evo-svc/bill-us-req", "evo-svc/bill-us-res"],
              bad: true,
              logTypes: ["us_request", "us_response"],
              deployedVersion: "1.4.8",
            },
            {
              at: LONG_BASE + 0.72,
              who: "wf-billing → SAPCREDITHTTP",
              what: "checkStanding",
              attempt: 1,
              status: 503,
              error_code: "SAP_UNAVAILABLE",
              elapsed: 1020,
              level: "ERROR",
              records: ["evo-svc/bill-ext-1-req", "evo-svc/bill-ext-1-res"],
              bad: true,
              logTypes: ["ext_request", "ext_response"],
            },
            {
              at: LONG_BASE + 2.15,
              who: "wf-billing → SAPCREDITHTTP",
              what: "checkStanding",
              attempt: 2,
              status: 503,
              error_code: "SAP_UNAVAILABLE",
              elapsed: 1180,
              level: "ERROR",
              records: ["evo-svc/bill-ext-2-req", "evo-svc/bill-ext-2-res"],
              bad: true,
              logTypes: ["ext_request", "ext_response"],
            },
            {
              at: LONG_BASE + 3.98,
              who: "wf-billing",
              what: "Exhausted 2 attempts calling SAPCREDITHTTP/checkStanding; aborting",
              attempt: null,
              status: null,
              error_code: null,
              elapsed: null,
              level: "ERROR",
              records: ["evo-svc/bill-int-err"],
              bad: true,
              logTypes: ["us_internal"],
            },
          ],
        },
      ],
    },
  };
}

const RECORD_FIELDS_MAP: Record<string, TransactionRecordFields> = {
  "evo-gw/agw-req": {
    key: "fly.channel.application.business.json-2026.12.23/agw-req-9012",
    logType: "agw_request",
    at: BASE,
    fields: {
      "@timestamp": "2026-12-23T09:23:49.315Z",
      "Evento.transaction_id": "A15028900548E30FA87722AF",
      "Evento.log_type": "agw_request",
      "Evento.apiProxyName": "WF-cbe-wf-consistency-v2-mobile-lines",
      "Evento.http_method": "GET",
      "Evento.url": "https://api-evo.tim.internal/cbe/wf/consistency/v2/mobile/lines/888/3312404843/sim",
      "Evento.client_app": "bot-mailbot-evo",
      "Evento.channel": "CBE",
      "Evento.log_level": "INFO",
    },
  },
  "evo-gw/agw-res": {
    key: "fly.channel.application.business.json-2026.12.23/agw-res-9013",
    logType: "agw_response",
    at: BASE + 2.901,
    fields: {
      "@timestamp": "2026-12-23T09:23:52.216Z",
      "Evento.transaction_id": "A15028900548E30FA87722AF",
      "Evento.log_type": "agw_response",
      "Evento.apiProxyName": "WF-cbe-wf-consistency-v2-mobile-lines",
      "Evento.http_method": "GET",
      "Evento.http_status_code": 200,
      "Evento.error_code": "GWBUS_OK",
      "Evento.elapsed_time": 2901,
      "Evento.log_level": "INFO",
    },
  },
  "evo-svc/us-req": {
    key: "fly.channel.business.application-2026.12.23/us-req-4401",
    logType: "us_request",
    at: BASE + 0.024,
    fields: {
      "@timestamp": "2026-12-23T09:23:49.339Z",
      "Evento.transaction_id": "A15028900548E30FA87722AF",
      "Evento.log_type": "us_request",
      "Evento.service_operation": "getSimInfo",
      "Evento.http_method": "GET",
      "Evento.url": "/cbe/wf/consistency/v2/mobile/lines/888/3312404843/sim",
      "kubernetes.container.name": "wf-consistency",
      "kubernetes.container.image": "europe-west8-docker.pkg.dev/tim-wf-evo/bff/wf-consistency:2.18.4-rc2",
      "kubernetes.pod.name": "wf-consistency-7c8d9f64b-x9k2p",
      "kubernetes.namespace": "wf-evo",
    },
  },
  "evo-svc/us-res": {
    key: "fly.channel.business.application-2026.12.23/us-res-4498",
    logType: "us_response",
    at: BASE + 2.899,
    fields: {
      "@timestamp": "2026-12-23T09:23:52.214Z",
      "Evento.transaction_id": "A15028900548E30FA87722AF",
      "Evento.log_type": "us_response",
      "Evento.service_operation": "getSimInfo",
      "Evento.http_status_code": 200,
      "Evento.elapsed_time": 2875,
      "Evento.log_level": "INFO",
      "kubernetes.container.name": "wf-consistency",
      "kubernetes.container.image": "europe-west8-docker.pkg.dev/tim-wf-evo/bff/wf-consistency:2.18.4-rc2",
      "kubernetes.pod.name": "wf-consistency-7c8d9f64b-x9k2p",
    },
  },
  "evo-svc/ext-csb-req": {
    key: "fly.channel.business.application-2026.12.23/ext-csb-4405",
    logType: "ext_request",
    at: BASE + 0.025,
    fields: {
      "@timestamp": "2026-12-23T09:23:49.340Z",
      "Evento.transaction_id": "A15028900548E30FA87722AF",
      "Evento.log_type": "ext_request",
      "Evento.external_service": "CSBHTTPCLIENT",
      "Evento.external_operation": "loginByLine",
      "Evento.external_attempt": 1,
      "Evento.http_method": "POST",
      "Evento.url": "https://csb-evo.tim.internal/api/v1/auth/loginByLine",
      "kubernetes.container.name": "wf-consistency",
      "kubernetes.container.image": "europe-west8-docker.pkg.dev/tim-wf-evo/bff/wf-consistency:2.18.4-rc2",
    },
  },
  "evo-svc/ext-csb-res": {
    key: "fly.channel.business.application-2026.12.23/ext-csb-4412",
    logType: "ext_response",
    at: BASE + 0.184,
    fields: {
      "@timestamp": "2026-12-23T09:23:49.499Z",
      "Evento.transaction_id": "A15028900548E30FA87722AF",
      "Evento.log_type": "ext_response",
      "Evento.external_service": "CSBHTTPCLIENT",
      "Evento.external_operation": "loginByLine",
      "Evento.external_attempt": 1,
      "Evento.http_status_code": 200,
      "Evento.elapsed_time": 159,
      "Evento.log_level": "INFO",
      "kubernetes.container.name": "wf-consistency",
    },
  },
  "evo-svc/ext-m2nt-1-req": {
    key: "fly.channel.business.application-2026.12.23/ext-m2nt-1-4430",
    logType: "ext_request",
    at: BASE + 0.671,
    fields: {
      "@timestamp": "2026-12-23T09:23:49.986Z",
      "Evento.transaction_id": "A15028900548E30FA87722AF",
      "Evento.log_type": "ext_request",
      "Evento.external_service": "EASYAPIHTTPCLIENT",
      "Evento.external_operation": "mobile2NetworkTwin",
      "Evento.external_attempt": 1,
      "Evento.http_method": "GET",
      "Evento.url": "https://easyapi-evo.tim.internal/network-twin/v2/mobile/3312404843",
      "kubernetes.container.name": "wf-consistency",
      "kubernetes.container.image": "europe-west8-docker.pkg.dev/tim-wf-evo/bff/wf-consistency:2.18.4-rc2",
    },
  },
  "evo-svc/ext-m2nt-1-res": {
    key: "fly.channel.business.application-2026.12.23/ext-m2nt-1-4435",
    logType: "ext_response",
    at: BASE + 0.732,
    fields: {
      "@timestamp": "2026-12-23T09:23:50.047Z",
      "Evento.transaction_id": "A15028900548E30FA87722AF",
      "Evento.log_type": "ext_response",
      "Evento.external_service": "EASYAPIHTTPCLIENT",
      "Evento.external_operation": "mobile2NetworkTwin",
      "Evento.external_attempt": 1,
      "Evento.http_status_code": 502,
      "Evento.error_code": "ERROR",
      "Evento.error_description": "Bad Gateway from upstream easyapi-edge-02",
      "Evento.elapsed_time": 61,
      "Evento.log_level": "ERROR",
      "kubernetes.container.name": "wf-consistency",
      "kubernetes.container.image": "europe-west8-docker.pkg.dev/tim-wf-evo/bff/wf-consistency:2.18.4-rc2",
    },
  },
  "evo-svc/ext-m2nt-2-req": {
    key: "fly.channel.business.application-2026.12.23/ext-m2nt-2-4461",
    logType: "ext_request",
    at: BASE + 2.733,
    fields: {
      "@timestamp": "2026-12-23T09:23:52.048Z",
      "Evento.transaction_id": "A15028900548E30FA87722AF",
      "Evento.log_type": "ext_request",
      "Evento.external_service": "EASYAPIHTTPCLIENT",
      "Evento.external_operation": "mobile2NetworkTwin",
      "Evento.external_attempt": 2,
      "Evento.http_method": "GET",
      "Evento.url": "https://easyapi-evo.tim.internal/network-twin/v2/mobile/3312404843",
      "kubernetes.container.name": "wf-consistency",
    },
  },
  "evo-svc/ext-m2nt-2-res": {
    key: "fly.channel.business.application-2026.12.23/ext-m2nt-2-4469",
    logType: "ext_response",
    at: BASE + 2.894,
    fields: {
      "@timestamp": "2026-12-23T09:23:52.209Z",
      "Evento.transaction_id": "A15028900548E30FA87722AF",
      "Evento.log_type": "ext_response",
      "Evento.external_service": "EASYAPIHTTPCLIENT",
      "Evento.external_operation": "mobile2NetworkTwin",
      "Evento.external_attempt": 2,
      "Evento.http_status_code": 502,
      "Evento.error_code": "ERROR",
      "Evento.error_description": "Bad Gateway from upstream easyapi-edge-02 (retry exhausted)",
      "Evento.elapsed_time": 161,
      "Evento.log_level": "ERROR",
      "kubernetes.container.name": "wf-consistency",
    },
  },
  "evo-svc/us-int-warn": {
    key: "fly.channel.business.application-2026.12.23/us-int-4491",
    logType: "us_internal",
    at: BASE + 2.895,
    fields: {
      "@timestamp": "2026-12-23T09:23:52.210Z",
      "Evento.transaction_id": "A15028900548E30FA87722AF",
      "Evento.log_type": "us_internal",
      "Evento.log_level": "WARN",
      "Evento.message": "Unable to fetch M2NT for line, returning null",
      "kubernetes.container.name": "wf-consistency",
      "kubernetes.container.image": "europe-west8-docker.pkg.dev/tim-wf-evo/bff/wf-consistency:2.18.4-rc2",
    },
  },
  "green-svc/bu-kc-err": {
    key: ".ds-fly.channel.business.application-2026.12.23-000001/bu-kc-8821",
    logType: "us_internal",
    at: PROD_BASE + 0.04,
    fields: {
      "@timestamp": "2026-12-23T09:40:00.040Z",
      "Evento.transaction_id": "B9041C77E20194FA310088CD",
      "Evento.log_level": "ERROR",
      "Evento.error_code": "KC_USER_MISSING",
      "Evento.message": "user not found for msisdn 3312404843 in realm tim-consumer",
      "kubernetes.container.name": "bu-kc-login",
      "kubernetes.container.image": "europe-west8-docker.pkg.dev/tim-wf-prod/bu/bu-kc-login:4.3.2",
      "kubernetes.namespace": "wf-prod",
    },
  },
  "evo-gw/traffic-res": {
    key: "fly.channel.application.business.json-2026.12.23/traffic-res-1102",
    logType: "agw_response",
    at: GW_BASE + 15.003,
    fields: {
      "@timestamp": "2026-12-23T09:30:15.003Z",
      "Evento.transaction_id": "C7712A0091DF3420AA1190EE",
      "Evento.log_type": "agw_response",
      "Evento.apiProxyName": "WF-cbe-wf-traffic-credit",
      "Evento.http_method": "GET",
      "Evento.http_status_code": 504,
      "Evento.error_code": "GWBUS_TIMEOUT",
      "Evento.error_description": "Target server did not respond within 15000 ms",
      "Evento.elapsed_time": 15003,
      "Evento.log_level": "ERROR",
    },
  },
  "evo-svc/bu-stock-err": {
    key: "fly.channel.business.application-2026.12.23/bu-stock-3011",
    logType: "us_internal",
    at: DEEP_BASE + 0.25,
    fields: {
      "@timestamp": "2026-12-23T09:55:18.250Z",
      "Evento.transaction_id": "L6601DE99821AA774410BB22",
      "Evento.log_level": "ERROR",
      "Evento.error_code": "SIM_LOCKED",
      "Evento.error_description": "ICCID 8939010000184429103 is locked by pending order ORD-99214",
      "Evento.message": "ICCID 8939010000184429103 already locked by pending order ORD-99214",
      "kubernetes.container.name": "bu-sim-stock",
      "kubernetes.container.image": "europe-west8-docker.pkg.dev/tim-wf-evo/bu/bu-sim-stock:2.1.0",
    },
  },
  "evo-svc/bill-ext-1-res": {
    key: "fly.channel.business.application-2026.12.23/bill-ext-1-9910",
    logType: "ext_response",
    at: LONG_BASE + 1.74,
    fields: {
      "@timestamp": "2026-12-23T09:12:11.740Z",
      "Evento.transaction_id": "D44890EF1120BC88332177AB",
      "Evento.log_type": "ext_response",
      "Evento.external_service": "SAPCREDITHTTP",
      "Evento.external_operation": "checkStanding",
      "Evento.external_attempt": 1,
      "Evento.http_status_code": 503,
      "Evento.error_code": "SAP_UNAVAILABLE",
      "Evento.error_description": "Circuit open on sap-credit-pool-01 (503 Service Unavailable)",
      "Evento.elapsed_time": 1020,
      "Evento.log_level": "ERROR",
      "kubernetes.container.name": "wf-billing",
      "kubernetes.container.image": "europe-west8-docker.pkg.dev/tim-wf-evo/bff/wf-billing:1.4.8",
    },
  },
};

const RECORD_BODIES_MAP: Record<string, TransactionRecordBodies> = {
  "evo-gw/agw-res": {
    key: "fly.channel.application.business.json-2026.12.23/agw-res-9013",
    headers_req: {
      Authorization: "Bearer ***",
      "x-transaction-id": "A15028900548E30FA87722AF",
      "x-channel": "CBE",
      Accept: "application/json",
    },
    body_req: null,
    headers_res: {
      "content-type": "application/json;charset=UTF-8",
      "x-transaction-id": "A15028900548E30FA87722AF",
      "x-envoy-upstream-service-time": "2875",
    },
    body_res: JSON.stringify({
      msisdn: "3312404843",
      iccid: "8939010000184429103",
      simStatus: "ACTIVE",
      networkTwin: null,
      warnings: ["M2NT_UNAVAILABLE"],
    }),
  },
  "evo-svc/ext-m2nt-1-res": {
    key: "fly.channel.business.application-2026.12.23/ext-m2nt-1-4435",
    headers_req: {
      Authorization: "Bearer ***",
      "x-api-key": "***",
      "x-correlation-id": "A15028900548E30FA87722AF",
      Accept: "application/json",
    },
    body_req: JSON.stringify({
      lineId: "3312404843",
      includeTwinStatus: true,
      timeoutMs: 1500,
    }),
    headers_res: {
      "content-type": "application/json",
      server: "easyapi-edge-02",
      "x-upstream-attempt": "1",
    },
    body_res: JSON.stringify({
      status: 502,
      error: "BAD_GATEWAY",
      code: "EASYAPI_UPSTREAM_502",
      message: "Upstream m2nt-core-03 closed connection before response headers",
      timestamp: "2026-12-23T09:23:50.045Z",
    }),
  },
  "evo-svc/ext-m2nt-2-res": {
    key: "fly.channel.business.application-2026.12.23/ext-m2nt-2-4469",
    headers_req: {
      Authorization: "Bearer ***",
      "x-api-key": "***",
      "x-correlation-id": "A15028900548E30FA87722AF",
      "x-retry-attempt": "2",
    },
    body_req: JSON.stringify({
      lineId: "3312404843",
      includeTwinStatus: true,
      timeoutMs: 1500,
    }),
    headers_res: {
      "content-type": "application/json",
      server: "easyapi-edge-02",
      "x-upstream-attempt": "2",
    },
    body_res: JSON.stringify({
      status: 502,
      error: "BAD_GATEWAY",
      code: "EASYAPI_UPSTREAM_502",
      message: "Upstream m2nt-core-03 still unreachable after 2000 ms backoff",
      timestamp: "2026-12-23T09:23:52.208Z",
    }),
  },
  "evo-svc/us-int-warn": {
    key: "fly.channel.business.application-2026.12.23/us-int-4491",
    headers_req: null,
    body_req: null,
    headers_res: null,
    body_res: null,
  },
  "green-svc/bu-kc-err": {
    key: ".ds-fly.channel.business.application-2026.12.23-000001/bu-kc-8821",
    headers_req: { "x-transaction-id": "B9041C77E20194FA310088CD" },
    body_req: null,
    headers_res: null,
    body_res: JSON.stringify({
      realm: "tim-consumer",
      lookupKey: "msisdn:3312404843",
      result: "NOT_FOUND",
      node: "bu-kc-login-67b99-l2m8v",
    }),
  },
  "evo-svc/bill-ext-1-res": {
    key: "fly.channel.business.application-2026.12.23/bill-ext-1-9910",
    headers_req: {
      Authorization: "Basic ***",
      "x-transaction-id": "D44890EF1120BC88332177AB",
      "content-type": "application/json",
    },
    body_req: JSON.stringify({
      customerCode: "TIM-88340119",
      msisdn: "3312404843",
      requestedOfferCode: "OFF-5G-UNLIMITED-2026",
    }),
    headers_res: {
      "content-type": "application/json",
      "retry-after": "2",
    },
    body_res: JSON.stringify({
      code: "SAP_UNAVAILABLE",
      severity: "ERROR",
      detail: "SAP Credit Management pool exhausted (0/16 connections free)",
    }),
  },
};

export function getRecordFields(key: string): TransactionRecordFields {
  if (RECORD_FIELDS_MAP[key]) {
    return RECORD_FIELDS_MAP[key];
  }
  const isRes = key.includes("res");
  const isGw = key.includes("gw");
  return {
    key: `fly.channel.business.application-2026.12.23/${key.replace(/\//g, "-")}`,
    logType: isGw ? (isRes ? "agw_response" : "agw_request") : isRes ? "ext_response" : "ext_request",
    at: BASE + 0.15,
    fields: {
      "@timestamp": "2026-12-23T09:23:49.480Z",
      "Evento.transaction_id": "A15028900548E30FA87722AF",
      "Evento.log_type": isGw ? (isRes ? "agw_response" : "agw_request") : isRes ? "ext_response" : "ext_request",
      "Evento.http_status_code": isRes ? 200 : null,
      "Evento.log_level": "INFO",
      "kubernetes.container.name": isGw ? "apigee-gateway" : "wf-consistency",
      "kubernetes.container.image": isGw
        ? "apigee-runtime:1.12.0"
        : "europe-west8-docker.pkg.dev/tim-wf-evo/bff/wf-consistency:2.18.4-rc2",
    },
  };
}

export function getRecordBodies(key: string): TransactionRecordBodies {
  if (RECORD_BODIES_MAP[key]) {
    return RECORD_BODIES_MAP[key];
  }
  const isReq = key.includes("req");
  return {
    key,
    headers_req: {
      Authorization: "Bearer ***",
      "x-transaction-id": "A15028900548E30FA87722AF",
      "content-type": "application/json",
    },
    body_req: isReq
      ? JSON.stringify({ msisdn: "3312404843", channel: "CBE", locale: "it-IT" })
      : JSON.stringify({ msisdn: "3312404843", channel: "CBE" }),
    headers_res: isReq
      ? null
      : {
          "content-type": "application/json;charset=UTF-8",
          "x-transaction-id": "A15028900548E30FA87722AF",
        },
    body_res: isReq
      ? null
      : JSON.stringify({
          outcome: "OK",
          msisdn: "3312404843",
          customerSegment: "CONSUMER",
          activeProducts: ["TIM_5G_POWER", "TIM_VISION_BASE"],
        }),
  };
}
