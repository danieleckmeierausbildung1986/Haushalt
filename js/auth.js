// Anmeldung mit MSAL.js (Authorization Code Flow mit PKCE, kein Client Secret).
// MSAL wird als klassisches Skript geladen und steht als globales `msal` bereit.

import { CONFIG } from "../config.js";

const msal = window.msal;

export const GRAPH_SCOPES = ["https://graph.microsoft.com/Sites.Selected"];
export const CALENDAR_SCOPES = ["https://graph.microsoft.com/Calendars.ReadWrite"];

// MSAL v5 schickt die Antwort von Microsoft an eine eigene Bridge-Seite,
// die zurück zur App navigiert. Diese URL muss in der App-Registrierung stehen.
export const REDIRECT_URI = new URL("redirect.html", window.location.href).href;

export class NotLoggedInError extends Error {
  constructor() {
    super("Nicht angemeldet.");
    this.name = "NotLoggedInError";
  }
}

let pca;
let weiterleitung;

export function isConfigured() {
  return !/^0{8}-/.test(CONFIG.clientId) && !/^0{8}-/.test(CONFIG.tenantId) && !CONFIG.siteId.startsWith("TENANT");
}

export async function initAuth() {
  pca = new msal.PublicClientApplication({
    auth: {
      clientId: CONFIG.clientId,
      authority: `https://login.microsoftonline.com/${CONFIG.tenantId}`,
      redirectUri: REDIRECT_URI,
      postLogoutRedirectUri: new URL("./", window.location.href).href,
    },
    cache: { cacheLocation: "localStorage" },
  });
  await pca.initialize();

  const result = await pca.handleRedirectPromise();
  if (result?.account) {
    pca.setActiveAccount(result.account);
  } else if (!pca.getActiveAccount()) {
    const accounts = pca.getAllAccounts();
    if (accounts.length > 0) pca.setActiveAccount(accounts[0]);
  }
  return getAccount();
}

export function getAccount() {
  return pca?.getActiveAccount() ?? null;
}

export function login() {
  return pca.loginRedirect({ scopes: GRAPH_SCOPES, prompt: "select_account" });
}

export function logout() {
  return pca.logoutRedirect({ account: getAccount() });
}

// Callbacks, die vor einer Weiterleitung zur Anmeldung laufen (z. B. Formular sichern).
const beforeRedirectHooks = new Set();
export function onBeforeAuthRedirect(fn) {
  beforeRedirectHooks.add(fn);
  return () => beforeRedirectHooks.delete(fn);
}

/**
 * Liefert ein Zugriffstoken. Erst still (Cache / Refresh-Token), bei Bedarf
 * per erneuter Anmeldung. Die Weiterleitung verlässt die Seite; vorher werden
 * die registrierten Hooks aufgerufen, damit Formulardaten nicht verloren gehen.
 */
export async function getToken(scopes, { forceRefresh = false } = {}) {
  const account = getAccount();
  if (!account) throw new NotLoggedInError();
  try {
    const res = await pca.acquireTokenSilent({ scopes, account, forceRefresh });
    return res.accessToken;
  } catch (err) {
    if (err instanceof msal.InteractionRequiredAuthError || err?.errorCode === "no_tokens_found") {
      // Mehrere gleichzeitige Aufrufe (Dashboard) dürfen nur EINE Weiterleitung starten.
      if (!weiterleitung) {
        for (const fn of beforeRedirectHooks) {
          try { fn(); } catch { /* Sichern darf die Anmeldung nicht verhindern */ }
        }
        weiterleitung = pca.acquireTokenRedirect({ scopes, account });
      }
      await weiterleitung;
      // Die Seite wird verlassen; dieses Promise löst sich nicht mehr auf.
      return new Promise(() => {});
    }
    throw err;
  }
}
