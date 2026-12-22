import type {
  CallResultEntry,
  CollectionDoc,
  LoginSequence,
  LoginSession,
  PostmanEnvDoc,
  PrototypeScenario,
} from "./types";

export const BASE_NOW = Math.floor(Date.now() / 1000);

export function createCollections(): CollectionDoc[] {
  return [
    {
      id: "wf-bff",
      name: "Wonderful BFF",
      file: "C:\\Users\\palombar\\repo\\wf-configs\\postman › wonderful-bff.json",
      items: [
        {
          kind: "folder",
          path: "0",
          name: "Autenticazione",
          items: [
            {
              kind: "call",
              id: "wf-bff:0.0",
              path: "0.0",
              name: "Mailbot · Get Token",
              method: "POST",
              call: {
                method: "POST",
                url: "{{baseUrl}}/oauth2/mailbot/token",
                query: [],
                path_variables: [],
                headers: [
                  { key: "Content-Type", value: "application/x-www-form-urlencoded", enabled: true },
                  { key: "X-Caller-App", value: "wonderful-mailbot", enabled: true },
                ],
                body: {
                  mode: "urlencoded",
                  raw: "",
                  form: [
                    { key: "grant_type", value: "client_credentials", enabled: true },
                    { key: "client_id", value: "{{mailbot_client_id}}", enabled: true },
                    { key: "client_secret", value: "{{Mailbot Client Secret}}", enabled: true },
                  ],
                },
                auth: { type: "noauth", token: "" },
              },
            },
            {
              kind: "call",
              id: "wf-bff:0.1",
              path: "0.1",
              name: "Mailbot Admin · Get Token",
              method: "POST",
              call: {
                method: "POST",
                url: "{{baseUrl}}/oauth2/mailbot/admin-token",
                query: [],
                path_variables: [],
                headers: [
                  { key: "Content-Type", value: "application/x-www-form-urlencoded", enabled: true },
                ],
                body: {
                  mode: "urlencoded",
                  raw: "",
                  form: [
                    { key: "grant_type", value: "client_credentials", enabled: true },
                    { key: "scope", value: "mailbot.admin", enabled: true },
                    { key: "client_secret", value: "{{Mailbot Client Secret}}", enabled: true },
                  ],
                },
                auth: { type: "noauth", token: "" },
              },
            },
            {
              kind: "call",
              id: "wf-bff:0.2",
              path: "0.2",
              name: "DCC · OAuth Token",
              method: "POST",
              call: {
                method: "POST",
                url: "{{baseUrl}}/oauth2/dcc/token",
                query: [],
                path_variables: [],
                headers: [
                  { key: "Content-Type", value: "application/json", enabled: true },
                  { key: "X-Api-Key", value: "{{DCC Api Key}}", enabled: true },
                ],
                body: {
                  mode: "json",
                  raw: JSON.stringify({ scope: "dcc.read dcc.line", channel: "BOT" }, null, 2),
                  form: [],
                },
                auth: { type: "noauth", token: "" },
              },
            },
            {
              kind: "call",
              id: "wf-bff:0.3",
              path: "0.3",
              name: "Selfcare · Session Init",
              method: "POST",
              call: {
                method: "POST",
                url: "{{baseUrl}}/v1/selfcare/session",
                query: [],
                path_variables: [],
                headers: [{ key: "Content-Type", value: "application/json", enabled: true }],
                body: {
                  mode: "json",
                  raw: JSON.stringify({ tenant: "tim-consumer", origin: "desk" }, null, 2),
                  form: [],
                },
                auth: { type: "inherit", token: "" },
              },
            },
          ],
        },
        {
          kind: "folder",
          path: "1",
          name: "Mailbot",
          items: [
            {
              kind: "folder",
              path: "1.0",
              name: "Pratiche",
              items: [
                {
                  kind: "call",
                  id: "wf-bff:1.0.0",
                  path: "1.0.0",
                  name: "Invia segnalazione cliente",
                  method: "POST",
                  usesSessionVar: "Session Token",
                  call: {
                    method: "POST",
                    url: "{{baseUrl}}/v2/mailbot/cases?channel=web&dryRun=false",
                    query: [
                      { key: "channel", value: "web", enabled: true },
                      { key: "dryRun", value: "false", enabled: true },
                      { key: "verbose", value: "1", enabled: false },
                    ],
                    path_variables: [],
                    headers: [
                      { key: "Content-Type", value: "application/json", enabled: true },
                      { key: "TransactionId", value: "tx-20261222-9f4a21c8", enabled: true },
                      { key: "X-Channel", value: "MAILBOT", enabled: true },
                    ],
                    body: {
                      mode: "json",
                      raw: JSON.stringify(
                        {
                          customerId: "CF-88410293",
                          lineNumber: "0655443322",
                          previousCaseId: "{{lastCaseId}}",
                          clientId: "{{mailbot_client_id}}",
                          category: "FATTURAZIONE_DUPLICATA",
                          priority: "NORMAL",
                          attachments: [],
                        },
                        null,
                        2,
                      ),
                      form: [],
                    },
                    auth: { type: "bearer", token: "{{Session Token}}" },
                  },
                },
                {
                  kind: "call",
                  id: "wf-bff:1.0.1",
                  path: "1.0.1",
                  name: "Stato pratica",
                  method: "GET",
                  usesSessionVar: "Session Token",
                  call: {
                    method: "GET",
                    url: "{{baseUrl}}/v2/mailbot/cases/:caseId?includeEvents=true",
                    query: [{ key: "includeEvents", value: "true", enabled: true }],
                    path_variables: [{ key: "caseId", value: "PR-2026-009184" }],
                    headers: [{ key: "TransactionId", value: "tx-20261222-7c12be01", enabled: true }],
                    body: { mode: "none", raw: "", form: [] },
                    auth: { type: "bearer", token: "{{Session Token}}" },
                  },
                },
                {
                  kind: "call",
                  id: "wf-bff:1.0.2",
                  path: "1.0.2",
                  name: "Aggiorna esito ticket",
                  method: "PATCH",
                  usesSessionVar: "Session Token",
                  call: {
                    method: "PATCH",
                    url: "{{baseUrl}}/v2/mailbot/cases/:caseId/outcome",
                    query: [],
                    path_variables: [{ key: "caseId", value: "PR-2026-009184" }],
                    headers: [
                      { key: "Content-Type", value: "application/json", enabled: true },
                      { key: "TransactionId", value: "tx-20261222-55a011ef", enabled: true },
                    ],
                    body: {
                      mode: "json",
                      raw: JSON.stringify({ status: "CLOSED", resolutionCode: "REFUND_OK" }, null, 2),
                      form: [],
                    },
                    auth: { type: "bearer", token: "{{Session Token}}" },
                  },
                },
                {
                  kind: "call",
                  id: "wf-bff:1.0.3",
                  path: "1.0.3",
                  name: "Cronologia eventi pratica",
                  method: "GET",
                  usesSessionVar: "Session Token",
                  call: {
                    method: "GET",
                    url: "{{baseUrl}}/v2/mailbot/cases/:caseId/events?limit=50",
                    query: [{ key: "limit", value: "50", enabled: true }],
                    path_variables: [{ key: "caseId", value: "{{lastCaseId}}" }],
                    headers: [],
                    body: { mode: "none", raw: "", form: [] },
                    auth: { type: "bearer", token: "{{Session Token}}" },
                  },
                },
                {
                  kind: "call",
                  id: "wf-bff:1.0.4",
                  path: "1.0.4",
                  name: "Annulla pratica bozza",
                  method: "DELETE",
                  usesSessionVar: "Session Token",
                  call: {
                    method: "DELETE",
                    url: "{{baseUrl}}/v2/mailbot/cases/:caseId",
                    query: [],
                    path_variables: [{ key: "caseId", value: "PR-2026-009184" }],
                    headers: [],
                    body: { mode: "none", raw: "", form: [] },
                    auth: { type: "bearer", token: "{{Session Token}}" },
                  },
                },
              ],
            },
            {
              kind: "folder",
              path: "1.1",
              name: "Allegati",
              items: [
                {
                  kind: "call",
                  id: "wf-bff:1.1.0",
                  path: "1.1.0",
                  name: "Carica allegato pratica",
                  method: "POST",
                  usesSessionVar: "Session Token",
                  call: {
                    method: "POST",
                    url: "{{baseUrl}}/v2/mailbot/cases/:caseId/attachments",
                    query: [],
                    path_variables: [{ key: "caseId", value: "{{lastCaseId}}" }],
                    headers: [{ key: "TransactionId", value: "tx-20261222-att001", enabled: true }],
                    body: {
                      mode: "formdata",
                      raw: "",
                      form: [{ key: "fileName", value: "fattura-novembre.pdf", enabled: true }],
                    },
                    auth: { type: "bearer", token: "{{Session Token}}" },
                  },
                },
                {
                  kind: "call",
                  id: "wf-bff:1.1.1",
                  path: "1.1.1",
                  name: "Elenco allegati",
                  method: "GET",
                  usesSessionVar: "Session Token",
                  call: {
                    method: "GET",
                    url: "{{baseUrl}}/v2/mailbot/cases/:caseId/attachments",
                    query: [],
                    path_variables: [{ key: "caseId", value: "PR-2026-009184" }],
                    headers: [],
                    body: { mode: "none", raw: "", form: [] },
                    auth: { type: "bearer", token: "{{Session Token}}" },
                  },
                },
                {
                  kind: "call",
                  id: "wf-bff:1.1.2",
                  path: "1.1.2",
                  name: "Rimuovi allegato",
                  method: "DELETE",
                  usesSessionVar: "Session Token",
                  call: {
                    method: "DELETE",
                    url: "{{baseUrl}}/v2/mailbot/cases/:caseId/attachments/:attachmentId",
                    query: [],
                    path_variables: [
                      { key: "caseId", value: "PR-2026-009184" },
                      { key: "attachmentId", value: "ATT-9910" },
                    ],
                    headers: [],
                    body: { mode: "none", raw: "", form: [] },
                    auth: { type: "bearer", token: "{{Session Token}}" },
                  },
                },
              ],
            },
            {
              kind: "folder",
              path: "1.2",
              name: "Notifiche cliente",
              items: [
                {
                  kind: "call",
                  id: "wf-bff:1.2.0",
                  path: "1.2.0",
                  name: "Invia SMS aggiornamento",
                  method: "POST",
                  usesSessionVar: "Session Token",
                  call: {
                    method: "POST",
                    url: "{{baseUrl}}/v2/mailbot/notifications/sms",
                    query: [],
                    path_variables: [],
                    headers: [{ key: "Content-Type", value: "application/json", enabled: true }],
                    body: {
                      mode: "json",
                      raw: JSON.stringify({ caseId: "{{lastCaseId}}", template: "CASE_UPDATED" }, null, 2),
                      form: [],
                    },
                    auth: { type: "bearer", token: "{{Session Token}}" },
                  },
                },
                {
                  kind: "call",
                  id: "wf-bff:1.2.1",
                  path: "1.2.1",
                  name: "Stato invii email",
                  method: "GET",
                  usesSessionVar: "Session Token",
                  call: {
                    method: "GET",
                    url: "{{baseUrl}}/v2/mailbot/notifications/email/:caseId",
                    query: [],
                    path_variables: [{ key: "caseId", value: "{{lastCaseId}}" }],
                    headers: [],
                    body: { mode: "none", raw: "", form: [] },
                    auth: { type: "bearer", token: "{{Session Token}}" },
                  },
                },
              ],
            },
          ],
        },
        {
          kind: "folder",
          path: "2",
          name: "DCC",
          items: [
            {
              kind: "call",
              id: "wf-bff:2.0",
              path: "2.0",
              name: "Profilo linea",
              method: "GET",
              usesSessionVar: "dcc_access_token",
              call: {
                method: "GET",
                url: "{{baseUrl}}/v1/dcc/lines/:msisdn/profile?expand=offers",
                query: [{ key: "expand", value: "offers", enabled: true }],
                path_variables: [{ key: "msisdn", value: "3351234567" }],
                headers: [
                  { key: "TransactionId", value: "tx-20261222-dcc409a1", enabled: true },
                  { key: "X-Api-Key", value: "{{DCC Api Key}}", enabled: true },
                ],
                body: { mode: "none", raw: "", form: [] },
                auth: { type: "bearer", token: "{{dcc_access_token}}" },
              },
            },
            {
              kind: "folder",
              path: "2.1",
              name: "Copertura rete",
              items: [
                {
                  kind: "folder",
                  path: "2.1.0",
                  name: "Fisso FTTH",
                  items: [
                    {
                      kind: "call",
                      id: "wf-bff:2.1.0.0",
                      path: "2.1.0.0",
                      name: "Verifica copertura FTTH",
                      method: "POST",
                      usesSessionVar: "dcc_access_token",
                      call: {
                        method: "POST",
                        url: "{{baseUrl}}/v1/dcc/coverage/ftth",
                        query: [],
                        path_variables: [],
                        headers: [
                          { key: "Content-Type", value: "application/json", enabled: true },
                          { key: "TransactionId", value: "tx-20261222-dcc918c2", enabled: true },
                        ],
                        body: {
                          mode: "json",
                          raw: JSON.stringify(
                            { egonId: "380001294810", city: "MILANO", street: "VIA TORINO 14" },
                            null,
                            2,
                          ),
                          form: [],
                        },
                        auth: { type: "bearer", token: "{{dcc_access_token}}" },
                      },
                    },
                    {
                      kind: "call",
                      id: "wf-bff:2.1.0.1",
                      path: "2.1.0.1",
                      name: "Dettaglio centrale OLT",
                      method: "GET",
                      usesSessionVar: "dcc_access_token",
                      call: {
                        method: "GET",
                        url: "{{baseUrl}}/v1/dcc/coverage/olt/:oltId",
                        query: [],
                        path_variables: [{ key: "oltId", value: "MI-TORINO-04" }],
                        headers: [],
                        body: { mode: "none", raw: "", form: [] },
                        auth: { type: "bearer", token: "{{dcc_access_token}}" },
                      },
                    },
                    {
                      kind: "call",
                      id: "wf-bff:2.1.0.2",
                      path: "2.1.0.2",
                      name: "Disponibilità porte armadio",
                      method: "GET",
                      usesSessionVar: "dcc_access_token",
                      call: {
                        method: "GET",
                        url: "{{baseUrl}}/v1/dcc/coverage/cabinet/:cabinetId/ports",
                        query: [],
                        path_variables: [{ key: "cabinetId", value: "CAB-MI-0419" }],
                        headers: [],
                        body: { mode: "none", raw: "", form: [] },
                        auth: { type: "bearer", token: "{{dcc_access_token}}" },
                      },
                    },
                  ],
                },
                {
                  kind: "folder",
                  path: "2.1.1",
                  name: "Mobile 5G",
                  items: [
                    {
                      kind: "call",
                      id: "wf-bff:2.1.1.0",
                      path: "2.1.1.0",
                      name: "Stato cella radio",
                      method: "GET",
                      usesSessionVar: "dcc_access_token",
                      call: {
                        method: "GET",
                        url: "{{baseUrl}}/v1/dcc/mobile/cells/:cellId",
                        query: [],
                        path_variables: [{ key: "cellId", value: "5G-MI-8812" }],
                        headers: [],
                        body: { mode: "none", raw: "", form: [] },
                        auth: { type: "bearer", token: "{{dcc_access_token}}" },
                      },
                    },
                    {
                      kind: "call",
                      id: "wf-bff:2.1.1.1",
                      path: "2.1.1.1",
                      name: "Segnalazione degrado 5G",
                      method: "POST",
                      usesSessionVar: "dcc_access_token",
                      call: {
                        method: "POST",
                        url: "{{baseUrl}}/v1/dcc/mobile/incidents",
                        query: [],
                        path_variables: [],
                        headers: [{ key: "Content-Type", value: "application/json", enabled: true }],
                        body: {
                          mode: "json",
                          raw: JSON.stringify({ cellId: "5G-MI-8812", severity: "MEDIUM" }, null, 2),
                          form: [],
                        },
                        auth: { type: "bearer", token: "{{dcc_access_token}}" },
                      },
                    },
                  ],
                },
              ],
            },
            {
              kind: "folder",
              path: "2.2",
              name: "Diagnostica linea",
              items: [
                {
                  kind: "call",
                  id: "wf-bff:2.2.0",
                  path: "2.2.0",
                  name: "Avvia test router",
                  method: "POST",
                  usesSessionVar: "dcc_access_token",
                  call: {
                    method: "POST",
                    url: "{{baseUrl}}/v1/dcc/lines/:msisdn/diagnostics",
                    query: [],
                    path_variables: [{ key: "msisdn", value: "0655443322" }],
                    headers: [{ key: "Content-Type", value: "application/json", enabled: true }],
                    body: { mode: "json", raw: JSON.stringify({ mode: "FULL" }, null, 2), form: [] },
                    auth: { type: "bearer", token: "{{dcc_access_token}}" },
                  },
                },
                {
                  kind: "call",
                  id: "wf-bff:2.2.1",
                  path: "2.2.1",
                  name: "Esito ultimo test linea",
                  method: "GET",
                  usesSessionVar: "dcc_access_token",
                  call: {
                    method: "GET",
                    url: "{{baseUrl}}/v1/dcc/lines/:msisdn/diagnostics/latest",
                    query: [],
                    path_variables: [{ key: "msisdn", value: "0655443322" }],
                    headers: [],
                    body: { mode: "none", raw: "", form: [] },
                    auth: { type: "bearer", token: "{{dcc_access_token}}" },
                  },
                },
              ],
            },
          ],
        },
        {
          kind: "folder",
          path: "3",
          name: "Selfcare",
          items: [
            {
              kind: "folder",
              path: "3.0",
              name: "Offerte e Consensi",
              items: [
                {
                  kind: "call",
                  id: "wf-bff:3.0.0",
                  path: "3.0.0",
                  name: "Offerte attive cliente",
                  method: "GET",
                  usesSessionVar: "selfcare_jwt",
                  call: {
                    method: "GET",
                    url: "{{baseUrl}}/v1/selfcare/customers/:customerId/offers",
                    query: [],
                    path_variables: [{ key: "customerId", value: "CF-88410293" }],
                    headers: [{ key: "TransactionId", value: "tx-20261222-sc0081fa", enabled: true }],
                    body: { mode: "none", raw: "", form: [] },
                    auth: { type: "bearer", token: "{{selfcare_jwt}}" },
                  },
                },
                {
                  kind: "call",
                  id: "wf-bff:3.0.1",
                  path: "3.0.1",
                  name: "Aggiorna consensi privacy",
                  method: "PUT",
                  usesSessionVar: "selfcare_jwt",
                  call: {
                    method: "PUT",
                    url: "{{baseUrl}}/v1/selfcare/customers/:customerId/consents",
                    query: [],
                    path_variables: [{ key: "customerId", value: "CF-88410293" }],
                    headers: [{ key: "Content-Type", value: "application/json", enabled: true }],
                    body: {
                      mode: "json",
                      raw: JSON.stringify({ marketing: false, profiling: false }, null, 2),
                      form: [],
                    },
                    auth: { type: "bearer", token: "{{selfcare_jwt}}" },
                  },
                },
                {
                  kind: "call",
                  id: "wf-bff:3.0.2",
                  path: "3.0.2",
                  name: "Catalogo upgrade disponibili",
                  method: "GET",
                  usesSessionVar: "selfcare_jwt",
                  call: {
                    method: "GET",
                    url: "{{baseUrl}}/v1/selfcare/customers/:customerId/upgrades",
                    query: [],
                    path_variables: [{ key: "customerId", value: "CF-88410293" }],
                    headers: [],
                    body: { mode: "none", raw: "", form: [] },
                    auth: { type: "bearer", token: "{{selfcare_jwt}}" },
                  },
                },
              ],
            },
            {
              kind: "folder",
              path: "3.1",
              name: "Fatturazione",
              items: [
                {
                  kind: "call",
                  id: "wf-bff:3.1.0",
                  path: "3.1.0",
                  name: "Elenco fatture ultimo anno",
                  method: "GET",
                  usesSessionVar: "selfcare_jwt",
                  call: {
                    method: "GET",
                    url: "{{baseUrl}}/v1/selfcare/customers/:customerId/invoices?months=12",
                    query: [{ key: "months", value: "12", enabled: true }],
                    path_variables: [{ key: "customerId", value: "CF-88410293" }],
                    headers: [],
                    body: { mode: "none", raw: "", form: [] },
                    auth: { type: "bearer", token: "{{selfcare_jwt}}" },
                  },
                },
                {
                  kind: "call",
                  id: "wf-bff:3.1.1",
                  path: "3.1.1",
                  name: "Dettaglio singola fattura",
                  method: "GET",
                  usesSessionVar: "selfcare_jwt",
                  call: {
                    method: "GET",
                    url: "{{baseUrl}}/v1/selfcare/invoices/:invoiceId",
                    query: [],
                    path_variables: [{ key: "invoiceId", value: "FAT-2026-11904" }],
                    headers: [],
                    body: { mode: "none", raw: "", form: [] },
                    auth: { type: "bearer", token: "{{selfcare_jwt}}" },
                  },
                },
                {
                  kind: "call",
                  id: "wf-bff:3.1.2",
                  path: "3.1.2",
                  name: "Richiedi domiciliazione SEPA",
                  method: "POST",
                  usesSessionVar: "selfcare_jwt",
                  call: {
                    method: "POST",
                    url: "{{baseUrl}}/v1/selfcare/customers/:customerId/sepa",
                    query: [],
                    path_variables: [{ key: "customerId", value: "CF-88410293" }],
                    headers: [{ key: "Content-Type", value: "application/json", enabled: true }],
                    body: {
                      mode: "json",
                      raw: JSON.stringify({ iban: "IT60X0542811101000000123456" }, null, 2),
                      form: [],
                    },
                    auth: { type: "bearer", token: "{{selfcare_jwt}}" },
                  },
                },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "apigee-diag",
      name: "Apigee Diagnostics",
      file: "importati › apigee-diag.json",
      items: [
        {
          kind: "call",
          id: "apigee-diag:0",
          path: "0",
          name: "Health proxy gateway",
          method: "GET",
          call: {
            method: "GET",
            url: "{{baseUrl}}/internal/healthz",
            query: [],
            path_variables: [],
            headers: [],
            body: { mode: "none", raw: "", form: [] },
            auth: { type: "noauth", token: "" },
          },
        },
        {
          kind: "call",
          id: "apigee-diag:1",
          path: "1",
          name: "Verifica instradamento BFF",
          method: "DELETE",
          call: {
            method: "DELETE",
            url: "{{baseUrl}}/internal/cache/routes/:routeKey",
            query: [],
            path_variables: [{ key: "routeKey", value: "mailbot-v2" }],
            headers: [{ key: "TransactionId", value: "tx-20261222-apg101", enabled: true }],
            body: { mode: "none", raw: "", form: [] },
            auth: { type: "inherit", token: "" },
          },
        },
        {
          kind: "call",
          id: "apigee-diag:2",
          path: "2",
          name: "Lista proxy deployati",
          method: "GET",
          call: {
            method: "GET",
            url: "{{baseUrl}}/internal/apigee/deployments",
            query: [],
            path_variables: [],
            headers: [],
            body: { mode: "none", raw: "", form: [] },
            auth: { type: "inherit", token: "" },
          },
        },
        {
          kind: "call",
          id: "apigee-diag:3",
          path: "3",
          name: "Metriche latenza gateway",
          method: "GET",
          call: {
            method: "GET",
            url: "{{baseUrl}}/internal/apigee/metrics?window=15m",
            query: [{ key: "window", value: "15m", enabled: true }],
            path_variables: [],
            headers: [],
            body: { mode: "none", raw: "", form: [] },
            auth: { type: "inherit", token: "" },
          },
        },
      ],
    },
  ];
}

export function createPostmanEnvs(): PostmanEnvDoc[] {
  return [
    {
      name: "EVO",
      file: "C:\\Users\\palombar\\repo\\wf-configs\\postman › EVO.postman_environment.json",
      targetEnvironment: "collaudo",
      variables: [
        { key: "baseUrl", initial: "https://api-evo.tim.it", current: null, secret: false, deskSecret: null },
        { key: "mailbot_client_id", initial: "wf-mailbot-evo", current: null, secret: false, deskSecret: null },
        {
          key: "Mailbot Client Secret",
          initial: "",
          current: null,
          secret: true,
          deskSecret: "MAILBOT_CLIENT_SECRET",
        },
        {
          key: "DCC Api Key",
          initial: "",
          current: null,
          secret: true,
          deskSecret: "DCC_API_KEY",
        },
        {
          key: "Session Token",
          initial: "",
          current: "eyJhbGciOiJSUzI1NiIsImtpZCI6ImV2by0wMSJ9.eyJzdWIiOiJtYWlsYm90LWV2byJ9.k9xQ2mLp",
          secret: true,
          deskSecret: null,
        },
        {
          key: "dcc_access_token",
          initial: "",
          current: "dcc_tok_evo_expired_9481ab02f",
          secret: true,
          deskSecret: null,
        },
        {
          key: "selfcare_jwt",
          initial: "",
          current: "sc_sess_evo_7731cc92",
          secret: true,
          deskSecret: null,
        },
        { key: "lastCaseId", initial: "", current: "PR-2026-009184", secret: false, deskSecret: null },
      ],
    },
    {
      name: "EVO Direct",
      file: "C:\\Users\\palombar\\repo\\wf-configs\\postman › EVO-Direct.postman_environment.json",
      targetEnvironment: "collaudo",
      variables: [
        {
          key: "baseUrl",
          initial: "https://bff-mailbot.evo.internal.tim.it",
          current: null,
          secret: false,
          deskSecret: null,
        },
        { key: "mailbot_client_id", initial: "wf-mailbot-evo", current: null, secret: false, deskSecret: null },
        {
          key: "Mailbot Client Secret",
          initial: "",
          current: null,
          secret: true,
          deskSecret: "MAILBOT_CLIENT_SECRET",
        },
        {
          key: "Session Token",
          initial: "",
          current: "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJtYWlsYm90LWRpcmVjdCJ9.r8vW1nAz",
          secret: true,
          deskSecret: null,
        },
      ],
    },
    {
      name: "GREEN",
      file: "C:\\Users\\palombar\\repo\\wf-configs\\postman › GREEN.postman_environment.json",
      targetEnvironment: "produzione",
      variables: [
        { key: "baseUrl", initial: "https://api.tim.it", current: null, secret: false, deskSecret: null },
        { key: "mailbot_client_id", initial: "wf-mailbot-prod", current: null, secret: false, deskSecret: null },
        {
          key: "Mailbot Client Secret",
          initial: "",
          current: null,
          secret: true,
          deskSecret: "MAILBOT_CLIENT_SECRET",
        },
        {
          key: "DCC Api Key",
          initial: "",
          current: null,
          secret: true,
          deskSecret: "DCC_API_KEY",
        },
        {
          key: "Session Token",
          initial: "",
          current: "eyJhbGciOiJSUzI1NiIsImtpZCI6ImdyZWVuLTAyIn0.eyJzdWIiOiJtYWlsYm90LXByb2QifQ.p4zT7xYq",
          secret: true,
          deskSecret: null,
        },
        {
          key: "dcc_access_token",
          initial: "",
          current: "dcc_tok_green_valid_8812ff",
          secret: true,
          deskSecret: null,
        },
      ],
    },
  ];
}

export function createLoginSequences(): LoginSequence[] {
  return [
    {
      id: "seq-mailbot",
      name: "Login Mailbot",
      collectionId: "wf-bff",
      callPaths: ["0.0"],
      callLabels: ["Mailbot · Get Token"],
      sessionVariable: "Session Token",
      durationSeconds: 20 * 60,
    },
    {
      id: "seq-mailbot-admin",
      name: "Login Mailbot Admin",
      collectionId: "wf-bff",
      callPaths: ["0.1"],
      callLabels: ["Mailbot Admin · Get Token"],
      sessionVariable: "Session Token",
      durationSeconds: 15 * 60,
    },
    {
      id: "seq-dcc",
      name: "Login DCC",
      collectionId: "wf-bff",
      callPaths: ["0.2"],
      callLabels: ["DCC · OAuth Token"],
      sessionVariable: "dcc_access_token",
      durationSeconds: null,
    },
    {
      id: "seq-selfcare",
      name: "Login Selfcare",
      collectionId: "wf-bff",
      callPaths: ["0.3"],
      callLabels: ["Selfcare · Session Init"],
      sessionVariable: "selfcare_jwt",
      durationSeconds: null,
    },
  ];
}

export function createLoginSessions(now: number): LoginSession[] {
  return [
    {
      sequenceId: "seq-mailbot",
      postmanEnvironment: "EVO",
      loggedInAt: now - 328,
      expiresAt: now + 872, // 14:32 remaining!
      expirySource: "duration",
      supersededBy: null,
    },
    {
      sequenceId: "seq-mailbot-admin",
      postmanEnvironment: "EVO",
      loggedInAt: now - 2400,
      expiresAt: now - 1500,
      expirySource: "duration",
      supersededBy: "seq-mailbot",
    },
    {
      sequenceId: "seq-dcc",
      postmanEnvironment: "EVO",
      loggedInAt: now - 1980,
      expiresAt: now - 180, // Expired 3 min ago -> red row!
      expirySource: "expires_in",
      supersededBy: null,
    },
    {
      sequenceId: "seq-selfcare",
      postmanEnvironment: "EVO",
      loggedInAt: now - 42 * 60,
      expiresAt: null, // Unknown expiry -> shows "login alle HH:MM"
      expirySource: "unknown",
      supersededBy: null,
    },
    {
      sequenceId: "seq-mailbot",
      postmanEnvironment: "EVO Direct",
      loggedInAt: now - 120,
      expiresAt: now + 1080,
      expirySource: "duration",
      supersededBy: null,
    },
    {
      sequenceId: "seq-mailbot",
      postmanEnvironment: "GREEN",
      loggedInAt: now - 900,
      expiresAt: now + 300, // 5:00 remaining
      expirySource: "jwt_exp",
      supersededBy: null,
    },
    {
      sequenceId: "seq-dcc",
      postmanEnvironment: "GREEN",
      loggedInAt: now - 2100,
      expiresAt: now - 300, // Expired in GREEN too
      expirySource: "expires_in",
      supersededBy: null,
    },
  ];
}

export function createInitialHistory(now: number): CallResultEntry[] {
  const cols = createCollections();
  const mailbotFolder = cols[0].items[1];
  const praticheFolder = mailbotFolder.kind === "folder" ? mailbotFolder.items[0] : null;
  const postCase =
    praticheFolder && praticheFolder.kind === "folder" && praticheFolder.items[0].kind === "call"
      ? praticheFolder.items[0].call
      : ({} as CallResultEntry["call"]);
  const dccFolder = cols[0].items[2];
  const getProfile =
    dccFolder.kind === "folder" && dccFolder.items[0].kind === "call"
      ? dccFolder.items[0].call
      : ({} as CallResultEntry["call"]);
  const authFolder = cols[0].items[0];
  const getToken =
    authFolder.kind === "folder" && authFolder.items[0].kind === "call"
      ? authFolder.items[0].call
      : ({} as CallResultEntry["call"]);

  return [
    {
      id: 104,
      at: now - 95,
      collection: { id: "wf-bff", name: "Wonderful BFF" },
      item: { path: "1.0.0", name: "Invia segnalazione cliente" },
      postmanEnvironment: "EVO",
      destination: "collaudo",
      call: postCase,
      sent: {
        method: "POST",
        url: "https://api-evo.tim.it/v2/mailbot/cases?channel=web&dryRun=false",
        headers: [
          { key: "Content-Type", value: "application/json" },
          { key: "TransactionId", value: "tx-20261222-9f4a21c8" },
          { key: "X-Channel", value: "MAILBOT" },
          {
            key: "Authorization",
            value: "Bearer ***",
            sensitive: true,
            revealedValue: "Bearer eyJhbGciOiJSUzI1NiIsImtpZCI6ImV2by0wMSJ9.eyJzdWIiOiJtYWlsYm90LWV2byJ9.k9xQ2mLp",
          },
        ],
        body: postCase.body.raw,
      },
      response: {
        status: 201,
        reason: "Created",
        headers: [
          { key: "content-type", value: "application/json; charset=utf-8" },
          { key: "x-bff-version", value: "3.14.2-evo" },
          { key: "x-transaction-id", value: "tx-20261222-9f4a21c8" },
          { key: "x-apigee-latency-ms", value: "218" },
        ],
        body: JSON.stringify(
          {
            caseId: "PR-2026-009184",
            status: "OPEN",
            assignedQueue: "BILLING_BOT_L2",
            sessionRef: "{{Session Token}}",
            createdAt: "2026-12-22T15:42:44Z",
            nextCheckSeconds: 30,
          },
          null,
          2,
        ),
        revealedBody: JSON.stringify(
          {
            caseId: "PR-2026-009184",
            status: "OPEN",
            assignedQueue: "BILLING_BOT_L2",
            sessionRef: "eyJhbGciOiJSUzI1NiIsImtpZCI6ImV2by0wMSJ9.eyJzdWIiOiJtYWlsYm90LWV2byJ9.k9xQ2mLp",
            createdAt: "2026-12-22T15:42:44Z",
            nextCheckSeconds: 30,
          },
          null,
          2,
        ),
        size: 312,
      },
      durationMs: 246,
      console: [
        { level: "info", text: "[pre-request] TransactionId pronto: tx-20261222-9f4a21c8" },
        { level: "log", text: "[test] Salvato lastCaseId = PR-2026-009184" },
      ],
      changed: [{ key: "lastCaseId", before: "PR-2026-009170", after: "PR-2026-009184" }],
      filled: [],
      transaction: "tx-20261222-9f4a21c8",
      error: null,
    },
    {
      id: 103,
      at: now - 330,
      collection: { id: "wf-bff", name: "Wonderful BFF" },
      item: { path: "0.0", name: "Mailbot · Get Token" },
      postmanEnvironment: "EVO",
      destination: "collaudo",
      call: getToken,
      sent: {
        method: "POST",
        url: "https://api-evo.tim.it/oauth2/mailbot/token",
        headers: [
          { key: "Content-Type", value: "application/x-www-form-urlencoded" },
          { key: "X-Caller-App", value: "wonderful-mailbot" },
        ],
        body: "grant_type=client_credentials&client_id=wf-mailbot-evo&client_secret={{secret:MAILBOT_CLIENT_SECRET}}",
      },
      response: {
        status: 200,
        reason: "OK",
        headers: [
          { key: "content-type", value: "application/json" },
          { key: "cache-control", value: "no-store" },
        ],
        body: JSON.stringify(
          {
            token_type: "Bearer",
            expires_in: 1200,
            access_token: "{{Session Token}}",
          },
          null,
          2,
        ),
        revealedBody: JSON.stringify(
          {
            token_type: "Bearer",
            expires_in: 1200,
            access_token: "eyJhbGciOiJSUzI1NiIsImtpZCI6ImV2by0wMSJ9.eyJzdWIiOiJtYWlsYm90LWV2byJ9.k9xQ2mLp",
          },
          null,
          2,
        ),
        size: 194,
      },
      durationMs: 184,
      console: [{ level: "log", text: "[test] pm.environment.set('Session Token', body.access_token)" }],
      changed: [
        {
          key: "Session Token",
          before: "eyJhbGciOiJSUzI1NiJ9.old",
          after: "eyJhbGciOiJSUzI1NiIsImtpZCI6ImV2by0wMSJ9.eyJzdWIiOiJtYWlsYm90LWV2byJ9.k9xQ2mLp",
          maskedBefore: "{{Session Token}}",
          maskedAfter: "{{Session Token}}",
        },
      ],
      filled: [{ variable: "Mailbot Client Secret", secret: "MAILBOT_CLIENT_SECRET" }],
      transaction: null,
      error: null,
    },
    {
      id: 102,
      at: now - 620,
      collection: { id: "wf-bff", name: "Wonderful BFF" },
      item: { path: "2.0", name: "Profilo linea" },
      postmanEnvironment: "EVO",
      destination: "collaudo",
      call: getProfile,
      sent: {
        method: "GET",
        url: "https://api-evo.tim.it/v1/dcc/lines/3351234567/profile?expand=offers",
        headers: [
          { key: "TransactionId", value: "tx-20261222-dcc409a1" },
          {
            key: "X-Api-Key",
            value: "***",
            sensitive: true,
            revealedValue: "tim-dcc-evo-key-88412",
          },
          {
            key: "Authorization",
            value: "Bearer ***",
            sensitive: true,
            revealedValue: "Bearer dcc_tok_evo_expired_9481ab02f",
          },
        ],
        body: "",
      },
      response: {
        status: 401,
        reason: "Unauthorized",
        headers: [
          { key: "content-type", value: "application/json" },
          { key: "www-authenticate", value: 'Bearer error="invalid_token"' },
        ],
        body: JSON.stringify(
          {
            error: "token_expired",
            message: "Access token scaduto alle 15:41",
            transactionId: "tx-20261222-dcc409a1",
          },
          null,
          2,
        ),
        size: 132,
      },
      durationMs: 92,
      console: [{ level: "warn", text: "[test] HTTP 401: il token DCC è scaduto" }],
      changed: [],
      filled: [{ variable: "DCC Api Key", secret: "DCC_API_KEY" }],
      transaction: "tx-20261222-dcc409a1",
      error: null,
    },
    {
      id: 101,
      at: now - 1480,
      collection: { id: "wf-bff", name: "Wonderful BFF" },
      item: { path: "1.0.1", name: "Stato pratica" },
      postmanEnvironment: "GREEN",
      destination: "produzione",
      call: {
        method: "GET",
        url: "{{baseUrl}}/v2/mailbot/cases/:caseId?includeEvents=true",
        query: [{ key: "includeEvents", value: "true", enabled: true }],
        path_variables: [{ key: "caseId", value: "PR-2026-009112" }],
        headers: [{ key: "TransactionId", value: "tx-20261222-grn0012a", enabled: true }],
        body: { mode: "none", raw: "", form: [] },
        auth: { type: "bearer", token: "{{Session Token}}" },
      },
      sent: {
        method: "GET",
        url: "https://api.tim.it/v2/mailbot/cases/PR-2026-009112?includeEvents=true",
        headers: [
          { key: "TransactionId", value: "tx-20261222-grn0012a" },
          {
            key: "Authorization",
            value: "Bearer ***",
            sensitive: true,
            revealedValue: "Bearer eyJhbGciOiJSUzI1NiIsImtpZCI6ImdyZWVuLTAyIn0...",
          },
        ],
        body: "",
      },
      response: {
        status: 200,
        reason: "OK",
        headers: [
          { key: "content-type", value: "application/json" },
          { key: "x-bff-version", value: "3.13.9" },
        ],
        body: JSON.stringify(
          {
            caseId: "PR-2026-009112",
            status: "IN_PROGRESS",
            events: [
              { at: "2026-12-22T15:18:04Z", step: "GATEWAY_OK" },
              { at: "2026-12-22T15:18:05Z", step: "CRM_SYNC_OK" },
            ],
          },
          null,
          2,
        ),
        size: 208,
      },
      durationMs: 312,
      console: [],
      changed: [],
      filled: [],
      transaction: "tx-20261222-grn0012a",
      error: null,
    },
    {
      id: 100,
      at: now - 3900,
      collection: { id: "apigee-diag", name: "Apigee Diagnostics" },
      item: { path: "0", name: "Health proxy gateway" },
      postmanEnvironment: "EVO Direct",
      destination: "collaudo",
      call: {
        method: "GET",
        url: "{{baseUrl}}/internal/healthz",
        query: [],
        path_variables: [],
        headers: [],
        body: { mode: "none", raw: "", form: [] },
        auth: { type: "noauth", token: "" },
      },
      sent: {
        method: "GET",
        url: "https://bff-mailbot.evo.internal.tim.it/internal/healthz",
        headers: [],
        body: "",
      },
      response: null,
      durationMs: 1420,
      console: [{ level: "error", text: "connect ECONNREFUSED 10.148.20.14:443" }],
      changed: [],
      filled: [],
      transaction: null,
      error: "Connessione rifiutata dall'host interno (verifica il 2° livello).",
    },
  ];
}

export interface ScenarioDefaults {
  envName: string;
  selectedCollectionId: string | null;
  selectedPath: string | null;
  hasCollections: boolean;
  initialResultId: number | null;
}

export function scenarioDefaults(scenario: PrototypeScenario): ScenarioDefaults {
  switch (scenario) {
    case "produzione":
      return {
        envName: "GREEN",
        selectedCollectionId: "wf-bff",
        selectedPath: "1.0.1",
        hasCollections: true,
        initialResultId: 101,
      };
    case "expired":
      return {
        envName: "EVO",
        selectedCollectionId: "wf-bff",
        selectedPath: "2.0",
        hasCollections: true,
        initialResultId: 102,
      };
    case "empty":
      return {
        envName: "",
        selectedCollectionId: null,
        selectedPath: null,
        hasCollections: false,
        initialResultId: null,
      };
    case "normal":
    default:
      return {
        envName: "EVO",
        selectedCollectionId: "wf-bff",
        selectedPath: "1.0.0",
        hasCollections: true,
        initialResultId: 104,
      };
  }
}
