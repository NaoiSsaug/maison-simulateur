/* ==========================================================================
   HéliHome V6.4 — Maison-Simulateur
   Contrôleur d'interface : rendu SVG animé (flux par couleur/puissance),
   soleil & ciel réalistes, tableau NF C 15-100, HC 2026 & panneau latéral
   ========================================================================== */

function setElText(id, txt) {
  const el = document.getElementById(id);
  if (el) el.textContent = txt;
}

function setElVal(id, val) {
  const el = document.getElementById(id);
  if (el && document.activeElement !== el) el.value = val;
}

function setAttr(id, attr, val) {
  const el = document.getElementById(id);
  if (el) el.setAttribute(attr, val);
}

function styleCable(id, watts, color, reverse, isDanger) {
  const el = document.getElementById(id);
  if (!el) return;
  const absW = Math.abs(watts || 0);
  if (absW < 15) {
    el.setAttribute('stroke', window.CONFIG.fluxColors.idle);
    el.setAttribute('stroke-width', '3');
    el.classList.remove('flow-anim', 'flow-rev', 'pulse-red');
    el.style.removeProperty('--spd');
    return;
  }
  const width = Math.min(7.5, Math.max(3.2, 3.0 + (absW / 1800)));
  const speedSec = Math.max(0.28, Math.min(2.2, 2.0 - (absW / 4500)));
  el.setAttribute('stroke', isDanger ? window.CONFIG.fluxColors.danger : color);
  el.setAttribute('stroke-width', width.toFixed(1));
  el.style.setProperty('--spd', `${speedSec.toFixed(2)}s`);
  el.classList.add('flow-anim');
  el.classList.toggle('flow-rev', Boolean(reverse));
  el.classList.toggle('pulse-red', Boolean(isDanger));
}

/* ---------- 1. Rendu de la scène SVG Maison & Flux Temps Réel ---------- */

