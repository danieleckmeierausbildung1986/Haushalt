// Einstieg der Haushalts-App: Anmeldung, Navigation und Module.
// Neue Bereiche (Verträge, Dokumente, Kinder, Dashboard …) werden als Datei unter
// js/modules/ angelegt und unten in MODULES eingetragen. Jedes Modul exportiert
// `id`, `title` und `render(root, ctx)`; render darf eine Aufräumfunktion zurückgeben.

import { initAuth, isConfigured, getAccount, login, logout } from "./js/auth.js";
import { h } from "./js/ui.js";
import * as belege from "./js/modules/belege.js";
import * as einrichtung from "./js/modules/einrichtung.js";

const MODULES = [belege, einrichtung];
const DEFAULT_MODULE = belege.id;

const nav = document.getElementById("nav");
const view = document.getElementById("view");
const userBox = document.getElementById("user");

let cleanup = null;

function requireLogin() {
  userBox.querySelector("button")?.focus();
}

function renderUser() {
  const account = getAccount();
  userBox.replaceChildren(account
    ? h("span", { class: "user" },
        h("span", { class: "user-name", title: account.username }, account.name || account.username),
        h("button", { type: "button", class: "link", onclick: () => logout() }, "Abmelden"))
    : h("button", { type: "button", class: "primary", onclick: () => login() }, "Mit Microsoft anmelden"));
}

function renderNav(activeId) {
  nav.replaceChildren(...MODULES.map((m) =>
    h("a", { href: `#${m.id}`, "aria-current": m.id === activeId ? "page" : null }, m.title)));
}

function route() {
  const wanted = location.hash.slice(1);
  const mod = MODULES.find((m) => m.id === wanted) ?? MODULES.find((m) => m.id === DEFAULT_MODULE);
  renderNav(mod.id);
  if (typeof cleanup === "function") cleanup();
  cleanup = mod.render(view, { requireLogin });
  if (!getAccount()) {
    view.prepend(h("p", { class: "meldung info" }, "Melde dich oben mit deinem Microsoft-365-Konto an, um die App zu nutzen."));
  }
}

async function start() {
  if (!isConfigured()) {
    view.replaceChildren(h("section", { class: "card" },
      h("h1", {}, "Noch nicht eingerichtet"),
      h("p", {}, "Trage Client-ID, Tenant-ID und Site-ID in config.js ein (siehe README).")));
    return;
  }
  try {
    await initAuth();
  } catch (err) {
    console.error(err);
    view.replaceChildren(h("p", { class: "meldung fehler" },
      `Anmeldung fehlgeschlagen: ${err.errorMessage || err.message}. Lade die Seite neu und versuche es noch einmal.`));
    renderUser();
    return;
  }
  renderUser();
  window.addEventListener("hashchange", route);
  route();
}

start();
