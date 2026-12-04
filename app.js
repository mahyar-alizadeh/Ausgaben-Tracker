// ---------- Einstellungen ----------

const SUPABASE_URL = "https://vzhacopmsznqmcfykhxn.supabase.co";
const SUPABASE_KEY = "sb_publishable_lWUwFUhCBZbTe6KFyAEy5A_Q2kEgE0M"; // öffentlicher Schlüssel

// Kategorien, die ein neuer Benutzer am Anfang hat
const STANDARD_KATEGORIEN = ["Wohnen", "Krankenkasse", "Steuern", "Handy/Internet", "Lebensmittel", "Verpflegung auswärts", "ÖV", "Freizeit", "Kleidung", "Rücklagen", "Abonnement", "Versicherung"];

// Farben für die Diagramme
const FARBEN = ["#2563eb", "#dc2626", "#d97706", "#7c3aed", "#059669", "#0891b2", "#db2777", "#65a30d", "#64748b", "#ea580c", "#4f46e5", "#0d9488"];

let daten = { ausgaben: [], kategorien: STANDARD_KATEGORIEN.slice() };
let angemeldeterBenutzer = null;
let gewählterMonat = heute().slice(0, 7); 
let kreisDiagramm, balkenDiagramm;

const verbindung = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ---------- Hilfsfunktionen ----------

