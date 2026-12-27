/* ==========================================================================
   HéliHome V6.4 — Maison-Simulateur
   État global de la simulation, tableau NF C 15-100 et scénarios prédéfinis
   ========================================================================== */

window.state = {
  // Navigation & vues
  view: 'house',          // 'house' | 'panel' | 'chart'
  activeTab: 'apps',      // 'apps' | 'therm' | 'energy'
  chartMode: '24h',       // '24h' | 'year'
  bilanPeriod: 'day',     // 'day' | 'month' | 'year'
  bilanMode: 'proj',      // 'proj' | 'sim'
  miniChartOpen: true,

  // Temps, localisation & météo (départ au 1er janvier 2026 à 00h00, vitesse x60)
  city: 'pont_audemer',
  dateStr: '2026-01-01',
  minutes: 0,
  playing: false,
  speed: 60,
  clouds: 45,
  dynamicWeather: false,  // Passages nuageux fluides & aléas thermiques
  weatherOffsetC: 0,      // Décalage thermique dynamique (°C)

  // Simulation de vie normale d'une famille
  familyMode: false,
  adults: 2,
  children: 2,
  familyActivity: 'Désactivée (contrôle manuel)',
  lastFamShowerSlot: -1,

  // Matériel solaire, batterie & Smart Grid (défauts: 4 PV, 0 batterie, 6 kVA)
  panels: 4,
  roofOrient: 'south',    // 'south' | 'ew' | 'flat'
  batteries: 0,
  batSoc: 50,
  linkyKva: 6,
  tariff: 'base',         // 'base' | 'hphc' | 'tempo'
  hcProfile: 'seasonal',  // 'seasonal' (Réforme 2026) | 'split' (00h-05h & 14h-17h) | 'night' (22h-06h)
  tempoColor: 'blue',     // 'blue' | 'white' | 'red'
  batGridChargeHC: false, // Arbitrage batterie Enphase en Heures Creuses
  shedderOn: false,       // Délesteur automatique au seuil de 88 % Linky
  shedActiveList: [],
  v2hOn: false,           // Voiture bidirectionnelle V2H (60 kWh, réserve 20%)
  evSoc: 70,
  offGrid: false,

  // Tarifs combustibles & coûts d'investissement (ROI)
  sellPrice: 0.04,
  gasPrice: 0.11,
  pelletPrice: 0.40,
  pvUnitCost: 500,
  batUnitCost: 3500,

  // Bâti, Thermique & DPE (défaut: 100 m², Isolation B)
  dpe: 'B',
  dpeRule: '2026',        // '2026' (x1.9) | '2027' (x1.7)
  houseType: 'plain',     // 'plain' | 'etage'
  surface: 100,
  windowOpen: false,
  shuttersClosed: false,  // Volets roulants fermés (−75% apports solaires, −9% déperditions)
  tempTarget: 20,
  thermoMode: 'fixed',    // 'fixed' | 'eco_night' | 'eco_work'
  tempEco: 17,            // Consigne Éco (°C)
  vmcType: 'sf',          // 'sf' (Simple Flux 45W) | 'df' (Double Flux 75W, récup. 80%)
  autoTemp: true,
  tempExt: 4.0,
  tempInt: 19.5,
  heatType: 'pac',        // 'off' | 'elec' | 'pac' | 'gas' | 'pellet'
  heatAuxType: 'none',    // 'none' | 'elec' | 'pac' | 'gas' | 'pellet' (Appoint / Relève)
  heatAuxMode: 'cold',    // 'cold' (< 2°C) | 'tempo_red' (Tempo Rouge / HP) | 'hybrid' (50/50 + Renfort)
  acOn: true,
  heatingActive: false,
  coolingActive: false,
  pelletKg: 0,
  gasKwhLive: 0,

  // Ballon ECS 200L (consigne 10°C à 90°C)
  ecsType: 'elec',        // 'elec' | 'thermo' | 'gas' | 'solar'
  ecsPilot: 'manual',     // 'manual' | 'hc' | 'router'
  ecsTarget: 55,
  ecsTemp: 55.0,
  ecsHeating: false,

  // Jacuzzi / Spa (consigne fixe 38°C, désactivé par défaut)
  jacuzzi: false,
  spaTemp: 38.0,
  spaHeating: false,

  // Appareils domestiques (VE, Piscine, Jacuzzi OFF par défaut)
  hobRings: 0,
  oven: false,
  dishwasher: false,
  kettle: false,
  washer: false,
  dryer: false,
  evMode: 'off',          // 'off' | '3700' | '7400'
  evPilot: 'manual',      // 'manual' | 'hc' | 'router'
  pool: false,
  fridge: true,
  boxWifi: true,
  vmc: true,
  tv: false,
  pc: false,
  led: false,

  // Tableau électrique NF C 15-100 & Pic de redémarrage à froid (Cold Load Pickup)
  agcpOn: true,
  linkyTripped: false,
  backupTripped: false,
  lastTripReason: '',
  overloadSec: 0,
  inrushSec: 0,

  rcds: {
    1: { name: 'Type A 63A — Spécialisés',       on: true, tripped: false },
    2: { name: 'Type AC 63A — Thermique & Ext.', on: true, tripped: false },
    3: { name: 'Type AC 40A — Cuisine & Vie',    on: true, tripped: false }
  },

  breakers: {
    b_solar: { row: 0, lbl: 'C20', rating: 20, name: 'Solaire PV',      on: true, tripped: false },
    b_bat:   { row: 0, lbl: 'C25', rating: 25, name: 'Batteries IQ',    on: true, tripped: false },
    b_hob:   { row: 1, lbl: 'C32', rating: 32, name: 'Plaques Ind.',    on: true, tripped: false },
    b_wash:  { row: 1, lbl: 'C20', rating: 20, name: 'Lave-linge',      on: true, tripped: false },
    b_ev:    { row: 1, lbl: 'C32', rating: 32, name: 'Borne VE',        on: true, tripped: false },
    b_heat:  { row: 2, lbl: 'C20', rating: 20, name: 'Chauffage',       on: true, tripped: false },
    b_ac:    { row: 2, lbl: 'C16', rating: 16, name: 'Climatisation',   on: true, tripped: false },
    b_ecs:   { row: 2, lbl: 'C20', rating: 20, name: 'Chauffe-eau',     on: true, tripped: false },
    b_spa:   { row: 2, lbl: 'C20', rating: 20, name: 'Jacuzzi 38°C',    on: true, tripped: false },
    b_pool:  { row: 2, lbl: 'C16', rating: 16, name: 'Piscine',         on: true, tripped: false },
    b_oven:  { row: 3, lbl: 'C20', rating: 20, name: 'Four',            on: true, tripped: false },
    b_dw:    { row: 3, lbl: 'C20', rating: 20, name: 'Lave-vaisselle',  on: true, tripped: false },
    b_dry:   { row: 3, lbl: 'C20', rating: 20, name: 'Sèche-linge',     on: true, tripped: false },
    b_kitch: { row: 3, lbl: 'C16', rating: 16, name: 'Prises Cuisine',  on: true, tripped: false },
    b_multi: { row: 3, lbl: 'C16', rating: 16, name: 'Box / TV / PC',   on: true, tripped: false },
    b_light: { row: 3, lbl: 'C10', rating: 10, name: 'Éclair. & VMC',   on: true, tripped: false }
  },

  // Cumuls simulés en direct (Jour / Mois / Année)
  simDays: 0,
  daily:   { solarKwh: 0, loadKwh: 0, importKwh: 0, exportKwh: 0, gasKwh: 0, pelletKg: 0, elecCost: 0 },
  monthly: { solarKwh: 0, loadKwh: 0, importKwh: 0, exportKwh: 0, gasKwh: 0, pelletKg: 0, elecCost: 0, days: 1 },
  yearly:  { solarKwh: 0, loadKwh: 0, importKwh: 0, exportKwh: 0, gasKwh: 0, pelletKg: 0, elecCost: 0, days: 1 },

  // Cache de projection annuelle 12 mois + DPE + ROI
  projCacheKey: '',
  annualProj: {
    months: [],
    yearTot: {
      solarKwh: 0, loadKwh: 0, importKwh: 0, exportKwh: 0,
      gasKwh: 0, pelletKg: 0, elecCost: 0,
      dpeElecImpKwh: 0, dpeGasKwh: 0, dpePelletKwh: 0
    },
    baselineNetYr: 0,
    dpeRes: { letter: 'B', epLetter: 'B', gesLetter: 'A', limiting: 'Énergie Primaire', epPerM2: 0, gesPerM2: 0 }
  },

  // Séries 24h & survol graphique
  series24h: [],
  series24hTot: { solarKwh: 0, loadKwh: 0, importKwh: 0, exportKwh: 0, gasKwh: 0, pelletKg: 0, elecCost: 0 },
  hoverIdx: -1,

  // Mesures instantanées mises à jour par physics.js
  live: {
    sunAlt: 0,
    solarW: 0,
    solarPotentialW: 0,   // Production potentielle si micro-onduleurs non découplés
    loadW: 0,
    batW: 0,
    gridW: 0,
    v2hW: 0,
    batGridChgW: 0,
    shedList: [],
    envW: 0,
    winW: 0,
    solGainW: 0,
    vmcSaveW: 0,
    activeTargetC: 20,
    copTxt: '—',
    heatW: 0,
    heatThW: 0,
    heatGasW: 0,
    heatPelletKgHr: 0,
    heatActiveSource: 'none', // 'none' | 'main' | 'aux' | 'both'
    heatActiveTypes: [],      // Types actifs à l'instant t (ex: ['pac', 'pellet'])
    acW: 0,
    ecsW: 0,
    spaW: 0,
    fridgeW: 0,
    brkW: {}
  }
};

