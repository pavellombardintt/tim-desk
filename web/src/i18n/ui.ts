import type { Locale } from "./index";

const UI_STRINGS = {
  it: {
    sections: "Sezioni",
    language: "Lingua",
    languageItalian: "Italiano",
    languageEnglish: "English",
    sideCollapse: "Comprimi la barra",
    sideExpand: "Espandi la barra",
    sideWidth: "Larghezza della barra laterale (trascina, o ← →)",
    close: "Chiudi",
    cancel: "Annulla",
    open: "Apri",
    yes: "Sì",
    no: "No",
    details: "Dettagli",
    copy: "Copia l'id",
    copied: "Id copiato",

    lightContainer: "Container",
    lightProxy: "Proxy",
    stateUp: "su",
    stateConnecting: "in collegamento…",
    stateOtp: "aspetta l'OTP",
    stateCode: "aspetta il codice",
    statePsk: "aspetta la PSK",
    stateExpired: "scaduto",
    stateDown: "spento",
    detailContainerDown: "Desk spento: avvialo da Start > TIM Desk > Avvia TIM Desk",
    detailContainerConnecting: "Connessione allo stream del Desk…",
    detailProxyUp: "corsia agente 127.0.0.1:8480 · corsia utente 127.0.0.1:8481",
    detailUpFor: "su da {duration}",
    detailOtp: "Scrivi l'OTP di PingID",
    detailCode: "Apri il link di Google, poi incolla il codice",
    detailPsk: "Scrivi la PSK del 1° livello",

    transactionUnderReview: "Transaction in esame",

    confirmationsWaiting: "{count} in attesa",
    confirmationsNoticePrefix: "L'agente chiede una conferma:",
    confirmationsExpiresIn: "scade fra {time}",
    confirmationsNoAnswerMeansNo: "senza risposta è un no",
    confirmationsNone: "Nessuna richiesta in attesa.",
    confirmationsDecided: "Decise",
    confirmationsRequest: "Richiesta",
    confirmationsRule: "Regola della guardia",
    confirmationsCaller: "Chiamante",
    confirmationsBody: "Corpo",
    confirmationsAnswered: "Risposta inviata: {answer}",
    confirmationsOutcomeConfirmed: "Sì",
    confirmationsOutcomeRefused: "No",
    confirmationsOutcomeExpired: "Scaduta",
    confirmationsOutcomeWithdrawn: "Ritirata",

    chatTiedToTransaction: "legata alla transaction in esame",
    chatNoTransaction: "nessuna transaction in esame",
    chatMoveRight: "Sposta a destra",
    chatMoveBottom: "Sposta in basso",
    chatOpenSection: "Apri come sezione",
    chatOpenPanel: "Apri nel pannello",
    chatResize: "Dimensione della chat (trascina, o frecce)",
    chatComingSoon: "La chat del Desk arriverà in una prossima versione. Qui vedrai la conversazione diagnostica legata alla transaction in esame.",
    chatPlaceholder: "Scrivi all'agente…",
    chatSend: "Invia",

    sectionNotPortedTitle: "Sezione non ancora portata su /next",
    sectionNotPortedBody: "Questa sezione usa ancora la pagina attuale di TIM Desk mentre il redesign avanza una sezione alla volta.",
    openInCurrentPage: "Apri nella pagina attuale",
    goToOldPage: "Vai alla pagina attuale",
    pageLockedTitle: "Pagina bloccata",
  },
  en: {
    sections: "Sections",
    language: "Language",
    languageItalian: "Italiano",
    languageEnglish: "English",
    sideCollapse: "Collapse the bar",
    sideExpand: "Expand the bar",
    sideWidth: "Width of the side bar (drag, or ← →)",
    close: "Close",
    cancel: "Cancel",
    open: "Open",
    yes: "Yes",
    no: "No",
    details: "Details",
    copy: "Copy the id",
    copied: "Id copied",

    lightContainer: "Container",
    lightProxy: "Proxy",
    stateUp: "up",
    stateConnecting: "connecting…",
    stateOtp: "waiting for the OTP",
    stateCode: "waiting for the code",
    statePsk: "waiting for the PSK",
    stateExpired: "expired",
    stateDown: "down",
    detailContainerDown: "Desk stopped: start it from Start > TIM Desk > Avvia TIM Desk",
    detailContainerConnecting: "Connecting to the Desk stream…",
    detailProxyUp: "agent lane 127.0.0.1:8480 · user lane 127.0.0.1:8481",
    detailUpFor: "up for {duration}",
    detailOtp: "Type the PingID OTP",
    detailCode: "Open the Google link, then paste the code",
    detailPsk: "Type the 1st level PSK",

    transactionUnderReview: "Transaction under review",

    confirmationsWaiting: "{count} waiting",
    confirmationsNoticePrefix: "The agent asks for a confirmation:",
    confirmationsExpiresIn: "expires in {time}",
    confirmationsNoAnswerMeansNo: "no answer means no",
    confirmationsNone: "No request waiting.",
    confirmationsDecided: "Decided",
    confirmationsRequest: "Request",
    confirmationsRule: "Guard rule",
    confirmationsCaller: "Caller",
    confirmationsBody: "Body",
    confirmationsAnswered: "Answer sent: {answer}",
    confirmationsOutcomeConfirmed: "Yes",
    confirmationsOutcomeRefused: "No",
    confirmationsOutcomeExpired: "Expired",
    confirmationsOutcomeWithdrawn: "Withdrawn",

    chatTiedToTransaction: "tied to the transaction under review",
    chatNoTransaction: "no transaction under review",
    chatMoveRight: "Move to the right",
    chatMoveBottom: "Move to the bottom",
    chatOpenSection: "Open as a section",
    chatOpenPanel: "Open in the panel",
    chatResize: "Size of the chat (drag, or arrows)",
    chatComingSoon: "Desk chat will land in an upcoming ticket. It will host the diagnostic conversation tied to the transaction under review.",
    chatPlaceholder: "Write to the agent…",
    chatSend: "Send",

    sectionNotPortedTitle: "Section not ported to /next yet",
    sectionNotPortedBody: "This section still lives on the current TIM Desk page while the redesign moves one section at a time.",
    openInCurrentPage: "Open in the current page",
    goToOldPage: "Open current page",
    pageLockedTitle: "Page locked",
  },
} as const;

type ItUiKey = keyof typeof UI_STRINGS.it;
type EnUiKey = keyof typeof UI_STRINGS.en;
type Assert<T extends true> = T;
type _UiKeysMatch = Assert<
  Exclude<ItUiKey, EnUiKey> extends never
    ? Exclude<EnUiKey, ItUiKey> extends never
      ? true
      : false
    : false
>;
export type _CheckUiKeys = _UiKeysMatch;

export type UiKey = ItUiKey & EnUiKey;

export function tUi(locale: Locale, key: UiKey, params?: Record<string, string | number>): string {
  const template: string = UI_STRINGS[locale][key];
  if (!params) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k: string) => String(params[k] ?? ""));
}