window.renderHouseSvg = function () {
  const s = window.state;
  const L = s.live;
  const C = window.CONFIG.fluxColors;

  try {
    const alt = L.sunAlt;
    const isDay = alt > 0;
    const overcast = s.clouds > 75;
    let skyTop = '#050914';
    let skyBot = '#0f172a';
    if (alt > 20) {
      skyTop = overcast ? '#1e3a5f' : '#0369a1';
      skyBot = overcast ? '#475569' : '#0ea5e9';
    } else if (alt > 6) {
      skyTop = overcast ? '#1e3a5f' : '#0c4a6e';
      skyBot = overcast ? '#475569' : '#0284c7';
    } else if (isDay) {
      skyTop = '#1e293b';
      skyBot = overcast ? '#475569' : '#9a3412';
    }
    setAttr('sky-stop-1', 'stop-color', skyTop);
    setAttr('sky-stop-2', 'stop-color', skyBot);

    const sunGroup = document.getElementById('svg-sun');
    if (sunGroup) {
      if (isDay) {
        // Trajectoire centrée vers 13h (heure légale) et maintenue au-dessus du faîtage du toit
        const dayFrac = Math.max(0, Math.min(1, ((s.minutes / 60) - 6) / 14));
        const sx = 110 + dayFrac * 740;
        const sy = Math.max(28, 92 - (alt / 68) * 60);
        sunGroup.setAttribute('transform', `translate(${sx.toFixed(0)}, ${sy.toFixed(0)})`);
        sunGroup.setAttribute('opacity', Math.max(0.45, 1 - s.clouds / 145).toFixed(2));
      } else {
        sunGroup.setAttribute('opacity', '0');
      }
    }
    setAttr('svg-clouds', 'opacity', (s.clouds / 100).toFixed(2));

    const cityObj = window.CONFIG.cities[s.city] || window.CONFIG.cities.pont_audemer;
    setElText('svg-city-lbl', `${cityObj.name.toUpperCase()} · ${cityObj.lat.toFixed(2)}°N`);
    setElText('svg-weather-lbl', `${s.tempExt.toFixed(1)}°C · ${isDay ? `☀ ${Math.round(alt)}°` : '🌙 Nuit'} · ☁ ${s.clouds}%${s.dynamicWeather ? ' 🌦️' : ''}`);

    // Teinte thermique intérieure selon T_int
    let tint = 'rgba(15, 23, 42, 0.25)';
    if (s.tempInt < 16) tint = 'rgba(56, 189, 248, 0.16)';
    else if (s.tempInt < 18.5) tint = 'rgba(56, 189, 248, 0.08)';
    else if (s.tempInt > 29) tint = 'rgba(239, 68, 68, 0.22)';
    else if (s.tempInt > 25) tint = 'rgba(245, 158, 11, 0.14)';
    setAttr('house-thermal-tint', 'fill', tint);

    // Panneaux solaires dynamiques sur le toit (0 à 40)
    const pvLayer = document.getElementById('svg-panels-layer');
    if (pvLayer) {
      const count = Math.min(40, Math.max(0, s.panels));
      let html = '';
      const perRow = 10;
      const pw = 36, ph = 18, gapX = 4, gapY = 4;
      for (let i = 0; i < count; i++) {
        const row = Math.floor(i / perRow);
        const col = i % perRow;
        const rowCount = Math.min(perRow, count - row * perRow);
        const startX = 487 - ((rowCount * (pw + gapX) - gapX) / 2);
        const x = startX + col * (pw + gapX);
        const y = 144 + row * (ph + gapY);
        const activeStroke = L.solarW > 20 ? '#38bdf8' : '#334155';
        const activeFill = L.solarW > 20 ? 'url(#pv-grad)' : '#1e293b';
        html += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${pw}" height="${ph}" rx="2.5" fill="${activeFill}" stroke="${activeStroke}" stroke-width="1.2" />`;
      }
      pvLayer.innerHTML = html;
    }

    const orientTag = s.roofOrient === 'ew' ? 'Est-Ouest' : (s.roofOrient === 'flat' ? 'Plat' : 'Sud');
    setElText('svg-pv-title', `SUNPOWER ${s.panels} × 430 Wc (${orientTag})`);
    if (L.solarW === 0 && (L.solarPotentialW || 0) > 20) {
      const cutReason = !window.isEnergized() ? 'Coupé · Linky' : (!window.brkOk('b_solar') ? 'Disj. PV OFF' : '0 W');
      setElText('svg-pv-w', `0 W (${cutReason})`);
      setAttr('svg-pv-w', 'fill', '#fbbf24');
    } else {
      setElText('svg-pv-w', `${L.solarW} W`);
      setAttr('svg-pv-w', 'fill', '#38bdf8');
    }

    // Compteur Linky
    const maxVa = s.linkyKva * 1000;
    const gridAbs = Math.abs(L.gridW);
    const linkyRatio = maxVa > 0 ? Math.min(1, Math.max(0, L.gridW) / maxVa) : 0;
    const linkyDanger = !s.offGrid && (s.linkyTripped || linkyRatio >= 0.85);
    let linkyStroke = '#475569', linkyScreen = '#84cc16', linkyMode = 'VEILLE';

    if (s.offGrid) {
      linkyStroke = '#64748b'; linkyScreen = '#334155'; linkyMode = 'COUPÉ (BACKUP)';
    } else if (s.linkyTripped) {
      linkyStroke = C.danger; linkyScreen = '#ef4444'; linkyMode = 'DISJONCTÉ';
    } else if (L.gridW < -15) {
      linkyStroke = C.export; linkyScreen = '#a3e635'; linkyMode = 'EXPORT SURPLUS';
    } else if (L.gridW > 15) {
      linkyStroke = linkyDanger ? C.danger : C.import;
      linkyScreen = linkyDanger ? '#f87171' : '#facc15';
      linkyMode = linkyDanger ? 'SURCHARGE !' : 'IMPORT PAYANT';
    }

    setAttr('svg-linky-box', 'stroke', linkyStroke);
    setAttr('svg-linky-screen', 'fill', linkyScreen);
    setElText('svg-linky-va', s.offGrid ? 'OFF' : `${gridAbs} VA`);
    setElText('svg-linky-mode', linkyMode);
    setElText('svg-linky-max', `Max ${s.linkyKva} kVA`);
    setAttr('svg-linky-bar', 'width', (76 * linkyRatio).toFixed(1));
    setAttr('svg-linky-bar', 'fill', linkyDanger ? C.danger : (L.gridW < 0 ? C.export : C.import));

    // Enphase IQ Controller & Batteries IQ 5P
    let iqState = 'VEILLE';
    if (!window.isEnergized()) iqState = 'HORS TENSION';
    else if (s.offGrid) iqState = 'MODE BACKUP';
    else if (L.batGridChgW > 20) iqState = 'ARBITRAGE HC';
    else if (L.gridW < -20) iqState = 'SURPLUS → LINKY';
    else if (L.batW > 20) iqState = 'CHARGE BAT.';
    else if (L.batW < -20) iqState = 'DÉCHARGE BAT.';
    else if (L.v2hW > 20) iqState = 'ASSIST. V2H';
    else if (L.gridW > 20) iqState = 'APPOINT LINKY';

    setElText('svg-iq-state', iqState);
    const capKwh = s.batteries * 5;
    const remKwh = (s.batSoc / 100) * capKwh;
    setElText('svg-bat-title', s.batteries > 0 ? `${Math.round(s.batSoc)}% · ${remKwh.toFixed(1)} kWh` : '0 Bat. IQ 5P');
    const batTxt = s.batteries === 0
      ? 'Cliquez +'
      : (L.batW > 0 ? `+${L.batW} W (Chg)` : (L.batW < 0 ? `${L.batW} W (Déch)` : `0 W · ${(s.batteries * 3.84).toFixed(1)}kW`));
    setElText('svg-bat-w', batTxt);
    setAttr('svg-bat-w', 'fill', L.batW > 0 ? C.batCharge : (L.batW < 0 ? C.batDischarge : '#94a3b8'));

    const batH = s.batteries > 0 ? Math.max(2, (s.batSoc / 100) * 52) : 0;
    setAttr('svg-bat-fill', 'height', batH.toFixed(1));
    setAttr('svg-bat-fill', 'y', (109 + (52 - batH)).toFixed(1));
    setAttr('svg-bat-fill', 'fill', L.batW > 0 ? C.batCharge : (L.batW < 0 ? C.batDischarge : '#38bdf8'));

    // CÂBLES ANIMÉS PAR NATURE ET SENS DU FLUX
    styleCable('wire-pv-iq', L.solarW, C.solar, false, false);

    const batSat = s.batteries > 0 && Math.abs(L.batW) >= s.batteries * 3800;
    styleCable('wire-iq-bat', L.batW, L.batW >= 0 ? C.batCharge : C.batDischarge, L.batW < 0, batSat);

    const gridExport = L.gridW < -15;
    styleCable('wire-linky-iq', s.offGrid ? 0 : L.gridW, gridExport ? C.export : C.import, gridExport, linkyDanger);

    let busCol = C.solar;
    if (linkyDanger) busCol = C.danger;
    else if (L.gridW > 20 && L.solarW < 20 && L.batW >= 0 && L.v2hW <= 0) busCol = C.import;
    else if (L.batW < -20 && L.gridW <= 20) busCol = C.batDischarge;
    else if (L.v2hW > 20 && L.gridW <= 20) busCol = C.v2h;
    else if (L.gridW > 20) busCol = C.import;
    styleCable('wire-iq-house', L.loadW, busCol, false, linkyDanger);

    const evChgW = (L.brkW && L.brkW.b_ev) || 0;
    if (L.v2hW > 20) {
      styleCable('wire-house-ev', L.v2hW, C.v2h, true, false);
    } else {
      styleCable('wire-house-ev', evChgW, L.gridW > 20 ? C.import : C.solar, false, false);
    }

    // Bandeau intérieur Maison
    const effT = window.getEffectiveTargetTemp(s.minutes);
    setElText('svg-int-txt', `Int: ${s.tempInt.toFixed(1)}°C (cons. ${effT.target}°C${effT.isEco ? ' ÉCO' : ''})`);
    const dpeL = s.annualProj.dpeRes ? s.annualProj.dpeRes.letter : s.dpe;
    setElText('svg-dpe-txt', `Iso ${s.dpe} → DPE ${dpeL} · ${s.surface} m²`);
    setAttr('svg-dpe-txt', 'fill', window.CONFIG.dpeColors[dpeL] || '#34d399');

    const flags = [];
    if (s.inrushSec > 0) flags.push('⚡PIC');
    if (L.shedList && L.shedList.length > 0) flags.push('🛡️DÉLEST.');
    if (L.v2hW > 0) flags.push(`🚗V2H ${(L.v2hW / 1000).toFixed(1)}kW`);
    setElText('svg-hvac-txt', flags.length ? flags.join(' · ') : `HVAC: ${L.heatW + L.acW} W`);
    setAttr('svg-r1-line', 'opacity', s.houseType === 'etage' ? '1' : '0');

    // Cuisine : Plaques, Four, Frigo, Lave-vaisselle, Bouilloire
    const hobW = (L.brkW && L.brkW.b_hob) || 0;
    setAttr('n-hob-box', 'stroke', hobW > 0 ? '#ef4444' : '#334155');
    setElText('n-hob-w', `${s.hobRings} feu${s.hobRings > 1 ? 'x' : ''} · ${hobW} W`);
    for (let i = 1; i <= 4; i++) {
      const active = i <= s.hobRings && hobW > 0;
      setAttr(`hob-r${i}`, 'stroke', active ? '#ef4444' : '#475569');
      setAttr(`hob-r${i}`, 'fill', active ? 'rgba(239,68,68,0.35)' : 'none');
    }

    const ovenW = (L.brkW && L.brkW.b_oven) || 0;
    setAttr('n-oven-box', 'stroke', ovenW > 0 ? '#f97316' : '#334155');
    setElText('n-oven-st', ovenW > 0 ? 'Chauffe 🔥' : 'Éteint');
    setElText('n-oven-w', `${ovenW} W`);

    setAttr('n-fridge-box', 'stroke', L.fridgeW > 50 ? '#38bdf8' : '#334155');
    setElText('n-fridge-w', `${L.fridgeW} W`);

    const dwW = (L.brkW && L.brkW.b_dw) || 0;
    setAttr('n-dw-box', 'stroke', dwW > 0 ? '#38bdf8' : '#334155');
    setElText('n-dw-w', `${dwW} W`);

    const ketW = s.kettle && window.isEnergized() && window.brkOk('b_kitch') ? 2200 : 0;
    setAttr('n-kettle-box', 'stroke', ketW > 0 ? '#f59e0b' : '#334155');
    setElText('n-kettle-w', `${ketW} W`);

    // Chauffage (mono ou multi-sources avec flammes Gaz/Granulés dynamiques) & Clim
    const hOn = L.heatW > 0 || L.heatThW > 0;
    const actTypes = L.heatActiveTypes || [];
    const gasFire = hOn && (actTypes.includes('gas') || L.heatGasW > 0);
    const pelFire = hOn && (actTypes.includes('pellet') || L.heatPelletKgHr > 0);
    const onlyGas = gasFire && !pelFire && actTypes.length === 1;

    setAttr('plume-heat', 'opacity', hOn ? '1' : '0');
    setAttr('heat-body', 'fill', hOn ? (onlyGas ? '#1d4ed8' : '#ea580c') : '#334155');
    setAttr('heat-body', 'stroke', hOn ? (onlyGas ? '#60a5fa' : '#fdba74') : '#64748b');
    setAttr('heat-flames', 'opacity', pelFire ? '1' : '0');
    setAttr('heat-gas-flame', 'opacity', gasFire ? '1' : '0');

    const heatLblMap = { off: '🔥 Chauff.', elec: '⚡ Radia.', pac: '♻ PAC', gas: '🔵 Gaz', pellet: '🪵 Poêle' };
    let hLbl = heatLblMap[s.heatType] || '🔥 Chauff.';
    if (hOn && L.heatActiveSource === 'both') {
      hLbl = '🔥 Bi-énerg.';
    } else if (hOn && L.heatActiveSource === 'aux' && s.heatAuxType !== 'none') {
      hLbl = `${heatLblMap[s.heatAuxType] || '🔥'} (Rel.)`;
    } else if (!hOn && s.heatAuxType !== 'none' && s.heatAuxType !== s.heatType) {
      hLbl = `${heatLblMap[s.heatType] || '🔥'}+`;
    }
    setElText('n-heat-lbl', hLbl);
    setAttr('n-heat-box', 'stroke', hOn ? (onlyGas ? '#38bdf8' : '#fb923c') : '#334155');

    let heatWTxt = `${L.heatW} W`;
    if (gasFire && pelFire) heatWTxt = `${L.heatW}W+G/P`;
    else if (gasFire) heatWTxt = `${L.heatW}W+Gaz`;
    else if (pelFire) heatWTxt = `${L.heatW}W+Bois`;
    setElText('n-heat-w', heatWTxt);

    setAttr('n-ac-box', 'stroke', L.acW > 0 ? '#38bdf8' : '#334155');
    setAttr('plume-ac', 'opacity', L.acW > 0 ? '1' : '0');
    setElText('n-ac-w', `❄ ${L.acW} W`);

    // Salon : TV, PC, LED, Box/VMC
    const tvW = s.tv && window.isEnergized() && window.brkOk('b_multi') ? 120 : 0;
    const pcW = s.pc && window.isEnergized() && window.brkOk('b_multi') ? 250 : 0;
    const ledW = s.led && window.isEnergized() && window.brkOk('b_light') ? 120 : 0;
    const vmcWLive = s.vmc && window.isEnergized() && window.brkOk('b_light') ? (s.vmcType === 'df' ? 75 : 45) : 0;
    const baseW = (s.boxWifi && window.isEnergized() && window.brkOk('b_multi') ? 20 : 0) + vmcWLive;

    setAttr('n-tv-box', 'stroke', tvW > 0 ? '#38bdf8' : '#334155');
    setElText('n-tv-w', `${tvW} W`);
    setAttr('n-pc-box', 'stroke', pcW > 0 ? '#38bdf8' : '#334155');
    setElText('n-pc-w', `${pcW} W`);
    setAttr('n-led-box', 'stroke', ledW > 0 ? '#facc15' : '#334155');
    setElText('n-led-w', `${ledW} W`);
    setElText('n-base-w', `${baseW} W`);

    // Buanderie : Ballon ECS 200L, Lave-linge, Sèche-linge
    setAttr('n-ecs-box', 'stroke', L.ecsW > 0 ? '#f97316' : '#334155');
    setElText('n-ecs-t', `${Math.round(s.ecsTemp)}°C ${L.ecsW > 0 ? '🔥' : '✓'}`);
    setElText('n-ecs-w', `${L.ecsW} W`);

    const washW = (L.brkW && L.brkW.b_wash) || 0;
    setAttr('n-wash-box', 'stroke', washW > 0 ? '#38bdf8' : '#334155');
    setElText('n-wash-w', `${washW} W`);

    const dryW = (L.brkW && L.brkW.b_dry) || 0;
    setAttr('n-dry-box', 'stroke', dryW > 0 ? '#f59e0b' : '#334155');
    setElText('n-dry-w', `${dryW} W`);

    // Fenêtre + Volets roulants animés + flux air chaud/froid
    setAttr('svg-win-rect', 'fill', s.windowOpen ? 'rgba(56,189,248,0.22)' : '#0f172a');
    setAttr('svg-win-rect', 'stroke', s.windowOpen ? '#38bdf8' : '#64748b');

    const shClosed = s.shuttersClosed && !s.windowOpen;
    setAttr('svg-shutter-box', 'stroke', shClosed ? '#38bdf8' : '#64748b');
    setAttr('svg-shutter-curtain', 'height', shClosed ? '72' : '0');
    setAttr('svg-shutter-slats', 'opacity', shClosed ? '1' : '0');

    const winArrows = document.getElementById('svg-win-flow');
    if (winArrows) {
      winArrows.setAttribute('opacity', s.windowOpen ? '1' : '0');
      const hotIn = s.tempExt > s.tempInt;
      winArrows.querySelectorAll('path').forEach(p => {
        p.setAttribute('stroke', hotIn ? '#fb923c' : '#38bdf8');
      });
    }

    // Extérieur : Borne VE / V2H, Piscine, Jacuzzi 38°C
    setAttr('n-ev-box', 'stroke', L.v2hW > 0 ? C.v2h : (evChgW > 0 ? C.import : '#334155'));
    if (L.v2hW > 0) {
      setElText('n-ev-w', `V2H −${L.v2hW}W`);
      setAttr('n-ev-w', 'fill', C.v2h);
    } else if (evChgW > 0) {
      setElText('n-ev-w', `+${evChgW} W (${Math.round(s.evSoc)}%)`);
      setAttr('n-ev-w', 'fill', '#f59e0b');
    } else {
      setElText('n-ev-w', `${s.v2hOn ? 'V2H prêt' : 'OFF'} · ${Math.round(s.evSoc)}%`);
      setAttr('n-ev-w', 'fill', '#94a3b8');
    }

    const poolW = (L.brkW && L.brkW.b_pool) || 0;
    setAttr('n-pool-box', 'stroke', poolW > 0 ? '#38bdf8' : '#334155');
    setElText('n-pool-w', poolW > 0 ? `${poolW} W` : 'OFF');

    setAttr('n-spa-box', 'stroke', s.jacuzzi ? '#f472b6' : '#334155');
    setAttr('svg-spa-steam', 'opacity', s.jacuzzi ? '1' : '0');
    setElText('n-spa-w', s.jacuzzi ? `${s.spaTemp.toFixed(1)}°C · ${L.spaW}W` : 'OFF (38°C)');
  } catch (err) {
    console.error('Erreur renderHouseSvg:', err);
  }
};

