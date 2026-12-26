/* ==========================================================================
   HéliHome V6.1 — Maison-Simulateur
   Contrôleur d'interface : rendu SVG animé (flux par couleur/puissance),
   tableau électrique NF C 15-100 + Délesteur, panneau latéral & actions
   ========================================================================== */

/* ---------- Utilitaires de mise à jour DOM & SVG ---------- */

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

/**
 * Configure un câble SVG animé : couleur, vitesse proportionnelle à la puissance,
 * inversion éventuelle du sens de circulation et pulsation rouge en surcharge.
 */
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
    // 1. Ciel dynamique & position du soleil selon la hauteur solaire
    const alt = L.sunAlt;
    const isDay = alt > 0;
    const skyTop = alt > 18 ? '#0b3c6e' : (alt > 0 ? '#1e293b' : '#050914');
    const skyBot = alt > 18 ? '#0e7490' : (alt > 0 ? '#475569' : '#0f172a');
    setAttr('sky-stop-1', 'stop-color', skyTop);
    setAttr('sky-stop-2', 'stop-color', skyBot);

    const sunGroup = document.getElementById('svg-sun');
    if (sunGroup) {
      if (isDay) {
        const dayFrac = Math.max(0, Math.min(1, ((s.minutes / 60) - 5) / 15));
        const sx = 120 + dayFrac * 700;
        const sy = Math.max(36, 170 - (alt / 68) * 130);
        sunGroup.setAttribute('transform', `translate(${sx.toFixed(0)}, ${sy.toFixed(0)})`);
        sunGroup.setAttribute('opacity', Math.max(0.25, 1 - s.clouds / 120).toFixed(2));
      } else {
        sunGroup.setAttribute('opacity', '0');
      }
    }
    setAttr('svg-clouds', 'opacity', (s.clouds / 100).toFixed(2));

    // HUD Météo & Localisation
    const cityObj = window.CONFIG.cities[s.city] || window.CONFIG.cities.pont_audemer;
    setElText('svg-city-lbl', `${cityObj.name.toUpperCase()} · ${cityObj.lat.toFixed(2)}°N`);
    setElText('svg-weather-lbl', `${s.tempExt.toFixed(1)}°C · ${isDay ? `☀ ${Math.round(alt)}°` : '🌙 Nuit'} · ☁ ${s.clouds}%`);

    // 2. Teinte thermique intérieure de la maison selon T_int
    let tint = 'rgba(15, 23, 42, 0.25)';
    if (s.tempInt < 16) tint = 'rgba(56, 189, 248, 0.16)';
    else if (s.tempInt < 18.5) tint = 'rgba(56, 189, 248, 0.08)';
    else if (s.tempInt > 29) tint = 'rgba(239, 68, 68, 0.22)';
    else if (s.tempInt > 25) tint = 'rgba(245, 158, 11, 0.14)';
    setAttr('house-thermal-tint', 'fill', tint);

    // 3. Panneaux solaires dynamiques sur le toit (jusqu'à 40)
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
    setElText('svg-pv-w', `${L.solarW} W`);

    // 4. Compteur Linky (gauche)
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

    // 5. Enphase IQ Controller & Batteries IQ 5P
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
    setElText('svg-bat-title', s.batteries > 0 ? `${Math.round(s.batSoc)}% · ${remKwh.toFixed(1)} kWh` : '0 Batterie IQ 5P');
    const batTxt = s.batteries === 0
      ? 'Cliquez + pour ajouter'
      : (L.batW > 0 ? `+${L.batW} W (Charge)` : (L.batW < 0 ? `${L.batW} W (Déch.)` : `0 W · Max ${(s.batteries * 3.84).toFixed(1)}kW`));
    setElText('svg-bat-w', batTxt);
    setAttr('svg-bat-w', 'fill', L.batW > 0 ? C.batCharge : (L.batW < 0 ? C.batDischarge : '#94a3b8'));

    const batH = s.batteries > 0 ? Math.max(2, (s.batSoc / 100) * 52) : 0;
    setAttr('svg-bat-fill', 'height', batH.toFixed(1));
    setAttr('svg-bat-fill', 'y', (346 + (52 - batH)).toFixed(1));
    setAttr('svg-bat-fill', 'fill', L.batW > 0 ? C.batCharge : (L.batW < 0 ? C.batDischarge : '#38bdf8'));

    // 6. CÂBLES ANIMÉS PAR NATURE ET SENS DU FLUX
    // Câble Toit -> Enphase IQ (Cyan)
    styleCable('wire-pv-iq', L.solarW, C.solar, false, false);

    // Câble Enphase IQ <-> Batterie (Émeraude en charge, Violet en décharge inversée)
    const batSat = s.batteries > 0 && Math.abs(L.batW) >= s.batteries * 3800;
    styleCable('wire-iq-bat', L.batW, L.batW >= 0 ? C.batCharge : C.batDischarge, L.batW < 0, batSat);

    // Câble Linky <-> Enphase IQ (Vert lime en export inversé, Ambre en import, Rouge pulsant en danger)
    const gridExport = L.gridW < -15;
    styleCable('wire-linky-iq', s.offGrid ? 0 : L.gridW, gridExport ? C.export : C.import, gridExport, linkyDanger);

    // Câble Enphase IQ -> Maison (Couleur reflétant la source dominante)
    let busCol = C.solar;
    if (linkyDanger) busCol = C.danger;
    else if (L.gridW > 20 && L.solarW < 20 && L.batW >= 0 && L.v2hW <= 0) busCol = C.import;
    else if (L.batW < -20 && L.gridW <= 20) busCol = C.batDischarge;
    else if (L.v2hW > 20 && L.gridW <= 20) busCol = C.v2h;
    else if (L.gridW > 20) busCol = C.import;
    styleCable('wire-iq-house', L.loadW, busCol, false, linkyDanger);

    // Câble Maison <-> Borne VE / V2H
    const evChgW = (L.brkW && L.brkW.b_ev) || 0;
    if (L.v2hW > 20) {
      styleCable('wire-house-ev', L.v2hW, C.v2h, true, false);
    } else {
      styleCable('wire-house-ev', evChgW, L.gridW > 20 ? C.import : C.solar, false, false);
    }

    // 7. Bandeau intérieur Maison (T° int, DPE dynamique, Flags)
    setElText('svg-int-txt', `Int: ${s.tempInt.toFixed(1)}°C (cons. ${s.tempTarget}°C)`);
    const dpeL = s.annualProj.dpeRes ? s.annualProj.dpeRes.letter : s.dpe;
    setElText('svg-dpe-txt', `Iso ${s.dpe} → DPE ${dpeL} · ${s.surface} m²`);
    setAttr('svg-dpe-txt', 'fill', window.CONFIG.dpeColors[dpeL] || '#34d399');

    const flags = [];
    if (s.inrushSec > 0) flags.push('⚡PIC');
    if (L.shedList && L.shedList.length > 0) flags.push('🛡️DÉLEST.');
    if (L.v2hW > 0) flags.push(`🚗V2H ${(L.v2hW / 1000).toFixed(1)}kW`);
    setElText('svg-hvac-txt', flags.length ? flags.join(' · ') : `HVAC: ${L.heatW + L.acW} W`);
    setAttr('svg-r1-line', 'opacity', s.houseType === 'etage' ? '1' : '0');

    // 8. Appareils cliquables & Animations thermiques
    // Plaques induction (4 feux)
    const hobW = (L.brkW && L.brkW.b_hob) || 0;
    setAttr('n-hob-box', 'stroke', hobW > 0 ? '#ef4444' : '#334155');
    setElText('n-hob-w', `${s.hobRings} feu${s.hobRings > 1 ? 'x' : ''} · ${hobW} W`);
    for (let i = 1; i <= 4; i++) {
      const active = i <= s.hobRings && hobW > 0;
      setAttr(`hob-r${i}`, 'stroke', active ? '#ef4444' : '#475569');
      setAttr(`hob-r${i}`, 'fill', active ? 'rgba(239,68,68,0.35)' : 'none');
    }

    // Four, Frigo, Lave-vaisselle, Bouilloire
    const ovenW = (L.brkW && L.brkW.b_oven) || 0;
    setAttr('n-oven-box', 'stroke', ovenW > 0 ? '#f97316' : '#334155');
    setElText('n-oven-st', ovenW > 0 ? 'Chauffe' : 'Éteint');
    setElText('n-oven-w', `${ovenW} W`);

    setAttr('n-fridge-box', 'stroke', L.fridgeW > 20 ? '#38bdf8' : '#334155');
    setElText('n-fridge-w', `${L.fridgeW} W`);

    const dwW = (L.brkW && L.brkW.b_dw) || 0;
    setAttr('n-dw-box', 'stroke', dwW > 0 ? '#38bdf8' : '#334155');
    setElText('n-dw-w', `${dwW} W`);

    const ketW = s.kettle && window.isEnergized() && window.brkOk('b_kitch') ? 2200 : 0;
    setAttr('n-kettle-box', 'stroke', ketW > 0 ? '#f59e0b' : '#334155');
    setElText('n-kettle-w', `${ketW} W`);

    // Chauffage (flamme gaz bleue / flamme granulés orange / ondes de chaleur)
    const hOn = L.heatW > 0 || L.heatThW > 0;
    setAttr('plume-heat', 'opacity', hOn ? '1' : '0');
    setAttr('heat-body', 'fill', hOn ? (s.heatType === 'gas' ? '#1d4ed8' : '#ea580c') : '#334155');
    setAttr('heat-body', 'stroke', hOn ? (s.heatType === 'gas' ? '#60a5fa' : '#fdba74') : '#64748b');
    setAttr('heat-flames', 'opacity', (hOn && s.heatType === 'pellet') ? '1' : '0');
    setAttr('heat-gas-flame', 'opacity', (hOn && s.heatType === 'gas') ? '1' : '0');
    const heatLblMap = { off: '🔥 Chauff.', elec: '⚡ Radia.', pac: '♻ PAC', gas: '🔵 Gaz', pellet: '🪵 Poêle' };
    setElText('n-heat-lbl', heatLblMap[s.heatType] || '🔥 Chauff.');
    setAttr('n-heat-box', 'stroke', hOn ? (s.heatType === 'gas' ? '#38bdf8' : '#fb923c') : '#334155');
    setElText('n-heat-w', (s.heatType === 'gas' && L.heatThW > 0) ? `${L.heatW}W+Gaz` : `${L.heatW} W`);

    // Climatisation
    setAttr('n-ac-box', 'stroke', L.acW > 0 ? '#38bdf8' : '#334155');
    setAttr('plume-ac', 'opacity', L.acW > 0 ? '1' : '0');
    setElText('n-ac-w', `❄ ${L.acW} W`);

    // Salon : TV, PC, LED, Box/VMC
    const tvW = s.tv && window.isEnergized() && window.brkOk('b_multi') ? 120 : 0;
    const pcW = s.pc && window.isEnergized() && window.brkOk('b_multi') ? 250 : 0;
    const ledW = s.led && window.isEnergized() && window.brkOk('b_light') ? 120 : 0;
    const baseW = (s.boxWifi && window.isEnergized() && window.brkOk('b_multi') ? 20 : 0)
      + (s.vmc && window.isEnergized() && window.brkOk('b_light') ? 45 : 0);

    setAttr('n-tv-box', 'stroke', tvW > 0 ? '#38bdf8' : '#334155');
    setElText('n-tv-w', `${tvW} W`);
    setAttr('n-pc-box', 'stroke', pcW > 0 ? '#38bdf8' : '#334155');
    setElText('n-pc-w', `${pcW} W`);
    setAttr('n-led-box', 'stroke', ledW > 0 ? '#facc15' : '#334155');
    setElText('n-led-w', `${ledW} W`);
    setElText('n-base-w', `${baseW} W`);

    // Buanderie : Ballon ECS, Lave-linge, Sèche-linge
    setAttr('n-ecs-box', 'stroke', L.ecsW > 0 ? '#f97316' : '#334155');
    setElText('n-ecs-t', `${Math.round(s.ecsTemp)}°C ${L.ecsW > 0 ? '🔥' : '✓'}`);
    setElText('n-ecs-w', `${L.ecsW} W`);
    const washW = (L.brkW && L.brkW.b_wash) || 0;
    const dryW = (L.brkW && L.brkW.b_dry) || 0;
    setAttr('n-wash-box', 'stroke', washW > 0 ? '#38bdf8' : '#334155');
    setElText('n-wash-w', `${washW} W`);
    setAttr('n-dry-box', 'stroke', dryW > 0 ? '#f59e0b' : '#334155');
    setElText('n-dry-w', `${dryW} W`);

    // Fenêtre cliquable & flux thermique entrant/sortant
    setAttr('svg-win-rect', 'fill', s.windowOpen ? 'rgba(56,189,248,0.22)' : '#0f172a');
    setAttr('svg-win-rect', 'stroke', s.windowOpen ? '#38bdf8' : '#64748b');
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

  // Module Délesteur Rail DIN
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
              : (active ? `⚡ DÉLESTAGE ACTIF : ${list.join(', ')} coupé(s) temporairement` : `✅ En veille (${Math.round(s.linkyKva * 880
