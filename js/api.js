// Zugriff auf Microsoft Graph und (nur für Anhänge) die SharePoint-REST-API.
// Alle Aufrufe laufen direkt aus dem Browser mit dem Token des angemeldeten Nutzers.

import { CONFIG } from "../config.js";
import { getToken, GRAPH_SCOPES } from "./auth.js";

const GRAPH = "https://graph.microsoft.com/v1.0";

export class ApiError extends Error {
  constructor(message, { status = 0, code = "", detail = "" } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

function friendlyMessage(status, detail) {
  if (status === 401) return "Die Anmeldung ist abgelaufen oder ungültig. Bitte neu anmelden.";
  if (status === 403) return "Keine Berechtigung. Prüfe, ob die App für die private Website freigegeben ist (Sites.Selected, Rolle „write“).";
  if (status === 404) return "Nicht gefunden. Stimmt die Site-ID, und gibt es die Liste „Belege“?";
  if (status === 429 || status === 503) return "Microsoft ist gerade überlastet. Bitte in einem Moment noch einmal versuchen.";
  if (status >= 500) return "Fehler auf Microsoft-Seite. Bitte später noch einmal versuchen.";
  return detail || `Unerwarteter Fehler (HTTP ${status}).`;
}

async function readError(res) {
  try {
    const body = await res.json();
    const e = body.error ?? body["odata.error"] ?? {};
    const msg = typeof e.message === "string" ? e.message : e.message?.value ?? "";
    return { code: e.code ?? "", detail: msg };
  } catch {
    return { code: "", detail: "" };
  }
}

/** fetch mit Token; bei 401 einmal mit frisch geholtem Token wiederholen. */
async function authedFetch(url, scopes, init = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getToken(scopes, { forceRefresh: attempt > 0 });
    let res;
    try {
      res = await fetch(url, {
        ...init,
        headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` },
      });
    } catch {
      throw new ApiError("Keine Verbindung zu Microsoft 365. Bist du online?", { code: "network" });
    }
    if (res.status === 401 && attempt === 0) continue;
    if (!res.ok) {
      const { code, detail } = await readError(res);
      throw new ApiError(friendlyMessage(res.status, detail), { status: res.status, code, detail });
    }
    return res;
  }
}

export async function graph(path, { method = "GET", body, scopes = GRAPH_SCOPES, headers = {} } = {}) {
  const init = { method, headers: { ...headers } };
  if (body !== undefined) {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  // @odata.nextLink ist schon eine vollständige Adresse
  const url = path.startsWith(`${GRAPH}/`) ? path : `${GRAPH}${path}`;
  const res = await authedFetch(url, scopes, init);
  return res.status === 204 ? null : res.json();
}

/** Alle Seiten einer Graph-Liste einsammeln. */
export async function graphAll(path, options) {
  const alle = [];
  for (let next = path; next; ) {
    const res = await graph(next, options);
    alle.push(...res.value);
    next = res["@odata.nextLink"];
  }
  return alle;
}

// ---- Website und Listen ----------------------------------------------------

const sitePath = () => `/sites/${encodeURIComponent(CONFIG.siteId)}`;

let siteCache;
export async function getSite() {
  siteCache ??= graph(`${sitePath()}?$select=id,displayName,webUrl`).catch((e) => {
    siteCache = undefined;
    throw e;
  });
  return siteCache;
}

const listIdCache = new Map();
/** Liefert die ID einer Liste anhand ihres Namens, oder null, wenn es sie nicht gibt. */
export async function findListId(name) {
  if (listIdCache.has(name)) return listIdCache.get(name);
  const filter = encodeURIComponent(`displayName eq '${name.replace(/'/g, "''")}'`);
  const res = await graph(`${sitePath()}/lists?$select=id,displayName&$filter=${filter}`);
  const id = res.value?.[0]?.id ?? null;
  if (id) listIdCache.set(name, id);
  return id;
}

export async function requireListId(name) {
  const id = await findListId(name);
  if (!id) {
    throw new ApiError(`Die Liste „${name}“ gibt es auf der Website noch nicht. Lege sie unter „Einrichtung“ an.`, { status: 404 });
  }
  return id;
}

export async function createList(definition) {
  const list = await graph(`${sitePath()}/lists`, { method: "POST", body: definition });
  listIdCache.set(definition.displayName, list.id);
  return list;
}

export async function createListItem(listName, fields) {
  const listId = await requireListId(listName);
  return graph(`${sitePath()}/lists/${listId}/items`, { method: "POST", body: { fields } });
}

/**
 * Lädt ein Foto über Microsoft Graph in die Dokumentenbibliothek der Website
 * (Ordner `folder`) und liefert die Web-Adresse der Datei.
 * Graph kann keine Anhänge an Listeneinträge schreiben, deshalb liegt das Foto
 * als Datei in der Bibliothek und der Eintrag verweist darauf.
 */
export async function uploadPhoto(folder, fileName, blob) {
  const path = `${encodeURIComponent(folder)}/${encodeURIComponent(fileName)}`;
  const res = await authedFetch(
    `${GRAPH}${sitePath()}/drive/root:/${path}:/content?@microsoft.graph.conflictBehavior=rename`,
    GRAPH_SCOPES,
    { method: "PUT", headers: { "Content-Type": blob.type || "application/octet-stream" }, body: blob },
  );
  const item = await res.json();
  return { url: item.webUrl, name: item.name };
}

/** Trägt die Web-Adresse des Fotos im Listeneintrag ein (Spalte „Foto“, Typ Textzeile). */
export async function setItemLink(listName, itemId, column, url) {
  const listId = await requireListId(listName);
  return graph(`${sitePath()}/lists/${listId}/items/${Number(itemId)}/fields`, {
    method: "PATCH",
    body: { [column]: url },
  });
}

/** Alle Einträge einer Liste, jeweils nur die Felder (plus id). */
export async function getListItems(listName) {
  const listId = await requireListId(listName);
  const items = await graphAll(`${sitePath()}/lists/${listId}/items?$expand=fields&$top=500`);
  return items.map((i) => ({ ...i.fields, id: i.id }));
}

export async function updateListItem(listName, itemId, fields) {
  const listId = await requireListId(listName);
  return graph(`${sitePath()}/lists/${listId}/items/${Number(itemId)}/fields`, { method: "PATCH", body: fields });
}
