/* Trainings-App – Logik. Daten liegen nur lokal im Browser (localStorage). */
"use strict";

const APP_VERSION = "1.0.21";
const STORE_KEY = "trainingsapp.v1";
const DAY_TYPES = { A: PLAN.days.A, B: PLAN.days.B, H: { label: "Seitstütz", dayName: "zu Hause", duration: "ca. 5 Min.", exercises: PLAN.home } };

/* ---------- Hilfsfunktionen ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = (n) => String(n).padStart(2, "0");
const isoDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseISO = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const deDate = (s) => { const d = parseISO(s); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`; };
const deShort = (s) => parseISO(s).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" });
const num = (v) => { if (v === "" || v === null || v === undefined) return null; const n = parseFloat(String(v).replace(",", ".")); return isFinite(n) ? n : null; };
const fmt = (v, digits = 1) => v === null || v === undefined || v === "" ? "" : (Math.round(v * 10 ** digits) / 10 ** digits).toLocaleString("de-DE");
const mmss = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const mondayOf = (d) => { const x = new Date(d); const wd = (x.getDay() + 6) % 7; x.setDate(x.getDate() - wd); x.setHours(0, 0, 0, 0); return x; };
const e1rm = (w, r, rir) => (w && r ? w * (1 + (r + (rir || 0)) / 30) : null);

/* ---------- Speicher ---------- */
let db = load();
function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) { const d = JSON.parse(raw); return Object.assign({ sessions: [], body: [], active: null, lastExport: null, settings: { sound: true } }, d); }
  } catch (e) { console.error(e); }
  return { sessions: [], body: [], active: null, lastExport: null, settings: { sound: true } };
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(db)); }
  catch (e) { toast("Speichern fehlgeschlagen – bitte Backup machen!"); console.error(e); }
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

const allExercises = () => [...PLAN.days.A.exercises, ...PLAN.days.B.exercises, ...PLAN.home];
const exById = (id) => allExercises().find((e) => e.id === id);
const sessionById = (id) => db.sessions.find((s) => s.id === id);
const sortedSessions = () => [...db.sessions].sort((a, b) => (a.date + (a.started || "")).localeCompare(b.date + (b.started || "")));

/* Letzte Werte einer Übung (nach Name, damit Kabel-Außenrotation an Do und So zusammenläuft) */
function lastEntry(name, excludeId) {
  const list = sortedSessions().reverse();
  for (const s of list) {
    if (s.id === excludeId) continue;
    for (const [id, en] of Object.entries(s.entries || {})) {
      const ex = exById(id);
      if (ex && ex.name === name && en.sets && en.sets.some((x) => x.done)) return { session: s, entry: en, ex };
    }
  }
  return null;
}

function ampel(v) {
  if (v === null || v === undefined || v === "") return null;
  return PLAN.ampel.find((a) => v <= a.max) || PLAN.ampel[PLAN.ampel.length - 1];
}

/* Empfehlung für heute aus dem letzten Mal (doppelte Progression + Schmerz-Ampel) */
function recommendation(ex, last) {
  if (!last) return { kind: "blue", text: `Erstes Mal: Gewicht so wählen, dass Satz 1 bei ${ex.min}–${ex.max} ${ex.time ? "Sek." : "Wdh."} noch 2–3 im Tank lässt.` };
  const done = last.entry.sets.filter((x) => x.done);
  const pain = Math.max(last.entry.knee ?? -1, last.entry.shoulder ?? -1);
  if (pain > 5) return { kind: "red", text: `Letztes Mal Schmerz ${pain}/10 (rot): heute Gewicht oder Bewegungsumfang reduzieren.` };
  if (pain >= 3) return { kind: "yellow", text: `Letztes Mal Schmerz ${pain}/10 (gelb): Gewicht halten, nicht steigern.` };
  if (ex.time) {
    const allTop = done.length >= ex.sets && done.every((x) => (x.s || 0) >= ex.max);
    return allTop ? { kind: "green", text: `Alle Sätze ≥ ${ex.max} Sek.: länger halten oder nächste Stufe.`, up: true } : null;
  }
  const allTop = done.length >= ex.sets && done.every((x) => (x.r || 0) >= ex.max);
  if (allTop) {
    const w = Math.max(...done.map((x) => x.w || 0));
    return { kind: "green", text: `Alle Sätze bei ${ex.max} Wdh. – Gewicht erhöhen: <b>${fmt(w + ex.step, 2)} kg</b> (+${fmt(ex.step, 2)}).`, up: true, newWeight: w + ex.step };
  }
  return null;
}

/* ---------- Toast / Ton / Wake Lock ---------- */
let toastTimer;
function toast(msg, ms = 2600) {
  const t = $("#toast"); t.innerHTML = msg; t.classList.remove("hidden");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add("hidden"), ms);
}
let audioCtx;
// iOS legt den Audio-Kontext schlafen (Hintergrund, andere App spielt Musik …). Deshalb bei JEDER
// Berührung wieder aufwecken, nicht nur bei der ersten – sonst bleibt der Ton später stumm.
function unlockAudio() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state !== "running") audioCtx.resume();
  } catch (e) {}
}
// Kräftiges „Ding“: glockenartiger Klang aus Grundton + Obertönen, harter Anschlag, langes Ausklingen.
// Ein Kompressor vor dem Ausgang hebt die Lautstärke an, ohne zu übersteuern. Zwei Schläge.
function ding(at) {
  const comp = audioCtx.createDynamicsCompressor();
  comp.threshold.value = -20; comp.knee.value = 6; comp.ratio.value = 8; comp.attack.value = 0.002; comp.release.value = 0.3;
  const master = audioCtx.createGain(); master.gain.value = 1.6;
  comp.connect(master); master.connect(audioCtx.destination);
  // [Frequenz, Anteil, Ausklingdauer in s] – Glocken-Obertöne liegen nicht ganzzahlig
  [[1046.5, 1, 1.4], [2093, 0.5, 0.9], [2637, 0.35, 0.7], [3520, 0.2, 0.45]].forEach(([f, amp, dur]) => {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = "sine"; o.frequency.value = f; o.connect(g); g.connect(comp);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(amp, at + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.start(at); o.stop(at + dur + 0.05);
  });
}
function beep() {
  if (!db.settings.sound) return;
  unlockAudio();
  if (!audioCtx) return;
  try { const s = audioCtx.currentTime + 0.05; ding(s); ding(s + 0.6); } catch (e) {}
  if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
}
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && "wakeLock" in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request("screen"); wakeLock.addEventListener("release", () => { wakeLock = null; }); }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { wakeLock = null; }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { if (db.active && current.view === "session") keepAwake(true); tickRest(); } });
// iOS-Fehler in der Home-App: Die gemeldete Fensterhöhe ist um die Statusleiste (≈59 pt) zu klein,
// obwohl die App oben unter der Statusleiste beginnt. Unterhalb dieser Höhe zeigt iOS nichts an
// (gemessen: Fenster 793, Bildschirm 852). Deshalb: Gerüst = Fensterhöhe; ist unten so ein Streifen,
// Klasse "ios-gap" setzen – CSS färbt den Streifen wie die Tab-Leiste und spart den doppelten
// Abstand für den Home-Balken.
function fitAppHeight() {
  const standalone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  const portrait = window.innerWidth < window.innerHeight;
  const screenH = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
  const h = window.innerHeight + "px";
  // nur bei Änderung schreiben (wird auch regelmäßig aufgerufen, s. u.)
  if (document.documentElement.style.getPropertyValue("--app-h") !== h) document.documentElement.style.setProperty("--app-h", h);
  document.documentElement.classList.toggle("ios-gap", standalone && portrait && screenH - window.innerHeight > 20);
}
fitAppHeight();
window.addEventListener("resize", fitAppHeight);
// Rückkehr aus dem Hintergrund: iOS meldet dann teils eine andere Höhe, ohne "resize" auszulösen → neu messen
window.addEventListener("pageshow", fitAppHeight);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { fitAppHeight(); setTimeout(fitAppHeight, 400); } });
window.addEventListener("orientationchange", () => setTimeout(fitAppHeight, 300));
// iOS wechselt die gemeldete Höhe nach dem Start teils still von 852 auf 793 (gemessen 2026-12-27:
// App 852px bei Fenster 793 → Tab-Beschriftung abgeschnitten). Kein Ereignis → jede Sekunde prüfen
// (nur wenn sichtbar, billig) und zusätzlich bei jeder Berührung.
setInterval(() => { if (document.visibilityState === "visible") fitAppHeight(); }, 1000);
document.addEventListener("touchstart", fitAppHeight, { passive: true });
// Nach dem Schließen der Tastatur: Die Seite selbst scrollt nie – falls iOS sie verschoben hat, zurück.
document.addEventListener("focusout", () => setTimeout(() => window.scrollTo(0, 0), 100));
document.addEventListener("touchstart", unlockAudio, { passive: true });
document.addEventListener("click", unlockAudio);

