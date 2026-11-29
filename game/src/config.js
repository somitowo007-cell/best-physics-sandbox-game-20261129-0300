// Tinkerfall Yard — every tuning number, colour and catalogue entry in one place.
// The yard is a fixed 1280x720 logical area; the renderer scales it to the window,
// so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 648 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PHYSICS = {
  gravity: 1500,          // px/s^2, "Earth" in the yard
  iterations: 10,         // impulse solver passes per step
  slop: 0.6,              // px of overlap forgiven before correction
  correction: 0.75,       // fraction of remaining overlap pushed out per step
  sleepSpeed: 27,         // px/s below which a body may fall asleep (gravity adds ~25/step)
  sleepSpin: 0.6,         // rad/s below which a body may fall asleep
  sleepDelay: 0.5,        // seconds of stillness before sleeping
  maxBodies: 260,
};

export const GRAVITIES = [
  { id: 'moon', label: 'Moon', g: 380 },
  { id: 'earth', label: 'Earth', g: 1500 },
  { id: 'jupiter', label: 'Jupiter', g: 3200 },
  { id: 'zero', label: 'Zero-G', g: 0 },
];

/**
 * The parts catalogue. shape: 'box' | 'circle'. w/h for boxes, r for circles.
 * density scales mass; friction 0..1; restitution is bounciness 0..1.
 * `buoyancy` < 1 means the part floats up against gravity (balloons).
 */
export const PARTS = {
  crate:  { label: 'Wood crate', shape: 'box', w: 52, h: 52, density: 1.0, friction: 0.75, restitution: 0.08, material: 'wood' },
  plank:  { label: 'Plank', shape: 'box', w: 150, h: 18, density: 0.8, friction: 0.65, restitution: 0.05, material: 'wood' },
  beam:   { label: 'Long beam', shape: 'box', w: 230, h: 20, density: 0.85, friction: 0.65, restitution: 0.05, material: 'wood' },
  steel:  { label: 'Steel block', shape: 'box', w: 48, h: 48, density: 3.4, friction: 0.45, restitution: 0.02, material: 'steel' },
  ball:   { label: 'Rubber ball', shape: 'circle', r: 24, density: 0.7, friction: 0.55, restitution: 0.72, material: 'rubber' },
  wheel:  { label: 'Wheel', shape: 'circle', r: 27, density: 1.1, friction: 0.95, restitution: 0.05, material: 'tire', motor: true },
  ramp:   { label: 'Ramp (fixed)', shape: 'box', w: 180, h: 20, density: 1.0, friction: 0.5, restitution: 0.0, material: 'wood', fixed: true, angle: -0.42 },
  tnt:    { label: 'TNT crate', shape: 'box', w: 50, h: 50, density: 1.2, friction: 0.7, restitution: 0.05, material: 'tnt', explosive: true },
  balloon:{ label: 'Balloon', shape: 'circle', r: 26, density: 0.25, friction: 0.3, restitution: 0.35, material: 'balloon', buoyancy: -0.55 },
  barrel: { label: 'Barrel', shape: 'box', w: 44, h: 62, density: 1.3, friction: 0.6, restitution: 0.15, material: 'barrel' },
};

export const PART_ORDER = ['crate', 'plank', 'beam', 'steel', 'ball', 'wheel', 'ramp', 'tnt', 'balloon', 'barrel'];

/** Tools in toolbar order. `part` tools spawn PARTS[part]; the rest act on existing bodies. */
export const TOOLS = [
  { id: 'hand', label: 'Move', hint: 'Drag parts, throw them, click TNT to light it' },
  { id: 'crate', label: 'Crate', part: 'crate', hint: 'Click to place a wood crate' },
  { id: 'plank', label: 'Plank', part: 'plank', hint: 'Click to place a plank (R rotates)' },
  { id: 'beam', label: 'Beam', part: 'beam', hint: 'Click to place a long beam' },
  { id: 'steel', label: 'Steel', part: 'steel', hint: 'Heavy block — great counterweight' },
  { id: 'ball', label: 'Ball', part: 'ball', hint: 'Bouncy rubber ball' },
  { id: 'wheel', label: 'Wheel', part: 'wheel', hint: 'Motor wheel — weld to a plank, drive with A/D' },
  { id: 'ramp', label: 'Ramp', part: 'ramp', hint: 'Fixed ramp, pinned to the yard' },
  { id: 'tnt', label: 'TNT', part: 'tnt', hint: 'Explosive crate — light it with the Move tool' },
  { id: 'balloon', label: 'Balloon', part: 'balloon', hint: 'Floats up — weld it on to lift a build' },
  { id: 'barrel', label: 'Barrel', part: 'barrel', hint: 'Rolls and tips like a barrel should' },
  { id: 'weld', label: 'Weld', hint: 'Click two parts to bolt them together' },
  { id: 'rope', label: 'Rope', hint: 'Click two parts to tie a rope between them' },
  { id: 'pin', label: 'Pin', hint: 'Click a part to pin / unpin it in place' },
  { id: 'blast', label: 'Blast', hint: 'Click anywhere for a boom' },
  { id: 'erase', label: 'Erase', hint: 'Click a part to remove it (right-click works too)' },
];

export const CHALLENGES = [
  { id: 'free', label: 'Free build', goal: 'Build anything. Break it. Build it better.' },
  { id: 'tower', label: 'Tower: reach the line', goal: 'Stack parts so something rests above the dashed line for 2 s.' },
  { id: 'bridge', label: 'Bridge the pit', goal: 'Bridge the pit and get the red ball into the bucket.' },
  { id: 'demolition', label: 'Demolition', goal: 'Knock every gold target crate off its pedestal.' },
  { id: 'vehicle', label: 'Cart to the flag', goal: 'Build a cart (plank + wheels + welds) and drive it to the flag with A/D.' },
];

export const PALETTE = {
  skyTop: '#7ec8e8',
  skyBottom: '#d8f2e4',
  hillFar: '#8fd0a8',
  hillNear: '#5fb97e',
  fence: '#b08954',
  fenceDark: '#8a683c',
  grass: '#57a85e',
  dirt: '#8a5a33',
  dirtDark: '#6f4525',
  wood: '#d9a45b',
  woodDark: '#a8742f',
  woodLight: '#f0c98a',
  steel: '#9fb4c4',
  steelDark: '#5f7585',
  rubber: '#e5534b',
  rubberDark: '#b7352e',
  tire: '#2b2f36',
  hub: '#f2c94c',
  tnt: '#d93a2b',
  tntDark: '#9e2417',
  balloon: '#f278b8',
  barrel: '#4f9db8',
  barrelDark: '#2f6d82',
  gold: '#f2c94c',
  panel: '#17303e',
  panelLight: '#1f4254',
  text: '#f4f8f5',
  muted: '#b8cdc2',
  accent: '#ffd94d',
  good: '#53d769',
  bad: '#ff6b5e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const BEST_KEY = 'tinkerfall-yard.best';
export const SAVE_KEY = 'tinkerfall-yard.save';
