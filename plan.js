/*
 * Trainingsplan – einzige Quelle für Übungen, Ziele, Hinweise und Videos.
 * Änderungen am Plan NUR hier machen. Die Übungsnamen (name) müssen exakt den
 * Namen im Excel-Tracker (Blatt „Übungen“) entsprechen, sonst passt der CSV-Export nicht.
 *
 * Felder je Übung:
 *  id        eindeutiger Schlüssel (nie ändern, sonst gehen Verlaufsdaten verloren)
 *  name      Anzeigename = Name im Excel-Tracker
 *  group     Supersatz-Kennung: gleiche group = direkt hintereinander, Pause nach der letzten
 *  sets      geplante Sätze
 *  min,max   Wiederholungsbereich (bei time:true Sekunden)
 *  rir       Ziel „Wdh. im Tank“ (Text, für die letzten Sätze)
 *  rest      Pause in Sekunden nach dem Satz (0 = direkt weiter zur nächsten Übung des Supersatzes)
 *  step      Gewichtssprung in kg, wenn gesteigert wird
 *  perSide   true = Sätze je Seite/Arm
 *  time      true = Halteübung (Sekunden statt Gewicht/Wdh.)
 *  smith     Hinweis zur Blickrichtung an der schrägen Smith-Maschine (optional)
 *  caution   "Knie" | "Schulter" – Schmerz-Ampel besonders beachten
 *  hints     Ausführungshinweise (Liste)
 *  videos    [{label, url}]
 *  home      true = wird zu Hause gemacht
 */
