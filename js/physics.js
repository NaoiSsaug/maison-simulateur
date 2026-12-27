/* ==========================================================================
   HéliHome V6.4 — Maison-Simulateur
   Moteur physique temps réel, Heures Creuses nuit/journée (Réforme 2026),
   routage Enphase IQ / V2H / Délesteur, multi-chauffage, DPE & projections
   ========================================================================== */

/* ---------- Utilitaires de dates & formatage ---------- */

window.getDateParts = function (dateStr) {
  const parts = String(dateStr || '2026-01-01').split('-').map(Number);
  const y = parts[0] || 2026;
  const m = Math.max(0, Math.min(11, (parts[1] || 1) - 1));
  const d = Math.max(1, Math.min(31, parts[2] || 1));
  return { y, m, d };
};

window.getDayOfYear = function (dateStr) {
  const { y, m, d } = window.getDateParts(dateStr);
  const dt = new Date(Date.UTC(y, m, d));
  const start = new Date(Date.UTC(y, 0, 1));
  return Math.floor((dt - start) / 86400000) + 1;
};

window.advanceDate = function (dateStr, addDays) {
  const { y, m, d } = window.getDateParts(dateStr);
  const dt = new Date(Date.UTC(y, m, d + addDays));
  const ny = dt.getUTCFullYear();
  const nm = dt.getUTCMonth();
  const nd = dt.getUTCDate();
  const nextStr = `${ny}-${String(nm + 1).padStart(2, '0')}-${String(nd).padStart(2, '0')}`;
  return {
    dateStr: nextStr,
    monthChanged: nm !== m || ny !== y,
    yearChanged: ny !== y
  };
};

