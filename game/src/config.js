// Every tuning number, colour, place and mission in one place. The world is a 3200x2400
// star map; the renderer shows a 1280x720 window that follows the ship. No rule below
// depends on the screen size.

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The camera window the renderer paints, in logical pixels. */
export const VIEW = { width: 1280, height: 720 };

/** The whole star map. */
export const WORLD = { width: 3200, height: 2400 };

export const SHIP = {
  radius: 14,
  thrust: 260,
  maxSpeed: 320,
  drag: 0.35,
  fuelPerSecond: 1.6,
  hull: 100,
  fuel: 100,
  cargoCap: 6,
};

export const SCAN = {
  baseRange: 320,
  rangePerLevel: 140,
  fuelCost: 2,
  cooldown: 1.2,
};

/**
 * The twist: the FAR BEACON is dark and uncharted until the ship triangulates it.
 * Each anomaly scan logs one bearing toward it; at this many signals the beacon is
 * revealed on the map and can be flown to and scanned.
 */
export const BEACON_SIGNALS = 3;

export const ECONOMY = {
  orePrice: 12,
  dataPrice: 15,
  fuelPrice: 1,
  repairPrice: 1,
  podReward: 25,
  missionReward: [0, 40, 30, 50, 45, 60, 55, 70, 65, 80, 120],
};

export const UPGRADES = [
  { id: 'engine', name: 'Engine Mk II', desc: '+45% thrust, +20% top speed', cost: 60, level: 1 },
  { id: 'tank', name: 'Tank Mk II', desc: '+60 max fuel', cost: 55, level: 1 },
  { id: 'scanner', name: 'Scanner Mk II', desc: '+160 scan range', cost: 50, level: 1 },
  { id: 'cargo', name: 'Cargo Rack', desc: '+6 cargo space', cost: 45, level: 1 },
];

/**
 * The ten numbered missions of the Kestrel Reach survey. Each one names a target kind and a
 * count; the world checks it off as the player does the work, then pays the reward and opens
 * the next. Mission 10 ends the campaign.
 */
export const MISSIONS = [
  { id: 1, title: 'First Light', brief: 'Scan planet VEYRA (fly close, press E).', kind: 'survey', target: 'VEYRA', count: 1 },
  { id: 2, title: 'Helion Run', brief: 'Mine 3 HELION ORE from the asteroid belt.', kind: 'mine', target: 'HELION ORE', count: 3 },
  { id: 3, title: 'Lost Voices', brief: 'Rescue the drifting CREW POD near the belt.', kind: 'rescue', target: 'CREW POD', count: 1 },
  { id: 4, title: 'The Whisper', brief: 'Scan the WHISPER ANOMALY in the deep field.', kind: 'survey', target: 'WHISPER', count: 1 },
  { id: 5, title: 'Pay the Port', brief: 'Deliver 3 HELION ORE to HAVENPORT station.', kind: 'deliver', target: 'HELION ORE', count: 3 },
  { id: 6, title: 'Twin Suns', brief: 'Survey planets TALA and ROOK.', kind: 'survey', target: 'TALA+ROOK', count: 2 },
  { id: 7, title: 'Deep Data', brief: 'Scan 3 ANOMALIES anywhere in the Reach.', kind: 'scan', target: 'ANOMALY', count: 3 },
  { id: 8, title: 'Second Watch', brief: 'Rescue 2 more CREW PODS.', kind: 'rescue', target: 'CREW POD', count: 2 },
  { id: 9, title: 'Full Hold', brief: 'Mine 6 HELION ORE and deliver them to HAVENPORT.', kind: 'deliver', target: 'HELION ORE', count: 6 },
  { id: 10, title: 'Far Beacon', brief: 'Scan 3 ANOMALIES to reveal the FAR BEACON, then scan it.', kind: 'survey', target: 'FAR BEACON', count: 1 },
];

/** Fixed places on the map, placed by hand so every run has the same geography. */
export const PLACES = {
  station: { x: 1600, y: 1200, name: 'HAVENPORT', radius: 46 },
  planets: [
    { name: 'VEYRA', x: 620, y: 520, radius: 58, color: '#7ec8e3', ring: false },
    { name: 'TALA', x: 2620, y: 620, radius: 44, color: '#e8a87c', ring: true },
    { name: 'ROOK', x: 2820, y: 1780, radius: 52, color: '#9db98a', ring: false },
    { name: 'MIRA', x: 480, y: 1960, radius: 38, color: '#c9a0dc', ring: true },
  ],
  beacon: { name: 'FAR BEACON', x: 3050, y: 220, radius: 22 },
  anomaly: { name: 'WHISPER', x: 2380, y: 2050, radius: 30 },
};

export const BELT = { x: 900, y: 1500, width: 1500, height: 500, rocks: 26 };

export const PALETTE = {
  backdrop: '#05070f',
  space: '#0a0e1e',
  star: '#dfe6ff',
  grid: '#141a2e',
  ship: '#ffd166',
  shipTrim: '#f4f1de',
  thrust: '#ff9f1c',
  planetRing: '#8b93a3',
  rock: '#8d8578',
  ore: '#f2c94c',
  oreGlow: '#ffe066',
  pod: '#7ee0a3',
  anomaly: '#c77dff',
  station: '#4fc3f7',
  scan: '#4cc9f0',
  hud: '#0d1526',
  hudLine: '#22304d',
  text: '#eef1f5',
  muted: '#8b93a3',
  good: '#7ee0a3',
  warn: '#ffb703',
  bad: '#e5534b',
  panel: '#101827',
  gold: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best campaign result is kept between visits (this browser only). */
export const BEST_KEY = 'kestrel-reach.best';
