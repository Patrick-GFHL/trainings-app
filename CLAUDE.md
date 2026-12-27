# Trainings-App – Projektbeschreibung für Claude Code

Persönliche Trainings-Web-App (PWA) für Patrick. Läuft auf dem iPhone als Home-Bildschirm-App,
gehostet über GitHub Pages aus diesem Repo (Branch `main`, Ordner `/`). Kein Build-Schritt,
keine Abhängigkeiten, reines HTML/CSS/JavaScript.

## Nutzer und Zweck
- Patrick, Krafttraining 2× pro Woche im Studio: **Einheit A donnerstags** (ca. 60 Min.),
  **Einheit B sonntags** (ca. 85–90 Min.), dazu Seitstütz zu Hause.
- Ziel: Muskelaufbau. Nebenziel: Knie (patellofemorale Beschwerden, Treppe runter schlimmer)
  und rechte Schulter (Überkopf und seitliches Heben problematisch, Schulterdrücken meiden)
  belastbarer machen.
- Die App ersetzt das Merken im Studio + Abtippen in die Excel. Im Studio: Übung sehen,
  Hinweise/Video öffnen, Sätze abhaken, Pausentimer, Schmerzwerte. Daheim: Kurven ansehen,
  bei Bedarf Daten in den Excel-Tracker kopieren.

## Dateien
| Datei | Inhalt |
|---|---|
| `plan.js` | **Der Trainingsplan als Daten** – einzige Stelle für Übungen, Sätze, Wdh.-Bereiche, RIR, Pausen, Hinweise, Videos, Smith-Richtung. Feldbeschreibung oben in der Datei. |
| `app.js` | Logik und Ansichten (Training, Verlauf, Kurven, Körper, Mehr). |
| `charts.js` | Eigene kleine SVG-Diagramme (keine externe Bibliothek, damit offline). |
| `styles.css` | Aussehen, Hell/Dunkel automatisch. |
| `sw.js` | Service Worker für Offline-Betrieb. |
| `manifest.json`, `icons/` | Home-Bildschirm-App. |

## Wichtige Regeln
1. **Nach jeder Änderung an App-Dateien `CACHE` in `sw.js` hochzählen** (`training-v1` → `training-v2` …),
   sonst lädt das iPhone die alte Version aus dem Cache. Außerdem `APP_VERSION` in `app.js` erhöhen.
2. **Übungs-`id` in `plan.js` nie ändern** – der Verlauf hängt daran. Neue Übung = neue id.
3. **Übungs-`name` muss exakt dem Namen im Excel-Tracker (Blatt „Übungen“) entsprechen**, sonst
   passt der Export nicht. Verlauf und Kurven gruppieren nach `name` (Kabel-Außenrotation an Do
   und So läuft dadurch zusammen).
4. **Daten bleiben auf dem Gerät** (localStorage, Schlüssel `trainingsapp.v1`). Keine Trainings-,
   Schmerz- oder Körperdaten ins Repo, keine Server, kein Tracking, keine externen Skripte.
   Das Repo ist öffentlich.
5. Änderungen am Datenformat abwärtskompatibel halten (alte Einheiten müssen weiter lesbar sein).
6. Sprache der Oberfläche: Deutsch. Zahlen mit Komma (de-DE).
7. Medizinisch: Die App gibt nur die im Plan festgelegte Schmerz-Ampel wieder
   (0–2 grün steigern, 3–5 gelb halten, >5 rot reduzieren). Keine Diagnosen, keine
   Therapieempfehlungen hinzufügen.

## Datenmodell (localStorage)
```
{ sessions: [ { id, day: "A"|"B"|"H", date: "YYYY-MM-DD", started, finished, planVersion,
                entries: { <exerciseId>: { sets: [ {w, r, s, rir, done, t} ], knee, shoulder, note, rec, recWeight } } } ],
  body: [ { date, weight, fat, waist } ],
  active: <sessionId|null>, lastExport: <ISO|null>, settings: { sound } }
```
- `w` Gewicht kg, `r` Wiederholungen, `s` Sekunden (Halteübungen), `rir` Wdh. im Tank.
- Bei Übungen je Seite (`perSide`) wird der schwächere Arm/die schwächere Seite eingetragen.
- Knie/Schulter einmal pro Übung (nicht pro Satz).

## Logik
- **Vorausfüllen:** Beim Start einer Einheit werden Gewicht/Wdh. vom letzten Mal (gleicher Name)
  übernommen.
- **Steigerungs-Hinweis (doppelte Progression):** Alle geplanten Sätze am oberen Ende des Bereichs
  und Schmerz ≤ 2 → Vorschlag „Gewicht + step“. Schmerz 3–5 → halten. > 5 → reduzieren.
- **Supersätze:** gleiche `group`. Nach einem Satz geht es reihum durch die Gruppe; die Pause
  kommt nach der letzten Übung der Runde.