/* ---------- 2. Rendu du Tableau Électrique NF C 15-100 & Délesteur ---------- */

window.renderDinPanel = function () {
  const s = window.state;
  const L = s.live;

  const shedBar = document.getElementById('din-shedder-module');
  if (shedBar) {
    const list = L.shedList || [];
    const active = s.shedderOn && list.length > 0;
    shedBar.className = `din-shed-bar${active ? ' shedding' : ''}`;
    shedBar.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;">
        <div style="font-size:20px;">🛡️</div>
        <div>
          <div style="font-weight:800;font-size:12.5px;color:#f8fafc;">Module Délesteur Modulaire (Rail DIN — Seuil 88% de ${s.linkyKva} kVA)</div>
          <div class="mono" style="font-size:11px;color:${active ? '#fde68a' : '#94a3b8'};">
            ${!s.shedderOn
              ? 'Désactivé — En cas de dépassement, le disjoncteur Linky saute après 1.5 s'
              : (active ? `⚡ DÉLESTAGE ACTIF : ${list.join(', ')} coupé(s) temporairement` : `✅ En veille (${Math.round(s.linkyKva * 880)} W max) — Aucun circuit délesté`)}
          </div>
        </div>
      </div>
      <button class="btn ${s.shedderOn ? 'btn-cyan' : ''}" onclick="toggleShedder()" style="padding:5px 12px;font-size:11.5px;">
        ${s.shedderOn ? 'Délesteur : ON' : 'Activer le Délesteur'}
      </button>
    `;
  }

  const agcpEl = document.getElementById('din-agcp-status');
  if (agcpEl) {
    const amps = (Math.abs(L.gridW) / 230).toFixed(1);
    const maxA = Math.round((s.linkyKva * 1000) / 230);
    agcpEl.innerHTML = `
      <div>
        <div style="font-weight:800;font-size:12.5px;">⚡ AGCP 500 mA — Disjoncteur Général</div>
        <div class="mono" style="font-size:11px;color:var(--text-muted);">${amps} A / ${maxA} A (${s.linkyKva} kVA) · ${s.offGrid ? 'Hors réseau' : (s.linkyTripped ? 'DISJONCTÉ' : 'ENEDIS')}</div>
      </div>
      <button class="btn ${s.agcpOn && !s.linkyTripped ? 'btn-green' : 'btn-red'}" onclick="toggleAGCP()">
        ${s.linkyTripped ? '🔄 Réarmer' : (s.agcpOn ? 'I — FERMÉ' : 'O — OUVERT')}
      </button>
    `;
  }

  const container = document.getElementById('din-rails-container');
  if (!container) return;

  const shedSet = new Set(L.shedList || []);
  const rowTitles = {
    0: '☀️ Rangée Production & Stockage Enphase IQ',
    1: '🔌 Rangée 1 — Différentiel 30 mA Type A (63 A)',
    2: '🔥 Rangée 2 — Différentiel 30 mA Type AC (63 A)',
    3: '🏠 Rangée 3 — Différentiel 30 mA Type AC (40 A)'
  };

  let html = '';
  [0, 1, 2, 3].forEach(rowNum => {
    const brks = Object.entries(s.breakers).filter(([, b]) => b.row === rowNum);
    let modsHtml = '';

    if (rowNum > 0) {
      const rcd = s.rcds[rowNum];
      const rState = rcd.tripped ? 'tripped' : (rcd.on ? 'on' : 'off');
      modsHtml += `
        <div class="din-mod rcd ${rState}" onclick="toggleRcd(${rowNum})">
          <div class="din-mod-hd">
            <span style="color:var(--cyan);">DDR 30mA</span>
            <button class="btn-test-t" title="Tester le différentiel" onclick="event.stopPropagation(); testRcd(${rowNum});">T</button>
          </div>
          <div style="font-size:10px;color:var(--text-muted);line-height:1.25;">${rcd.name}</div>
          <div class="din-switch ${rState}">${rcd.tripped ? 'DÉCLENCHÉ' : (rcd.on ? 'ON' : 'OFF')}</div>
        </div>
      `;
    }

    brks.forEach(([id, b]) => {
      const w = (L.brkW && L.brkW[id]) || 0;
      const a = (w / 230).toFixed(1);
      const isShed = shedSet.has(b.name) || (id === 'b_ev' && shedSet.has('Borne VE'))
        || (id === 'b_ecs' && shedSet.has('Chauffe-eau')) || (id === 'b_spa' && shedSet.has('Jacuzzi'));
      const bState = b.tripped ? 'tripped' : (b.on ? (isShed ? 'shed' : 'on') : 'off');
      modsHtml += `
        <div class="din-mod ${bState}" onclick="toggleBrk('${id}')">
          <div class="din-mod-hd">
            <span class="mono" style="color:#e2e8f0;">${b.lbl}</span>
            <span class="mono" style="color:${w > 0 ? '#38bdf8' : '#64748b'};">${a} A</span>
          </div>
          <div style="font-size:10.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${b.name}</div>
          <div class="mono" style="font-size:10px;color:${isShed ? '#fbbf24' : 'var(--text-muted)'};">${isShed ? '🛡️ DÉLESTÉ' : `${w} W`}</div>
          <div class="din-switch ${b.tripped ? 'tripped' : (b.on ? 'on' : 'off')}">${b.tripped ? 'SURCH.' : (b.on ? 'I' : 'O')}</div>
        </div>
      `;
    });

    html += `
      <div class="din-rail-row">
        <div class="din-rail-title"><span>${rowTitles[rowNum]}</span></div>
        <div class="din-modules">${modsHtml}</div>
      </div>
    `;
  });

  container.innerHTML = html;
};

/* ---------- 3. Rendu du widget DPE Officiel ---------- */

window.renderDpeWidget = function () {
  const R = window.state.annualProj.dpeRes;
  if (!R) return;

  const bFin = document.getElementById('dpe-badge-final');
  const bGes = document.getElementById('dpe-badge-ges');
  if (!bFin || !bGes) return;

  bFin.textContent = R.letter;
  bFin.style.background = window.CONFIG.dpeColors[R.letter];
  bFin.style.color = R.letter === 'D' ? '#0f172a' : '#fff';

  bGes.textContent = R.gesLetter;
  bGes.style.background = window.CONFIG.dpeColors[R.gesLetter];
  bGes.style.color = R.gesLetter === 'D' ? '#0f172a' : '#fff';

  setElText('dpe-ep-txt', `${Math.round(R.epPerM2)} kWh_ep/m²/an`);
  setElText('dpe-ges-txt', `${R.gesPerM2.toFixed(1)} kgCO₂/m²/an`);
  setElText('dpe-limit-note', `Critère limitant : ${R.limiting} (Énergie ${R.epLetter} / Climat ${R.gesLetter}). Hors four, VE, piscine & jacuzzi.`);

  let epHtml = '', gesHtml = '';
  window.CONFIG.dpeLetters.forEach((ltr, idx) => {
    const w = 34 + idx * 10;
    const col = window.CONFIG.dpeColors[ltr];
    const tc = ltr === 'D' ? '#0f172a' : '#fff';
    epHtml += `<div class="dpe-bar-row"><div class="dpe-pill ${ltr === R.epLetter ? 'active' : 'dim'}" style="width:${w}%;background:${col};color:${tc};">${ltr}</div></div>`;
    gesHtml += `<div class="dpe-bar-row"><div class="dpe-pill ${ltr === R.gesLetter ? 'active' : 'dim'}" style="width:${w}%;background:${col};color:${tc};">${ltr}</div></div>`;
  });
  const epBars = document.getElementById('dpe-ep-bars');
  const gesBars = document.getElementById('dpe-ges-bars');
  if (epBars) epBars.innerHTML = epHtml;
  if (gesBars) gesBars.innerHTML = gesHtml;
};

/* ---------- 4. Synchronisation Barre Supérieure & Panneau Latéral ---------- */

window.renderSidebar = function () {
  const s = window.state;
  const L = s.live;

  setElText('clock-display', window.formatClock(s.minutes));
  setElVal('rng-time', Math.floor(s.minutes));
  setElVal('inp-date', s.dateStr);
  setElVal('sel-city', s.city);
  setElVal('sel-speed', s.speed);
  setElText('play-ico', s.playing ? '⏸' : '▶');
  setElText('play-txt', s.playing ? 'Pause' : 'Simuler');

  const btnFamTop = document.getElementById('btn-family-top');
  if (btnFamTop) {
    btnFamTop.className = `btn ${s.familyMode ? 'btn-cyan' : ''}`;
    btnFamTop.textContent = s.familyMode ? `👨‍👩‍👧‍👦 Famille (${s.adults}A+${s.children}E)` : '👨‍👩‍👧‍👦 Vie normale';
  }

  const ab = document.getElementById('alert-banner');
  if (ab) {
    if (s.linkyTripped) {
      ab.classList.add('show');
      setElText('alert-msg', s.lastTripReason === 'inrush_linky'
        ? `⚡ PIC DE REDÉMARRAGE À FROID (×1.35) — Linky > ${s.linkyKva} kVA ! Coupez des charges avant de réarmer.`
        : `⚡ DISJONCTION LINKY — Soutirage > ${s.linkyKva} kVA ! Activez le Délesteur ou coupez une charge puis réarmez.`);
    } else if (s.backupTripped) {
      ab.classList.add('show');
      setElText('alert-msg', s.lastTripReason === 'inrush_backup'
        ? `⚡ PIC DE REDÉMARRAGE BACKUP (×1.35) — Délestez circuit par circuit avant de réarmer !`
        : `⚡ SURCHARGE BACKUP ENPHASE — Demande > ${(s.batteries * 3.84).toFixed(2)} kW. Délestez puis réarmez !`);
    } else {
      ab.classList.remove('show');
    }
  }

  // Onglet 1 : Famille & Appareils
  const bFam = document.getElementById('btn-family-card');
  if (bFam) {
    bFam.textContent = s.familyMode ? 'ACTIVE' : 'OFF';
    bFam.className = `btn ${s.familyMode ? 'btn-cyan' : ''}`;
  }
  setElVal('inp-adults', s.adults);
  setElVal('inp-children', s.children);
  setElText('lbl-fam-activity', s.familyMode ? s.familyActivity : 'Désactivée (contrôle manuel)');

  setElVal('sel-ecs-type', s.ecsType);
  setElVal('sel-ecs-pilot', s.ecsPilot);
  setElVal('inp-ecsTarget', s.ecsTarget);
  setElText('lbl-ecs-live', `${s.ecsTemp.toFixed(1)} °C (${L.ecsW > 0 ? `Chauffe ${L.ecsW} W` : 'En veille 0 W'})`);
  const ecsHint = document.getElementById('lbl-ecs-hint');
  if (ecsHint) {
    if (s.ecsTarget < 50) { ecsHint.textContent = '⚠ Risque légionelle (< 50°C)'; ecsHint.style.color = '#f87171'; }
    else if (s.ecsTarget <= 58) { ecsHint.textContent = '✅ Optimal (anti-légionelle & anti-calcaire)'; ecsHint.style.color = '#34d399'; }
    else { ecsHint.textContent = '⚠ Accélère l’entartrage (> 58°C)'; ecsHint.style.color = '#fbbf24'; }
  }

  setElVal('sel-hob', s.hobRings);
  const toggles = [
    ['oven', 'btn-oven'], ['dishwasher', 'btn-dw'], ['kettle', 'btn-kettle'],
    ['washer', 'btn-washer'], ['dryer', 'btn-dryer'], ['pool', 'btn-pool'],
    ['jacuzzi', 'btn-spa'], ['fridge', 'btn-fridge'], ['boxWifi', 'btn-box'],
    ['vmc', 'btn-vmc'], ['tv', 'btn-tv'], ['pc', 'btn-pc'], ['led', 'btn-led'],
    ['acOn', 'btn-ac']
  ];
  toggles.forEach(([key, btnId]) => {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    btn.textContent = s[key] ? 'ON' : 'OFF';
    btn.className = `btn ${s[key] ? 'btn-cyan' : ''}`;
  });

  setElVal('sel-ev', s.evMode);
  setElVal('sel-ev-pilot', s.evPilot);
  const bV2h = document.getElementById('btn-v2h');
  if (bV2h) {
    bV2h.textContent = s.v2hOn ? 'ON' : 'OFF';
    bV2h.className = `btn ${s.v2hOn ? 'btn-cyan' : ''}`;
  }
  setElVal('inp-evSoc', Math.round(s.evSoc));
  const v2hTxt = document.getElementById('v2h-status-txt');
  if (v2hTxt) {
    const kwhEv = (s.evSoc / 100) * 60;
    if (L.v2hW > 0) {
      v2hTxt.style.color = '#38bdf8';
      v2hTxt.textContent = `⚡ Injection V2H : −${L.v2hW} W (${kwhEv.toFixed(1)} kWh restants)`;
    } else if (L.brkW && L.brkW.b_ev > 0) {
      v2hTxt.style.color = '#f59e0b';
      v2hTxt.textContent = `🔌 Charge VE : +${L.brkW.b_ev} W (${kwhEv.toFixed(1)} / 60 kWh)`;
    } else {
      v2hTxt.style.color = 'var(--text-muted)';
      v2hTxt.textContent = `${kwhEv.toFixed(1)} kWh stockés (≈ ${(kwhEv / 5).toFixed(1)} batteries IQ 5P)`;
    }
  }
  setElText('lbl-spa-live', s.jacuzzi ? `${s.spaTemp.toFixed(1)} °C · ${L.spaW} W` : 'Désactivé (consigne fixe 38 °C)');
  setElText('lbl-vmc-item', s.vmcType === 'df' ? '💨 VMC Double Flux (75 W · récup. 80%)' : '💨 VMC Simple Flux (45 W)');

  // Onglet 2 : Thermique & DPE
  setElVal('sel-dpe', s.dpe);
  setElVal('sel-house-type', s.houseType);
  setElVal('inp-surface', s.surface);
  setElVal('sel-vmc-type', s.vmcType);
  const bWin = document.getElementById('btn-win');
  if (bWin) {
    bWin.textContent = s.windowOpen ? 'OUVERTE' : 'FERMÉE';
    bWin.className = `btn ${s.windowOpen ? 'btn-amber' : ''}`;
  }
  const bShut = document.getElementById('btn-shutters');
  if (bShut) {
    bShut.textContent = s.shuttersClosed ? 'FERMÉS (−75% ☀)' : 'OUVERTS';
    bShut.className = `btn ${s.shuttersClosed ? 'btn-cyan' : ''}`;
  }

  setElVal('sel-thermo-mode', s.thermoMode);
  setElVal('inp-tempTarget', s.tempTarget);
  setElVal('inp-tempEco', s.tempEco);
  document.getElementById('row-temp-eco')?.classList.toggle('hidden', s.thermoMode === 'fixed');
  const effNow = window.getEffectiveTargetTemp(s.minutes);
  const badgeEco = document.getElementById('lbl-thermo-badge');
  if (badgeEco) {
    badgeEco.textContent = effNow.isEco ? `ÉCO ${effNow.target}°C` : `CONFORT ${effNow.target}°C`;
    badgeEco.style.borderColor = effNow.isEco ? 'rgba(16,185,129,0.5)' : 'rgba(56,189,248,0.45)';
    badgeEco.style.color = effNow.isEco ? '#6ee7b7' : '#bae6fd';
  }

  setElVal('inp-tempExt', Math.round(s.tempExt));
  setElVal('inp-clouds', s.clouds);
  const chkAuto = document.getElementById('chk-auto-ext');
  if (chkAuto) chkAuto.checked = s.autoTemp;
  const bDynW = document.getElementById('btn-dyn-weather');
  if (bDynW) {
    bDynW.textContent = s.dynamicWeather ? 'ACTIVE 🌦️' : 'OFF';
    bDynW.className = `btn ${s.dynamicWeather ? 'btn-cyan' : ''}`;
  }
  setElVal('sel-heat', s.heatType);
  setElVal('sel-heat-aux', s.heatAuxType);
  setElVal('sel-heat-aux-mode', s.heatAuxMode);
  document.getElementById('row-heat-aux-mode')?.classList.toggle('hidden', s.heatAuxType === 'none' || s.heatAuxType === s.heatType);
  setElVal('sel-dpe-rule', s.dpeRule);

  setElText('tel-env', `${L.envW >= 0 ? '−' : '+'}${Math.abs(L.envW)} W`);
  setElText('tel-vmc-save', L.vmcSaveW !== 0 ? `+${Math.abs(L.vmcSaveW)} W économisés` : (s.vmcType === 'df' ? '0 W' : 'Simple Flux'));
  setElText('tel-win', `${L.winW >= 0 ? '−' : '+'}${Math.abs(L.winW)} W`);
  setElText('tel-solgain', `+${L.solGainW} W${s.shuttersClosed && !s.windowOpen ? ' (volets)' : ''}`);
  setElText('tel-cop', L.copTxt);

  window.renderDpeWidget();

  // Onglet 3 : Solaire, Smart Grid & €
  setElVal('inp-panels', s.panels);
  setElVal('sel-orient', s.roofOrient);
  setElVal('inp-batteries', s.batteries);
  setElVal('inp-batSoc', Math.round(s.batSoc));
  setElVal('inp-batKwh', ((s.batSoc / 100) * s.batteries * 5).toFixed(1));
  setElVal('sel-kva', s.linkyKva);

  const bk = document.getElementById('btn-backup');
  if (bk) {
    bk.textContent = s.offGrid ? '⚡ Coupure Active — Revenir sur ENEDIS' : '⚡ Coupure Réseau ENEDIS (Mode Backup)';
    bk.className = s.offGrid ? 'btn btn-red' : 'btn btn-amber';
  }

  setElVal('sel-tariff-smart', s.tariff);
  setElVal('sel-hc-profile', s.hcProfile);
  const curPrice = window.getSmartPrice(s.minutes, undefined, s.dateStr);
  const hcNow = window.isHcHour(s.minutes, s.dateStr);
  const hcTag = hcNow ? 'HC' : 'HP';
  const lblP = document.getElementById('lbl-live-price');
  if (lblP) {
    lblP.textContent = `${curPrice.toFixed(3)} €/kWh (${s.tariff === 'base' ? 'Base' : hcTag})`;
    lblP.style.color = curPrice > 0.40 ? '#f87171' : (curPrice < 0.17 ? '#34d399' : '#fbbf24');
  }

  const boxHcProf = document.getElementById('box-hc-profile');
  if (boxHcProf) {
    boxHcProf.classList.toggle('hidden', s.tariff === 'base');
    const selHc = document.getElementById('sel-hc-profile');
    if (selHc) selHc.disabled = s.tariff === 'tempo';
    if (typeof window.getHcWindows === 'function') {
      const hcInfo = window.getHcWindows(s.dateStr);
      const lblHc = document.getElementById('lbl-hc-schedule');
      if (lblHc) {
        lblHc.textContent = `${hcInfo.label} · En cours : ${hcNow ? '🟢 HC' : '🟠 HP'}`;
        lblHc.style.color = hcNow ? '#6ee7b7' : '#cbd5e1';
      }
    }
  }

  const boxTempo = document.getElementById('box-tempo-days');
  if (boxTempo) {
    boxTempo.classList.toggle('hidden', s.tariff !== 'tempo');
    ['blue', 'white', 'red'].forEach(c => {
      const b = document.getElementById(`tbtn-${c}`);
      if (b) b.className = `tempo-btn${s.tempoColor === c ? ` active-${c}` : ''}`;
    });
  }

  const bHc = document.getElementById('btn-bat-hc');
  if (bHc) {
    bHc.textContent = s.batGridChargeHC ? 'ON' : 'OFF';
    bHc.className = `btn ${s.batGridChargeHC ? 'btn-cyan' : ''}`;
  }
  const bShed = document.getElementById('btn-shedder');
  if (bShed) {
    bShed.textContent = s.shedderOn ? 'ON' : 'OFF';
    bShed.className = `btn ${s.shedderOn ? 'btn-cyan' : ''}`;
  }
  const shedBox = document.getElementById('shed-status-txt');
  if (shedBox) {
    const list = L.shedList || [];
    if (!s.shedderOn) {
      shedBox.className = 'shed-badge';
      shedBox.textContent = 'Délesteur inactif — Risque de disjonction Linky';
    } else if (list.length > 0) {
      shedBox.className = 'shed-badge active';
      shedBox.textContent = `⚡ Délestage actif : ${list.join(', ')}`;
    } else {
      shedBox.className = 'shed-badge';
      shedBox.textContent = `✅ Actif en veille (seuil ${(s.linkyKva * 0.88).toFixed(2)} kVA)`;
    }
  }

  ['day', 'month', 'year'].forEach(p => {
    const el = document.getElementById(`bp-${p}`);
    if (el) el.classList.toggle('active', s.bilanPeriod === p);
  });
  setElVal('sel-bilan-mode', s.bilanMode);

  const dp = window.getDateParts(s.dateStr);
  let d, scopeTxt, dec = 1, daysFrac = 1 / 365;
  if (s.bilanMode === 'sim') {
    if (s.bilanPeriod === 'day') {
      d = s.daily; dec = 2; daysFrac = 1 / 365;
      scopeTxt = `Cumul du ${window.formatDateFR(s.dateStr)}`;
    } else if (s.bilanPeriod === 'month') {
      d = s.monthly; dec = 1; daysFrac = s.monthly.days / 365;
      scopeTxt = `Cumul ${window.MONTH_NAMES[dp.m]} ${dp.y} (${s.monthly.days} j simulé${s.monthly.days > 1 ? 's' : ''})`;
    } else {
      d = s.yearly; dec = 1; daysFrac = s.yearly.days / 365;
      scopeTxt = `Cumul Année ${dp.y} (${s.yearly.days} j simulé${s.yearly.days > 1 ? 's' : ''})`;
    }
  } else {
    if (s.bilanPeriod === 'day') {
      d = s.series24hTot; dec = 1; daysFrac = 1 / 365;
      scopeTxt = `Projection 24h · ${window.formatDateFR(s.dateStr)}`;
    } else if (s.bilanPeriod === 'month') {
      const mp = s.annualProj.months[dp.m] || s.series24hTot;
      d = mp; dec = 0; daysFrac = (mp.days || 30) / 365;
      scopeTxt = `Projection mois complet · ${window.MONTH_NAMES[dp.m]} ${dp.y} (${mp.days || 30} j)`;
    } else {
      d = s.annualProj.yearTot; dec = 0; daysFrac = 1;
      scopeTxt = `Projection année complète · ${dp.y} (365 j)`;
    }
  }

  const autoC = d.solarKwh > 0.01 ? Math.min(100, ((d.solarKwh - d.exportKwh) / d.solarKwh) * 100) : 0;
  const auton = d.loadKwh > 0.01 ? Math.max(0, Math.min(100, ((d.loadKwh - d.importKwh) / d.loadKwh) * 100)) : 100;
  const brk = window.calcNetCostBreakdown(d, daysFrac);
  const dFmt = dec === 0 ? 0 : 2;

  setElText('b-scope-lbl', scopeTxt);
  setElText('b-auto', `${Math.round(autoC)} %`);
  setElText('b-auton', `${Math.round(auton)} %`);
  setElText('b-sol', `${d.solarKwh.toFixed(dec)} kWh`);
  setElText('b-load', `${d.loadKwh.toFixed(dec)} kWh`);
  setElText('b-imp', `${d.importKwh.toFixed(dec)} kWh`);
  setElText('b-exp', `${d.exportKwh.toFixed(dec)} kWh (+${brk.expRev.toFixed(dFmt)}€)`);

  const fuelBox = document.getElementById('box-b-fuel');
  if (fuelBox) {
    const hasGas = (d.gasKwh || 0) > 0.05;
    const hasPel = (d.pelletKg || 0) > 0.05;
    if (hasGas || hasPel) {
      fuelBox.style.display = 'block';
      if (hasGas && hasPel) {
        const sacs = d.pelletKg / 15;
        setElText('b-fuel-lbl', '🔵 Gaz + 🪵 Granulés (Bi-énergie)');
        setElText('b-fuel-val', `Gaz ${d.gasKwh.toFixed(dec)} kWh (${brk.gasCost.toFixed(dFmt)}€) · Bois ${d.pelletKg.toFixed(dec)} kg / ${sacs.toFixed(1)} sacs (${brk.pelletCost.toFixed(dFmt)}€)`);
      } else if (hasGas) {
        setElText('b-fuel-lbl', '🔵 Consommation Gaz');
        setElText('b-fuel-val', `${d.gasKwh.toFixed(dec)} kWh (${brk.gasCost.toFixed(dFmt)} €)`);
      } else {
        const sacs = d.pelletKg / 15;
        setElText('b-fuel-lbl', '🪵 Granulés bois');
        setElText('b-fuel-val', `${d.pelletKg.toFixed(dec)} kg · ${sacs.toFixed(1)} sacs (${brk.pelletCost.toFixed(dFmt)} €)`);
      }
    } else {
      fuelBox.style.display = 'none';
    }
  }

  setElText('b-cost', `${brk.net.toFixed(dFmt)} €`);
  setElText('b-cost-detail',
    `Élec ${brk.elecCost.toFixed(dFmt)}€ · Abon. ${(brk.subElec + brk.subGas).toFixed(dFmt)}€`
    + (brk.gasCost + brk.pelletCost > 0.01 ? ` · Combust. ${(brk.gasCost + brk.pelletCost).toFixed(dFmt)}€` : '')
    + (brk.expRev > 0.01 ? ` · OA −${brk.expRev.toFixed(dFmt)}€` : ''));

  setElVal('inp-sellPrice', s.sellPrice);
  setElVal('inp-gasPrice', s.gasPrice);
  setElVal('inp-pelletPrice', s.pelletPrice);
  setElVal('inp-pvCost', s.pvUnitCost);
  setElVal('inp-batCost', s.batUnitCost);
  setElText('lbl-bag-eur', `${(s.pelletPrice * 15).toFixed(1)}€`);

  const capex = s.panels * s.pvUnitCost + s.batteries * s.batUnitCost;
  const curYrNet = window.calcNetCostBreakdown(s.annualProj.yearTot, 1).net;
  const saveYr = Math.max(0, s.annualProj.baselineNetYr - curYrNet);
  setElText('roi-capex', `${capex.toLocaleString('fr-FR')} €`);
  setElText('roi-save', `+${Math.round(saveYr)} €/an`);
  setElText('roi-years', capex === 0
    ? 'Aucun matériel solaire/batterie'
    : (saveYr > 15 ? `${(capex / saveYr).toFixed(1)} ans` : '> 50 ans (non rentable)'));
};

/* ---------- 5. Synchronisation globale ---------- */

window.syncAll = function () {
  if (typeof window.stepPhysics === 'function') window.stepPhysics(0);
  if (typeof window.compute24hSeries === 'function') window.compute24hSeries();
  window.renderHouseSvg();
  window.renderSidebar();
  window.renderDinPanel();
  if (typeof window.drawMiniChart === 'function') window.drawMiniChart();
  if (window.state.view === 'chart' && typeof window.drawBigChart === 'function') window.drawBigChart();
};

/* ---------- 6. Actions & Interactions utilisateur ---------- */

window.switchView = function (v) {
  window.state.view = v;
  ['house', 'panel', 'chart'].forEach(id => {
    document.getElementById(`view-${id}`)?.classList.toggle('hidden', id !== v);
    document.getElementById(`vtab-${id}`)?.classList.toggle('active', id === v);
  });
  if (v === 'chart') {
    if (typeof window.compute24hSeries === 'function') window.compute24hSeries();
    if (typeof window.drawBigChart === 'function') window.drawBigChart();
  } else if (v === 'panel') {
    window.renderDinPanel();
  } else if (typeof window.drawMiniChart === 'function') {
    window.drawMiniChart();
  }
};

window.switchTab = function (t) {
  window.state.activeTab = t;
  ['apps', 'therm', 'energy'].forEach(id => {
    document.getElementById(`tab-${id}`)?.classList.toggle('hidden', id !== t);
    document.getElementById(`stab-${id}`)?.classList.toggle('active', id === t);
  });
};

window.toggleMiniChart = function () {
  const s = window.state;
  s.miniChartOpen = !s.miniChartOpen;
  document.getElementById('mini-chart-body')?.classList.toggle('hidden', !s.miniChartOpen);
  setElText('btn-toggle-mini', s.miniChartOpen ? '▾ Réduire' : '▸ Afficher le graphique');
  if (s.miniChartOpen && typeof window.drawMiniChart === 'function') window.drawMiniChart();
};

window.setChartMode = function (mode) {
  window.state.chartMode = mode;
  window.state.hoverIdx = -1;
  document.getElementById('cm-24h')?.classList.toggle('active', mode === '24h');
  document.getElementById('cm-year')?.classList.toggle('active', mode === 'year');
  document.getElementById('chart-24h-checks')?.classList.toggle('hidden', mode !== '24h');
  document.getElementById('big-chart-tooltip')?.classList.add('hidden');
  if (typeof window.updateChartKpis === 'function') window.updateChartKpis();
  if (typeof window.drawBigChart === 'function') window.drawBigChart();
};

window.setBilanPeriod = function (p) {
  window.state.bilanPeriod = p;
  window.renderSidebar();
};

window.togglePlay = function () {
  window.state.playing = !window.state.playing;
  window.renderSidebar();
};

window.toggleFamilyMode = function () {
  window.state.familyMode = !window.state.familyMode;
  window.state.projCacheKey = '';
  window.syncAll();
};

window.stepVal = function (key, delta, min, max) {
  const s = window.state;
  const prevBat = s.batteries;
  s[key] = Math.max(min, Math.min(max, Math.round((Number(s[key]) || 0) + delta)));
  if (key === 'tempExt') s.autoTemp = false;
  if (key === 'clouds') s.dynamicWeather = false;
  if (key === 'batteries' && prevBat === 0 && s.batteries > 0 && s.batSoc <= 0) s.batSoc = 50;
  s.projCacheKey = '';
  window.syncAll();
};

window.setVal = function (key, val, min, max) {
  const n = Number(val);
  if (!Number.isNaN(n)) {
    const prevBat = window.state.batteries;
    window.state[key] = Math.max(min, Math.min(max, Math.round(n)));
    if (key === 'tempExt') window.state.autoTemp = false;
    if (key === 'clouds') window.state.dynamicWeather = false;
    if (key === 'batteries' && prevBat === 0 && window.state.batteries > 0 && window.state.batSoc <= 0) window.state.batSoc = 50;
  }
  window.state.projCacheKey = '';
  window.syncAll();
};

window.setFloatVal = function (key, val, min, max) {
  const n = Number(val);
  if (!Number.isNaN(n)) window.state[key] = Math.max(min, Math.min(max, n));
  window.state.projCacheKey = '';
  window.syncAll();
};

window.setBatKwh = function (val) {
  const s = window.state;
  const cap = s.batteries * 5;
  const n = Number(val);
  if (cap > 0 && !Number.isNaN(n)) {
    s.batSoc = Math.max(0, Math.min(100, (n / cap) * 100));
  }
  window.syncAll();
};

window.cycleHob = function () {
  window.state.hobRings = (window.state.hobRings + 1) % 5;
  window.state.projCacheKey = '';
  window.syncAll();
};

window.cycleEV = function () {
  const arr = ['off', '3700', '7400'];
  window.state.evMode = arr[(arr.indexOf(window.state.evMode) + 1) % 3];
  window.state.projCacheKey = '';
  window.syncAll();
};

window.cycleHeatQuick = function () {
  const arr = ['off', 'elec', 'pac', 'gas', 'pellet'];
  window.state.heatType = arr[(arr.indexOf(window.state.heatType) + 1) % 5];
  window.state.projCacheKey = '';
  window.syncAll();
};

window.toggleBool = function (k) {
  window.state[k] = !window.state[k];
  window.state.projCacheKey = '';
  window.syncAll();
};

window.setTariffSmart = function (v) {
  window.state.tariff = v;
  window.state.projCacheKey = '';
  window.syncAll();
};

window.setHcProfile = function (v) {
  window.state.hcProfile = v;
  window.state.projCacheKey = '';
  window.syncAll();
};

window.setTempoColor = function (c) {
  window.state.tempoColor = c;
  window.state.projCacheKey = '';
  window.syncAll();
};

window.toggleBatGridHC = function () {
  window.state.batGridChargeHC = !window.state.batGridChargeHC;
  window.state.projCacheKey = '';
  window.syncAll();
};

window.toggleShedder = function () {
  window.state.shedderOn = !window.state.shedderOn;
  window.state.projCacheKey = '';
  window.syncAll();
};

window.toggleV2h = function () {
  window.state.v2hOn = !window.state.v2hOn;
  window.state.projCacheKey = '';
  window.syncAll();
};

window.toggleWindow = function () {
  const s = window.state;
  s.windowOpen = !s.windowOpen;
  if (s.windowOpen) s.shuttersClosed = false;
  s.projCacheKey = '';
  window.syncAll();
};

window.toggleShutters = function () {
  const s = window.state;
  s.shuttersClosed = !s.shuttersClosed;
  if (s.shuttersClosed) s.windowOpen = false;
  s.projCacheKey = '';
  window.syncAll();
};

window.toggleDynamicWeather = function () {
  const s = window.state;
  s.dynamicWeather = !s.dynamicWeather;
  if (s.dynamicWeather) s.autoTemp = true;
  window.syncAll();
};

window.takeShower = function () {
  window.state.ecsTemp = Math.max(10, window.state.ecsTemp - 5);
  window.syncAll();
};

window.toggleBackup = function () {
  const s = window.state;
  s.offGrid = !s.offGrid;
  s.backupTripped = false;
  s.inrushSec = s.offGrid ? 1.5 : 0;
  window.syncAll();
};

window.toggleAGCP = function () {
  const s = window.state;
  if (s.linkyTripped) {
    window.resetTrips();
  } else {
    s.agcpOn = !s.agcpOn;
    if (s.agcpOn) s.inrushSec = 2.0;
    window.syncAll();
  }
};

window.toggleRcd = function (r) {
  const x = window.state.rcds[r];
  if (!x) return;
  if (x.tripped) { x.tripped = false; x.on = true; }
  else x.on = !x.on;
  window.syncAll();
};

window.testRcd = function (r) {
  const x = window.state.rcds[r];
  if (!x) return;
  x.tripped = true;
  x.on = false;
  window.syncAll();
};

window.toggleBrk = function (id) {
  const b = window.state.breakers[id];
  if (!b) return;
  if (b.tripped) { b.tripped = false; b.on = true; }
  else b.on = !b.on;
  window.syncAll();
};

window.resetTrips = function () {
  const s = window.state;
  const wasTripped = s.linkyTripped || s.backupTripped || !s.agcpOn;
  s.linkyTripped = false;
  s.backupTripped = false;
  s.agcpOn = true;
  s.overloadSec = 0;
  s.lastTripReason = '';
  if (wasTripped) s.inrushSec = 2.0;
  window.syncAll();
};

window.resetDaily = function () {
  const s = window.state;
  s.simDays = 0;
  s.pelletKg = 0;
  s.gasKwhLive = 0;
  s.daily = { solarKwh: 0, loadKwh: 0, importKwh: 0, exportKwh: 0, gasKwh: 0, pelletKg: 0, elecCost: 0 };
  s.monthly = { solarKwh: 0, loadKwh: 0, importKwh: 0, exportKwh: 0, gasKwh: 0, pelletKg: 0, elecCost: 0, days: 1 };
  s.yearly = { solarKwh: 0, loadKwh: 0, importKwh: 0, exportKwh: 0, gasKwh: 0, pelletKg: 0, elecCost: 0, days: 1 };
  window.syncAll();
};