window.formatClock = function (mins) {
  const total = ((Math.floor(mins) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(total / 60)).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
};

window.formatDateFR = function (dateStr) {
  const { y, m, d } = window.getDateParts(dateStr);
  return `${String(d).padStart(2, '0')}/${String(m + 1).padStart(2, '0')}/${y}`;
};

/* ---------- Astronomie solaire & Météo automatique ---------- */

/**
 * Calcule la hauteur du soleil en degrés selon la latitude de la ville,
 * le jour de l'année et l'heure solaire approximative.
 */
window.calcSunAlt = function (cityKey, dateStr, mins) {
  const city = window.CONFIG.cities[cityKey] || window.CONFIG.cities.pont_audemer;
  const doy = window.getDayOfYear(dateStr);
  const latRad = (city.lat * Math.PI) / 180;
  // Déclinaison solaire approximative (formule de Cooper)
  const declRad = (23.44 * Math.sin(((2 * Math.PI) / 365) * (doy - 81)) * Math.PI) / 180;
  // Midi solaire approximatif vers 13h00 (heure légale)
  const solarHour = (mins / 60) - 13.0;
  const haRad = (solarHour * 15 * Math.PI) / 180;
  const sinAlt = Math.sin(latRad) * Math.sin(declRad)
    + Math.cos(latRad) * Math.cos(declRad) * Math.cos(haRad);
  return (Math.asin(Math.max(-1, Math.min(1, sinAlt))) * 180) / Math.PI;
};

/**
 * Calcule la température extérieure automatique (°C) selon la ville,
 * la saison et le cycle jour/nuit (minimum vers 05h, maximum vers 15h).
 */
window.calcAutoExt = function (cityKey, dateStr, mins) {
  const city = window.CONFIG.cities[cityKey] || window.CONFIG.cities.pont_audemer;
  const doy = window.getDayOfYear(dateStr);
  const season = -Math.cos(((doy - 20) / 365) * 2 * Math.PI);
  const meanT = (city.tWin + city.tSum) / 2 + ((city.tSum - city.tWin) / 2) * season;
  const h = ((mins / 60) % 24 + 24) % 24;
  const diurnal = -Math.cos(((h - 5) / 24) * 2 * Math.PI) * (city.swing / 2);
  return Math.round((meanT + diurnal) * 10) / 10;
};

/**
 * Retourne la consigne de chauffage effective (°C) selon le mode thermostat
 * choisi (Confort constant, Éco Nuit 22h-06h, ou Éco Nuit & Travail 09h-17h).
 */
window.getEffectiveTargetTemp = function (mins) {
  const s = window.state;
  const h = ((mins / 60) % 24 + 24) % 24;
  if (s.thermoMode === 'eco_night') {
    const isEco = h >= 22 || h < 6;
    return { target: isEco ? s.tempEco : s.tempTarget, isEco };
  }
  if (s.thermoMode === 'eco_work') {
    const isEco = (h >= 22 || h < 6) || (h >= 9 && h < 17);
    return { target: isEco ? s.tempEco : s.tempTarget, isEco };
  }
  return { target: s.tempTarget, isEco: false };
};

/**
 * Génère des passages nuageux organiques et un léger aléa thermique journalier
 * lorsque le mode Météo Dynamique est activé.
 */
window.calcDynamicWeather = function (cityKey, dateStr, mins) {
  const t = window.getDayOfYear(dateStr) * 24 + (mins / 60);
  const baseShift = cityKey === 'cavalaire' ? -20 : 0;
  const rawClouds = 50 + baseShift
    + 28 * Math.sin(t * 0.42)
    + 18 * Math.sin(t * 1.15 + 1.4)
    + 12 * Math.cos(t * 2.35);
  const clouds = Math.max(4, Math.min(96, Math.round(rawClouds)));
  const offsetC = Math.round((2.6 * Math.sin(t * 0.085) + 1.1 * Math.cos(t * 0.21)) * 10) / 10;
  return { clouds, offsetC };
};

/**
 * Calcule la production solaire instantanée (W) des panneaux SunPower 430 Wc
 * selon l'orientation du toit (Plein Sud, Est-Ouest ou Plat) et les nuages.
 */
window.calcSolarW = function (cityKey, dateStr, mins, panels, clouds, ok, orientOverride) {
  if (!ok || panels <= 0) return 0;
  const alt = window.calcSunAlt(cityKey, dateStr, mins);
  if (alt <= 0) return 0;

  const cloudFactor = 1 - (clouds / 100) * 0.85;
  const altRad = (alt * Math.PI) / 180;
  const orient = orientOverride || window.state.roofOrient;
  let inc = 0;

  if (orient === 'ew') {
    const haRad = ((mins / 60 - 12.5) * 15) * (Math.PI / 180);
    const east = Math.max(0, Math.sin(altRad) * Math.cos(0.45) + Math.cos(altRad) * Math.sin(0.45) * Math.max(0, -Math.sin(haRad)));
    const west = Math.max(0, Math.sin(altRad) * Math.cos(0.45) + Math.cos(altRad) * Math.sin(0.45) * Math.max(0, Math.sin(haRad)));
    inc = Math.min(1, (east + west) * 0.56);
  } else if (orient === 'flat') {
    inc = Math.sin(Math.min(Math.PI / 2, altRad + 0.12));
  } else {
    inc = Math.sin(Math.min(Math.PI / 2, altRad + 0.35));
  }

  return Math.round(Math.min(380, 430 * Math.pow(Math.max(0, inc), 1.1) * cloudFactor) * panels);
};

/* ---------- Tarifs, COP PAC, Facture nette & DPE officiel ---------- */

/**
 * COP dynamique d'une PAC Air-Eau en fonction de la température extérieure.
 */
window.getPacCop = function (tExt) {
  return Math.max(1.6, Math.min(4.2, 2.75 + 0.095 * tExt));
};

/**
 * Calcule les consommations (électrique, gaz, granulés) d'une source de chauffage
 * unique pour une puissance thermique demandée pThReq (W).
 */
window.calcHeatSourceContribution = function (type, pThReq, tExt) {
  if (!type || type === 'off' || type === 'none' || pThReq <= 1) {
    return { pTh: 0, elecW: 0, gasW: 0, pelletThW: 0, pelletKgHr: 0, label: '' };
  }
  if (type === 'elec') {
    const pTh = Math.min(9000, pThReq);
    return { pTh, elecW: pTh, gasW: 0, pelletThW: 0, pelletKgHr: 0, label: 'Radia. COP 1.0' };
  }
  if (type === 'pac') {
    const cop = window.getPacCop(tExt);
    const pTh = Math.min(10000, pThReq);
    return { pTh, elecW: pTh / cop, gasW: 0, pelletThW: 0, pelletKgHr: 0, label: `PAC COP ${cop.toFixed(2)}` };
  }
  if (type === 'gas') {
    const pTh = Math.min(12000, pThReq);
    const gasW = pTh / 0.98;
    return { pTh, elecW: 70, gasW, pelletThW: 0, pelletKgHr: 0, label: `Gaz ${(gasW / 1000).toFixed(1)} kW` };
  }
  if (type === 'pellet') {
    const pTh = Math.min(9000, pThReq);
    const pelletThW = pTh / 0.85;
    const pelletKgHr = pelletThW / 4600;
    return { pTh, elecW: 80, gasW: 0, pelletThW, pelletKgHr, label: `Poêle ${pelletKgHr.toFixed(2)} kg/h` };
  }
  return { pTh: 0, elecW: 0, gasW: 0, pelletThW: 0, pelletKgHr: 0, label: '' };
};

/**
 * Répartit la puissance thermique demandée entre le chauffage principal (heatType)
 * et le chauffage d'appoint / relève (heatAuxType) selon la règle choisie (heatAuxMode).
 * Gère aussi le mix mensuel réel Tempo lors des projections annuelles 12 mois.
 */
window.computeMultiHeat = function (demandW, tExt, mins, annualMonthIdx, dateStrOverride) {
  const s = window.state;
  const mainT = s.heatType;
  const auxT = (s.heatAuxType && s.heatAuxType !== 'none' && s.heatAuxType !== mainT) ? s.heatAuxType : 'none';

  // Cas mono-source (aucun appoint ou principal désactivé)
  if (auxT === 'none') {
    const r = window.calcHeatSourceContribution(mainT, demandW, tExt);
    return {
      ...r,
      source: r.pTh > 0 ? 'main' : 'none',
      activeTypes: r.pTh > 0 ? [mainT] : [],
      copTxt: r.pTh > 0 ? r.label : '—'
    };
  }
  if (mainT === 'off') {
    const r = window.calcHeatSourceContribution(auxT, demandW, tExt);
    return {
      ...r,
      source: r.pTh > 0 ? 'aux' : 'none',
      activeTypes: r.pTh > 0 ? [auxT] : [],
      copTxt: r.pTh > 0 ? `Relève ${r.label}` : '—'
    };
  }

  // Calcul du ratio d'utilisation de l'appoint (0 = 100% principal, 1 = 100% relève, 0.5 = partage 50/50)
  const hc = window.isHcHour(mins, dateStrOverride || s.dateStr);
  const h = ((mins / 60) % 24 + 24) % 24;
  let auxShare = 0;
  let modeTag = '';

  if (s.heatAuxMode === 'cold') {
    if (tExt < 2.0) {
      auxShare = 1;
      modeTag = 'Relève <2°C';
    }
  } else if (s.heatAuxMode === 'tempo_red') {
    if (s.tariff === 'tempo') {
      if (annualMonthIdx !== undefined && annualMonthIdx !== null) {
        const redShare = [0.24, 0.22, 0.08, 0, 0, 0, 0, 0, 0, 0, 0.06, 0.16][annualMonthIdx] || 0;
        auxShare = hc ? 0 : redShare;
      } else if (s.tempoColor === 'red' && !hc) {
        auxShare = 1;
        modeTag = 'Relève Rouge HP';
      }
    } else if (s.tariff === 'hphc') {
      if (!hc) {
        auxShare = 1;
        modeTag = 'Relève HP';
      }
    } else if (h >= 18 && h < 22) {
      auxShare = 1;
      modeTag = 'Relève Pic 18-22h';
    }
  } else if (s.heatAuxMode === 'hybrid') {
    auxShare = 0.5;
    modeTag = 'Bi-énergie 50/50';
  }

  if (auxShare <= 0.001) {
    const r = window.calcHeatSourceContribution(mainT, demandW, tExt);
    return {
      ...r,
      source: 'main',
      activeTypes: [mainT],
      copTxt: r.label
    };
  }

  if (auxShare >= 0.999) {
    const r = window.calcHeatSourceContribution(auxT, demandW, tExt);
    return {
      ...r,
      source: 'aux',
      activeTypes: [auxT],
      copTxt: `${modeTag ? `${modeTag} · ` : ''}${r.label}`
    };
  }

  // Partage simultané ou mix statistique annuel (renfort si le principal sature)
  const mainReq = demandW * (1 - auxShare);
  const rMain = window.calcHeatSourceContribution(mainT, mainReq, tExt);
  const auxReq = Math.max(0, demandW - rMain.pTh);
  const rAux = window.calcHeatSourceContribution(auxT, auxReq, tExt);

  const activeTypes = [];
  if (rMain.pTh > 0) activeTypes.push(mainT);
  if (rAux.pTh > 0) activeTypes.push(auxT);

  return {
    pTh: rMain.pTh + rAux.pTh,
    elecW: rMain.elecW + rAux.elecW,
    gasW: rMain.gasW + rAux.gasW,
    pelletThW: rMain.pelletThW + rAux.pelletThW,
    pelletKgHr: rMain.pelletKgHr + rAux.pelletKgHr,
    source: activeTypes.length > 1 ? 'both' : (rAux.pTh > 0 ? 'aux' : 'main'),
    activeTypes,
    copTxt: `${rMain.label} + ${rAux.label}`
  };
};

/**
 * Retourne les plages d'Heures Creuses actives selon la date (saison été/hiver),
 * l'offre tarifaire (Tempo reste à 22h-06h hors réforme) et le profil choisi.
 * Été réglementaire CRE/Enedis : 1er avril au 31 octobre (mois 3..9).
 */
window.getHcWindows = function (dateStr, tariffOverride, profileOverride) {
  const s = window.state;
  const tar = tariffOverride || s.tariff;
  const prof = profileOverride || s.hcProfile || 'seasonal';

  if (tar === 'tempo') {
    return {
      windows: [[22, 24], [0, 6]],
      label: 'Tempo : 22h–06h (hors réforme)',
      hasDayHc: false
    };
  }
  if (prof === 'split') {
    return {
      windows: [[0, 5], [14, 17]],
      label: 'Nuit & Après-midi : 00h–05h & 14h–17h',
      hasDayHc: true
    };
  }
  if (prof === 'night') {
    return {
      windows: [[22, 24], [0, 6]],
      label: 'Nuit continue : 22h–06h',
      hasDayHc: false
    };
  }

  // Profil 'seasonal' (Réforme CRE / Enedis 2026-2027)
  const { m } = window.getDateParts(dateStr || s.dateStr);
  const isSummer = m >= 3 && m <= 9; // 1er avril -> 31 octobre
  if (isSummer) {
    return {
      windows: [[0, 5], [13, 16]],
      label: 'Été (Avr–Oct) : 00h–05h & 13h–16h',
      hasDayHc: true
    };
  }
  return {
    windows: [[23, 24], [0, 7]],
    label: 'Hiver (Nov–Mar) : 23h–07h',
    hasDayHc: false
  };
};

window.isHcHour = function (mins, dateStrOverride) {
  const h = ((mins / 60) % 24 + 24) % 24;
  const { windows } = window.getHcWindows(dateStrOverride || window.state.dateStr);
  for (let i = 0; i < windows.length; i++) {
    if (h >= windows[i][0] && h < windows[i][1]) return true;
  }
  return false;
};

/**
 * Retourne le prix du kWh électrique selon l'offre (Base, HP/HC ou EDF Tempo).
 * Si monthIdxForAnnual (0..11) est fourni, applique la répartition annuelle réelle
 * des jours Bleus (300), Blancs (43) et Rouges (22) en hiver.
 */
window.getSmartPrice = function (mins, monthIdxForAnnual, dateStrOverride) {
  const s = window.state;
  const hc = window.isHcHour(mins, dateStrOverride || s.dateStr);
  if (s.tariff === 'hphc') return hc ? 0.1696 : 0.2146;

  if (s.tariff === 'tempo') {
    const p = window.CONFIG.tempoPrices;
    if (monthIdxForAnnual !== undefined && monthIdxForAnnual !== null) {
      const redShare = [0.24, 0.22, 0.08, 0, 0, 0, 0, 0, 0, 0, 0.06, 0.16][monthIdxForAnnual] || 0;
      const whiteShare = [0.28, 0.26, 0.20, 0.05, 0, 0, 0, 0, 0, 0.05, 0.22, 0.26][monthIdxForAnnual] || 0;
      const blueShare = Math.max(0, 1 - redShare - whiteShare);
      return hc
        ? (blueShare * p.blue.hc + whiteShare * p.white.hc + redShare * p.red.hc)
        : (blueShare * p.blue.hp + whiteShare * p.white.hp + redShare * p.red.hp);
    }
    const tp = p[s.tempoColor] || p.blue;
    return hc ? tp.hc : tp.hp;
  }
  return 0.2016;
};

window.hasGasSupply = function () {
  return window.state.heatType === 'gas' || window.state.heatAuxType === 'gas' || window.state.ecsType === 'gas';
};

window.calcNetCostBreakdown = function (tot, daysFraction) {
  const s = window.state;
  const subElec = (window.CONFIG.linkySubYr[s.linkyKva] || 155) * daysFraction;
  const subGas = window.hasGasSupply() ? window.CONFIG.gasSubYr * daysFraction : 0;
  const gasCost = (tot.gasKwh || 0) * s.gasPrice;
  const pelletCost = (tot.pelletKg || 0) * s.pelletPrice;
  const expRev = (tot.exportKwh || 0) * s.sellPrice;
  const elecCost = tot.elecCost || 0;
  const net = elecCost + subElec + gasCost + subGas + pelletCost - expRev;
  return { net, elecCost, subElec, gasCost, subGas, pelletCost, expRev };
};

/**
 * Calcule l'étiquette DPE réglementaire (double seuil Énergie Primaire / GES)
 * sur les 5 usages (chauffage, ECS, clim, éclairage, auxiliaires VMC).
 */
window.computeDpeLabel = function (yTot) {
  const s = window.state;
  const surf = Math.max(30, s.surface);
  const epFacElec = s.dpeRule === '2027' ? 1.7 : 1.9;

  const epTotal = (yTot.dpeElecImpKwh * epFacElec) + (yTot.dpeGasKwh * 1.0) + (yTot.dpePelletKwh * 1.0);
  const gesTotal = (yTot.dpeElecImpKwh * 0.079) + (yTot.dpeGasKwh * 0.227) + (yTot.dpePelletKwh * 0.030);
  const epPerM2 = epTotal / surf;
  const gesPerM2 = gesTotal / surf;

  let idxEp = 6;
  for (let i = 0; i < 7; i++) {
    if (epPerM2 <= window.CONFIG.dpeEpMax[i]) { idxEp = i; break; }
  }
  let idxGes = 6;
  for (let i = 0; i < 7; i++) {
    if (gesPerM2 <= window.CONFIG.dpeGesMax[i]) { idxGes = i; break; }
  }

  const idxFinal = Math.max(idxEp, idxGes);
  return {
    letter: window.CONFIG.dpeLetters[idxFinal],
    epLetter: window.CONFIG.dpeLetters[idxEp],
    gesLetter: window.CONFIG.dpeLetters[idxGes],
    limiting: idxGes > idxEp ? 'Climat (GES)' : 'Énergie Primaire',
    epPerM2,
    gesPerM2
  };
};

/* ---------- État électrique & Routine vie normale d'une famille ---------- */

window.isEnergized = function () {
  const s = window.state;
  if (s.offGrid) return !s.backupTripped && s.agcpOn;
  return !s.linkyTripped && s.agcpOn;
};

window.brkOk = function (id) {
  const s = window.state;
  const b = s.breakers[id];
  if (!b || !b.on || b.tripped) return false;
  if (b.row > 0) {
    const r = s.rcds[b.row];
    if (!r || !r.on || r.tripped) return false;
  }
  return true;
};

window.applyFamilyRoutine = function (mins, sunAlt, isPlaying) {
  const s = window.state;
  const h = mins / 60;
  const ppl = s.adults + s.children;

  // Remise à zéro des appareils ponctuels avant d'appliquer le créneau courant
  s.hobRings = 0;
  s.oven = false;
  s.kettle = false;
  s.dishwasher = false;
  s.washer = false;
  s.dryer = false;
  s.tv = false;
  s.pc = false;
  s.led = sunAlt < 6 && h >= 6.5 && h < 23;

  if (h >= 0 && h < 6.5) {
    s.familyActivity = `🌙 Nuit calme (${ppl} pers. dorment)`;
  } else if (h >= 6.5 && h < 8.2) {
    s.familyActivity = `☕ Réveil, douches (${ppl} pers.) & petit-déjeuner`;
    s.kettle = h < 7.2;
    s.hobRings = h >= 7.0 && h < 7.6 ? 1 : 0;
    // Tirage d'eau chaude matinal une seule fois par journée
    if (isPlaying && s.lastFamShowerSlot !== 1) {
      s.ecsTemp = Math.max(18, s.ecsTemp - Math.min(18, ppl * 3.5));
      s.lastFamShowerSlot = 1;
    }
  } else if (h >= 8.2 && h < 12.0) {
    s.familyActivity = s.adults >= 2 ? '💼 Travail / École (télétravail PC actif)' : '💼 Travail / École (maison calme)';
    s.pc = s.adults >= 2;
  } else if (h >= 12.0 && h < 13.5) {
    s.familyActivity = '🍳 Préparation du déjeuner';
    s.hobRings = Math.min(3, Math.max(1, Math.ceil(ppl / 2)));
    s.oven = h >= 12.2 && h < 12.9;
  } else if (h >= 13.5 && h < 16.0) {
    s.familyActivity = '🧺 Cycle lave-linge & lave-vaisselle (heures solaires)';
    s.washer = h < 15.0;
    s.dishwasher = h >= 13.8 && h < 15.3;
    s.pc = s.adults >= 2;
  } else if (h >= 16.0 && h < 18.5) {
    s.familyActivity = s.children > 0 ? '🎮 Retour école, goûter & devoirs' : '🏡 Retour maison & détente';
    s.pc = true;
    s.tv = s.children > 0 && h >= 17.0;
    s.dryer = h >= 16.2 && h < 17.4 && ppl >= 3;
  } else if (h >= 18.5 && h < 20.5) {
    s.familyActivity = '🍽️ Pic du soir : dîner familial & bains';
    s.hobRings = Math.min(4, Math.max(2, Math.ceil(ppl / 1.8)));
    s.oven = h >= 19.0 && h < 20.0;
    s.tv = true;
    if (isPlaying && s.lastFamShowerSlot !== 2 && h >= 19.2) {
      s.ecsTemp = Math.max(18, s.ecsTemp - Math.min(14, s.children * 3 + 3));
      s.lastFamShowerSlot = 2;
    }
  } else if (h >= 20.5 && h < 23.0) {
    s.familyActivity = '📺 Soirée détente (TV, éclairage, lave-vaisselle)';
    s.tv = true;
    s.pc = s.adults >= 2 && h < 22.0;
    s.dishwasher = h >= 21.0 && h < 22.5;
  } else {
    s.familyActivity = '🌙 Coucher progressif';
  }
};

/* ---------- Pas de simulation temps réel ---------- */

window.stepPhysics = function (dtReal) {
  const s = window.state;
  const simMin = (s.playing && dtReal > 0) ? (dtReal * s.speed) / 60 : 0;
  const simH = simMin / 60;

  // Avancement de l'horloge avec passage automatique au jour/mois/année suivants à 23h59
  if (simMin > 0) {
    const nextMin = s.minutes + simMin;
    if (nextMin >= 1440) {
      const daysPassed = Math.floor(nextMin / 1440);
      s.minutes = nextMin % 1440;
      const res = window.advanceDate(s.dateStr, daysPassed);
      s.dateStr = res.dateStr;
      s.simDays += daysPassed;
      s.daily = { solarKwh: 0, loadKwh: 0, importKwh: 0, exportKwh: 0, gasKwh: 0, pelletKg: 0, elecCost: 0 };
      if (res.monthChanged) {
        s.monthly = { solarKwh: 0, loadKwh: 0, importKwh: 0, exportKwh: 0, gasKwh: 0, pelletKg: 0, elecCost: 0, days: 1 };
      } else {
        s.monthly.days += daysPassed;
      }
      if (res.yearChanged) {
        s.yearly = { solarKwh: 0, loadKwh: 0, importKwh: 0, exportKwh: 0, gasKwh: 0, pelletKg: 0, elecCost: 0, days: 1 };
      } else {
        s.yearly.days += daysPassed;
      }
      s.lastFamShowerSlot = -1;
    } else {
      s.minutes = nextMin;
    }
  }

  if (s.inrushSec > 0 && dtReal > 0) s.inrushSec = Math.max(0, s.inrushSec - dtReal);

  // Météo dynamique (passages nuageux fluides & aléas thermiques)
  if (s.dynamicWeather) {
    const dw = window.calcDynamicWeather(s.city, s.dateStr, s.minutes);
    s.clouds = dw.clouds;
    s.weatherOffsetC = dw.offsetC;
  } else {
    s.weatherOffsetC = 0;
  }

  if (s.autoTemp) {
    s.tempExt = Math.round((window.calcAutoExt(s.city, s.dateStr, s.minutes) + s.weatherOffsetC) * 10) / 10;
  }

  const sunAlt = window.calcSunAlt(s.city, s.dateStr, s.minutes);
  if (s.familyMode) window.applyFamilyRoutine(s.minutes, sunAlt, s.playing);

  const en = window.isEnergized();
  // Production potentielle (hors découplage anti-îlotage si Linky ou disjoncteur PV coupé)
  const solarPotentialW = window.calcSolarW(s.city, s.dateStr, s.minutes, s.panels, s.clouds, true);
  const solarW = (en && window.brkOk('b_solar')) ? solarPotentialW : 0;

  // 1. MODÈLE THERMIQUE DE LA MAISON (Volets roulants, VMC Double Flux, Thermostat Éco/Confort)
  const vol = s.surface * 2.5;
  const kForme = s.houseType === 'plain' ? 1.0 : 0.87;
  const dT = s.tempInt - s.tempExt;
  const shutterActive = s.shuttersClosed && !s.windowOpen;
  const shutterInsulFactor = shutterActive ? 0.91 : 1.0;
  const shutterSolarFactor = shutterActive ? 0.25 : 1.0;

  const rawEnvW = window.CONFIG.dpeG[s.dpe] * vol * kForme * shutterInsulFactor * dT;
  const vmcSaveW = (s.vmc && s.vmcType === 'df' && en && window.brkOk('b_light'))
    ? Math.sign(dT) * Math.min(Math.abs(rawEnvW) * 0.42, 0.13 * vol * Math.abs(dT))
    : 0;
  const envW = rawEnvW - vmcSaveW;
  const winW = s.windowOpen ? 190 * dT : 0;
  const solGainW = sunAlt > 4
    ? Math.sin((sunAlt * Math.PI) / 180) * (1 - s.clouds / 115) * s.surface * 4.2 * shutterSolarFactor
    : 0;

  const effT = window.getEffectiveTargetTemp(s.minutes);
  const activeTarget = effT.target;

  if (s.tempInt < activeTarget - 0.3) s.heatingActive = true;
  else if (s.tempInt >= activeTarget + 0.2) s.heatingActive = false;

  if (s.acOn) {
    if (s.tempInt > activeTarget + 0.8) s.coolingActive = true;
    else if (s.tempInt <= activeTarget + 0.1) s.coolingActive = false;
  } else {
    s.coolingActive = false;
  }

  let heatElecW = 0, acElecW = 0, pHeatTh = 0, pCoolTh = 0, copTxt = '—';
  let heatGasW = 0, heatPelletKgHr = 0;
  let heatActiveSource = 'none', heatActiveTypes = [];

  const hasAnyHeat = s.heatType !== 'off' || s.heatAuxType !== 'none';
  if (en && hasAnyHeat && window.brkOk('b_heat') && s.heatingActive && !s.coolingActive) {
    const demand = Math.max(800, envW + winW - solGainW + (activeTarget - s.tempInt) * 1800);
    const mh = window.computeMultiHeat(demand, s.tempExt, s.minutes, undefined, s.dateStr);
    pHeatTh = mh.pTh;
    heatElecW = mh.elecW;
    heatGasW = mh.gasW;
    heatPelletKgHr = mh.pelletKgHr;
    heatActiveSource = mh.source;
    heatActiveTypes = mh.activeTypes;
    copTxt = mh.copTxt;
    if (simH > 0) {
      if (heatGasW > 0) s.gasKwhLive += (heatGasW * simH) / 1000;
      if (heatPelletKgHr > 0) s.pelletKg += heatPelletKgHr * simH;
    }
  } else if (en && window.brkOk('b_ac') && s.coolingActive) {
    const demand = Math.max(900, -(envW + winW) + solGainW + (s.tempInt - activeTarget) * 2000);
    pCoolTh = Math.min(7200, demand);
    acElecW = pCoolTh / 3.0;
    copTxt = 'EER 3.0 (Clim Split)';
  }

  if (simH > 0) {
    const cTherm = vol * 32;
    s.tempInt = Math.max(-15, Math.min(58, s.tempInt + ((pHeatTh - pCoolTh + solGainW - envW - winW) * simH) / cTherm));
  }

  // 2. JACUZZI / SPA 38°C FIXE
  let spaW = 0;
  if (en && s.jacuzzi && window.brkOk('b_spa')) {
    if (s.spaTemp <= 37.3) s.spaHeating = true;
    else if (s.spaTemp >= 38.0) s.spaHeating = false;
    const spaLossW = Math.max(60, (38.0 - s.tempExt) * 26);
    const spaHeatTh = s.spaHeating ? 2500 : 0;
    spaW = 350 + spaHeatTh;
    if (simH > 0) {
      s.spaTemp = Math.max(10, Math.min(39, s.spaTemp + ((spaHeatTh - spaLossW) * simH) / 1163));
    }
  }

  // 3. APPAREILS FIXES & TABLEAU DE PUISSANCE PAR DISJONCTEUR
  const brkW = {
    b_solar: solarW, b_bat: 0, b_hob: 0, b_wash: 0, b_ev: 0,
    b_heat: Math.round(heatElecW), b_ac: Math.round(acElecW),
    b_ecs: 0, b_spa: Math.round(spaW), b_pool: 0,
    b_oven: 0, b_dw: 0, b_dry: 0, b_kitch: 0, b_multi: 0, b_light: 0
  };

  let fridgeW = 0;
  if (en) {
    if (window.brkOk('b_hob')) brkW.b_hob = window.CONFIG.hobW[s.hobRings] || 0;
    if (window.brkOk('b_wash') && s.washer) brkW.b_wash = 2000;
    if (window.brkOk('b_pool') && s.pool) brkW.b_pool = 1500;
    if (window.brkOk('b_oven') && s.oven) brkW.b_oven = 2500;
    if (window.brkOk('b_dw') && s.dishwasher) brkW.b_dw = 1800;
    if (window.brkOk('b_dry') && s.dryer) brkW.b_dry = 2200;

    if (window.brkOk('b_kitch')) {
      if (s.fridge) fridgeW = (Math.floor(s.minutes / 10) % 2 === 0) ? 120 : 12;
      brkW.b_kitch = fridgeW + (s.kettle ? 2200 : 0);
    }
    if (window.brkOk('b_multi')) {
      brkW.b_multi = (s.boxWifi ? 20 : 0) + (s.tv ? 120 : 0) + (s.pc ? 250 : 0);
    }
    if (window.brkOk('b_light')) {
      const vmcElecW = s.vmc ? (s.vmcType === 'df' ? 75 : 45) : 0;
      brkW.b_light = vmcElecW + (s.led ? 120 : 0);
    }
  }

  const fixedLoad = brkW.b_hob + brkW.b_wash + brkW.b_heat + brkW.b_ac + brkW.b_spa + brkW.b_pool
    + brkW.b_oven + brkW.b_dw + brkW.b_dry + brkW.b_kitch + brkW.b_multi + brkW.b_light;
  let remSurplus = Math.max(0, solarW - fixedLoad);
  const hcNow = window.isHcHour(s.minutes, s.dateStr);

  // 4a. BALLON ECS 200L AVEC THERMOSTAT & PILOTAGE INTELLIGENT
  let ecsGasW = 0;
  if (s.ecsTemp <= s.ecsTarget - 2.0) s.ecsHeating = true;
  else if (s.ecsTemp >= s.ecsTarget) s.ecsHeating = false;

  let ecsThPower = 0;
  const ecsLossW = Math.max(25, (s.ecsTemp - 18) * 1.9);

  if (en && window.brkOk('b_ecs') && s.ecsHeating) {
    let allowEcs = true;
    if (s.ecsPilot === 'hc' && !hcNow) allowEcs = false;
    if (s.ecsPilot === 'router' && remSurplus < 200 && s.ecsType !== 'gas') allowEcs = false;

    if (allowEcs) {
      if (s.ecsType === 'gas') {
        ecsThPower = 4000;
        ecsGasW = ecsThPower / 0.95;
        brkW.b_ecs = 30;
        if (simH > 0) s.gasKwhLive += (ecsGasW * simH) / 1000;
      } else if (s.ecsType === 'thermo') {
        const use = s.ecsPilot === 'router' ? Math.min(700, remSurplus) : 700;
        brkW.b_ecs = Math.round(use);
        ecsThPower = use * 2.8;
        if (s.ecsPilot === 'router') remSurplus = Math.max(0, remSurplus - use);
      } else if (s.ecsType === 'solar') {
        const solarTh = sunAlt > 8 ? Math.sin((sunAlt * Math.PI) / 180) * (1 - s.clouds / 110) * 1800 : 0;
        if (solarTh >= 350) {
          brkW.b_ecs = 40; // Circulateur solaire thermique
          ecsThPower = solarTh;
        } else {
          const use = s.ecsPilot === 'router' ? Math.min(2500, remSurplus) : 2500;
          brkW.b_ecs = Math.round(use);
          ecsThPower = use;
          if (s.ecsPilot === 'router') remSurplus = Math.max(0, remSurplus - use);
        }
      } else {
        const use = s.ecsPilot === 'router' ? Math.min(2500, remSurplus) : 2500;
        brkW.b_ecs = Math.round(use);
        ecsThPower = use;
        if (s.ecsPilot === 'router') remSurplus = Math.max(0, remSurplus - use);
      }
    }
  }
  if (simH > 0) {
    // 200L d'eau = 232.6 Wh/K
    s.ecsTemp = Math.max(10, Math.min(92, s.ecsTemp + ((ecsThPower - ecsLossW) * simH) / 232.6));
  }

  // 4b. BORNE VE PILOTABLE (mise en pause si le V2H injecte sur la maison)
  const v2hActiveNeed = s.v2hOn && s.evSoc > 20 && (s.offGrid || !hcNow);
  if (en && window.brkOk('b_ev') && s.evMode !== 'off' && s.evSoc < 100 && !v2hActiveNeed) {
    const evMax = Number(s.evMode);
    if (s.evPilot === 'router') {
      if (remSurplus >= 1400) {
        brkW.b_ev = Math.round(Math.min(evMax, remSurplus));
        remSurplus = Math.max(0, remSurplus - brkW.b_ev);
      }
    } else if (s.evPilot === 'hc') {
      if (hcNow) brkW.b_ev = evMax;
    } else {
      brkW.b_ev = evMax;
    }
  }

  // 4c. MODULE DÉLESTEUR AUTOMATIQUE (Seuil 88 % Linky kVA)
  const shedList = [];
  if (s.shedderOn && !s.offGrid && en) {
    const batCapAvailW = (window.brkOk('b_bat') && s.batteries > 0 && s.batSoc > 0) ? s.batteries * 3840 : 0;
    const shedLimitW = s.linkyKva * 1000 * 0.88;
    const shedPriority = [
      { id: 'b_ev',   label: 'Borne VE' },
      { id: 'b_pool', label: 'Piscine' },
      { id: 'b_spa',  label: 'Jacuzzi' },
      { id: 'b_ecs',  label: 'Chauffe-eau' },
      { id: 'b_heat', label: 'Chauffage' },
      { id: 'b_dry',  label: 'Sèche-linge' }
    ];
    let curTotal = fixedLoad + brkW.b_ecs + brkW.b_ev;
    for (const item of shedPriority) {
      if ((curTotal - solarW - batCapAvailW) <= shedLimitW) break;
      if (brkW[item.id] > 0) {
        curTotal -= brkW[item.id];
        brkW[item.id] = 0;
        shedList.push(item.label);
      }
    }
  }
  s.shedActiveList = shedList;

  // Vérification de surcharge sur chaque disjoncteur divisionnaire
  for (const [id, b] of Object.entries(s.breakers)) {
    if (b.row === 0) continue;
    if ((brkW[id] / 230) > b.rating * 1.05 && b.on && !b.tripped) {
      b.tripped = true;
      b.on = false;
    }
  }

  // Pic de redémarrage à froid (Cold Load Pickup ×1.35 pendant 2 s)
  let totalLoad = brkW.b_hob + brkW.b_wash + brkW.b_heat + brkW.b_ac + brkW.b_spa + brkW.b_pool
    + brkW.b_oven + brkW.b_dw + brkW.b_dry + brkW.b_kitch + brkW.b_multi + brkW.b_light
    + brkW.b_ecs + brkW.b_ev;
  const inrushActive = en && s.inrushSec > 0 && totalLoad > 1500;
  if (inrushActive) totalLoad = Math.round(totalLoad * 1.35);

  // 5. ROUTAGE ENPHASE IQ, ARBITRAGE HC & V2H (60 kWh)
  const batCapWh = s.batteries * 5000;
  const batMaxW = s.batteries * 3840;
  const batOk = en && window.brkOk('b_bat') && s.batteries > 0;
  const v2hMaxW = s.evMode === '7400' ? 7400 : 3700;
  const v2hOk = en && window.brkOk('b_ev') && s.v2hOn && s.evSoc > 20 && brkW.b_ev === 0;
  let batW = 0, gridW = 0, v2hW = 0, batGridChgW = 0;

  if (en) {
    const net = solarW - totalLoad;
    if (net >= 0) {
      if (batOk && s.batSoc < 100) batW = Math.min(net, batMaxW);
      gridW = s.offGrid ? 0 : -(net - batW);
    } else {
      const def = -net;
      if (s.batGridChargeHC && hcNow && !s.offGrid && batOk && s.batSoc < 95) {
        const safeHeadroom = Math.max(0, s.linkyKva * 1000 * 0.84 - def);
        batGridChgW = Math.min(batMaxW, safeHeadroom);
        batW = batGridChgW;
        gridW = def + batGridChgW;
      } else {
        if (batOk && s.batSoc > 0) batW = -Math.min(def, batMaxW);
        let rem = def + batW;
        if (rem > 20 && v2hOk && (s.offGrid || !hcNow || s.evMode === 'off')) {
          v2hW = Math.min(rem, v2hMaxW);
          rem -= v2hW;
        }
        if (s.offGrid) {
          if (rem > 50) {
            s.backupTripped = true;
            s.lastTripReason = inrushActive ? 'inrush_backup' : 'backup';
            batW = 0;
            v2hW = 0;
          }
          gridW = 0;
        } else {
          gridW = rem;
        }
      }
    }
  }
  brkW.b_bat = Math.abs(Math.round(batW));

  // Mise à jour SOC batteries Enphase & VE 60 kWh
  if (simH > 0 && batCapWh > 0 && batW !== 0) {
    const eff = batW > 0 ? 0.948 : (1 / 0.948);
    s.batSoc = Math.max(0, Math.min(100, s.batSoc + ((batW * simH * eff) / batCapWh) * 100));
  }
  if (simH > 0) {
    if (brkW.b_ev > 0) {
      s.evSoc = Math.min(100, s.evSoc + ((brkW.b_ev * simH * 0.92) / 60000) * 100);
    } else if (v2hW > 0) {
      s.evSoc = Math.max(20, s.evSoc - (((v2hW * simH) / 0.92) / 60000) * 100);
    }
  }

  // Protection surcharge Linky (>1.5 s, ou >0.9 s sur pic de démarrage)
  if (!s.offGrid && en && gridW > s.linkyKva * 1000) {
    s.overloadSec += dtReal;
    if (s.overloadSec >= (inrushActive ? 0.9 : 1.5)) {
      s.linkyTripped = true;
      s.lastTripReason = inrushActive ? 'inrush_linky' : 'linky';
      s.agcpOn = false;
      s.overloadSec = 0;
    }
  } else {
    s.overloadSec = 0;
  }

  // Cumuls simulés Jour / Mois / Année
  if (simH > 0) {
    const p = window.getSmartPrice(s.minutes, undefined, s.dateStr);
    const dSol = (solarW * simH) / 1000;
    const dLoad = (totalLoad * simH) / 1000;
    const dImp = (Math.max(0, gridW) * simH) / 1000;
    const dExp = (Math.max(0, -gridW) * simH) / 1000;
    const dGas = ((heatGasW + ecsGasW) * simH) / 1000;
    const dPel = heatPelletKgHr * simH;
    const dCost = dImp * p;
    [s.daily, s.monthly, s.yearly].forEach(acc => {
      acc.solarKwh += dSol;
      acc.loadKwh += dLoad;
      acc.importKwh += dImp;
      acc.exportKwh += dExp;
      acc.gasKwh += dGas;
      acc.pelletKg += dPel;
      acc.elecCost += dCost;
    });
  }

  s.live = {
    sunAlt, solarW, solarPotentialW,
    loadW: en ? totalLoad : 0,
    batW: Math.round(batW),
    gridW: Math.round(gridW),
    v2hW: Math.round(v2hW),
    batGridChgW: Math.round(batGridChgW),
    shedList,
    envW: Math.round(envW),
    winW: Math.round(winW),
    solGainW: Math.round(solGainW),
    vmcSaveW: Math.round(vmcSaveW),
    activeTargetC: activeTarget,
    copTxt,
    heatW: brkW.b_heat,
    heatThW: Math.round(pHeatTh),
    heatGasW: Math.round(heatGasW),
    heatPelletKgHr,
    heatActiveSource,
    heatActiveTypes,
    acW: brkW.b_ac,
    ecsW: brkW.b_ecs,
    spaW: brkW.b_spa,
    fridgeW,
    brkW
  };
};

/* ---------- Projections 24h & 12 Mois (Graphiques, Bilan, DPE, ROI) ---------- */

window.simulateRepresentativeDay = function (dateStr, cloudOverride, initSoc, initTin, pvOverride, batOverride, annualMonthIdx) {
  const s = window.state;
  const arr = [];
  const nPv = pvOverride !== undefined ? pvOverride : s.panels;
  const nBat = batOverride !== undefined ? batOverride : s.batteries;
  let sSoc = initSoc, sTin = initTin, sEvSoc = s.evSoc;
  const bCap = nBat * 5000, bMax = nBat * 3840;
  const v2hMaxW = s.evMode === '7400' ? 7400 : 3700;
  const vol = s.surface * 2.5, kF = s.houseType === 'plain' ? 1.0 : 0.87;
  const cl = cloudOverride !== null ? cloudOverride : s.clouds;

  let totSol = 0, totLoad = 0, totImp = 0, totExp = 0, totCost = 0, totGas = 0, totPel = 0;
  let dpeElecImp = 0, dpeGas = 0, dpePel = 0;

  const ppl = s.familyMode ? (s.adults + s.children) : 3;
  let ecsNeedWh = Math.max(1800, ppl * 1450);
  const hcInfo = window.getHcWindows(dateStr);
  let evHcHoursLeft = 4;

  for (let h = 0; h <= 24; h++) {
    const m = (h % 24) * 60;
    const hc = window.isHcHour(m, dateStr);
    const dw = (cloudOverride === null && s.dynamicWeather)
      ? window.calcDynamicWeather(s.city, dateStr, m)
      : null;
    const hrClouds = dw ? dw.clouds : cl;
    const sw = window.calcSolarW(s.city, dateStr, m, nPv, hrClouds, true);
    const te = (cloudOverride !== null || s.autoTemp)
      ? window.calcAutoExt(s.city, dateStr, m) + (dw ? dw.offsetC : 0)
      : s.tempExt;

    const dT = sTin - te;
    const shAct = s.shuttersClosed && !s.windowOpen;
    const rawLoss = window.CONFIG.dpeG[s.dpe] * vol * kF * (shAct ? 0.91 : 1.0) * dT;
    const vmcRec = (s.vmc && s.vmcType === 'df')
      ? Math.sign(dT) * Math.min(Math.abs(rawLoss) * 0.42, 0.13 * vol * Math.abs(dT))
      : 0;
    const hrSunAlt = window.calcSunAlt(s.city, dateStr, m);
    const hrSolGain = hrSunAlt > 4
      ? Math.sin((hrSunAlt * Math.PI) / 180) * (1 - hrClouds / 115) * s.surface * 4.2 * (shAct ? 0.25 : 1.0)
      : 0;
    const loss = (rawLoss - vmcRec) + (s.windowOpen ? 190 * dT : 0) - hrSolGain;
    const hrTarget = window.getEffectiveTargetTemp(m).target;

    let hElecW = 0, hGasW = 0, hPelThW = 0, cW = 0;
    const hasAnyHeatDay = s.heatType !== 'off' || s.heatAuxType !== 'none';
    if (hasAnyHeatDay && sTin < hrTarget) {
      const mh = window.computeMultiHeat(Math.max(600, loss), te, m, annualMonthIdx, dateStr);
      hElecW = mh.elecW;
      hGasW = mh.gasW;
      hPelThW = mh.pelletThW;
      sTin += (mh.pTh - loss) / (vol * 32);
    } else if (s.acOn && sTin > hrTarget + 0.8) {
      const d = Math.max(800, -loss + 600);
      cW = d / 3.0;
      sTin -= (d + loss) / (vol * 32);
    } else {
      sTin -= loss / (vol * 32);
    }
    sTin = Math.max(-10, Math.min(55, sTin));

    const vmcW = s.vmc ? (s.vmcType === 'df' ? 75 : 45) : 0;
    const lightW = (h >= 18 && h < 22) ? 100 : (h === 7 ? 60 : 0);
    let nonDpeW = (s.fridge ? 80 : 0) + (s.boxWifi ? 20 : 0);
    if (s.jacuzzi) nonDpeW += 350 + Math.max(60, (38 - te) * 26);

    if (s.familyMode) {
      if (h === 7) nonDpeW += 600 + ppl * 180;
      else if (h === 12) nonDpeW += 1200 + ppl * 250;
      else if (h === 14) nonDpeW += 1500;
      else if (h === 19) nonDpeW += 2200 + ppl * 350;
      else if (h === 21) nonDpeW += 1400 + ppl * 120;
    } else {
      nonDpeW += (window.CONFIG.hobW[s.hobRings] || 0) * (h === 12 || h === 19 ? 1 : 0) + (s.pool ? 1500 : 0);
    }

    let remSurp = Math.max(0, sw - (nonDpeW + vmcW + lightW + hElecW + cW));

    // Répartition horaire ECS
    let ecsElecW = 0, ecsGasW = 0;
    if (h < 24 && ecsNeedWh > 50) {
      if (s.ecsType === 'gas') {
        if (h === 7 || h === 19) {
          const th = Math.min(ecsNeedWh, 3000);
          ecsGasW = th / 0.95; ecsElecW = 30; ecsNeedWh -= th;
        }
      } else {
        const maxEcs = s.ecsType === 'thermo' ? 700 : 2500;
        const copEcs = s.ecsType === 'thermo' ? 2.8 : (s.ecsType === 'solar' && sw > 200 ? 6.0 : 1.0);
        if (s.ecsPilot === 'router') {
          if (remSurp > 150) {
            const use = Math.min(maxEcs, remSurp, ecsNeedWh / copEcs);
            ecsElecW = use; ecsNeedWh -= use * copEcs; remSurp -= use;
          } else if (h === 23 && ecsNeedWh > 200) {
            ecsElecW = Math.min(maxEcs, ecsNeedWh / copEcs); ecsNeedWh -= ecsElecW * copEcs;
          }
        } else if (s.ecsPilot === 'hc') {
          // En présence de HC en journée (Réforme 2026), privilégie le créneau solaire 13h-17h puis complète la nuit
          const preferSlot = hcInfo.hasDayHc ? ((h >= 12 && h < 18) || h === 3 || h === 4) : hc;
          if (hc && preferSlot) {
            ecsElecW = Math.min(maxEcs, ecsNeedWh / copEcs); ecsNeedWh -= ecsElecW * copEcs;
          }
        } else if (h === 13 || h === 19) {
          ecsElecW = Math.min(maxEcs, ecsNeedWh / copEcs); ecsNeedWh -= ecsElecW * copEcs;
        }
      }
    }
    // Borne VE selon pilotage (priorité aux HC en journée quand disponibles pour profiter du solaire)
    let evW = 0;
    if (s.evMode !== 'off') {
      const evMax = Number(s.evMode);
      if (s.evPilot === 'router') {
        if (remSurp >= 1400) { evW = Math.min(evMax, remSurp); remSurp -= evW; }
      } else if (s.evPilot === 'hc') {
        const allowEvHc = hcInfo.hasDayHc ? ((h >= 12 && h < 18) || h === 1) : (h >= 1 && h <= 4);
        if (hc && allowEvHc && evHcHoursLeft > 0) { evW = evMax; evHcHoursLeft--; }
      } else if (h >= 19 && h <= 22) {
        evW = evMax;
      }
    }

    const dpeElec5W = hElecW + cW + ecsElecW + vmcW + lightW;
    const lw = Math.round(nonDpeW + evW + dpeElec5W);
    let gw = 0;
    const net = sw - lw;

    if (net >= 0) {
      let ch = 0;
      if (bCap > 0) {
        ch = Math.min(net, bMax);
        sSoc = Math.min(100, sSoc + ((ch * 0.948) / bCap) * 100);
      }
      gw = -(net - ch);
    } else {
      let def = -net;
      if (s.batGridChargeHC && hc && bCap > 0 && sSoc < 95) {
        const safeCh = Math.min(bMax, Math.max(0, s.linkyKva * 1000 * 0.84 - def));
        sSoc = Math.min(100, sSoc + ((safeCh * 0.948) / bCap) * 100);
        gw = def + safeCh;
      } else {
        if (bCap > 0 && sSoc > 0) {
          const dis = Math.min(def, bMax);
          const avail = (sSoc / 100) * bCap;
          const act = Math.min(dis, avail * 0.948);
          sSoc = Math.max(0, sSoc - ((act / 0.948) / bCap) * 100);
          def -= act;
        }
        if (s.v2hOn && !hc && def > 20 && sEvSoc > 20) {
          const availEv = ((sEvSoc - 20) / 100) * 60000;
          const actEv = Math.min(def, v2hMaxW, availEv * 0.92);
          sEvSoc = Math.max(20, sEvSoc - ((actEv / 0.92) / 60000) * 100);
          def -= actEv;
        }
        gw = def;
      }
    }
    if (evW > 0) sEvSoc = Math.min(100, sEvSoc + ((evW * 0.92) / 60000) * 100);

    if (h < 24) {
      const impKwh = Math.max(0, gw) / 1000;
      const expKwh = Math.max(0, -gw) / 1000;
      totSol += sw / 1000;
      totLoad += lw / 1000;
      totImp += impKwh;
      totExp += expKwh;
      totCost += impKwh * window.getSmartPrice(m, annualMonthIdx, dateStr);
      totGas += (hGasW + ecsGasW) / 1000;
      totPel += hPelThW / 4600;

      const dpeShare = lw > 0 ? Math.min(1, dpeElec5W / lw) : 0;
      dpeElecImp += impKwh * dpeShare;
      dpeGas += (hGasW + ecsGasW) / 1000;
      dpePel += hPelThW / 1000;
    }

    arr.push({ h, solKw: sw / 1000, loadKw: lw / 1000, linkyKw: gw / 1000, soc: sSoc, tin: sTin });
  }

  return {
    arr,
    tot: {
      solarKwh: totSol, loadKwh: totLoad, importKwh: totImp, exportKwh: totExp,
      gasKwh: totGas, pelletKg: totPel, elecCost: totCost,
      dpeElecImpKwh: dpeElecImp, dpeGasKwh: dpeGas, dpePelletKwh: dpePel
    }
  };
};

window.computeAnnualProjection = function () {
  const s = window.state;
  const yr = window.getDateParts(s.dateStr).y;
  const key = [
    s.city, yr, s.panels, s.roofOrient, s.batteries, s.dpe, s.dpeRule,
    s.houseType, s.surface, s.tempTarget, s.thermoMode, s.tempEco,
    s.heatType, s.heatAuxType, s.heatAuxMode, s.acOn, s.windowOpen, s.shuttersClosed, s.vmcType,
    s.familyMode, s.adults, s.children, s.hobRings, s.pool,
    s.jacuzzi, s.evMode, s.evPilot, s.v2hOn, s.fridge, s.boxWifi, s.vmc,
    s.ecsType, s.ecsPilot, s.tariff, s.hcProfile, s.tempoColor, s.batGridChargeHC, s.shedderOn,
    s.linkyKva, s.sellPrice, s.gasPrice, s.pelletPrice
  ].join('|');

  if (s.projCacheKey === key) return;
  s.projCacheKey = key;

  const baseClouds = s.city === 'cavalaire'
    ? [32, 30, 26, 24, 20, 12, 8, 10, 18, 28, 32, 34]
    : [64, 58, 50, 44, 38, 32, 28, 30, 38, 52, 62, 66];

  const months = [];
  const yTot = {
    solarKwh: 0, loadKwh: 0, importKwh: 0, exportKwh: 0,
    gasKwh: 0, pelletKg: 0, elecCost: 0,
    dpeElecImpKwh: 0, dpeGasKwh: 0, dpePelletKwh: 0
  };
  const baseTot = { importKwh: 0, exportKwh: 0, gasKwh: 0, pelletKg: 0, elecCost: 0 };

  for (let m = 0; m < 12; m++) {
    const days = (m === 1 && yr % 4 === 0) ? 29 : window.MONTH_DAYS[m];
    const midDate = `${yr}-${String(m + 1).padStart(2, '0')}-15`;
    const dayRes = window.simulateRepresentativeDay(midDate, baseClouds[m], 50, s.tempTarget, undefined, undefined, m);

    const mt = {
      m,
      name: window.MONTH_NAMES[m],
      days,
      solarKwh: dayRes.tot.solarKwh * days,
      loadKwh: dayRes.tot.loadKwh * days,
      importKwh: dayRes.tot.importKwh * days,
      exportKwh: dayRes.tot.exportKwh * days,
      gasKwh: dayRes.tot.gasKwh * days,
      pelletKg: dayRes.tot.pelletKg * days,
      elecCost: dayRes.tot.elecCost * days
    };
    mt.costEur = window.calcNetCostBreakdown(mt, days / 365).net;
    months.push(mt);

    yTot.solarKwh += mt.solarKwh;
    yTot.loadKwh += mt.loadKwh;
    yTot.importKwh += mt.importKwh;
    yTot.exportKwh += mt.exportKwh;
    yTot.gasKwh += mt.gasKwh;
    yTot.pelletKg += mt.pelletKg;
    yTot.elecCost += mt.elecCost;
    yTot.dpeElecImpKwh += dayRes.tot.dpeElecImpKwh * days;
    yTot.dpeGasKwh += dayRes.tot.dpeGasKwh * days;
    yTot.dpePelletKwh += dayRes.tot.dpePelletKwh * days;

    // Référence sans solaire ni batterie pour calculer l'amortissement exact
    if (s.panels > 0 || s.batteries > 0) {
      const bRes = window.simulateRepresentativeDay(midDate, baseClouds[m], 0, s.tempTarget, 0, 0, m);
      baseTot.importKwh += bRes.tot.importKwh * days;
      baseTot.gasKwh += bRes.tot.gasKwh * days;
      baseTot.pelletKg += bRes.tot.pelletKg * days;
      baseTot.elecCost += bRes.tot.elecCost * days;
    }
  }

  const netYr = window.calcNetCostBreakdown(yTot, 1).net;
  const baseNetYr = (s.panels > 0 || s.batteries > 0) ? window.calcNetCostBreakdown(baseTot, 1).net : netYr;

  s.annualProj = {
    months,
    yearTot: yTot,
    baselineNetYr: baseNetYr,
    dpeRes: window.computeDpeLabel(yTot)
  };
};

window.compute24hSeries = function () {
  const s = window.state;
  const res = window.simulateRepresentativeDay(s.dateStr, null, s.batSoc, s.tempInt);
  s.series24h = res.arr;
  s.series24hTot = res.tot;
  window.computeAnnualProjection();
  window.updateChartKpis();
};

window.updateChartKpis = function () {
  const s = window.state;
  const elSol = document.getElementById('gk-sol');
  if (!elSol) return;

  const isYear = s.chartMode === 'year';
  const T = isYear ? s.annualProj.yearTot : s.series24hTot;
  const netCost = window.calcNetCostBreakdown(T, isYear ? 1 : (1 / 365)).net;
  const autoC = T.solarKwh > 0.01 ? Math.min(100, ((T.solarKwh - T.exportKwh) / T.solarKwh) * 100) : 0;
  const auton = T.loadKwh > 0.01 ? Math.max(0, Math.min(100, ((T.loadKwh - T.importKwh) / T.loadKwh) * 100)) : 100;
  const suf = isYear ? 'Année (365j)' : '24h';

  document.getElementById('gk-lbl-sol').textContent = `☀ Production ${suf}`;
  document.getElementById('gk-lbl-load').textContent = `⚡ Consommation ${suf}`;
  document.getElementById('gk-lbl-cost').textContent = `💶 Facture nette ${suf}`;
  elSol.textContent = `${T.solarKwh.toFixed(isYear ? 0 : 1)} kWh`;
  document.getElementById('gk-load').textContent = `${T.loadKwh.toFixed(isYear ? 0 : 1)} kWh`;
  document.getElementById('gk-auto').textContent = `${Math.round(autoC)} %`;
  document.getElementById('gk-auton').textContent = `${Math.round(auton)} %`;
  document.getElementById('gk-cost').textContent = `${netCost.toFixed(isYear ? 0 : 2)} €`;
};
