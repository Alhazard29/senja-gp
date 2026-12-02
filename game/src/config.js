// SENJA GP — configuration: one place for every tunable number, name and colour.
// The game is an original sunset-circuit top-down racer: no borrowed names,
// art, music or levels.
export const GAME = {
  name: 'SENJA GP',
  subtitle: 'Sunset Circuit Racing',
  lapsToWin: 3,
  worldWidth: 2400,
  worldHeight: 1600,
  trackWidth: 96,
  canvasWidth: 1280,
  canvasHeight: 720,
};

// Closed-loop centreline control points of the Senja Circuit.
// Shape: long bottom straight, sweeping right hander, top esses,
// a tight infield hairpin, then a fast left back onto the straight.
export const TRACK_POINTS = [
  [420, 1180],
  [1150, 1250],
  [1850, 1140],
  [2080, 820],
  [1980, 430],
  [1520, 300],
  [1080, 340],
  [760, 520],
  [980, 700],
  [760, 900],
  [520, 1020],
  [330, 760],
];

// Start/finish sits on the bottom straight, near this world point.
export const START_ANCHOR = [800, 1215];

// The four cars: the player plus three rivals, each with its own
// silhouette colour, number and driving character.
export const CARS = [
  {
    id: 'player',
    name: 'Kamu',
    shortName: 'KAMU',
    colour: '#ffb020',
    darkColour: '#c47f00',
    number: '7',
    isPlayer: true,
    skill: 1.0,
    aggression: 0.5,
  },
  {
    id: 'bayu',
    name: 'Bayu',
    shortName: 'BAYU',
    colour: '#2ec5ff',
    darkColour: '#0a7fb8',
    number: '12',
    isPlayer: false,
    skill: 0.97,
    aggression: 0.62,
  },
  {
    id: 'sari',
    name: 'Sari',
    shortName: 'SARI',
    colour: '#ff5d8f',
    darkColour: '#b81f52',
    number: '23',
    isPlayer: false,
    skill: 0.94,
    aggression: 0.45,
  },
  {
    id: 'raka',
    name: 'Raka',
    shortName: 'RAKA',
    colour: '#7dff5e',
    darkColour: '#3da81f',
    number: '41',
    isPlayer: false,
    skill: 0.9,
    aggression: 0.7,
  },
];

// Arcade handling numbers. Speeds are px/s; the HUD shows km/h.
export const PHYSICS = {
  acceleration: 460,
  braking: 780,
  reverseAcceleration: 300,
  maxSpeed: 640,
  maxReverseSpeed: 150,
  offTrackMaxSpeed: 260,
  drag: 0.35,
  offTrackDrag: 1.6,
  grip: 8.5,
  offTrackGrip: 3.2,
  steerRate: 2.6,
  steerAtSpeed: 0.55,
  driftSteerBonus: 1.35,
  wallBounce: 0.35,
};

export const AI = {
  lookAheadBase: 150,
  lookAheadPerSpeed: 0.35,
  cornerSlowdown: 0.62,
  rubberBand: 0.07,
};
