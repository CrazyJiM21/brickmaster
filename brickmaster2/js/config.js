/*
 * Shared constants. Loaded first; every other module reads from here.
 * The gameplay numbers (step sizes, stars, unlocks) are starting values to tune by playing.
 */
const CFG = {
    // World grid
    CELL: 10,                 // size of one cell (a 1x1 brick) in world units
    GRID_CELLS: 50,           // the baseplate is GRID_CELLS x GRID_CELLS
    MAX_HEIGHT: 40,           // tallest allowed build, in cells

    // Piece look
    GAP: 0.25,                // pieces are this much narrower than their cells, so seams stay visible
    STUD_RADIUS: 3,
    STUD_HEIGHT: 2,
    SOFT_WHITE: 0.76,         // the lightest a brick is painted (1 = pure white), see Pieces.material

    // Puzzle rules, per difficulty tier
    STEP_SIZE: { easy: 3, medium: 4, hard: 5 },                 // pieces per booklet step
    SCENE_OUTLINES: { easy: true, medium: false, hard: false }, // show where pieces go, in the scene
    UNLOCK_STARS: { easy: 0, medium: 10, hard: 24 },            // total stars needed to open a tier
    PAR_SECONDS_PER_PIECE: 6,                                   // time limit for the third star
    MAX_MISSES_FOR_STAR: 2,                                     // allowed misses for the second star
    HINT_MS: 2000,                                              // how long a hint shows the outlines
    COVER_MS: 2400,                                             // how long the finished model spins first
    ZONE_MARGIN: 1,                                             // cells around the model in the build zone

    // Tray
    TRAY_CELL_PX: 22,         // on-screen size of one cell in the side tray
    TRAY_STRIP_CELL_PX: 18,   // the same in the bottom strip on narrow screens
    TRAY_TILT: Math.PI / 6,   // tray camera tilt from straight down
    TRAY_GAP: 8,              // minimum distance between two pieces in the tray, world units

    SAVE_KEY: 'brickmaster.save.v1'
};

const PALETTE = [
    // Reds and pinks
    '#ef4444', '#dc2626', '#ec4899',
    // Oranges and ambers
    '#f97316', '#f59e0b', '#fbbf24', '#eab308', '#92400e', '#b45309',
    // Greens
    '#22c55e', '#16a34a', '#15803d',
    // Blues and cyans
    '#3b82f6', '#2563eb', '#1e40af', '#06b6d4',
    // Purples
    '#8b5cf6', '#a855f7',
    // Greys and neutrals
    '#ffffff', '#000000', '#9ca3af', '#6b7280', '#4b5563', '#374151', '#1f2937', '#111827',
    // Browns and others
    '#78350f', '#451a03', '#134e4a', '#1e1b4b', '#064e3b'
];

// Piece shapes as [x, y, z] sizes in cells, before rotation.
const SHAPES = {
    '1x1': [1, 1, 1],
    '1x2': [2, 1, 1],
    '1x3': [3, 1, 1],
    '1x4': [4, 1, 1],
    '2x2': [2, 1, 2],
    '2x3': [3, 1, 2],
    '2x4': [4, 1, 2],
    'p2': [1, 2, 1],          // pillars
    'p3': [1, 3, 1]
};

// The bricks a set can be drawn with (Pieces.fromLayers), largest first.
const BRICK_FIT_ORDER = ['2x4', '2x3', '2x2', '1x4', '1x3', '1x2', '1x1'];

// Order of shapes in the free-build tray.
const FREE_TRAY_ORDER = ['1x1', '1x2', '1x3', '1x4', '2x2', '2x3', '2x4', 'p2', 'p3'];
