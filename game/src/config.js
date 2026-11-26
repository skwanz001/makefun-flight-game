// ARUNIKA — Island Ring Run. Every tuning number and colour in one place.
// The world is measured in feet: x runs east, z runs north, y is altitude above
// the sea. The renderer projects the world onto a fixed 1280x720 logical frame
// and scales it to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A knot in feet per second, so speeds stay in knots everywhere else. */
export const KNOT_FPS = 1.68781;

export const PLANE = {
  /** Top speed at full throttle, in knots. */
  maxSpeedKts: 165,
  /** Below this the wing stops flying: the nose drops and the controls go mushy. */
  stallKts: 88,
  /** How fast the throttle lever itself moves, per second. */
  throttleRate: 0.55,
  /** Roll toward the commanded bank, per second. */
  rollRate: 2.6,
  /** Steepest bank the pilot can hold, in radians. */
  maxBank: 0.85,
  /** Pitch authority, radians per second at full stick. */
  pitchRate: 0.42,
  /** Steepest climb and dive the stick commands, in radians. */
  maxPitch: 0.38,
  /** Fuel burnt per second at full throttle; cruise burns about two thirds of this. */
  fuelBurn: 0.32,
  /** Fuel a golden fuel ring gives back. */
  fuelRing: 30,
  /** Lowest altitude over open water before the sea takes the plane, in feet. */
  minSeaClearance: 14,
};

export const LIVES = 3;

/** A ring is passed when the plane crosses its plane within this many feet of its centre. */
export const RING = { radius: 150, perfectRadius: 55, points: 100, perfectBonus: 50 };

export const LANDING = {
  points: 300,
  /** The approach must be slower than this, in knots, and sinking gently. */
  maxSpeedKts: 135,
  maxSinkFps: 12,
  maxBank: 0.18,
};

/** The three sorties, flown in order; finishing one starts the next. */
export const MISSIONS = [
  {
    id: 'ring-run',
    name: 'Ring Run',
    brief: 'Fly the lagoon course and thread all 8 rings. Mind the fuel gauge — golden rings top the tank up.',
    rings: 8,
    wind: 0,
    fuelStart: 100,
    parSeconds: 150,
  },
  {
    id: 'island-hop',
    name: 'Island Hop',
    brief: 'Land on Pulau Kencana, then Pulau Api, then bring her home. Slow, low and straight over the numbers.',
    landings: ['kencana', 'api', 'home'],
    wind: 4,
    fuelStart: 100,
    parSeconds: 240,
  },
  {
    id: 'storm-courier',
    name: 'Storm Courier',
    brief: 'A squall is crossing the strait. Thread 6 rings in the crosswind and land home on a tight tank.',
    rings: 6,
    wind: 16,
    fuelStart: 80,
    parSeconds: 170,
  },
];

/** Dawn over the strait: one warm accent, deep blues, nothing neon. */
export const PALETTE = {
  skyTop: '#2c4d7d',
  skyMid: '#7fa8c9',
  skyHorizon: '#f6c98a',
  sun: '#ffd98a',
  sunCore: '#fff3c4',
  seaFar: '#3d7ea6',
  seaNear: '#1e5a7d',
  seaSpark: '#9fd4e8',
  sand: '#e8d29a',
  grass: '#4d8a4f',
  grassDark: '#35683a',
  jungle: '#2c5a33',
  volcano: '#5d4a42',
  volcanoTop: '#7d5a4a',
  smoke: '#cfd6dd',
  runway: '#3a3f46',
  runwayEdge: '#e8e4d8',
  runwayMark: '#f2c94c',
  planeBody: '#e8543f',
  planeWing: '#c9402e',
  planeTrim: '#f6f1e3',
  planeGlass: '#bfe3f2',
  ring: '#ffb347',
  ringNext: '#ffd98a',
  ringFuel: '#7ddc7d',
  ringPassed: '#8fce9b',
  ringMissed: '#d95f4b',
  cloud: '#f4ede0',
  hudText: '#f6f1e3',
  hudDim: '#b9c4c9',
  hudAmber: '#ffb347',
  hudRed: '#ff6b57',
  hudGreen: '#8fce9b',
  panel: 'rgba(16, 28, 40, 0.62)',
  panelEdge: 'rgba(246, 241, 227, 0.28)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const FONT_MONO = 'ui-monospace, "SF Mono", "Cascadia Mono", Menlo, monospace';

/** Where the best campaign score is kept between visits (this browser only). */
export const BEST_KEY = 'arunika.best';