/* ---------- Pausentimer ---------- */
let rest = null; // {endAt, total, next}
let restInterval = null;
function startRest(seconds, nextLabel) {
  rest = { endAt: Date.now() + seconds * 1000, total: seconds, next: nextLabel };
  $("#restBar").classList.remove("hidden"); document.body.classList.add("resting");
  clearInterval(restInterval); restInterval = setInterval(tickRest, 250); tickRest();
}
function tickRest() {
  if (!rest) return;
  const left = (rest.endAt - Date.now()) / 1000;
  // Abgelaufen: einmal piepen, kurzer Hinweis, Timer ausblenden (kein Weiterzählen ins Plus)
  if (left <= 0) { const next = rest.next; beep(); stopRest(); toast(next ? "Pause vorbei – " + next : "Pause vorbei"); return; }
  $("#restTime").textContent = mmss(left);
  $("#restNext").textContent = rest.next ? "Als Nächstes: " + rest.next : "";
}
function stopRest() {
  rest = null; clearInterval(restInterval);
  $("#restBar").classList.add("hidden"); document.body.classList.remove("resting"); $(".rest-label").textContent = "Pause";
}
$("#restSkip").onclick = stopRest;
$("#restPlus").onclick = () => { if (rest) { rest.endAt += 15000; tickRest(); } };
$("#restMinus").onclick = () => { if (rest) { rest.endAt -= 15000; tickRest(); } };

/* ---------- Navigation ---------- */
const current = { view: "home", tab: "home", param: null, open: null, chartEx: null };
function go(view, param) {
  current.view = view; current.param = param ?? null;
  const tabOf = { home: "home", session: "home", history: "history", sessionDetail: "history", charts: "charts", body: "body", more: "more" };
  current.tab = tabOf[view] || "home";
  $$(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === current.tab));
  $("#backBtn").classList.toggle("hidden", !["session", "sessionDetail"].includes(view));
  keepAwake(view === "session");
  render(); $("#view").scrollTop = 0;
}
$$(".tab").forEach((b) => (b.onclick = () => go(b.dataset.tab)));
$("#backBtn").onclick = () => go(current.view === "sessionDetail" ? "history" : "home");

function render() {
  const v = $("#view");
  ({ home: renderHome, session: renderSession, history: renderHistory, sessionDetail: renderSessionDetail, charts: renderCharts, body: renderBody, more: renderMore }[current.view] || renderHome)(v);
  updateClock();
}
setInterval(updateClock, 15000);
function updateClock() {
  const s = current.view === "session" ? sessionById(current.param) : null;
  $("#clock").textContent = s && s.started && !s.finished ? Math.floor((Date.now() - new Date(s.started)) / 60000) + " Min." : "";
}

/* ---------- Startseite ---------- */
function suggestedDay() {
  const wd = new Date().getDay();
  if (wd === 4) return "A";
  if (wd === 0) return "B";
  const last = sortedSessions().reverse().find((s) => s.day === "A" || s.day === "B");
  return last ? (last.day === "A" ? "B" : "A") : "A";
}
function renderHome(v) {
  $("#title").textContent = "Training";
  const active = db.active && sessionById(db.active);
  const sug = suggestedDay();
  // Do (4) / So (0) sind Trainingstage: dort "heute", sonst nur Empfehlung
  const sugLabel = [0, 4].includes(new Date().getDay()) ? "heute" : "als Nächstes";
  const monday = mondayOf(new Date());
  const thisWeek = db.sessions.filter((s) => parseISO(s.date) >= monday);
  const doneA = thisWeek.some((s) => s.day === "A"), doneB = thisWeek.some((s) => s.day === "B");
  const seit = thisWeek.filter((s) => s.day === "H").length;
  const lastOf = (d) => { const s = sortedSessions().reverse().find((x) => x.day === d); return s ? "zuletzt " + deShort(s.date) : "noch nie"; };

  let h = "";
  if (active) {
    const n = countDone(active);
    h += `<div class="card" style="border:2px solid var(--accent)"><h2>Laufende Einheit</h2>
      <p class="muted" style="margin:0 0 10px">${esc(DAY_TYPES[active.day].label)} · ${deShort(active.date)} · ${n} Sätze erledigt</p>
      <button class="btn primary block" data-act="resume">Weitermachen</button></div>`;
  }
  h += `<div class="card"><h2>Diese Woche</h2><div class="week-status">
      <div class="${doneA ? "done" : ""}">Do · A<br>${doneA ? "✓" : "–"}</div>
      <div class="${doneB ? "done" : ""}">So · B<br>${doneB ? "✓" : "–"}</div>
      <div class="${seit >= 2 ? "done" : ""}">Seitstütz<br>${seit}× / 2</div></div></div>`;
  h += `<div class="card"><h2>Einheit starten</h2>`;
  ["A", "B"].forEach((d) => {
    const t = DAY_TYPES[d];
    h += `<button class="day-btn ${d === sug && !active ? "suggested" : ""}" data-start="${d}">
      <span class="big">${t.label} · ${t.dayName}${d === sug && !active ? `<span class="badge">${sugLabel}</span>` : ""}</span>
      <span class="muted small">${t.exercises.length} Übungen · ${t.duration} · ${lastOf(d)}</span></button>`;
  });
  h += `<button class="day-btn" data-start="H"><span class="big">Seitstütz · zu Hause</span>
      <span class="muted small">Do + So nach dem Training · ${lastOf("H")}</span></button></div>`;
  h += `<div class="card"><h2>Schmerz-Ampel</h2>
      <div class="info green"><b>0–2 grün:</b> normal steigern</div>
      <div class="info yellow"><b>3–5 gelb:</b> Gewicht halten</div>
      <div class="info red"><b>über 5 oder am nächsten Morgen schlechter:</b> rot – Gewicht oder Bewegungsumfang reduzieren</div>
      <p class="small muted" style="margin:8px 0 0">${esc(PLAN.redFlags)}</p></div>`;
  v.innerHTML = h;
  $$("[data-start]", v).forEach((b) => (b.onclick = () => startSession(b.dataset.start)));
  const r = $("[data-act=resume]", v); if (r) r.onclick = () => go("session", active.id);
}