const holen = id => document.getElementById(id);
const alsFranken = zahl => zahl.toLocaleString("de-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const farbeVon = kategorie => FARBEN[daten.kategorien.indexOf(kategorie) % FARBEN.length];
const summeVon = liste => liste.reduce((summe, ausgabe) => summe + ausgabe.betrag, 0);
const ausgabenImMonat = monat => daten.ausgaben.filter(ausgabe => ausgabe.datum.startsWith(monat));

// Datum von heute als JJJJ-MM-TT
function heute() {
  const jetzt = new Date();
  return jetzt.getFullYear() + "-" + String(jetzt.getMonth() + 1).padStart(2, "0") + "-" + String(jetzt.getDate()).padStart(2, "0");
}

function verschiebeMonat(monat, differenz) {
  const [jahr, nummer] = monat.split("-").map(Number);
  const ergebnis = new Date(jahr, nummer - 1 + differenz, 1);
  return ergebnis.getFullYear() + "-" + String(ergebnis.getMonth() + 1).padStart(2, "0");
}

function monatsname(monat) {
  const [jahr, nummer] = monat.split("-").map(Number);
  return new Date(jahr, nummer - 1, 1).toLocaleDateString("de-CH", { month: "long", year: "numeric" });
}

// ---------- Speichern und Laden ----------

// Alle Daten werden als ein JSON in der Tabelle "daten" gespeichert, eine Zeile pro Benutzer
async function speichern() {
  if (!angemeldeterBenutzer) return;
  const { error } = await verbindung.from("daten").upsert({ user_id: angemeldeterBenutzer.id, inhalt: daten });
  if (error) holen("datenfehler").textContent = "Speichern fehlgeschlagen: " + error.message;
}

async function laden() {
  const { data, error } = await verbindung.from("daten").select("inhalt").maybeSingle();
  if (error) throw error;
  if (data && data.inhalt.ausgaben) daten = data.inhalt;
}

// ---------- Anzeige ----------

// Füllt das Dropdown im Formular und die Liste im Löschfenster
function kategorienAnzeigen() {
  const bisherGewählt = holen("kategorie").value;
  holen("kategorie").innerHTML = "";
  daten.kategorien.forEach(name => {
    const option = document.createElement("option");
    option.textContent = name;
    holen("kategorie").appendChild(option);
  });
  if (daten.kategorien.includes(bisherGewählt)) holen("kategorie").value = bisherGewählt;

  holen("kategorienAuswahl").innerHTML = "";
  daten.kategorien.forEach(name => {
    const beschriftung = document.createElement("label");
    const kästchen = document.createElement("input");
    kästchen.type = "checkbox";
    kästchen.value = name;
    beschriftung.appendChild(kästchen);
    beschriftung.appendChild(document.createTextNode(name));
    holen("kategorienAuswahl").appendChild(beschriftung);
  });
}

function zelleErstellen(text, klasse) {
  const zelle = document.createElement("td");
  zelle.textContent = text;
  if (klasse) zelle.className = klasse;
  return zelle;
}

// Zeichnet alles für den gewählten Monat neu
function anzeigen() {
  const ausgaben = ausgabenImMonat(gewählterMonat).sort((a, b) => b.datum.localeCompare(a.datum));
  const gesamt = summeVon(ausgaben);
  holen("monatswahl").value = gewählterMonat;
  holen("monatstitel").textContent = "Ausgaben im " + monatsname(gewählterMonat);
  holen("gesamtsumme").textContent = alsFranken(gesamt);

  // Summe und Anzahl pro Kategorie
  const proKategorie = {};
  ausgaben.forEach(ausgabe => {
    if (!proKategorie[ausgabe.kategorie]) proKategorie[ausgabe.kategorie] = { anzahl: 0, summe: 0 };
    proKategorie[ausgabe.kategorie].anzahl++;
    proKategorie[ausgabe.kategorie].summe += ausgabe.betrag;
  });
  const genutzteKategorien = Object.keys(proKategorie).sort((a, b) => proKategorie[b].summe - proKategorie[a].summe);

  // Tabelle "Summen pro Kategorie"
  holen("summentabelle").innerHTML = "";
  if (genutzteKategorien.length === 0) {
    holen("summentabelle").innerHTML = '<tr><td class="leer" colspan="4">Noch keine Ausgaben in diesem Monat.</td></tr>';
  }
  genutzteKategorien.forEach(name => {
    const zeile = document.createElement("tr");
    const namensZelle = document.createElement("td");
    namensZelle.innerHTML = '<span class="punkt" style="background:' + farbeVon(name) + '"></span>';
    namensZelle.appendChild(document.createTextNode(name));
    zeile.appendChild(namensZelle);
    const anteil = Math.round(proKategorie[name].summe / gesamt * 100);
    zeile.appendChild(zelleErstellen(proKategorie[name].anzahl, "zahl"));
    zeile.appendChild(zelleErstellen(alsFranken(proKategorie[name].summe), "zahl"));
    zeile.appendChild(zelleErstellen(anteil + " %", "zahl"));
    holen("summentabelle").appendChild(zeile);
  });

  // Tabelle mit den Einträgen
  holen("eintragstabelle").innerHTML = "";
  if (ausgaben.length === 0) {
    holen("eintragstabelle").innerHTML = '<tr><td class="leer" colspan="5">Keine Einträge. Erfasse links deine erste Ausgabe.</td></tr>';
  }
  ausgaben.forEach(ausgabe => {
    const zeile = document.createElement("tr");
    zeile.appendChild(zelleErstellen(ausgabe.datum.split("-").reverse().join(".")));
    zeile.appendChild(zelleErstellen(ausgabe.kategorie));
    zeile.appendChild(zelleErstellen(ausgabe.notiz));
    zeile.appendChild(zelleErstellen(alsFranken(ausgabe.betrag), "zahl"));

    const löschenKnopf = document.createElement("button");
    löschenKnopf.className = "unauffällig";
    löschenKnopf.textContent = "Löschen";
    löschenKnopf.onclick = () => {
      daten.ausgaben = daten.ausgaben.filter(a => a.id !== ausgabe.id);
      speichern();
      anzeigen();
    };
    const knopfZelle = document.createElement("td");
    knopfZelle.className = "zahl";
    knopfZelle.appendChild(löschenKnopf);
    zeile.appendChild(knopfZelle);
    holen("eintragstabelle").appendChild(zeile);
  });

  diagrammeZeichnen(genutzteKategorien, proKategorie);
}

function diagrammeZeichnen(genutzteKategorien, proKategorie) {
  Chart.defaults.color = "#101828";
  if (kreisDiagramm) kreisDiagramm.destroy();
  if (balkenDiagramm) balkenDiagramm.destroy();

  // Kreisdiagramm für den gewählten Monat
  kreisDiagramm = new Chart(holen("kreisdiagramm"), {
    type: "doughnut",
    data: {
      labels: genutzteKategorien,
      datasets: [{
        data: genutzteKategorien.map(name => +proKategorie[name].summe.toFixed(2)),
        backgroundColor: genutzteKategorien.map(farbeVon)
      }]
    },
    options: {
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "bottom", labels: { boxWidth: 10 } }
      }
    }
  });

  // Balkendiagramm für die letzten 6 Monate
  const monate = [5, 4, 3, 2, 1, 0].map(zurück => verschiebeMonat(gewählterMonat, -zurück));
  const datensätze = daten.kategorien.map(name => ({
    label: name,
    data: monate.map(monat => +summeVon(ausgabenImMonat(monat).filter(a => a.kategorie === name)).toFixed(2)),
    backgroundColor: farbeVon(name)
  })).filter(satz => satz.data.some(wert => wert > 0));

  balkenDiagramm = new Chart(holen("balkendiagramm"), {
    type: "bar",
    data: {
      labels: monate.map(monat => monatsname(monat).split(" ")[0].slice(0, 3)),
      datasets: datensätze
    },
    options: {
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false }
      },
      scales: {
        x: { stacked: true, grid: { display: false } },
        y: { stacked: true, beginAtZero: true, grid: { color: "#d9dee7" } }
      }
    }
  });
}

// ---------- Aktionen ----------

// Neue Ausgabe speichern und in den Monat der Ausgabe springen
holen("erfassungsformular").addEventListener("submit", ereignis => {
  ereignis.preventDefault();
  const betrag = parseFloat(holen("betrag").value);
  const datum = holen("datum").value;
  if (isNaN(betrag) || betrag <= 0) {
    holen("formularfehler").textContent = "Bitte einen Betrag grösser als 0 eingeben.";
    return;
  }
  if (!datum) {
    holen("formularfehler").textContent = "Bitte ein Datum wählen.";
    return;
  }
  holen("formularfehler").textContent = "";

  daten.ausgaben.push({
    id: Date.now() + Math.random(),
    betrag: Math.round(betrag * 100) / 100,
    datum: datum,
    kategorie: holen("kategorie").value,
    notiz: holen("notiz").value.trim()
  });
  speichern();
  gewählterMonat = datum.slice(0, 7);
  holen("betrag").value = "";
  holen("notiz").value = "";
  anzeigen();
});

