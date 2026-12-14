// Every number the rules and the screen use: the board size and its layout on the canvas, the
// terrain each tile can be, the unit classes (their stats and what they can do), the map and where
// each side starts. Nothing here draws or decides a turn; the other modules read it.

export const CANVAS_WIDTH = 1024;
export const CANVAS_HEIGHT = 640;

export const COLS = 10;
export const ROWS = 8;
export const TILE = 56;
export const BOARD_X = 40;
export const BOARD_Y = 108;

/** The side panel to the right of the board, and the bottom hint bar. */
export const PANEL = { x: 624, y: 108, width: 376, height: 448 };
export const HINT_Y = 584;
export const END_BUTTON = { x: 624, y: 528, width: 376, height: 34 };

/** Battle length: the player loses if the causeway is still not held after this many turns. */
export const MAX_TURNS = 10;

/** One enemy unit acts every ENEMY_STEP_MS, so an AI turn can be watched move by move. */
export const ENEMY_STEP_MS = 700;
/** How long a unit glides from one tile to the next. */
export const GLIDE_MS = 320;
/** How long a floating number or a MISS note stays on screen. */
export const POPUP_MS = 1100;

/** Base chance to hit, before the defender's terrain takes its evade off it. */
export const BASE_HIT = 90;
export const MIN_HIT = 35;
export const MAX_HIT = 95;
/** Defence a Warden gains by bracing (waiting) until its next turn. */
export const BRACE_BONUS = 3;
/** Extra damage the next blow does to a unit the Ranger has marked. */
export const MARK_BONUS = 2;

export const TERRAIN = {
  plain: { name: 'Plain', code: '.', cost: 1, evade: 0, defense: 0, passable: true },
  forest: { name: 'Forest', code: 'f', cost: 2, evade: 30, defense: 0, passable: true },
  hill: { name: 'Hill', code: 'h', cost: 2, evade: 10, defense: 1, passable: true },
  water: { name: 'Water', code: '~', cost: Infinity, evade: 0, defense: 0, passable: false },
  wall: { name: 'Stone wall', code: '#', cost: Infinity, evade: 0, defense: 0, passable: false },
};

export const TERRAIN_BY_CODE = Object.fromEntries(Object.values(TERRAIN).map((t) => [t.code, t]));

export const CLASSES = {
  warden: {
    label: 'Warden', side: 'player', hp: 15, atk: 5, def: 3, mov: 4, range: [1, 1], splash: false,
    ability: 'Brace: waiting sets +3 defence until its next turn.',
  },
  ranger: {
    label: 'Ranger', side: 'player', hp: 11, atk: 5, def: 1, mov: 5, range: [2, 3], splash: false,
    ability: 'Longbow, 2-3 tiles. Marks its target: next blow +2.',
  },
  mage: {
    label: 'Ember Mage', side: 'player', hp: 10, atk: 6, def: 0, mov: 3, range: [2, 2], splash: true,
    ability: 'Ember burst: half damage to enemies beside the target.',
  },
  brute: {
    label: 'Brute', side: 'enemy', hp: 13, atk: 5, def: 2, mov: 3, range: [1, 1], splash: false,
    ability: 'Heavy: slow, hard to put down.',
  },
  skirmisher: {
    label: 'Skirmisher', side: 'enemy', hp: 8, atk: 4, def: 0, mov: 5, range: [1, 1], splash: false,
    ability: 'Fast: crosses the field in one turn.',
  },
  slinger: {
    label: 'Slinger', side: 'enemy', hp: 7, atk: 4, def: 0, mov: 4, range: [2, 3], splash: false,
    ability: 'Sling: shoots from two or three tiles away.',
  },
};

/**
 * The battles of the campaign, in order. Each map is one string per row, one character per tile
 * (see TERRAIN for the codes), with both sides' starting units. The company starts in the west.
 */
export const BATTLES = [
  {
    name: 'ASHFALL CAUSEWAY',
    subtitle: 'a stone causeway, one bridge, one battle',
    rows: [
      '..ff..~~..',
      '.f..h.~~..',
      '..h..#....',
      '..f...#.f.',
      '....ff....',
      '.#.....h..',
      '..ff..~...',
      '....~~..f.',
    ],
    player: [
      { cls: 'warden', name: 'Aud', x: 0, y: 5 },
      { cls: 'mage', name: 'Ysolt', x: 1, y: 6 },
      { cls: 'ranger', name: 'Tove', x: 0, y: 7 },
    ],
    enemy: [
      { cls: 'brute', name: 'Brute I', x: 9, y: 0 },
      { cls: 'skirmisher', name: 'Skirmisher', x: 8, y: 0 },
      { cls: 'slinger', name: 'Slinger I', x: 8, y: 1 },
      { cls: 'brute', name: 'Brute II', x: 9, y: 2 },
      { cls: 'slinger', name: 'Slinger II', x: 6, y: 2 },
    ],
  },
  {
    name: 'CINDER FORD',
    subtitle: 'a river, two fords, and raiders on the far bank',
    rows: [
      '..f..~.f..',
      '.h...~....',
      '..#..~...#',
      '.....f..h.',
      '.f...~....',
      '..f......f',
      '.h...~....',
      '.....~.f..',
    ],
    player: [
      { cls: 'warden', name: 'Aud', x: 1, y: 3 },
      { cls: 'mage', name: 'Ysolt', x: 0, y: 4 },
      { cls: 'ranger', name: 'Tove', x: 0, y: 2 },
    ],
    enemy: [
      { cls: 'brute', name: 'Brute', x: 9, y: 3 },
      { cls: 'skirmisher', name: 'Reaver I', x: 8, y: 2 },
      { cls: 'skirmisher', name: 'Reaver II', x: 8, y: 5 },
      { cls: 'slinger', name: 'Slinger I', x: 9, y: 4 },
      { cls: 'slinger', name: 'Slinger II', x: 9, y: 6 },
    ],
  },
  {
    name: 'SHADOWVALE',
    subtitle: 'a narrow valley where numbers mean little',
    rows: [
      '........h#',
      '.f.f.f....',
      '..f#..f#..',
      '.....#....',
      '....#...#.',
      '..f#..f#..',
      '.f.f.f...h',
      '.........#',
    ],
    player: [
      { cls: 'ranger', name: 'Tove', x: 2, y: 3 },
      { cls: 'mage', name: 'Ysolt', x: 2, y: 4 },
      { cls: 'warden', name: 'Aud', x: 1, y: 4 },
    ],
    enemy: [
      { cls: 'skirmisher', name: 'Scout I', x: 7, y: 2 },
      { cls: 'slinger', name: 'Archer I', x: 8, y: 3 },
      { cls: 'brute', name: 'Warlord', x: 7, y: 4 },
      { cls: 'slinger', name: 'Archer II', x: 8, y: 5 },
      { cls: 'skirmisher', name: 'Scout II', x: 7, y: 6 },
    ],
  },
];

export const BEST_KEY = 'ashfall-causeway-best-turn';