function startSession(day) {
  const act = db.active && sessionById(db.active);
  if (act) {
    if (act.day === day) return go("session", act.id);
    if (!confirm(`Es läuft noch „${DAY_TYPES[act.day].label}“. Diese beenden und neue Einheit starten?`)) return;
    finishSession(act, true);
  }
  const s = { id: uid(), day, date: isoDate(), started: new Date().toISOString(), finished: null, entries: {}, planVersion: PLAN.version };
  DAY_TYPES[day].exercises.forEach((ex) => {
    const last = lastEntry(ex.name, s.id);
    const rec = recommendation(ex, last);
    const lastSets = last ? last.entry.sets.filter((x) => x.done) : [];
    const sets = [];
    for (let i = 0; i < ex.sets; i++) {
      const ls = lastSets[i] || lastSets[lastSets.length - 1] || {};
      sets.push({ w: ex.time ? null : (ls.w ?? null), r: ex.time ? null : (ls.r ?? null), s: ex.time ? (ls.s ?? null) : null, rir: null, done: false });
    }
    s.entries[ex.id] = { sets, knee: null, shoulder: null, note: "", rec: rec ? rec.text : null, recKind: rec ? rec.kind : null, recWeight: rec && rec.newWeight ? rec.newWeight : null };
  });
  db.sessions.push(s); db.active = s.id; save();
  current.open = null;
  go("session", s.id);
}
function countDone(s) { return Object.values(s.entries).reduce((n, e) => n + e.sets.filter((x) => x.done).length, 0); }
function finishSession(s, silent) {
  // Leere Einheit verwerfen
  if (countDone(s) === 0) { db.sessions = db.sessions.filter((x) => x.id !== s.id); if (db.active === s.id) db.active = null; save(); return; }
  s.finished = s.finished || new Date().toISOString();
  if (db.active === s.id) db.active = null;
  save(); stopRest();
  if (!silent) toast("Einheit gespeichert 💪");
}

/* ---------- Einheit ---------- */
function exStatus(s, ex) { const en = s.entries[ex.id]; if (!en) return { done: 0, total: ex.sets }; return { done: en.sets.filter((x) => x.done).length, total: en.sets.length }; }
function firstOpenEx(s) { const list = DAY_TYPES[s.day].exercises; return (list.find((ex) => { const st = exStatus(s, ex); return st.done < st.total; }) || list[list.length - 1]).id; }
function exLabel(list, ex) {
  const groups = [...new Set(list.map((e) => e.group))];
  const gi = groups.indexOf(ex.group) + 1;
  const inGroup = list.filter((e) => e.group === ex.group);
  if (ex.group === "H") return "";
  return inGroup.length > 1 ? gi + "abcdef"[inGroup.indexOf(ex)] : String(gi);
}

function renderSession(v) {
  const s = sessionById(current.param);
  if (!s) return go("home");
  const t = DAY_TYPES[s.day];
  $("#title").textContent = `${t.label} · ${deShort(s.date)}`;
  const list = t.exercises;
  if (!current.open) current.open = firstOpenEx(s);
  const isActive = db.active === s.id;

  let h = "";
  if (!s.finished && s.day !== "H") {
    h += `<details class="card plain"><summary>Aufwärmen (ca. 8 Min.)</summary><ul class="hints">${PLAN.warmup.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      <div class="videos">${PLAN.warmupVideos.map((x) => `<a class="chip" href="${x.url}" target="_blank" rel="noopener">▶ ${esc(x.label)}</a>`).join("")}</div></details>`;
  }
  if (s.finished && !isActive) h += `<div class="info blue">Abgeschlossene Einheit – Änderungen werden direkt gespeichert.</div>`;

  list.forEach((ex) => {
    const en = s.entries[ex.id] || (s.entries[ex.id] = { sets: Array.from({ length: ex.sets }, () => ({ w: null, r: null, s: null, rir: null, done: false })), knee: null, shoulder: null, note: "" });
    const st = exStatus(s, ex);
    const open = current.open === ex.id;
    const complete = st.done >= st.total;
    const label = exLabel(list, ex);
    const inGroup = list.filter((e) => e.group === ex.group);
    const target = `${ex.sets} × ${ex.min}–${ex.max}${ex.time ? " Sek." : ""}${ex.perSide ? " je Seite" : ""} · RIR ${ex.rir}${ex.rest ? " · Pause " + mmss(ex.rest) : ""}`;
    h += `<div class="ex ${open ? "current" : ""} ${complete ? "complete" : ""}" id="ex-${ex.id}">
      <button class="ex-head" data-open="${ex.id}">
        <span class="ex-num">${complete ? "✓" : esc(label || "•")}</span>
        <span class="ex-title">${inGroup.length > 1 ? `<span class="superset-tag">Supersatz</span>` : ""}<b>${esc(ex.name)}</b><span>${esc(target)} · ${st.done}/${st.total}</span></span>
        <span class="ex-chev">${open ? "▾" : "▸"}</span></button>`;
    if (open) h += exBody(s, ex, en);
    h += `</div>`;
  });

  h += `<div class="card">`;
  if (isActive) h += `<button class="btn ok block" data-act="finish">Einheit beenden</button>`;
  else h += `<button class="btn block" data-act="close">Fertig</button>`;
  h += `<p class="small muted center" style="margin:8px 0 0">Bei Zeitmangel (So): zuerst Außenrotation, dann Hüftabduktion streichen.</p></div>`;
  v.innerHTML = h;
  bindSession(v, s);
}

