/*
 * Kleine SVG-Diagramme ohne externe Bibliothek (funktioniert offline).
 * Charts.line(el, {series:[{name,color,points:[{x:ms,y}] , bars?:bool, axis?:"right"}], unit, unitRight})
 * Antippen zeigt den nächstgelegenen Wert unter dem Diagramm.
 */
const Charts = (() => {
  const W = 340, H = 190, PL = 38, PR = 38, PT = 10, PB = 26;
  const fmtNum = (v) => (Math.round(v * 10) / 10).toLocaleString("de-DE");
  const fmtDate = (ms) => { const d = new Date(ms); return d.getDate() + "." + (d.getMonth() + 1) + "."; };
  const fmtDateY = (ms) => { const d = new Date(ms); return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" }); };

  function niceRange(min, max) {
    if (!isFinite(min) || !isFinite(max)) return [0, 1];
    if (min === max) { const pad = Math.abs(min) * 0.1 || 1; return [min - pad, max + pad]; }
    const pad = (max - min) * 0.1;
    return [min - pad, max + pad];
  }

  function line(el, opt) {
    const series = (opt.series || []).filter((s) => s.points && s.points.length);
    el.innerHTML = "";
    el.classList.add("chart");
    if (!series.length) {
      el.innerHTML = '<div class="muted small center" style="padding:24px 0">Noch keine Daten</div>';
      return;
    }
    const all = series.flatMap((s) => s.points);
    let xmin = Math.min(...all.map((p) => p.x)), xmax = Math.max(...all.map((p) => p.x));
    if (xmin === xmax) { xmin -= 86400000 * 3; xmax += 86400000 * 3; }
    const left = series.filter((s) => s.axis !== "right"), right = series.filter((s) => s.axis === "right");
    const rangeOf = (ss, zero) => {
      const ys = ss.flatMap((s) => s.points.map((p) => p.y));
      let [a, b] = niceRange(Math.min(...ys), Math.max(...ys));
      if (zero || ss.some((s) => s.bars)) a = Math.min(0, a);
      if (opt.min !== undefined) a = opt.min;
      if (opt.max !== undefined) b = Math.max(b, opt.max);
      return [a, b];
    };
    const yl = left.length ? rangeOf(left, opt.zero) : [0, 1];
    const yr = right.length ? rangeOf(right, false) : null;
    const X = (x) => PL + (x - xmin) / (xmax - xmin) * (W - PL - PR);
    const Y = (y, r) => { const [a, b] = r; return PT + (1 - (y - a) / (b - a)) * (H - PT - PB); };

    let svg = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" font-size="10" font-family="-apple-system,Arial,sans-serif">`;
    // Gitter + Achsen
    for (let i = 0; i <= 4; i++) {
      const v = yl[0] + (yl[1] - yl[0]) * i / 4, y = Y(v, yl);
      svg += `<line x1="${PL}" x2="${W - PR}" y1="${y}" y2="${y}" stroke="currentColor" stroke-opacity=".12"/>`;
      if (left.length) svg += `<text x="${PL - 4}" y="${y + 3}" text-anchor="end" fill="currentColor" fill-opacity=".6">${fmtNum(v)}</text>`;
      if (yr) { const vr = yr[0] + (yr[1] - yr[0]) * i / 4; svg += `<text x="${W - PR + 4}" y="${y + 3}" fill="currentColor" fill-opacity=".6">${fmtNum(vr)}</text>`; }
    }
    const ticks = [xmin, (xmin + xmax) / 2, xmax];
    ticks.forEach((t, i) => {
      const anchor = i === 0 ? "start" : i === 2 ? "end" : "middle";
      svg += `<text x="${X(t)}" y="${H - 8}" text-anchor="${anchor}" fill="currentColor" fill-opacity=".6">${fmtDate(t)}</text>`;
    });
    // Datenreihen
    series.forEach((s) => {
      const r = s.axis === "right" ? yr : yl;
      const pts = [...s.points].sort((a, b) => a.x - b.x);
      if (s.bars) {
        const bw = Math.max(3, Math.min(18, (W - PL - PR) / Math.max(pts.length, 1) * 0.6));
        pts.forEach((p) => {
          const y0 = Y(Math.max(r[0], 0), r), y1 = Y(p.y, r);
          svg += `<rect x="${X(p.x) - bw / 2}" y="${Math.min(y0, y1)}" width="${bw}" height="${Math.abs(y0 - y1)}" fill="${s.color}" rx="2"/>`;
        });
      } else {
        const d = pts.map((p, i) => (i ? "L" : "M") + X(p.x).toFixed(1) + " " + Y(p.y, r).toFixed(1)).join(" ");
        svg += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"${s.dashed ? ' stroke-dasharray="5 4"' : ""}/>`;
        pts.forEach((p) => { svg += `<circle cx="${X(p.x)}" cy="${Y(p.y, r)}" r="${pts.length > 40 ? 1.8 : 3}" fill="${s.color}"/>`; });
      }
    });
    svg += `<line class="cursor" x1="0" x2="0" y1="${PT}" y2="${H - PB}" stroke="currentColor" stroke-opacity="0"/></svg>`;

    const legend = series.length > 1 || opt.legend
      ? `<div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${s.name}${s.axis === "right" ? " (rechts)" : ""}</span>`).join("")}</div>` : "";
    el.innerHTML = legend + svg + '<div class="readout">Antippen für Werte</div>';

    const svgEl = el.querySelector("svg"), readout = el.querySelector(".readout"), cursor = el.querySelector(".cursor");
    const pick = (ev) => {
      const rect = svgEl.getBoundingClientRect();
      const cx = ((ev.touches ? ev.touches[0].clientX : ev.clientX) - rect.left) / rect.width * W;
      let best = null;
      series.forEach((s) => s.points.forEach((p) => {
        const dx = Math.abs(X(p.x) - cx);
        if (!best || dx < best.dx) best = { dx, x: p.x };
      }));
      if (!best) return;
      const parts = series.map((s) => {
        const p = s.points.find((q) => q.x === best.x);
        if (!p) return null;
        const u = s.axis === "right" ? (opt.unitRight || "") : (opt.unit || "");
        return `${s.name}: <b>${fmtNum(p.y)}${u ? " " + u : ""}</b>`;
      }).filter(Boolean);
      readout.innerHTML = fmtDateY(best.x) + " · " + parts.join(" · ");
      cursor.setAttribute("x1", X(best.x)); cursor.setAttribute("x2", X(best.x)); cursor.setAttribute("stroke-opacity", ".35");
    };
    svgEl.addEventListener("click", pick);
    svgEl.addEventListener("touchmove", pick, { passive: true });
  }

  return { line };
})();
