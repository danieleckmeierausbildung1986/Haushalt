// Konfiguration der Haushalts-App.
// Diese Werte sind KEINE Geheimnisse: Eine Single-Page-App mit PKCE braucht kein
// Client Secret, und Client-, Tenant- und Site-ID dürfen öffentlich im Code stehen.
// Der Schutz kommt von der App-Registrierung (Redirect-URI, Sites.Selected) und
// davon, dass sich nur Konten aus deinem Tenant anmelden können.

export const CONFIG = {
  // Entra Admin Center → App-Registrierungen → "Haushalts-App" → Übersicht
  clientId: "18ae6572-508f-4551-9256-b645777d6ef1",
  tenantId: "8af25f90-34bc-4ef4-aba2-2ab6f641d501",

  // Site-ID der privaten SharePoint-Website, Format:
  // "<tenant>.sharepoint.com,<site-collection-guid>,<web-guid>"
  // (Graph Explorer: GET https://graph.microsoft.com/v1.0/sites/<tenant>.sharepoint.com:/sites/Privat)
  siteId: "ausbildung1986.sharepoint.com,7217a381-bc84-492b-9614-cf02b183328b,d32ba213-962e-4d9b-926f-28ab0a2ea1bc",

  // Name der SharePoint-Liste
  belegeListName: "Belege",

  // Fotos vor dem Hochladen verkleinern (längste Kante in Pixeln, 0 = aus)
  fotoMaxKante: 2000,
  // Ordner in der Dokumentenbibliothek der Website, in den die Fotos kommen
  fotoOrdner: "Belege-Fotos",
  // Liste für die Ladekosten des E-Autos
  fahrzeugListName: "Fahrzeugkosten",
};

// Auswahlwerte. Werden vom Formular UND von der Einrichtung (Liste anlegen) benutzt.
// Wenn du hier etwas änderst, musst du die Auswahlwerte in SharePoint ebenfalls anpassen.
export const HAENDLER = ["Rewe", "Edeka", "Lidl", "Aldi", "Netto", "Aral", "Shell", "Esso", "Sonstige"];
export const KATEGORIEN = ["Lebensmittel", "Tanken", "Haushalt", "Kind", "Sonstiges"];
export const KINDER = ["-", "Kind 1", "Kind 2"];

// Händler → vorgeschlagene Kategorie (bleibt im Formular änderbar)
export const HAENDLER_KATEGORIE = {
  Rewe: "Lebensmittel",
  Edeka: "Lebensmittel",
  Lidl: "Lebensmittel",
  Aldi: "Lebensmittel",
  Netto: "Lebensmittel",
  Aral: "Tanken",
  Shell: "Tanken",
  Esso: "Tanken",
  Sonstige: "Sonstiges",
};