function exBody(s, ex, en) {
  const last = lastEntry(ex.name, s.id);
  let h = `<div class="ex-body">`;
  if (en.rec) {
    const kind = en.recKind || "blue";
    h += `<div class="info ${kind}">${en.rec}${en.recWeight && !s.finished ? ` <button class="chip strong" data-apply="${ex.id}">übernehmen</button>` : ""}</div>`;
  }
  if (last) {
    const ls = last.entry.sets.filter((x) => x.done);
    const txt = ls.map((x) => ex.time ? `${fmt(x.s, 0)} s` : `${fmt(x.w, 2)}×${fmt(x.r, 0)}${x.rir !== null && x.rir !== undefined ? " @" + x.rir : ""}`).join(" · ");
    const pain = [last.entry.knee !== null && last.entry.knee !== undefined ? "Knie " + last.entry.knee : "", last.entry.shoulder !== null && last.entry.shoulder !== undefined ? "Schulter " + last.entry.shoulder : ""].filter(Boolean).join(", ");
    h += `<div class="small muted">Letztes Mal (${deShort(last.session.date)}): ${esc(txt)}${pain ? " · " + esc(pain) : ""}${last.entry.note ? " · „" + esc(last.entry.note) + "“" : ""}</div>`;
  }
  if (ex.smith) h += `<div class="info blue"><b>Smith schräg:</b> ${esc(ex.smith)}</div>`;
  if (ex.caution) h += `<div class="small" style="color:var(--warn);margin-top:6px">⚠︎ ${ex.caution}: Schmerz-Ampel beachten.</div>`;
  // Einseitige Übungen: Ablauf und Eintragen erklären (Pause läuft erst nach beiden Seiten)
  if (ex.perSide) h += `<div class="small muted" style="margin-top:6px">↔︎ 1 Satz = erst rechts, dann links, dann Pause. Beide gleich: diesen Wert eintragen, sonst die schwächere Seite.</div>`;
  h += `<details class="plain" style="margin-top:6px"><summary class="small">Ausführung &amp; Video</summary><ul class="hints">${ex.hints.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
    ${ex.videos.length ? `<div class="videos">${ex.videos.map((x) => `<a class="chip" href="${x.url}" target="_blank" rel="noopener">▶ ${esc(x.label)}</a>`).join("")}</div>` : ""}</details>`;

  h += `<table class="sets"><thead><tr><th>Satz</th>${ex.time ? "<th>Sekunden</th>" : "<th>kg</th><th>Wdh.</th>"}<th>im Tank</th><th></th></tr></thead><tbody>`;
  en.sets.forEach((x, i) => {
    const lastI = last ? (last.entry.sets.filter((y) => y.done)[i]) : null;
    const rirOpts = ["", "0", "1", "2", "3", "4", "5"].map((o) => `<option value="${o}" ${String(x.rir ?? "") === o ? "selected" : ""}>${o === "" ? "–" : o === "5" ? "5+" : o}</option>`).join("");
    h += `<tr class="${x.done ? "done" : ""}" data-set="${i}"><td class="snum">${i + 1}</td>`;
    if (ex.time) h += `<td><input inputmode="numeric" data-f="s" value="${x.s ?? ""}" placeholder="${lastI ? fmt(lastI.s, 0) : ""}"></td>`;
    else h += `<td><input inputmode="decimal" data-f="w" value="${x.w !== null && x.w !== undefined ? fmt(x.w, 2) : ""}" placeholder="kg"></td>
               <td><input inputmode="numeric" data-f="r" value="${x.r ?? ""}" placeholder="${ex.min}–${ex.max}"></td>`;
    h += `<td><select data-f="rir">${rirOpts}</select></td><td><button class="check" data-check="${i}" aria-label="Satz erledigt">✓</button></td></tr>`;
  });
  h += `</tbody></table>
    <div class="row" style="margin-top:6px"><button class="chip" data-addset="${ex.id}">+ Satz</button>${en.sets.length > 1 ? `<button class="chip" data-delset="${ex.id}">− Satz</button>` : ""}
    <span class="spacer"></span><span class="small muted">${esc(PLAN.rirBySet.split(".")[0])}</span></div>`;
  const painSel = (f, val) => `<select class="plain ${val !== null && val !== undefined ? "p-" + ampel(val).color : ""}" data-pain="${f}"><option value="">–</option>${Array.from({ length: 11 }, (_, k) => `<option value="${k}" ${val === k ? "selected" : ""}>${k}</option>`).join("")}</select>`;
  h += `<div class="pain"><div class="field"><label>Knie (0–10)</label>${painSel("knee", en.knee)}</div>
        <div class="field"><label>Schulter (0–10)</label>${painSel("shoulder", en.shoulder)}</div></div>
    <div class="field" style="margin-top:8px"><label>Notiz</label><input type="text" data-note value="${esc(en.note)}" placeholder="${ex.perSide ? "z. B. rechts schwächer" : ex.time ? "z. B. Stufe 2" : "optional"}"></div>`;
  h += `</div>`;
  return h;
}

function bindSession(v, s) {
  const list = DAY_TYPES[s.day].exercises;
  $$("[data-open]", v).forEach((b) => (b.onclick = () => { current.open = current.open === b.dataset.open ? "__none" : b.dataset.open; render(); const el = $("#ex-" + b.dataset.open); if (el && current.open === b.dataset.open) el.scrollIntoView({ block: "start", behavior: "smooth" }); }));
  const body = $(".ex.current", v);
  if (!body) { bindFoot(v, s); return; }
  const ex = exById(current.open), en = s.entries[ex.id];

  $$("tr[data-set]", body).forEach((tr) => {
    const i = +tr.dataset.set, x = en.sets[i];
    $$("input,select", tr).forEach((inp) => {
      inp.addEventListener("change", () => {
        const f = inp.dataset.f;
        x[f] = f === "rir" ? (inp.value === "" ? null : +inp.value) : num(inp.value);
        save();
      });
      inp.addEventListener("focus", () => { if (inp.tagName === "INPUT") setTimeout(() => inp.select(), 0); });
    });
  });
  $$("[data-check]", body).forEach((b) => (b.onclick = () => {
    const i = +b.dataset.check, x = en.sets[i], tr = b.closest("tr");
    // aktuelle Feldwerte übernehmen (falls change noch nicht gefeuert hat)
    $$("input,select", tr).forEach((inp) => { const f = inp.dataset.f; x[f] = f === "rir" ? (inp.value === "" ? null : +inp.value) : num(inp.value); });
    if (x.done) { x.done = false; save(); render(); return; }
    if (ex.time ? !x.s : (x.r === null)) { toast(ex.time ? "Bitte Sekunden eintragen." : "Bitte Wiederholungen eintragen."); return; }
    if (!ex.time && x.w === null) x.w = 0;
    x.done = true; x.t = new Date().toISOString();
    // nächster Satz übernimmt Gewicht, falls dort leer
    const nx = en.sets[i + 1]; if (nx && !ex.time && (nx.w === null || nx.w === undefined)) nx.w = x.w;
    save();
    afterSet(s, ex, en, list);
  }));
  const ap = $("[data-apply]", body);
  if (ap) ap.onclick = () => { en.sets.forEach((x) => { if (!x.done) x.w = en.recWeight; }); en.recWeight = null; en.rec = en.rec.replace(/ – Gewicht erhöhen:.*$/, " – Gewicht erhöht ✓"); save(); render(); };
  $("[data-addset]", body).onclick = () => { const l = en.sets[en.sets.length - 1] || {}; en.sets.push({ w: l.w ?? null, r: null, s: null, rir: null, done: false }); save(); render(); };
  const ds = $("[data-delset]", body); if (ds) ds.onclick = () => { const l = en.sets[en.sets.length - 1]; if (l.done && !confirm("Letzter Satz ist schon erledigt. Trotzdem löschen?")) return; en.sets.pop(); save(); render(); };
  $$("[data-pain]", body).forEach((sel) => (sel.onchange = () => { en[sel.dataset.pain] = sel.value === "" ? null : +sel.value; save(); sel.className = "plain " + (sel.value === "" ? "" : "p-" + ampel(+sel.value).color); }));
  $("[data-note]", body).onchange = (e) => { en.note = e.target.value.trim(); save(); };
  bindFoot(v, s);
}
function bindFoot(v, s) {
  const f = $("[data-act=finish]", v);
  if (f) f.onclick = () => {
    const open = DAY_TYPES[s.day].exercises.filter((ex) => { const st = exStatus(s, ex); return st.done < st.total; });
    const missingPain = DAY_TYPES[s.day].exercises.filter((ex) => ex.caution && exStatus(s, ex).done > 0 && s.entries[ex.id][ex.caution === "Knie" ? "knee" : "shoulder"] === null);
    let msg = "Einheit beenden?";
    if (open.length) msg += `\n\nNoch offen: ${open.map((e) => e.name).join(", ")}`;
    if (missingPain.length) msg += `\n\nOhne Schmerzwert: ${missingPain.map((e) => e.name).join(", ")}`;
    if (!confirm(msg)) return;
    finishSession(s); go("home");
  };
  const c = $("[data-act=close]", v); if (c) c.onclick = () => go(current.view === "session" && db.active !== s.id ? "history" : "home");
}