// Eigene Kategorie hinzufügen, leer oder doppelt wird ignoriert
holen("kategorieHinzufügen").onclick = () => {
  const name = holen("neueKategorie").value.trim();
  const schonVorhanden = daten.kategorien.some(k => k.toLowerCase() === name.toLowerCase());
  if (!name || schonVorhanden) return;
  daten.kategorien.push(name);
  speichern();
  holen("neueKategorie").value = "";
  kategorienAnzeigen();
  holen("kategorie").value = name;
  anzeigen();
};

// Beim Monatswechsel springt auch das Datum im Formular mit
function monatWechseln(monat) {
  gewählterMonat = monat;
  holen("datum").value = monat === heute().slice(0, 7) ? heute() : monat + "-01";
  anzeigen();
}
holen("zurück").onclick = () => monatWechseln(verschiebeMonat(gewählterMonat, -1));
holen("vor").onclick = () => monatWechseln(verschiebeMonat(gewählterMonat, 1));
holen("monatswahl").onchange = ereignis => {
  if (ereignis.target.value) monatWechseln(ereignis.target.value);
};

// Fenster "Sind Sie sicher?" – gibt true zurück bei "Ja", sonst false
function bestätigen(text) {
  return new Promise(fertig => {
    const fenster = holen("bestätigungDialog");
    let antwort = false;
    holen("bestätigungText").textContent = text;
    holen("bestätigungJa").onclick = () => { antwort = true; fenster.close(); };
    holen("bestätigungNein").onclick = () => fenster.close();
    fenster.onclose = () => fertig(antwort);
    fenster.showModal();
  });
}

holen("kategorienÖffnen").onclick = () => {
  holen("kategorienFehler").textContent = "";
  kategorienAnzeigen();
  holen("kategorienDialog").showModal();
};
holen("kategorienSchliessen").onclick = () => holen("kategorienDialog").close();

// Ausgewählte Kategorien löschen, die Ausgaben darin werden auch gelöscht
holen("kategorienLöschen").onclick = async () => {
  const gewählt = [...holen("kategorienAuswahl").querySelectorAll("input:checked")].map(k => k.value);
  holen("kategorienFehler").textContent = "";
  if (gewählt.length === 0) {
    holen("kategorienFehler").textContent = "Bitte mindestens eine Kategorie auswählen.";
    return;
  }
  if (gewählt.length >= daten.kategorien.length) {
    holen("kategorienFehler").textContent = "Mindestens eine Kategorie muss bestehen bleiben.";
    return;
  }

  const anzahlAusgaben = daten.ausgaben.filter(a => gewählt.includes(a.kategorie)).length;
  let text = gewählt.length + " Kategorie(n) löschen?";
  if (anzahlAusgaben > 0) text = gewählt.length + " Kategorie(n) löschen? Dabei werden auch " + anzahlAusgaben + " zugehörige Ausgaben gelöscht.";
  if (!(await bestätigen(text))) return;

  daten.kategorien = daten.kategorien.filter(k => !gewählt.includes(k));
  daten.ausgaben = daten.ausgaben.filter(a => !gewählt.includes(a.kategorie));
  speichern();
  kategorienAnzeigen();
  anzeigen();
};

// ---------- Anmeldung ----------

// Nach der Anmeldung: Daten laden und App anzeigen
async function appStarten(sitzung) {
  angemeldeterBenutzer = sitzung.user;
  holen("angemeldetAls").textContent = angemeldeterBenutzer.email.split("@")[0];
  try {
    await laden();
  } catch (fehler) {
    holen("anmeldefehler").textContent = "Daten laden fehlgeschlagen: " + fehler.message;
    return;
  }
  holen("anmeldeansicht").hidden = true;
  holen("anwendung").hidden = false;
  holen("datum").value = heute();
  kategorienAnzeigen();
  anzeigen();
}

holen("anmeldeformular").addEventListener("submit", async ereignis => {
  ereignis.preventDefault();
  holen("anmeldefehler").textContent = "";
  // "admin" und "test" kann man ohne @example.com eingeben
  let email = holen("benutzer").value.trim().toLowerCase();
  if (!email.includes("@")) email += "@example.com";
  const { data, error } = await verbindung.auth.signInWithPassword({ email: email, password: holen("passwort").value });
  if (error) {
    holen("anmeldefehler").textContent = "Anmeldung fehlgeschlagen: " + error.message;
    return;
  }
  holen("passwort").value = "";
  appStarten(data.session);
});

holen("abmelden").onclick = async () => {
  await verbindung.auth.signOut();
  location.reload();
};

// Wenn man noch vom letzten Mal angemeldet ist, direkt in die App
verbindung.auth.getSession().then(({ data }) => {
  if (data.session) appStarten(data.session);
});
