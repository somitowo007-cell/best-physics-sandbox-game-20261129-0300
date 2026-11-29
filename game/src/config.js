// Tinkerfall Yard — tuning numbers, colours and the parts catalogue (v2 rewrite).
// One home for every magic number so the engine, world and renderer agree.
export const W = 1280;
export const H = 720;
export const GROUND_Y = 660;
export const STEP = 1 / 60;
export const SUBSTEPS = 2;
export const ITERATIONS = 10;
export const SLOP = 0.5;
export const POS_CORRECT = 0.8;
export const SLEEP_SPEED = 8;
export const SLEEP_ANG = 0.15;
export const SLEEP_TIME = 0.6;
export const WAKE_SPEED = 30;
export const GRID = 16;

export const GRAVITIES = [
  { id: 'moon', label: 'Moon', g: 260 },
  { id: 'earth', label: 'Earth', g: 900 },
  { id: 'jupiter', label: 'Jupiter', g: 2100 },
  { id: 'zero', label: 'Zero-G', g: 0 },
];

export const PARTS = [
  { id: 'crate', label: 'Crate', shape: 'box', w: 44, h: 44, density: 1, friction: 0.6, rest: 0.05, color: '#d9a45b', sw: 'sw-wood' },
  { id: 'plank', label: 'Plank', shape: 'box', w: 150, h: 18, density: 0.8, friction: 0.55, rest: 0.05, color: '#c98f45', sw: 'sw-wood' },
  { id: 'beam', label: 'Beam', shape: 'box', w: 260, h: 20, density: 0.9, friction: 0.55, rest: 0.05, color: '#b57e35', sw: 'sw-wood' },
  { id: 'steel', label: 'Steel block', shape: 'box', w: 52, h: 52, density: 3.2, friction: 0.4, rest: 0.02, color: '#9fb4c4', sw: 'sw-steel' },
  { id: 'ball', label: 'Ball', shape: 'circle', r: 22, density: 0.7, friction: 0.5, rest: 0.55, color: '#e5534b', sw: 'sw-rubber' },
  { id: 'wheel', label: 'Motor wheel', shape: 'circle', r: 26, density: 1.4, friction: 0.95, rest: 0.1, color: '#2b2f36', sw: 'sw-tire', motor: true },
  { id: 'ramp', label: 'Ramp (fixed)', shape: 'box', w: 200, h: 16, density: 0, friction: 0.3, rest: 0.05, color: '#7a8b99', sw: 'sw-steel', fixed: true, angle: 0.42 },
  { id: 'tnt', label: 'TNT', shape: 'box', w: 46, h: 46, density: 1, friction: 0.6, rest: 0.05, color: '#d93a2b', sw: 'sw-tnt', tnt: true },
  { id: 'balloon', label: 'Balloon', shape: 'circle', r: 24, density: 0.15, friction: 0.2, rest: 0.3, color: '#f278b8', sw: 'sw-balloon', balloon: true },
  { id: 'barrel', label: 'Barrel', shape: 'box', w: 40, h: 58, density: 0.9, friction: 0.5, rest: 0.1, color: '#4f9db8', sw: 'sw-barrel' },
];

export const TOOLS = [
  { id: 'move', label: 'Move / throw' },
  { id: 'weld', label: 'Weld' },
  { id: 'rope', label: 'Rope' },
  { id: 'pin', label: 'Pin' },
  { id: 'blast', label: 'Blast' },
  { id: 'erase', label: 'Erase' },
];

export const PRESETS = [
  { id: 'tower', label: 'Tower' },
  { id: 'bridge', label: 'Bridge' },
  { id: 'cart', label: 'Cart' },
  { id: 'catapult', label: 'Catapult' },
  { id: 'castle', label: 'Castle' },
];

export const CHALLENGES = [
  { id: 'free', label: 'Free play', goal: 'Build anything. Weld a cart, light the TNT, knock it down.' },
  { id: 'tower', label: 'Tower', goal: 'Stack parts so something rests above the gold line.' },
  { id: 'bridge', label: 'Bridge the pit', goal: 'Bridge the pit and get the ball into the bucket.' },
  { id: 'demolition', label: 'Demolition', goal: 'Knock all gold targets off their pedestal.' },
  { id: 'cart', label: 'Cart to the flag', goal: 'Weld wheels to a plank and drive (A/D) to the flag.' },
];

export const COLORS = {
  skyTop: '#7ec8e8', skyBot: '#cdeffb', ground: '#6aa84f', groundDark: '#4c7a38',
  gold: '#ffd94d', ink: '#17303e', ghostOk: 'rgba(80,220,120,0.55)', ghostBad: 'rgba(230,70,60,0.55)',
};