function afterSet(s, ex, en, list) {
  const inGroup = list.filter((e) => e.group === ex.group);
  const pending = (e) => s.entries[e.id].sets.some((x) => !x.done);
  let nextEx = null, restSec = ex.rest;
  if (inGroup.length > 1) {
    const idx = inGroup.indexOf(ex);
    // reihum durch den Supersatz
    for (let k = 1; k <= inGroup.length; k++) { const cand = inGroup[(idx + k) % inGroup.length]; if (pending(cand)) { nextEx = cand; break; } }
    if (nextEx && inGroup.indexOf(nextEx) > idx) restSec = ex.rest; // weiter im Supersatz (meist 0)
    else restSec = inGroup[inGroup.length - 1].rest; // Runde fertig → Pause des Supersatzes
    if (!nextEx) restSec = inGroup[inGroup.length - 1].rest;
  } else if (pending(ex)) nextEx = ex;
  if (!nextEx) {
    const i = list.indexOf(inGroup[inGroup.length - 1]);
    nextEx = list.slice(i + 1).find(pending) || list.find(pending) || null;
  }
  const exDone = !pending(ex);
  if (exDone && ex.caution && en[ex.caution === "Knie" ? "knee" : "shoulder"] === null) {
    current.open = ex.id; render();
    toast(`Bitte noch ${ex.caution}-Wert (0–10) eintragen.`, 3500);
    if (restSec > 0) startRest(restSec, nextEx ? nextEx.name : "Einheit beenden");
    const sel = $(`[data-pain=${ex.caution === "Knie" ? "knee" : "shoulder"}]`); if (sel) sel.scrollIntoView({ block: "center", behavior: "smooth" });
    return;
  }
  if (nextEx) current.open = nextEx.id;
  render();
  if (restSec > 0) startRest(restSec, nextEx ? (nextEx.id === ex.id ? `${ex.name}, Satz ${en.sets.filter((x) => x.done).length + 1}` : nextEx.name) : "Einheit beenden");
  else if (nextEx && nextEx.id !== ex.id) toast("Direkt weiter: " + nextEx.name);
  if (nextEx && nextEx.id !== ex.id) { const el = $("#ex-" + nextEx.id); if (el) setTimeout(() => el.scrollIntoView({ block: "start", behavior: "smooth" }), 50); }
  if (!nextEx && db.active === s.id) toast("Alles erledigt – unten „Einheit beenden“ tippen.", 3500);
}

/* ---------- Verlauf ---------- */
function sessionStats(s) {
  let sets = 0, vol = 0;
  Object.entries(s.entries).forEach(([id, en]) => en.sets.forEach((x) => { if (x.done) { sets++; vol += (x.w || 0) * (x.r || 0); } }));
  const dur = s.finished ? Math.round((new Date(s.finished) - new Date(s.started)) / 60000) : null;
  return { sets, vol, dur };
}
function renderHistory(v) {
  $("#title").textContent = "Verlauf";
  const list = sortedSessions().reverse();
  if (!list.length) { v.innerHTML = `<div class="card center muted">Noch keine Einheiten. Leg auf „Training“ los.</div>`; return; }
  let h = `<div class="card">`;
  list.forEach((s) => {
    const st = sessionStats(s);
    h += `<button class="list-item" data-sid="${s.id}"><span class="grow"><b>${deShort(s.date)} · ${esc(DAY_TYPES[s.day].label)}${db.active === s.id ? '<span class="badge">läuft</span>' : ""}</b>
      <span class="small muted">${st.sets} Sätze${st.vol ? " · " + fmt(st.vol, 0) + " kg Volumen" : ""}${st.dur ? " · " + st.dur + " Min." : ""}</span></span><span class="muted">›</span></button>`;
  });
  v.innerHTML = h + `</div>`;
  $$("[data-sid]", v).forEach((b) => (b.onclick = () => go("sessionDetail", b.dataset.sid)));
}
function renderSessionDetail(v) {
  const s = sessionById(current.param); if (!s) return go("history");
  $("#title").textContent = `${DAY_TYPES[s.day].label} · ${deShort(s.date)}`;
  const st = sessionStats(s);
  let h = `<div class="card"><div class="kpis"><div class="kpi"><b>${st.sets}</b><span>Sätze</span></div><div class="kpi"><b>${fmt(st.vol, 0)}</b><span>kg Volumen</span></div><div class="kpi"><b>${st.dur ?? "–"}</b><span>Minuten</span></div></div>`;
  DAY_TYPES[s.day].exercises.forEach((ex) => {
    const en = s.entries[ex.id]; if (!en) return;
    const done = en.sets.filter((x) => x.done); if (!done.length) return;
    h += `<h3>${esc(ex.name)}</h3><table class="simple"><tr><th>Satz</th>${ex.time ? '<th class="num">Sek.</th>' : '<th class="num">kg</th><th class="num">Wdh.</th>'}<th class="num">im Tank</th>${ex.time ? "" : '<th class="num">e1RM</th>'}</tr>`;
    done.forEach((x, i) => { h += `<tr><td>${i + 1}</td>${ex.time ? `<td class="num">${fmt(x.s, 0)}</td>` : `<td class="num">${fmt(x.w, 2)}</td><td class="num">${fmt(x.r, 0)}</td>`}<td class="num">${x.rir ?? "–"}</td>${ex.time ? "" : `<td class="num">${fmt(e1rm(x.w, x.r, x.rir), 1)}</td>`}</tr>`; });
    h += `</table>`;
    const extra = [en.knee !== null ? `Knie ${en.knee}` : "", en.shoulder !== null ? `Schulter ${en.shoulder}` : "", en.note ? `„${esc(en.note)}“` : ""].filter(Boolean).join(" · ");
    if (extra) h += `<div class="small muted" style="margin-top:4px">${extra}</div>`;
  });
  h += `</div><div class="card"><div class="field"><label>Datum</label><input type="date" id="sdate" value="${s.date}"></div>
    <div class="row" style="margin-top:10px"><button class="btn primary" style="flex:1" data-act="edit">${db.active === s.id ? "Weitermachen" : "Bearbeiten"}</button><button class="btn danger" data-act="del">Löschen</button></div></div>`;
  v.innerHTML = h;
  $("#sdate", v).onchange = (e) => { if (e.target.value) { s.date = e.target.value; save(); toast("Datum geändert"); } };
  $("[data-act=edit]", v).onclick = () => { current.open = null; go("session", s.id); };
  $("[data-act=del]", v).onclick = () => { if (!confirm("Diese Einheit endgültig löschen?")) return; db.sessions = db.sessions.filter((x) => x.id !== s.id); if (db.active === s.id) db.active = null; save(); go("history"); };
}