/**
 * Réinitialise les protections puis charge un scénario prédéfini.
 */
window.applyScenario = function (id) {
  const s = window.state;

  // Remise à zéro propre des défauts et charges ponctuelles
  s.linkyTripped = false;
  s.backupTripped = false;
  s.agcpOn = true;
  s.overloadSec = 0;
  s.inrushSec = 0;
  s.lastTripReason = '';
  Object.values(s.rcds).forEach(r => { r.on = true; r.tripped = false; });
  Object.values(s.breakers).forEach(b => { b.on = true; b.tripped = false; });

  s.familyMode = false;
  s.windowOpen = false;
  s.shuttersClosed = false;
  s.thermoMode = 'fixed';
  s.tempEco = 17;
  s.vmcType = 'sf';
  s.dynamicWeather = false;
  s.weatherOffsetC = 0;
  s.offGrid = false;
  s.autoTemp = true;
  s.hobRings = 0;
  s.oven = false;
  s.dishwasher = false;
  s.kettle = false;
  s.washer = false;
  s.dryer = false;
  s.evMode = 'off';
  s.pool = false;
  s.jacuzzi = false;
  s.tv = false;
  s.pc = false;
  s.led = false;
  s.ecsPilot = 'manual';
  s.evPilot = 'manual';
  s.shedderOn = false;
  s.v2hOn = false;
  s.batGridChargeHC = false;
  s.tempoColor = 'blue';
  s.tariff = 'base';
  s.hcProfile = 'seasonal';
  s.heatAuxType = 'none';
  s.heatAuxMode = 'cold';

  if (id === 'init_2026') {
    s.city = 'pont_audemer'; s.dateStr = '2026-01-01'; s.minutes = 0; s.clouds = 45;
    s.dpe = 'B'; s.surface = 100; s.houseType = 'plain';
    s.heatType = 'pac'; s.ecsType = 'elec'; s.acOn = true;
    s.tempInt = 19.5; s.tempTarget = 20; s.ecsTemp = 55; s.ecsTarget = 55;
    s.panels = 4; s.batteries = 0; s.batSoc = 50; s.linkyKva = 6; s.speed = 60;
  } else if (id === 'hc_day_summer') {
    s.city = 'pont_audemer'; s.dateStr = '2026-06-21'; s.minutes = 810; s.clouds = 20;
    s.tariff = 'hphc'; s.hcProfile = 'seasonal';
    s.dpe = 'B'; s.heatType = 'pac'; s.ecsType = 'thermo'; s.ecsPilot = 'hc'; s.ecsTemp = 46;
    s.evMode = '3700'; s.evPilot = 'hc'; s.evSoc = 55;
    s.panels = 6; s.batteries = 0; s.linkyKva = 6;
  } else if (id === 'tempo_red') {
    s.city = 'pont_audemer'; s.dateStr = '2026-01-20'; s.minutes = 1140; s.clouds = 70;
    s.tariff = 'tempo'; s.tempoColor = 'red'; s.batGridChargeHC = true;
    s.v2hOn = true; s.evSoc = 75;
    s.dpe = 'B'; s.heatType = 'pac'; s.ecsType = 'thermo'; s.ecsPilot = 'hc';
    s.panels = 8; s.batteries = 1; s.batSoc = 85;
    s.hobRings = 2; s.tv = true; s.led = true;
  } else if (id === 'hybrid_tempo') {
    s.city = 'pont_audemer'; s.dateStr = '2026-01-20'; s.minutes = 1140; s.clouds = 75;
    s.tariff = 'tempo'; s.tempoColor = 'red';
    s.dpe = 'C'; s.heatType = 'pac'; s.heatAuxType = 'pellet'; s.heatAuxMode = 'tempo_red';
    s.ecsType = 'thermo'; s.ecsPilot = 'hc'; s.tempInt = 18.8; s.tempTarget = 20;
    s.panels = 6; s.batteries = 0; s.tv = true; s.led = true;
  } else if (id === 'hybrid_pac_gas') {
    s.city = 'jemappes'; s.dateStr = '2026-01-18'; s.minutes = 420; s.clouds = 80;
    s.dpe = 'D'; s.heatType = 'pac'; s.heatAuxType = 'gas'; s.heatAuxMode = 'cold';
    s.autoTemp = false; s.tempExt = -2.0; s.tempInt = 18.5; s.tempTarget = 20;
    s.ecsType = 'thermo'; s.panels = 4; s.batteries = 0;
  } else if (id === 'shedder_6kva') {
    s.city = 'pont_audemer'; s.dateStr = '2026-11-18'; s.minutes = 1170; s.clouds = 65;
    s.linkyKva = 6; s.shedderOn = true; s.batteries = 0; s.panels = 4;
    s.hobRings = 3; s.evMode = '3700'; s.ecsTemp = 45; s.ecsHeating = true;
    s.tv = true; s.led = true;
  } else if (id === 'dynamic_clouds') {
    s.city = 'pont_audemer'; s.dateStr = '2026-05-12'; s.minutes = 660;
    s.dynamicWeather = true; s.playing = true; s.speed = 600;
    s.panels = 8; s.batteries = 1; s.batSoc = 60;
    s.dpe = 'B'; s.heatType = 'pac'; s.ecsType = 'thermo'; s.ecsPilot = 'router';
  } else if (id === 'eco_vmc_df') {
    s.city = 'pont_audemer'; s.dateStr = '2026-01-15'; s.minutes = 1350; s.clouds = 60;
    s.dpe = 'B'; s.vmc = true; s.vmcType = 'df';
    s.shuttersClosed = true; s.thermoMode = 'eco_work'; s.tempTarget = 20; s.tempEco = 17;
    s.tempInt = 18.2; s.heatType = 'pac'; s.ecsType = 'thermo'; s.ecsPilot = 'hc';
    s.panels = 6; s.batteries = 0;
  } else if (id === 'summer_opt') {
    s.city = 'pont_audemer'; s.dateStr = '2026-06-21'; s.minutes = 780; s.clouds = 10;
    s.dpe = 'B'; s.surface = 100; s.heatType = 'pac'; s.ecsType = 'thermo'; s.ecsPilot = 'router';
    s.acOn = true; s.panels = 8; s.batteries = 1; s.batSoc = 50; s.linkyKva = 6;
  } else if (id === 'family_life') {
    s.city = 'pont_audemer'; s.dateStr = '2026-05-15'; s.minutes = 420; s.clouds = 25;
    s.familyMode = true; s.adults = 2; s.children = 2; s.playing = true; s.speed = 3600;
  } else if (id === 'gas_vs_pac') {
    s.city = 'pont_audemer'; s.dateStr = '2026-01-15'; s.minutes = 1140; s.clouds = 75;
    s.dpe = 'D'; s.heatType = 'gas'; s.ecsType = 'gas';
    s.tempInt = 18.5; s.tempTarget = 20; s.panels = 4; s.batteries = 0;
    s.tv = true; s.led = true;
  } else if (id === 'pellet_winter') {
    s.city = 'jemappes'; s.dateStr = '2026-01-18'; s.minutes = 1110; s.clouds = 80;
    s.dpe = 'C'; s.heatType = 'pellet'; s.ecsType = 'thermo';
    s.tempInt = 18.5; s.tempTarget = 21; s.panels = 4; s.batteries = 0;
    s.tv = true; s.led = true;
  } else if (id === 'worst_winter') {
    s.city = 'jemappes'; s.dateStr = '2026-12-21'; s.minutes = 1140; s.clouds = 90;
    s.dpe = 'E'; s.heatType = 'elec'; s.ecsType = 'elec';
    s.tempInt = 17; s.tempTarget = 21; s.ecsTemp = 45;
    s.linkyKva = 6; s.batteries = 0; s.hobRings = 2; s.oven = true; s.tv = true; s.led = true;
  } else if (id === 'heatwave_48') {
    s.city = 'cavalaire'; s.dateStr = '2026-07-24'; s.minutes = 900; s.clouds = 0;
    s.autoTemp = false; s.tempExt = 48; s.tempInt = 31; s.tempTarget = 22;
    s.acOn = true; s.windowOpen = true;
  } else if (id === 'dinner_4hob') {
    s.city = 'pont_audemer'; s.dateStr = '2026-11-12'; s.minutes = 1170; s.clouds = 60;
    s.linkyKva = 9; s.hobRings = 4; s.oven = true; s.kettle = true; s.tv = true; s.led = true;
  } else if (id === 'backup_outage') {
    s.city = 'pont_audemer'; s.dateStr = '2026-10-18'; s.minutes = 1200;
    s.offGrid = true; s.batteries = 1; s.batSoc = 75; s.oven = true; s.hobRings = 2;
  }

  s.projCacheKey = '';
  if (typeof window.syncAll === 'function') window.syncAll();
};