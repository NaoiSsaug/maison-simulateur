/* ==========================================================================
   HéliHome V6.1 — Maison-Simulateur
   Constantes physiques, villes, barèmes DPE, tarifs et codes couleurs
   ========================================================================== */

window.MONTH_NAMES = [
  'Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin',
  'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'
];

window.MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

window.CONFIG = {
  // 3 localisations avec latitude et profil climatique annuel (T° hiver, T° été, amplitude diurne)
  cities: {
    pont_audemer: { name: 'Pont-Audemer',      lat: 49.35, tWin: 4.0,  tSum: 22.0, swing: 5.5 },
    jemappes:     { name: 'Jemappes',          lat: 50.45, tWin: 2.5,  tSum: 21.5, swing: 5.0 },
    cavalaire:    { name: 'Cavalaire-sur-Mer', lat: 43.17, tWin: 10.5, tSum: 30.5, swing: 6.5 }
  },

  // Coefficient global de déperdition volumique G (W / (m³·K)) selon l'isolation du bâti
  dpeG: {
    A: 0.35, // RE2020 très isolée
    B: 0.55, // RT 2012
    C: 0.80, // RT 2005
    D: 1.05, // Années 90-2000
    E: 1.35, // Années 80
    F: 1.75, // Avant 1975
    G: 2.20  // Passoire thermique
  },

  // Puissances des plaques à induction (0 à 4 feux) en Watts
  hobW: [0, 1600, 3200, 5000, 7200],

  // Abonnement annuel estimé du compteur Linky (€/an) par puissance souscrite (kVA)
  linkySubYr: {
    3: 115,
    6: 155,
    9: 195,
    12: 235,
    15: 275,
    18: 315,
    36: 520
  },

  // Abonnement annuel gaz (€/an)
  gasSubYr: 250,

  // Barèmes officiels DPE (double seuil Énergie Primaire & Climat GES)
  dpeColors: {
    A: '#009c6d',
    B: '#52b153',
    C: '#78bd76',
    D: '#d4c308',
    E: '#e69f00',
    F: '#eb6e26',
    G: '#d7221f'
  },
  dpeLetters: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
  dpeEpMax:   [70, 110, 180, 250, 330, 420, 9999],
  dpeGesMax:  [6, 11, 30, 50, 70, 100, 9999],

  // Tarifs EDF Tempo (€/kWh TTC indicatifs)
  tempoPrices: {
    blue:  { hc: 0.1288, hp: 0.1552 },
    white: { hc: 0.1447, hp: 0.1792 },
    red:   { hc: 0.1518, hp: 0.6586 }
  },

  // Palette dédiée aux câbles animés selon la nature et le sens du flux
  fluxColors: {
    solar:        '#38bdf8', // Bleu cyan — Solaire direct gratuit
    batCharge:    '#10b981', // Vert émeraude — Charge batterie
    batDischarge: '#a855f7', // Violet — Décharge batterie
    export:       '#a3e635', // Vert lime — Export surplus vers Linky
    import:       '#f59e0b', // Ambre — Import payant depuis Linky
    v2h:          '#06b6d4', // Cyan vif — Injection V2H depuis la voiture
    danger:       '#ef4444', // Rouge pulsant — Surcharge (>= 85% Linky)
    idle:         '#334155'  // Inactif
  }
};
