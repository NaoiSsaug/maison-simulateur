/* ==========================================================================
   HéliHome V6.4 — Maison-Simulateur
   Rendu Canvas haute définition (mini-graphique 24h, grand graphique 24h
   avec zones Heures Creuses nuit/journée, et histogramme 12 mois tactile)
   ========================================================================== */

/**
 * Prépare un élément Canvas en tenant compte du ratio de pixels (Retina / mobile)
 * avec des dimensions de secours si le conteneur est temporairement masqué.
 */
function prepareHiDpiCanvas(canvas, fallbackW, fallbackH) {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(220, Math.floor(rect.width || fallbackW));
  const h = Math.max(110, Math.floor(rect.height || fallbackH));
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const targetW = Math.floor(w * dpr);
  const targetH = Math.floor(h * dpr);

  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

/**
 * Dessine les bandes verticales vertes correspondant aux plages d'Heures Creuses
 * actives (nuit et/ou après-midi selon la saison et le profil choisi).
 */
function drawHcBands(ctx, pad, pw, ph, xOf, showLabels) {
  const s = window.state;
  if (!s || (s.tariff !== 'hphc' && s.tariff !== 'tempo')) return;
  if (typeof window.getHcWindows !== 'function') return;

  const info = window.getHcWindows(s.dateStr);
  if (!info || !Array.isArray(info.windows)) return;

  ctx.save();
  info.windows.forEach(win => {
    const x1 = xOf(win[0]);
    const x2 = xOf(win[1]);
    const bandW = Math.max(2, x2 - x1);

    ctx.fillStyle = 'rgba(16, 185, 129, 0.13)';
    ctx.fillRect(x1, pad.t, bandW, ph);

    if (showLabels && bandW >= 22) {
      ctx.fillStyle = 'rgba(110, 231, 183, 0.9)';
      ctx.font = 'bold 9.5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('HC', x1 + bandW / 2, pad.t + 11);
    }
  });
  ctx.restore();
}

/* ---------- 1. Mini-graphique 24h sous le schéma maison ---------- */

window.drawMiniChart = function () {
  const s = window.state;
  if (!s || !s.miniChartOpen) return;

  const canvas = document.getElementById('mini-chart-canvas');
  if (!canvas || !Array.isArray(s.series24h) || s.series24h.length < 2) return;

  try {
    const { ctx, w, h } = prepareHiDpiCanvas(canvas, 680, 152);
    ctx.clearRect(0, 0, w, h);

    const pad = { l: 40, r: 14, t: 16, b: 22 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;

    let maxKw = Math.max(s.linkyKva * 1.05, 4);
    s.series24h.forEach(pt => {
      maxKw = Math.max(maxKw, pt.solKw * 1.12, pt.loadKw * 1.12);
    });
    maxKw = Math.ceil(maxKw / 2) * 2;

    const xOf = hr => pad.l + (hr / 24) * pw;
    const yOf = kw => pad.t + ph - (Math.max(0, kw) / maxKw) * ph;

    // Bandes Heures Creuses (nuit et journée)
    drawHcBands(ctx, pad, pw, ph, xOf, true);

    // Grille horizontale & graduations kW
    ctx.strokeStyle = 'rgba(148,163,184,0.16)';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px monospace';
    ctx.textAlign = 'right';

    for (let i = 0; i <= 4; i++) {
      const kw = (maxKw / 4) * i;
      const y = yOf(kw);
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(w - pad.r, y);
      ctx.stroke();
      ctx.fillText(`${kw.toFixed(0)}kW`, pad.l - 5, y + 3);
    }

    // Repères horaires axe X
    ctx.textAlign = 'center';
    [0, 6, 12, 18, 24].forEach(hr => {
      ctx.fillText(`${String(hr).padStart(2, '0')}h`, xOf(hr), h - 6);
    });

    // Ligne pointillée du seuil abonnement Linky
    const yLim = yOf(s.linkyKva);
    ctx.save();
    ctx.strokeStyle = 'rgba(239,68,68,0.72)';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pad.l, yLim);
    ctx.lineTo(w - pad.r, yLim);
    ctx.stroke();
    ctx.restore();

    // Aire + courbe Production Solaire (Cyan)
    ctx.beginPath();
    ctx.moveTo(xOf(0), yOf(0));
    s.series24h.forEach(pt => ctx.lineTo(xOf(pt.h), yOf(pt.solKw)));
    ctx.lineTo(xOf(24), yOf(0));
    ctx.closePath();
    ctx.fillStyle = 'rgba(56,189,248,0.18)';
    ctx.fill();

    ctx.beginPath();
    s.series24h.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(xOf(pt.h), yOf(pt.solKw));
      else ctx.lineTo(xOf(pt.h), yOf(pt.solKw));
    });
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Courbe Consommation Maison (Ambre)
    ctx.beginPath();
    s.series24h.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(xOf(pt.h), yOf(pt.loadKw));
      else ctx.lineTo(xOf(pt.h), yOf(pt.loadKw));
    });
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Curseur vertical de l'heure courante
    const curX = xOf(s.minutes / 60);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(curX, pad.t);
    ctx.lineTo(curX, h - pad.b);
    ctx.stroke();

    // Mini légende discrète en haut à droite
    ctx.font = 'bold 9.5px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('● Solaire', w - pad.r - 62, 11);
    ctx.fillStyle = '#f59e0b';
    ctx.fillText('● Conso', w - pad.r - 4, 11);
  } catch (err) {
    console.error('Erreur drawMiniChart:', err);
  }
};