const PLAN = {
  version: "2026-12-19",
  warmup: [
    "4 Min. Fahrradergometer, Sattel eher hoch, wenig Widerstand",
    "Band-Außenrotation, Ellbogen am Körper: 1 × 15 je Seite, leicht",
    "Band Pull-Aparts: 1 × 15",
    "Wandsitz oder Spanish Squat: 2 × 30–45 Sek.",
    "Erste Übung: 2–3 Aufwärmsätze mit ca. 50 %, 70 %, 85 % des Arbeitsgewichts (zählen nicht für die Ampel)"
  ],
  warmupVideos: [
    { label: "Spanish Squat", url: "https://www.youtube.com/watch?v=s_OM7BUJnvI" },
    { label: "Band Pull-Apart", url: "https://www.youtube.com/watch?v=pASXdGKh-nc" },
    { label: "Band-Außenrotation", url: "https://www.youtube.com/watch?v=KudBSi8LUmw" }
  ],
  rirBySet: "Satz 1: 2–3 im Tank · Satz 2: 1–2 · letzter Satz: 0–1. Fühlt sich Satz 1 an wie 15+, ist das Gewicht zu leicht.",
  days: {
    A: {
      label: "Einheit A",
      weekday: 4, // Donnerstag
      dayName: "Donnerstag",
      duration: "ca. 60 Min.",
      exercises: [
        {
          id: "smith-kniebeuge", name: "Smith-Kniebeuge (Füße vorn)", group: "1",
          sets: 3, min: 8, max: 12, rir: "2–3", rest: 150, step: 2.5, caution: "Knie",
          smith: "Stange wandert beim Runtergehen Richtung Rücken. Fühlt sich die andere Richtung fürs Knie besser an: die nehmen und beibehalten.",
          hints: [
            "Füße eine Fußlänge vor der Stange.",
            "Bis etwa Oberschenkel waagerecht, jede Woche gleich tief. Sicherheitsanschläge knapp unter die Zieltiefe stellen.",
            "Der 1. Satz darf unangenehm sein. Wird es danach nicht besser oder steigt der Schmerz von Satz zu Satz: zuerst Gewicht senken, dann weniger tief."
          ],
          videos: [{ label: "Video", url: "https://www.youtube.com/watch?v=-eO_VydErV0" }]
        },
        {
          id: "beinbeuger-liegend", name: "Beinbeuger liegend", group: "2",
          sets: 3, min: 10, max: 15, rir: "0–1", rest: 90, step: 2.5,
          hints: ["Hüfte fest aufs Polster, kein Hohlkreuz.", "2–3 Sek. ablassen und unten ganz strecken."],
          videos: [{ label: "Video", url: "https://www.youtube.com/watch?v=SbSNUXPRkc8" }]
        },
        {
          id: "beinstrecker", name: "Beinstrecker 90→45°", group: "3",
          sets: 3, min: 12, max: 20, rir: "1–2", rest: 90, step: 2.5, caution: "Knie",
          hints: ["Nur von 90° bis 45° – oben stoppen, nicht ganz durchstrecken (Anschlag am Gerät nutzen).", "Kniefreundlich und gedehnte Position zugleich."],
          videos: [{ label: "Video", url: "https://www.youtube.com/watch?v=ECt7bZ9zc4c" }]
        },
        {
          id: "smith-schraegbank", name: "Smith-Schrägbankdrücken 30°", group: "4",
          sets: 3, min: 6, max: 10, rir: "1–2", rest: 120, step: 2.5, caution: "Schulter",
          smith: "So hinlegen, dass die Stange beim Hochdrücken Richtung Kopf wandert.",
          hints: [
            "Bank auf 30° (iPhone: App „Maßband“ → „Wasserwaage“ auf die Lehne legen). Sitz eine Raste hoch.",
            "Stange setzt auf der oberen Brust auf, knapp unter dem Schlüsselbein.",
            "Griff etwas weiter als schulterbreit, Ellbogen ca. 45° zum Körper."
          ],
          videos: [
            { label: "Video", url: "https://www.youtube.com/watch?v=MqcS3CMGtwQ" },
            { label: "Ersatz-Video", url: "https://www.youtube.com/watch?v=4hjC4VawkAY" }
          ]
        },
        {
          id: "tbar-rudern", name: "T-Bar-Rudern", group: "5",
          sets: 4, min: 8, max: 12, rir: "1–2", rest: 120, step: 2.5,
          hints: ["Brustgestützt, falls Polster vorhanden.", "Unten ganz strecken (Dehnung), oben Schulterblätter zusammen."],
          videos: [{ label: "Video", url: "https://www.youtube.com/watch?v=qfejv0f8YH8" }]
        },
        {
          id: "butterfly", name: "Butterfly", group: "6",
          sets: 2, min: 10, max: 15, rir: "0–1", rest: 90, step: 2.5,
          hints: ["Arme nicht weiter als die Schulterlinie nach hinten."],
          videos: [{ label: "Video", url: "https://www.youtube.com/watch?v=hZ0CGRaKwbQ" }]
        },
        {
          id: "kabel-seitheben", name: "Kabel-Seitheben", group: "7",
          sets: 3, min: 12, max: 20, rir: "0–1", rest: 60, step: 1.25, perSide: true, caution: "Schulter",
          hints: ["Einarmig, Kabel hinter dem Körper.", "Arm leicht vor dem Körper (Schulterblattebene), nur bis Schulterhöhe."],
          videos: [{ label: "Video", url: "https://www.youtube.com/watch?v=DXPQTOV-s9g" }]
        },
        {
          id: "aussenrotation-a", name: "Kabel-Außenrotation", group: "8",
          sets: 2, min: 12, max: 20, rir: "2", rest: 60, step: 1.25, perSide: true, caution: "Schulter",
          hints: ["Gleicher Kabelturm wie Seitheben.", "Handtuch zwischen Ellbogen und Rumpf, langsam zurück."],
          videos: [{ label: "Video", url: "https://www.youtube.com/watch?v=vjUE_9BsPUU" }]
        }
      ]
    },
    B: {
      label: "Einheit B",
      weekday: 0, // Sonntag
      dayName: "Sonntag",
      duration: "ca. 85–90 Min.",
      exercises: [
        {
          id: "rdl-smith", name: "Rumänisches Kreuzheben (Smith)", group: "1",
          sets: 4, min: 8, max: 12, rir: "2", rest: 150, step: 2.5,
          smith: "Füße so stellen, dass die Stange senkrecht über der Fußmitte läuft und beim Ablassen die Oberschenkel streift.",
          hints: ["Knie leicht gebeugt und fix, Hüfte nach hinten schieben.", "Stange bis Mitte Schienbein."],
          videos: [
            { label: "Smith", url: "https://www.youtube.com/watch?v=DByVMstHIhM" },
            { label: "Smith 2", url: "https://www.youtube.com/watch?v=ToyM79yT6AY" },
            { label: "Kurzhanteln", url: "https://www.youtube.com/watch?v=hQgFixeXdZo" }
          ]
        },
        {
          id: "hip-thrust", name: "Hip Thrust (Smith)", group: "2",
          sets: 3, min: 8, max: 12, rir: "1–2", rest: 120, step: 2.5,
          hints: ["Oben 1 Sek. halten.", "Richtung an der schrägen Smith ist egal."],
          videos: [{ label: "Video", url: "https://www.youtube.com/watch?v=ADgWjz9i42Y" }]
        },
        {
          id: "beinpresse", name: "Beinpresse (Füße hoch)", group: "3",
          sets: 3, min: 12, max: 20, rir: "1–2", rest: 120, step: 5, caution: "Knie",
          hints: ["Füße hoch auf der Platte.", "Anfangs nur bis ca. 60° Kniebeugung, alle 2 Wochen tiefer, solange grün."],
          videos: [{ label: "Video", url: "https://www.youtube.com/watch?v=k2AmhfP5ku8" }]
        },
        {
          id: "hueftabduktion", name: "Hüftabduktion", group: "4",
          sets: 2, min: 12, max: 20, rir: "1", rest: 60, step: 2.5,
          hints: ["Oberkörper leicht vorgeneigt.", "Bei Zeitmangel als Zweites streichen."],
          videos: [{ label: "Video", url: "https://www.youtube.com/watch?v=afpCTlFdyl8" }]
        },
        {
          id: "smith-bank", name: "Smith-Bankdrücken flach", group: "5",
          sets: 4, min: 8, max: 12, rir: "1–2", rest: 120, step: 2.5, caution: "Schulter",
          smith: "So hinlegen, dass die Stange beim Hochdrücken Richtung Kopf wandert.",
          hints: [
            "Stange setzt auf der unteren Brust auf. Griff etwas weiter als schulterbreit, Ellbogen ca. 45°.",
            "Wird die Schulter gelb oder rot: Kurzhantel-Bankdrücken mit leicht eingedrehtem Griff."
          ],
          videos: [
            { label: "Smith", url: "https://www.youtube.com/watch?v=7FyJdsXeta8" },
            { label: "Kurzhanteln", url: "https://www.youtube.com/watch?v=sTYWWaunX8o" }
          ]
        },
        {
          id: "latzug", name: "Latzug Neutralgriff", group: "6",
          sets: 4, min: 8, max: 12, rir: "1–2", rest: 120, step: 2.5,
          hints: ["Enger Neutralgriff.", "Oben ganz strecken, soweit schmerzfrei."],
          videos: [{ label: "Video", url: "https://www.youtube.com/watch?v=4P3-TXbH4tw" }]
        },
        {
          id: "landmine", name: "Landmine-Press", group: "7",
          sets: 3, min: 10, max: 15, rir: "2", rest: 90, step: 2.5, perSide: true, caution: "Schulter",
          hints: ["Einarmig, halb kniend.", "Schräg nach vorn-oben drücken – ersetzt Schulterdrücken."],
          videos: [{ label: "Video", url: "https://www.youtube.com/watch?v=PY9HorHANhc" }]
        },
        {
          id: "kabel-fly", name: "Kabel-Fly", group: "8",
          sets: 3, min: 10, max: 15, rir: "0–1", rest: 90, step: 2.5,
          hints: ["Ab hier alles am Kabelturm.", "Mittlere Höhe, leichte Dehnung, nicht überstrecken."],
          videos: [{ label: "Video", url: "https://www.youtube.com/watch?v=OCPMKbZZjy4" }]
        },
        {
          id: "face-pull", name: "Face Pull", group: "9",
          sets: 3, min: 12, max: 20, rir: "1", rest: 60, step: 2.5,
          hints: ["Seil zur Stirn, Ellbogen hoch, am Ende Unterarme nach hinten drehen."],
          videos: [{ label: "Video", url: "https://www.youtube.com/watch?v=aeEAYMPBuAI" }]
        },
        {
          id: "aussenrotation-b", name: "Kabel-Außenrotation", group: "10",
          sets: 2, min: 12, max: 20, rir: "2", rest: 90, step: 1.25, perSide: true, caution: "Schulter",
          hints: ["Handtuch zwischen Ellbogen und Rumpf, langsam zurück.", "Bei Zeitmangel als Erstes streichen."],
          videos: [{ label: "Video", url: "https://www.youtube.com/watch?v=vjUE_9BsPUU" }]
        },
        {
          id: "bayesian-curl", name: "Kabel-Curl (Bayesian)", group: "11",
          sets: 3, min: 10, max: 15, rir: "0–1", rest: 60, step: 1.25, perSide: true,
          hints: [
            "Einarmig, Rücken zum Turm, Kabel ganz unten, Einzelgriff.",
            "Ausfallschritt nach vorn, sodass der Arm hinter dem Körper hängt und das Kabel ihn leicht nach hinten zieht.",
            "Ellbogen bleibt hinter dem Körper, auch oben. Wandert er nach vorn, geht die Dehnung verloren – und die ist der Sinn der Übung.",
            "Ablauf: rechts, links, dann Pause. Eingetragen wird der schwächere Arm.",
            "Zieht es rechts vorn in der Schulter: näher an den Turm stellen."
          ],
          videos: [{ label: "Video", url: "https://www.youtube.com/watch?v=4O24gFksZ04" }]
        },
        {
          id: "trizeps-seil", name: "Trizepsdrücken Seil", group: "12",
          sets: 3, min: 10, max: 15, rir: "0–1", rest: 90, step: 2.5,
          hints: ["Überkopf-Trizepsübungen erst ab Phase 3."],
          videos: [{ label: "Video", url: "https://www.youtube.com/watch?v=d-ySLTHUgQA" }]
        }
      ]
    }
  },
  home: [
    {
      id: "seitstuetz", name: "Seitstütz", group: "H",
      sets: 3, min: 20, max: 45, rir: "–", rest: 60, step: 0, perSide: true, time: true, home: true, caution: "Schulter",
      hints: [
        "Immer auf den Füßen, Körper gerade, Hüfte sackt nicht ab.",
        "Stufe 1: 3 × 20–45 Sek. · Stufe 2: 3 × 45–60 Sek. · Stufe 3: oberes Bein angehoben 3 × 20–40 Sek. · Stufe 4: Hantelscheibe auf der Hüfte 3 × 30–45 Sek.",
        "Nächste Stufe, wenn alle Sätze die obere Zeit sauber schaffen. Rechte Schulter meldet sich beim Stützen: auf dieser Seite eine Stufe zurück."
      ],
      videos: []
    }
  ],
  ampel: [
    { max: 2, color: "green", label: "Grün – normal steigern" },
    { max: 5, color: "yellow", label: "Gelb – Gewicht halten" },
    { max: 10, color: "red", label: "Rot – nächstes Mal Gewicht oder Bewegungsumfang reduzieren" }
  ],
  redFlags: "Sofort ärztlich abklären: Knie schwillt an, blockiert oder knickt weg; Schulter schmerzt nachts in Ruhe, deutlicher Kraftverlust, Taubheit oder Kribbeln im Arm."
};

if (typeof module !== "undefined") module.exports = PLAN;