/* ---------- Kurven ---------- */
const COLORS = { blue: "#2f6fdf", orange: "#e8833a", green: "#1f9d55", red: "#d0453a", purple: "#7b5cd6", grey: "#8a94a6" };
function exerciseSeries(name) {
  const out = [];
  sortedSessions().forEach((s) => {
    Object.entries(s.entries).forEach(([id, en]) => {
      const ex = exById(id); if (!ex || ex.name !== name) return;
      const done = en.sets.filter((x) => x.done); if (!done.length) return;
      const x = parseISO(s.date).getTime();
      out.push({
        x, date: s.date, ex,
        e1rm: Math.max(...done.map((d) => e1rm(d.w, d.r, d.rir) || 0)),
        top: Math.max(...done.map((d) => d.w || 0)),
        vol: done.reduce((a, d) => a + (d.w || 0) * (d.r || 0), 0),
        reps: done.reduce((a, d) => a + (d.r || 0), 0),
        secs: Math.max(...done.map((d) => d.s || 0)),
        knee: en.knee, shoulder: en.shoulder
      });
    });
  });
  return out;
}
function renderCharts(v) {
  $("#title").textContent = "Kurven";
  const names = [...new Set(allExercises().map((e) => e.name))];
  const withData = names.filter((n) => exerciseSeries(n).length);
  if (!current.chartEx) current.chartEx = withData[0] || names[0];
  const sel = `<select class="plain" id="exSel" style="text-align:left;padding:0 10px;font-size:16px">${names.map((n) => `<option ${n === current.chartEx ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>`;
  const data = exerciseSeries(current.chartEx);
  const ex = allExercises().find((e) => e.name === current.chartEx);
  let h = `<div class="card"><h2>Übung</h2>${sel}`;
  if (data.length) {
    const first = data[0], last = data[data.length - 1];
    if (ex.time) {
      h += `<div class="kpis"><div class="kpi"><b>${data.length}</b><span>Einheiten</span></div><div class="kpi"><b>${fmt(first.secs, 0)} s</b><span>erste</span></div><div class="kpi"><b>${fmt(Math.max(...data.map((d) => d.secs)), 0)} s</b><span>beste</span></div></div>`;
    } else {
      const ch = first.e1rm ? (last.e1rm / first.e1rm - 1) * 100 : 0;
      h += `<div class="kpis"><div class="kpi"><b>${data.length}</b><span>Einheiten</span></div><div class="kpi"><b>${fmt(last.e1rm, 1)}</b><span>e1RM aktuell</span></div><div class="kpi"><b>${ch >= 0 ? "+" : ""}${fmt(ch, 0)} %</b><span>seit Beginn</span></div></div>`;
    }
  }
  h += `<h3>${ex && ex.time ? "Haltezeit (beste Seite/Satz)" : "Kraft"}</h3><div id="c1"></div>`;
  if (!(ex && ex.time)) h += `<h3>Volumen je Einheit</h3><div id="c2"></div>`;
  h += `<h3>Schmerz bei dieser Übung</h3><div id="c3"></div></div>`;
  h += `<div class="card"><h2>Pro Woche</h2><p class="small muted" style="margin:0">Gesamtvolumen (Gewicht × Wdh. aller erledigten Sätze) , Anzahl Studio-Einheiten (A/B) und längste Seitstütz-Haltezeit.</p><h3>Gesamtvolumen</h3><div id="c7"></div><h3>Einheiten</h3><div id="c8"></div><h3>Seitstütz: längste Haltezeit</h3><div id="c9"></div></div>`;
  h += `<div class="card"><h2>Knie &amp; Schulter je Woche</h2><p class="small muted" style="margin:0">Höchster Wert der Woche über alle Übungen. Ziel: Kurve sinkt oder bleibt im grünen Bereich (≤ 2).</p><div id="c4"></div></div>`;
  h += `<div class="card"><h2>Körper</h2><div id="c5"></div><div id="c6"></div></div>`;
  v.innerHTML = h;
  $("#exSel", v).onchange = (e) => { current.chartEx = e.target.value; render(); };

  if (ex && ex.time) Charts.line($("#c1"), { series: [{ name: "Sekunden", color: COLORS.blue, points: data.map((d) => ({ x: d.x, y: d.secs })) }], unit: "s" });
  else {
    Charts.line($("#c1"), { series: [
      { name: "e1RM (geschätzt)", color: COLORS.blue, points: data.map((d) => ({ x: d.x, y: Math.round(d.e1rm * 10) / 10 })) },
      { name: "Höchstes Gewicht", color: COLORS.orange, points: data.map((d) => ({ x: d.x, y: d.top })), dashed: true }], unit: "kg" });
    Charts.line($("#c2"), { series: [{ name: "Volumen", color: COLORS.purple, bars: true, points: data.map((d) => ({ x: d.x, y: d.vol })) }], unit: "kg" });
  }
  Charts.line($("#c3"), { series: [
    { name: "Knie", color: COLORS.orange, points: data.filter((d) => d.knee !== null && d.knee !== undefined).map((d) => ({ x: d.x, y: d.knee })) },
    { name: "Schulter", color: COLORS.red, points: data.filter((d) => d.shoulder !== null && d.shoulder !== undefined).map((d) => ({ x: d.x, y: d.shoulder })) }], min: 0, max: 10, legend: true });

  // Wochenwerte Volumen und Einheiten (Woche = ab Montag)
  const wv = {};
  db.sessions.forEach((s) => {
    const done = Object.values(s.entries).flatMap((en) => en.sets.filter((x) => x.done));
    if (!done.length) return;
    const k = mondayOf(parseISO(s.date)).getTime();
    wv[k] = wv[k] || { vol: 0, n: 0 };
    wv[k].vol += done.reduce((a, d) => a + (d.w || 0) * (d.r || 0), 0);
    if (s.day === "A" || s.day === "B") wv[k].n += 1;
    // Seitstütz: längste Haltezeit der Woche (erledigte Sätze)
    const st = s.entries.seitstuetz ? s.entries.seitstuetz.sets.filter((x) => x.done && x.s) : [];
    if (st.length) wv[k].hold = Math.max(wv[k].hold || 0, ...st.map((x) => x.s));
  });
  const wvl = Object.entries(wv).map(([k, o]) => ({ x: +k, ...o })).sort((a, b) => a.x - b.x);
  Charts.line($("#c7"), { series: [{ name: "Volumen", color: COLORS.purple, bars: true, points: wvl.map((w) => ({ x: w.x, y: Math.round(w.vol) })) }], unit: "kg" });
  // max 4 → Achse 0–4 in ganzen Schritten (Soll: 2 pro Woche)
  Charts.line($("#c8"), { series: [{ name: "Einheiten", color: COLORS.green, bars: true, points: wvl.map((w) => ({ x: w.x, y: w.n })) }], max: 4 });
  Charts.line($("#c9"), { series: [{ name: "Seitstütz", color: COLORS.blue, points: wvl.filter((w) => w.hold).map((w) => ({ x: w.x, y: w.hold })) }], unit: "s" });

  // Wochenwerte Schmerz
  const weeks = {};
  db.sessions.forEach((s) => Object.values(s.entries).forEach((en) => {
    const wk = mondayOf(parseISO(s.date)).getTime();
    weeks[wk] = weeks[wk] || { knee: null, shoulder: null };
    if (en.knee !== null && en.knee !== undefined) weeks[wk].knee = Math.max(weeks[wk].knee ?? 0, en.knee);
    if (en.shoulder !== null && en.shoulder !== undefined) weeks[wk].shoulder = Math.max(weeks[wk].shoulder ?? 0, en.shoulder);
  }));
  const wk = Object.entries(weeks).map(([k, o]) => ({ x: +k, ...o })).sort((a, b) => a.x - b.x);
  Charts.line($("#c4"), { series: [
    { name: "Knie", color: COLORS.orange, points: wk.filter((w) => w.knee !== null).map((w) => ({ x: w.x, y: w.knee })) },
    { name: "Schulter", color: COLORS.red, points: wk.filter((w) => w.shoulder !== null).map((w) => ({ x: w.x, y: w.shoulder })) }], min: 0, max: 10, legend: true });

  const bw = bodyWeekly();
  Charts.line($("#c5"), { series: [
    { name: "Gewicht Ø Woche", color: COLORS.blue, points: bw.filter((w) => w.weight !== null).map((w) => ({ x: w.x, y: w.weight })) },
    { name: "Bauchumfang", color: COLORS.green, axis: "right", points: bw.filter((w) => w.waist !== null).map((w) => ({ x: w.x, y: w.waist })) }], unit: "kg", unitRight: "cm", legend: true });
  Charts.line($("#c6"), { series: [{ name: "Fettanteil Ø Woche", color: COLORS.orange, points: bw.filter((w) => w.fat !== null).map((w) => ({ x: w.x, y: w.fat })) }], unit: "%", legend: true });
}

/* ---------- Körperwerte ---------- */
function bodyWeekly() {
  const w = {};
  db.body.forEach((b) => {
    const k = mondayOf(parseISO(b.date)).getTime();
    w[k] = w[k] || { weight: [], waist: [], fat: [] };
    ["weight", "waist", "fat"].forEach((f) => { if (b[f] !== null && b[f] !== undefined) w[k][f].push(b[f]); });
  });
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  return Object.entries(w).map(([k, o]) => ({ x: +k, weight: avg(o.weight), waist: avg(o.waist), fat: avg(o.fat), n: o.weight.length })).sort((a, b) => a.x - b.x);
}
function renderBody(v) {
  $("#title").textContent = "Körperwerte";
  const today = isoDate();
  const ex = db.body.find((b) => b.date === today) || {};
  const bw = bodyWeekly();
  const curMon = mondayOf(new Date()).getTime();
  // Je Wert: letzte Woche mit Eintrag (Bauch wird z. B. nur sonntags gemessen) und Vergleich mit der Woche davor
  const kpi = (f, unit, dUnit, label) => {
    const last = [...bw].reverse().find((w) => w[f] !== null);
    if (!last) return `<div class="kpi"><b>–</b><span>${label}</span></div>`;
    const prev = bw.find((w) => w.x === last.x - 7 * 86400000 && w[f] !== null);
    const d = prev ? last[f] - prev[f] : null;
    const when = last.x === curMon ? "diese Woche" : "Wo. ab " + new Date(last.x).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
    const delta = d === null ? "zur Vorwoche: –" : (d > 0 ? "+" : d < 0 ? "−" : "±") + fmt(Math.abs(d), 1) + " " + dUnit + " zur Vorwoche";
    return `<div class="kpi"><b>${fmt(last[f], 1)} ${unit}</b><span>${label} · ${when}</span><span class="kpi-delta">${delta}</span></div>`;
  };
  let h = `<div class="card"><h2>Eintragen</h2>
    <div class="form-grid">
      <div class="field full"><label>Datum</label><input type="date" id="bdate" value="${today}"></div>
      <div class="field"><label>Gewicht (kg)</label><input inputmode="decimal" id="bw" value="${ex.weight != null ? fmt(ex.weight, 1) : ""}" placeholder="z. B. 92,4"></div>
      <div class="field"><label>Fettanteil (%)</label><input inputmode="decimal" id="bf" value="${ex.fat != null ? fmt(ex.fat, 1) : ""}" placeholder="Withings"></div>
      <div class="field full"><label>Bauchumfang (cm) – sonntags morgens, nüchtern, Nabelhöhe</label><input inputmode="decimal" id="bu" value="${ex.waist != null ? fmt(ex.waist, 1) : ""}" placeholder="optional"></div>
    </div>
    <button class="btn primary block" style="margin-top:12px" id="bsave">Speichern</button>
    <p class="small muted" style="margin:8px 0 0">Gewicht und Fettanteil morgens nach dem Toilettengang. Aussagekräftig ist der Wochenmittelwert, nicht der einzelne Tag.</p></div>`;
  h += `<div class="card"><h2>Wochenmittel</h2><div class="kpis">
      ${kpi("weight", "kg", "kg", "Gewicht")}
      ${kpi("fat", "%", "%-Pkt.", "Fettanteil")}
      ${kpi("waist", "cm", "cm", "Bauch")}</div>`;
  const recent = [...db.body].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
  if (recent.length) {
    h += `<table class="simple"><tr><th>Datum</th><th class="num">kg</th><th class="num">Fett %</th><th class="num">Bauch</th><th></th></tr>`;
    recent.forEach((b) => { h += `<tr><td>${deShort(b.date)}</td><td class="num">${fmt(b.weight, 1)}</td><td class="num">${fmt(b.fat, 1)}</td><td class="num">${fmt(b.waist, 1)}</td><td class="num"><button class="chip" data-bdel="${b.date}">✕</button></td></tr>`; });
    h += `</table>`;
  }
  v.innerHTML = h + `</div>`;
  $("#bdate", v).onchange = (e) => { const b = db.body.find((x) => x.date === e.target.value) || {}; $("#bw").value = b.weight != null ? fmt(b.weight, 1) : ""; $("#bf").value = b.fat != null ? fmt(b.fat, 1) : ""; $("#bu").value = b.waist != null ? fmt(b.waist, 1) : ""; };
  $("#bsave", v).onclick = () => {
    const date = $("#bdate").value || today;
    const rec = { date, weight: num($("#bw").value), fat: num($("#bf").value), waist: num($("#bu").value) };
    if (rec.weight === null && rec.fat === null && rec.waist === null) { toast("Bitte mindestens einen Wert eintragen."); return; }
    db.body = db.body.filter((b) => b.date !== date); db.body.push(rec); save(); toast("Gespeichert"); render();
  };
  $$("[data-bdel]", v).forEach((b) => (b.onclick = () => { if (!confirm("Eintrag löschen?")) return; db.body = db.body.filter((x) => x.date !== b.dataset.bdel); save(); render(); }));
}

/* ---------- Export / Backup ---------- */
// Spalten wie im Excel-Blatt „Log“ (A–J)
const LOG_HEAD = ["Datum", "Übung", "Satz", "Gewicht (kg)", "Wdh.", "Zeit (Sek.)", "Wdh. im Tank", "Knie (0–10)", "Schulter (0–10)", "Notiz"];
function logRows(sinceISO) {
  const rows = [];
  sortedSessions().forEach((s) => {
    if (sinceISO && (s.finished || s.started) <= sinceISO) return;
    DAY_TYPES[s.day].exercises.forEach((ex) => {
      const en = s.entries[ex.id]; if (!en) return;
      const done = en.sets.filter((x) => x.done);
      done.forEach((x, i) => {
        const lastSet = i === done.length - 1;
        rows.push([deDate(s.date), ex.name, i + 1, ex.time ? "" : fmtX(x.w), ex.time ? "" : fmtX(x.r), ex.time ? fmtX(x.s) : "", fmtX(x.rir),
          lastSet ? fmtX(en.knee) : "", lastSet ? fmtX(en.shoulder) : "", i === 0 ? (en.note || "") : ""]);
      });
    });
  });
  return rows;
}
const fmtX = (v) => (v === null || v === undefined || v === "" ? "" : String(v).replace(".", ","));
function bodyRows() {
  return bodyWeekly().map((w) => [new Date(w.x).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }), fmtX(w.weight !== null ? Math.round(w.weight * 10) / 10 : ""), fmtX(w.waist !== null ? Math.round(w.waist * 10) / 10 : ""), fmtX(w.fat !== null ? Math.round(w.fat * 10) / 10 : "")]);
}
const toTSV = (rows) => rows.map((r) => r.map((c) => String(c).replace(/[\t\n]/g, " ")).join("\t")).join("\n");
const toCSV = (head, rows) => "\uFEFF" + [head, ...rows].map((r) => r.map((c) => { const s = String(c); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(";")).join("\r\n");
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch (e) {
    const ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch (e2) {} ta.remove(); return ok;
  }
}
async function shareFile(name, text, type) {
  const blob = new Blob([text], { type });
  const file = new File([blob], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

function renderMore(v) {
  $("#title").textContent = "Mehr";
  const newRows = logRows(db.lastExport).length;
  const allRows = logRows(null).length;
  let h = `<div class="card"><h2>Für die Excel</h2>
    <p class="small muted" style="margin:0 0 10px">Kopiert die Sätze im Format des Blatts „Log“ (Spalten A–J, ohne Überschrift). In Excel die erste leere Zeile in Spalte A anklicken und einfügen.</p>
    <button class="btn primary block" id="xNew" ${newRows ? "" : "disabled"}>Neue Sätze kopieren (${newRows})</button>
    <p class="small muted" style="margin:6px 0 10px">${db.lastExport ? "Letzter Export: " + new Date(db.lastExport).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }) : "Noch nicht exportiert."}</p>
    <div class="row wrap"><button class="btn" id="xAll" style="flex:1">Alle Sätze kopieren (${allRows})</button><button class="btn" id="xCsv" style="flex:1">Als CSV-Datei</button></div>
    <h3>Körperwerte (Wochenmittel)</h3>
    <p class="small muted" style="margin:0 0 8px">Spalten: Wochenbeginn (Montag), Gewicht, Bauchumfang, Fettanteil – passend zu H, I, J im Blatt „Wochen“.</p>
    <button class="btn block" id="xBody" ${db.body.length ? "" : "disabled"}>Körperwerte kopieren</button></div>`;
  h += `<div class="card"><h2>Datensicherung</h2>
    <p class="small muted" style="margin:0 0 10px">Deine Daten liegen nur auf diesem iPhone. Ein Backup alle paar Wochen schützt vor Verlust (z. B. Handywechsel). In „Dateien“ oder iCloud Drive sichern.</p>
    <div class="row wrap"><button class="btn" id="bkSave" style="flex:1">Backup speichern</button><button class="btn" id="bkLoad" style="flex:1">Backup laden</button></div>
    <input type="file" id="bkFile" accept="application/json,.json" class="hidden"></div>`;
  h += `<div class="card"><h2>Einstellungen</h2>
    <label class="row" style="min-height:44px"><input type="checkbox" id="snd" ${db.settings.sound ? "checked" : ""} style="width:22px;height:22px"> <span>Ton am Ende der Pause</span></label>
    <p class="small muted" style="margin:4px 0 0">Das iPhone vibriert bei Web-Apps nicht. Der Ton kommt nur, wenn die App offen und das Handy nicht stumm ist. Der Bildschirm bleibt während einer Einheit an, wenn das iPhone das unterstützt.</p></div>`;
  h += `<div class="card"><h2>Grundregeln</h2><ul class="hints">
      <li>${esc(PLAN.rirBySet)}</li>
      <li>Doppelte Progression: erst Wiederholungen bis zum oberen Ende in allen Sätzen, dann Gewicht erhöhen. Die App schlägt das automatisch vor.</li>
      <li>Alle 2–3 Wochen bei sicheren Übungen (Maschinen, Kabel) den letzten Satz bis zum Versagen gehen, um das Gefühl für „im Tank“ zu eichen.</li>
      <li>${esc(PLAN.redFlags)}</li></ul></div>`;
  h += `<p class="small muted center">Version ${APP_VERSION} · Plan ${PLAN.version} · ${db.sessions.length} Einheiten gespeichert</p>`;
  // Anzeige-Messwerte zur Fehlersuche (Leistenposition auf dem iPhone)
  h += `<p class="small muted center">Anzeige: Fenster ${window.innerHeight} · Bildschirm ${screen.height} · App ${getComputedStyle(document.documentElement).getPropertyValue("--app-h")}${document.documentElement.classList.contains("ios-gap") ? " · Streifen-Ausgleich" : ""} · ${navigator.standalone ? "Home-App" : "Browser"}</p>`;
  v.innerHTML = h;

  $("#xNew", v).onclick = async () => {
    const rows = logRows(db.lastExport);
    if (await copyText(toTSV(rows))) { db.lastExport = new Date().toISOString(); save(); toast(`${rows.length} Sätze kopiert – jetzt in Excel einfügen.`, 3500); render(); }
    else toast("Kopieren nicht möglich – bitte CSV-Datei nutzen.");
  };
  $("#xAll", v).onclick = async () => { const rows = logRows(null); toast((await copyText(toTSV(rows))) ? `${rows.length} Sätze kopiert` : "Kopieren nicht möglich"); };
  $("#xCsv", v).onclick = () => shareFile(`Training-Log-${isoDate()}.csv`, toCSV(LOG_HEAD, logRows(null)), "text/csv");
  $("#xBody", v).onclick = async () => { toast((await copyText(toTSV(bodyRows()))) ? "Körperwerte kopiert" : "Kopieren nicht möglich"); };
  $("#bkSave", v).onclick = () => shareFile(`Training-Backup-${isoDate()}.json`, JSON.stringify({ app: "trainings-app", version: APP_VERSION, exported: new Date().toISOString(), data: db }, null, 1), "application/json");
  $("#bkLoad", v).onclick = () => $("#bkFile").click();
  $("#bkFile", v).onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text()); const d = j.data || j;
      if (!Array.isArray(d.sessions)) throw new Error("Kein Backup");
      if (!confirm(`Backup vom ${j.exported ? new Date(j.exported).toLocaleDateString("de-DE") : "?"} mit ${d.sessions.length} Einheiten laden? Die aktuellen Daten werden ersetzt.`)) return;
      db = Object.assign({ sessions: [], body: [], active: null, lastExport: null, settings: { sound: true } }, d); save(); toast("Backup geladen"); go("home");
    } catch (err) { toast("Datei ist kein gültiges Backup."); }
  };
  $("#snd", v).onchange = (e) => { db.settings.sound = e.target.checked; save(); if (e.target.checked) { unlockAudio(); beep(); } };
}

/* ---------- Service Worker / Update ---------- */
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").then((reg) => {
    const showUpdate = (w) => { $("#updateBanner").classList.remove("hidden"); $("#reloadBtn").onclick = () => w.postMessage("SKIP_WAITING"); };
    if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const nw = reg.installing;
      nw.addEventListener("statechange", () => { if (nw.state === "installed" && navigator.serviceWorker.controller) showUpdate(nw); });
    });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (!reloaded) { reloaded = true; location.reload(); } });
}

/* ---------- Start ---------- */
if (db.active && !sessionById(db.active)) { db.active = null; save(); }
go(db.active ? "session" : "home", db.active || null);