/* ---------- 2. Grand graphique plein écran (24h ou 12 Mois) ---------- */

window.drawBigChart = function () {
  const s = window.state;
  const canvas = document.getElementById('big-chart-canvas');
  if (!canvas || !s) return;

  try {
    const { ctx, w, h } = prepareHiDpiCanvas(canvas, 900, 390);
    ctx.clearRect(0, 0, w, h);

    if (s.chartMode === 'year') {
      drawAnnualBarChart(ctx, w, h);
    } else {
      draw24hDetailChart(ctx, w, h);
    }
  } catch (err) {
    console.error('Erreur drawBigChart:', err);
  }
};

/**
 * Rendu détaillé des courbes sur 24 heures (Solaire, Conso, Linky, SOC, T° Int).
 */
function draw24hDetailChart(ctx, w, h) {
  const s = window.state;
  const data = s.series24h;
  if (!Array.isArray(data) || data.length < 2) return;

  const chkSol = document.getElementById('chk-c-sol');
  const chkLoad = document.getElementById('chk-c-load');
  const chkLinky = document.getElementById('chk-c-linky');
  const chkBat = document.getElementById('chk-c-bat');
  const chkTin = document.getElementById('chk-c-tin');

  const showSol = !chkSol || chkSol.checked;
  const showLoad = !chkLoad || chkLoad.checked;
  const showLinky = !chkLinky || chkLinky.checked;
  const showBat = !chkBat || chkBat.checked;
  const showTin = !chkTin || chkTin.checked;

  const pad = { l: 54, r: 46, t: 24, b: 36 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;

  let minKw = 0;
  let maxKw = Math.max(s.linkyKva * 1.1, 4);
  data.forEach(pt => {
    if (showSol) maxKw = Math.max(maxKw, pt.solKw * 1.12);
    if (showLoad) maxKw = Math.max(maxKw, pt.loadKw * 1.12);
    if (showLinky) {
      maxKw = Math.max(maxKw, pt.linkyKw * 1.12);
      minKw = Math.min(minKw, pt.linkyKw * 1.12);
    }
  });
  maxKw = Math.ceil(maxKw);
  minKw = Math.floor(minKw);
  const kwSpan = Math.max(1, maxKw - minKw);

  const xOf = hr => pad.l + (hr / 24) * pw;
  const yKw = kw => pad.t + ph - ((kw - minKw) / kwSpan) * ph;
  const yPct = pct => pad.t + ph - (Math.max(0, Math.min(100, pct)) / 100) * ph;
  const yTin = tc => pad.t + ph - (Math.max(0, Math.min(55, tc)) / 55) * ph;

  // Bandes Heures Creuses (nuit + journée)
  drawHcBands(ctx, pad, pw, ph, xOf, true);

  // Grille horizontale & axe gauche (kW)
  ctx.font = '11px monospace';
  const steps = 6;
  for (let i = 0; i <= steps; i++) {
    const kw = minKw + (kwSpan / steps) * i;
    const y = yKw(kw);
    ctx.strokeStyle = Math.abs(kw) < 0.01 ? 'rgba(226,232,240,0.45)' : 'rgba(148,163,184,0.14)';
    ctx.lineWidth = Math.abs(kw) < 0.01 ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(w - pad.r, y);
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.textAlign = 'right';
    ctx.fillText(`${kw.toFixed(1)}kW`, pad.l - 6, y + 4);
  }

  // Axe droit (% Batterie / °C)
  ctx.textAlign = 'left';
  for (let i = 0; i <= 5; i++) {
    const pct = i * 20;
    const y = yPct(pct);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`${pct}%`, w - pad.r + 6, y + 4);
  }

  // Grille verticale & graduations horaires X
  ctx.textAlign = 'center';
  const hourStep = pw < 340 ? 4 : 2;
  for (let hr = 0; hr <= 24; hr += hourStep) {
    const x = xOf(hr);
    ctx.strokeStyle = 'rgba(148,163,184,0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, pad.t);
    ctx.lineTo(x, h - pad.b);
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(`${String(hr).padStart(2, '0')}h`, x, h - 14);
  }

  // Seuil abonnement Linky
  const yLim = yKw(s.linkyKva);
  ctx.save();
  ctx.strokeStyle = 'rgba(239,68,68,0.75)';
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad.l, yLim);
  ctx.lineTo(w - pad.r, yLim);
  ctx.stroke();
  ctx.fillStyle = '#fca5a5';
  ctx.textAlign = 'left';
  ctx.fillText(`Limite Linky ${s.linkyKva} kVA`, pad.l + 6, yLim - 5);
  ctx.restore();

  // Solaire (aire + ligne)
  if (showSol) {
    ctx.beginPath();
    ctx.moveTo(xOf(0), yKw(0));
    data.forEach(pt => ctx.lineTo(xOf(pt.h), yKw(pt.solKw)));
    ctx.lineTo(xOf(24), yKw(0));
    ctx.closePath();
    ctx.fillStyle = 'rgba(56,189,248,0.16)';
    ctx.fill();

    ctx.beginPath();
    data.forEach((pt, i) => (i === 0 ? ctx.moveTo(xOf(pt.h), yKw(pt.solKw)) : ctx.lineTo(xOf(pt.h), yKw(pt.solKw))));
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // Consommation maison
  if (showLoad) {
    ctx.beginPath();
    data.forEach((pt, i) => (i === 0 ? ctx.moveTo(xOf(pt.h), yKw(pt.loadKw)) : ctx.lineTo(xOf(pt.h), yKw(pt.loadKw))));
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // Bilan Linky (+ import / − export)
  if (showLinky) {
    ctx.beginPath();
    data.forEach((pt, i) => (i === 0 ? ctx.moveTo(xOf(pt.h), yKw(pt.linkyKw)) : ctx.lineTo(xOf(pt.h), yKw(pt.linkyKw))));
    ctx.strokeStyle = '#a3e635';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // SOC Batterie Enphase (%)
  if (showBat && s.batteries > 0) {
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    data.forEach((pt, i) => (i === 0 ? ctx.moveTo(xOf(pt.h), yPct(pt.soc)) : ctx.lineTo(xOf(pt.h), yPct(pt.soc))));
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // Température intérieure (°C)
  if (showTin) {
    ctx.beginPath();
    data.forEach((pt, i) => (i === 0 ? ctx.moveTo(xOf(pt.h), yTin(pt.tin)) : ctx.lineTo(xOf(pt.h), yTin(pt.tin))));
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  // Curseur de l'heure courante
  const curX = xOf(s.minutes / 60);
  ctx.strokeStyle = 'rgba(248,250,252,0.75)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(curX, pad.t);
  ctx.lineTo(curX, h - pad.b);
  ctx.stroke();

  // Indicateur de survol souris / tactile
  if (s.hoverIdx >= 0 && s.hoverIdx < data.length) {
    const pt = data[s.hoverIdx];
    const hx = xOf(pt.h);
    ctx.strokeStyle = 'rgba(56,189,248,0.85)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(hx, pad.t);
    ctx.lineTo(hx, h - pad.b);
    ctx.stroke();

    if (showSol) {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(hx, yKw(pt.solKw), 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (showLoad) {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(hx, yKw(pt.loadKw), 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Rendu de l'histogramme annuel 12 mois (Production solaire, Consommation, Import Linky).
 */
function drawAnnualBarChart(ctx, w, h) {
  const s = window.state;
  const months = (s.annualProj && s.annualProj.months) || [];
  if (months.length < 12) return;

  const pad = { l: 58, r: 16, t: 28, b: 36 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;

  let maxKwh = 200;
  months.forEach(m => {
    maxKwh = Math.max(maxKwh, m.solarKwh, m.loadKwh, m.importKwh);
  });
  maxKwh = Math.ceil((maxKwh * 1.12) / 100) * 100;

  const yOf = val => pad.t + ph - (Math.max(0, val) / maxKwh) * ph;

  // Légende intégrée en haut du graphique annuel
  ctx.font = 'bold 10.5px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('■ Solaire (kWh)', pad.l, 15);
  ctx.fillStyle = '#f59e0b';
  ctx.fillText('■ Conso (kWh)', pad.l + 106, 15);
  ctx.fillStyle = '#ef4444';
  ctx.fillText('■ Import Linky', pad.l + 206, 15);

  // Grille horizontale
  ctx.font = '10.5px monospace';
  for (let i = 0; i <= 5; i++) {
    const v = (maxKwh / 5) * i;
    const y = yOf(v);
    ctx.strokeStyle = 'rgba(148,163,184,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(w - pad.r, y);
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(v)}`, pad.l - 7, y + 4);
  }

  const slotW = pw / 12;
  const barW = Math.max(4, Math.min(18, (slotW - 8) / 3));

  months.forEach((m, i) => {
    const cx = pad.l + i * slotW + slotW / 2;

    if (s.hoverIdx === i) {
      ctx.fillStyle = 'rgba(56,189,248,0.12)';
      ctx.fillRect(pad.l + i * slotW + 2, pad.t, slotW - 4, ph);
    }

    const drawBar = (offsetX, val, color) => {
      const y = yOf(val);
      ctx.fillStyle = color;
      ctx.fillRect(cx + offsetX, y, barW, pad.t + ph - y);
    };

    drawBar(-barW * 1.5 - 1, m.solarKwh,  '#38bdf8');
    drawBar(-barW * 0.5,     m.loadKwh,   '#f59e0b');
    drawBar(barW * 0.5 + 1,  m.importKwh, '#ef4444');

    ctx.fillStyle = s.hoverIdx === i ? '#f8fafc' : '#cbd5e1';
    ctx.textAlign = 'center';
    ctx.fillText(m.name.slice(0, pw < 360 ? 1 : 3), cx, h - 14);
  });
}

/* ---------- 3. Infobulle interactive (souris + tactile mobile) ---------- */

window.setupBigChartHover = function () {
  const canvas = document.getElementById('big-chart-canvas');
  const tip = document.getElementById('big-chart-tooltip');
  if (!canvas || !tip || canvas.dataset.hoverBound === '1') return;
  canvas.dataset.hoverBound = '1';

  function handlePointer(clientX) {
    const s = window.state;
    const rect = canvas.getBoundingClientRect();
    const mx = clientX - rect.left;

    if (s.chartMode === 'year') {
      const padL = 58;
      const padR = 16;
      const pw = Math.max(1, rect.width - padL - padR);
      const idx = Math.floor(((mx - padL) / pw) * 12);

      if (idx >= 0 && idx < 12 && s.annualProj && s.annualProj.months[idx]) {
        s.hoverIdx = idx;
        const m = s.annualProj.months[idx];
        tip.classList.remove('hidden');
        tip.innerHTML = `
          <div style="font-weight:800;color:#38bdf8;margin-bottom:3px;">📅 ${m.name} (${m.days} j)</div>
          <div>☀ Solaire : <b class="mono" style="color:#38bdf8;">${Math.round(m.solarKwh)} kWh</b></div>
          <div>⚡ Conso : <b class="mono" style="color:#f59e0b;">${Math.round(m.loadKwh)} kWh</b></div>
          <div>🔌 Import : <b class="mono" style="color:#fca5a5;">${Math.round(m.importKwh)} kWh</b></div>
          <div>🔌 Export : <b class="mono" style="color:#a3e635;">${Math.round(m.exportKwh)} kWh</b></div>
          ${m.gasKwh > 1 ? `<div>🔵 Gaz : <b class="mono">${Math.round(m.gasKwh)} kWh</b></div>` : ''}
          ${m.pelletKg > 1 ? `<div>🪵 Granulés : <b class="mono">${Math.round(m.pelletKg)} kg</b></div>` : ''}
          <div style="margin-top:3px;border-top:1px solid #334155;padding-top:3px;">💶 Facture : <b class="mono" style="color:#fbbf24;">${m.costEur.toFixed(0)} €</b></div>
        `;
      } else {
        s.hoverIdx = -1;
        tip.classList.add('hidden');
      }
    } else {
      const padL = 54;
      const padR = 46;
      const pw = Math.max(1, rect.width - padL - padR);
      const idx = Math.round(((mx - padL) / pw) * 24);

      if (idx >= 0 && idx <= 24 && s.series24h && s.series24h[idx]) {
        s.hoverIdx = idx;
        const pt = s.series24h[idx];
        const isHc = typeof window.isHcHour === 'function' && window.isHcHour(pt.h * 60, s.dateStr);
        const hcBadge = (s.tariff === 'hphc' || s.tariff === 'tempo')
          ? ` · <span style="color:${isHc ? '#34d399' : '#fbbf24'};">${isHc ? 'HC' : 'HP'}</span>`
          : '';
        tip.classList.remove('hidden');
        tip.innerHTML = `
          <div style="font-weight:800;color:#38bdf8;margin-bottom:3px;">🕒 ${String(pt.h).padStart(2, '0')}:00${hcBadge}</div>
          <div>☀ Solaire : <b class="mono" style="color:#38bdf8;">${pt.solKw.toFixed(2)} kW</b></div>
          <div>⚡ Conso : <b class="mono" style="color:#f59e0b;">${pt.loadKw.toFixed(2)} kW</b></div>
          <div>🔌 Linky : <b class="mono" style="color:${pt.linkyKw >= 0 ? '#f59e0b' : '#a3e635'};">${pt.linkyKw >= 0 ? '+' : ''}${pt.linkyKw.toFixed(2)} kW</b></div>
          ${s.batteries > 0 ? `<div>🔋 Batterie : <b class="mono" style="color:#a855f7;">${Math.round(pt.soc)} %</b></div>` : ''}
          <div>🌡️ Intérieur : <b class="mono" style="color:#f472b6;">${pt.tin.toFixed(1)} °C</b></div>
        `;
      } else {
        s.hoverIdx = -1;
        tip.classList.add('hidden');
      }
    }

    const leftPos = (mx + 190 > rect.width) ? Math.max(8, mx - 185) : (mx + 12);
    tip.style.left = `${leftPos}px`;
    tip.style.top = '18px';
    window.drawBigChart();
  }

  canvas.addEventListener('mousemove', e => handlePointer(e.clientX));
  canvas.addEventListener('touchstart', e => {
    if (e.touches && e.touches[0]) handlePointer(e.touches[0].clientX);
  }, { passive: true });
  canvas.addEventListener('touchmove', e => {
    if (e.touches && e.touches[0]) handlePointer(e.touches[0].clientX);
  }, { passive: true });
  canvas.addEventListener('mouseleave', () => {
    window.state.hoverIdx = -1;
    tip.classList.add('hidden');
    window.drawBigChart();
  });
};