- **Pausentimer:** Endzeit als Zeitstempel (läuft weiter, wenn die App im Hintergrund ist),
  Ton per WebAudio. iPhone-Web-Apps können nicht vibrieren.

## Export für den Excel-Tracker
„Mehr“ → „Neue Sätze kopieren“: tabulatorgetrennt, Spalten wie Blatt „Log“ A–J
(Datum, Übung, Satz, Gewicht, Wdh., Zeit (Sek.), Wdh. im Tank, Knie, Schulter, Notiz),
deutsches Datums- und Zahlenformat, ohne Überschrift. Knie/Schulter stehen beim letzten Satz,
die Notiz beim ersten. Körperwerte als Wochenmittel (Montag) für Blatt „Wochen“ H–J.

## Testen
Lokal: `python3 -m http.server 8000` im Repo, dann http://localhost:8000 (Service Worker braucht
http(s), nicht file://). Auf dem iPhone über den GitHub-Pages-Link testen.

## Arbeitsablauf und Entscheidungen
- **Ablauf je Änderung:** eine Sache pro Auftrag, lokal testen, committen, direkt auf `main` pushen.
  Patrick testet am iPhone, nicht lokal. Reine Doku-Änderungen (z. B. diese Datei) brauchen keinen
  CACHE-/APP_VERSION-Sprung.
- **App ist die Hauptquelle** (Dez. 2026). Der Excel-Tracker ist nur noch Archiv; Export nach Excel
  ist kein Ziel mehr. Altdaten aus der Excel wurden einmalig per Backup-Datei übernommen.
- **Keine Synchronisierung, kein Withings-Import** (Dez. 2026). Daten bleiben pro Gerät/Browser;
  Gerätewechsel nur über „Backup speichern/laden“ (Laden ersetzt alle Daten).
- **Einseitige Übungen (`perSide`):** 1 Satz = erst rechts, dann links, dann Pause. Sind beide Seiten
  gleich, diesen Wert eintragen, sonst die schwächere Seite (inkl. Wdh. im Tank derselben Seite).
  Die Pause bleibt bewusst wie im Plan, obwohl jede Seite zusätzlich die Dauer der anderen Seite
  als Pause hat. Trizepsdrücken bleibt beidarmig.
- **Keine Supersätze mehr** (2026-12-24, Patrick fand sie verwirrend): jede Übung mit allen Sätzen
  nacheinander. Seitheben, Face Pull und Kabel-Curl haben dafür eigene 60 s Pause. Die Supersatz-Logik
  (`group`) bleibt im Code, falls sie später wieder gebraucht wird.
- **Pausentimer** endet bei 0 (kein Weiterzählen ins Plus). Signal: zwei kräftige Glocken-„Dings“;
  der Audio-Kontext wird bei jeder Berührung neu aufgeweckt. Bei gesperrtem Display gibt es keinen Ton
  (Grenze von iPhone-Web-Apps).
- **App-Gerüst ohne scrollende Seite** (2026-12-24): `body` ist fest, nur `#view` scrollt; Titel- und
  Tab-Leiste sind normale Flex-Elemente, Timer/Toast/Banner `position: absolute`. Grund: Auf dem iPhone
  verrutschte nach dem Tippen der sichtbare Bereich und alle `position: fixed`-Leisten wanderten nach
  oben. Nicht auf Fenster-Scrollen zurückbauen. iOS-Fehler in der Home-App (gemessen 2026-12-24):
  Fensterhöhe 793 statt Bildschirm 852, darunter zeigt iOS nichts an. Gerüst = Fensterhöhe; bei Streifen
  setzt `fitAppHeight()` die Klasse `ios-gap` (Streifen in Tab-Leisten-Farbe, `--safe-b` = 0).
  Bildschirmhöhe verwenden geht NICHT (Tab-Beschriftung wird abgeschnitten). Messwerte unter „Mehr“.
  Das Ausblenden der Leisten beim Tippen wurde wieder entfernt (war nicht die Ursache).
- **Gewichtssprünge (`step`, 2026-12-27):** Im Studio gibt es nur 2,5-kg-Scheiben und an Maschinen/
  Kabeltürmen 5-kg-Stufen. Daher +5 kg für alle Maschinen, Kabel und Smith (Scheibe je Seite);
  +2,5 kg nur bei T-Bar-Rudern, Landmine-Press und Beinstrecker (einseitig mit Scheiben beladen).
- **Startseite:** Badge „heute“ nur Do/So, sonst „als Nächstes“.
- **Service Worker** lädt beim Update mit `cache: "reload"`, weil GitHub Pages bis zu 10 Min. alte
  Dateien ausliefert.
- **Körperwerte** lassen sich über das Datumsfeld unter „Körper“ nachtragen.

## Mögliche Erweiterungen (noch nicht gebaut)
- Übungen in der App tauschen (Ersatzübungen aus dem Plan, Abschnitt 10).
- Mehrere Pläne/Phasen (Phase 3: Überkopf-Trizeps, tiefere Beinpresse).
- Erinnerung an Backup.
