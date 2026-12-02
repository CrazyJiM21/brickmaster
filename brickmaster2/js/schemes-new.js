/*
 * NEW sets: models that hold together the way real Lego does.
 *
 * The rule: every piece is pressed onto studs. It sits on the piece below it (or on the plate)
 * or hangs from the piece above it, and the whole model is one clump you could lift off the
 * plate. Pieces that only touch each other's side walls are not joined. Pieces.forScheme()
 * checks this for every set here and warns in the console when a set would fall apart.
 *
 * These sets are not voxels. Each one is drawn brick by brick, layer by layer, bottom layer
 * first, as seen from above:
 *   - one character is one stud cell, '.' is an empty cell
 *   - the rows of a layer go from the back of the model to its front; the camera looks at the
 *     last row and at the right-hand end
 *   - equal characters side by side are ONE brick, so two bricks of one colour lying next to
 *     each other need different characters (usually a lower-case and an upper-case letter)
 *   - a 1x1 brick drawn right above a 1x1 brick of the same character joins it into a pillar
 *   - `colors` gives the colour of every character
 *
 * The sets are added to SCHEMES in front of the old ones and show a NEW badge in the library.
 */
(() => {
    const RED = '#dc2626', ORANGE = '#f97316', YELLOW = '#fbbf24', BROWN = '#78350f', TAN = '#b45309';
    const LIME = '#22c55e', GREEN = '#16a34a', FOREST = '#15803d';
    const BLUE = '#2563eb', NAVY = '#1e40af', CYAN = '#06b6d4', WHITE = '#ffffff';
    const SILVER = '#9ca3af', GREY = '#6b7280', SLATE = '#4b5563', DARK = '#1f2937', BLACK = '#111827';

    const NEW_SCHEMES = {
        easy: [
            // Feet, body, a short back, then the head locked on by the top brick.
            { id: 'e2-duck', icon: '🦆', name: 'Duck', colors: { o: ORANGE, y: YELLOW }, layers: [
                ['.ooo.',
                 '.ooo.'],
                ['yyyy.',
                 'yyyy.'],
                ['.yyy.',
                 '.yyy.'],
                ['..yoo',
                 '..yoo'],
                ['..yy.',
                 '..yy.']
            ]},
            // Two deck bricks overhang the hull; the mast and the sail stand on the deck.
            { id: 'e2-sailboat', icon: '⛵', name: 'Sailboat',
              colors: { r: RED, d: TAN, D: TAN, m: BROWN, s: WHITE, f: YELLOW }, layers: [
                ['.rrrr.',
                 '.rrrr.'],
                ['dddDDD',
                 'dddDDD'],
                ['..msss',
                 '......'],
                ['..mss.',
                 '......'],
                ['..ms..',
                 '......'],
                ['..f...',
                 '......']
            ]},
            // The crown is two layers of 2x4 laid crosswise, so they lock each other.
            { id: 'e2-apple-tree', icon: '🍎', name: 'Apple Tree',
              colors: { t: BROWN, a: GREEN, A: GREEN, l: LIME, L: LIME, g: FOREST, r: RED }, layers: [
                ['....',
                 '.tt.',
                 '.tt.',
                 '....'],
                ['....',
                 '.tt.',
                 '.tt.',
                 '....'],
                ['....',
                 '.tt.',
                 '.tt.',
                 '....'],
                ['aaaa',
                 'aaaa',
                 'AAAA',
                 'AAAA'],
                ['llLL',
                 'llLL',
                 'llLL',
                 'llLL'],
                ['r...',
                 '.gg.',
                 '.gg.',
                 '...r']
            ]},
            // A one-stud-thick wall; the seams of every row are shifted against the row below.
            { id: 'e2-heart', icon: '💖', name: 'Heart', colors: { r: RED, R: RED }, layers: [
                ['...r...'],
                ['..RRR..'],
                ['.rrRRR.'],
                ['RRRRrrr'],
                ['rrrRRRR'],
                ['.RR.rr.']
            ]}
        ],

        medium: [
            { id: 'm2-lighthouse', icon: '🗼', name: 'Lighthouse',
              colors: { g: GREY, G: GREY, o: SILVER, r: RED, w: WHITE, k: DARK, K: DARK, y: YELLOW }, layers: [
                ['gggg',
                 'gggg',
                 'GGGG',
                 'GGGG'],
                ['o...',
                 '.rr.',
                 '.rr.',
                 '...o'],
                ['....',
                 '.ww.',
                 '.ww.',
                 '....'],
                ['....',
                 '.rr.',
                 '.rr.',
                 '....'],
                ['....',
                 '.ww.',
                 '.ww.',
                 '....'],
                ['....',
                 '.rr.',
                 '.rr.',
                 '....'],
                ['kkKK',
                 'kkKK',
                 'kkKK',
                 'kkKK'],
                ['....',
                 '.yy.',
                 '.yy.',
                 '....'],
                ['....',
                 '.rr.',
                 '.rr.',
                 '....']
            ]},
            // The frame bricks share the middle wheels; the boiler and the cab roof tie the rest.
            { id: 'm2-train', icon: '🚂', name: 'Steam Train',
              colors: { k: BLACK, r: RED, R: RED, b: BLUE, B: BLUE, c: CYAN, n: DARK, y: YELLOW, s: SLATE }, layers: [
                ['kk.kk.kk',
                 'kk.kk.kk'],
                ['rrrrRRRR',
                 'rrrrRRRR'],
                ['bbbnnnny',
                 'bbbnnnny'],
                ['bcBnnnn.',
                 'bcBnnnn.'],
                ['rrrry.s.',
                 'rrrry.s.'],
                ['......s.',
                 '......s.']
            ]},
            // Four chassis bricks rest on the axles and are locked by the long brick above them.
            { id: 'm2-car', icon: '🚗', name: 'Car',
              colors: { k: BLACK, r: RED, R: RED, a: RED, e: RED, E: RED, m: RED,
                        y: YELLOW, g: SILVER, c: CYAN, C: CYAN, w: CYAN, d: DARK }, layers: [
                ['.k..k.',
                 '.k..k.',
                 '.k..k.',
                 '.k..k.'],
                ['rrrRRR',
                 'rrrRRR',
                 'RRRrrr',
                 'RRRrrr'],
                ['aeeeey',
                 'ammmmg',
                 'ammmmg',
                 'aEEEEy'],
                ['.ccw..',
                 '.ddw..',
                 '.ddw..',
                 '.CCw..'],
                ['.rrr..',
                 '.rrr..',
                 '.RRR..',
                 '.RRR..']
            ]},
            // Hollow walls: the corners belong to the side walls in one layer and to the
            // front and back walls in the next, like in real brickwork.
            { id: 'm2-house', icon: '🏡', name: 'House',
              colors: { L: SILVER, b: SILVER, S: SILVER, g: SILVER, d: BROWN,
                        h: WHITE, i: WHITE, j: WHITE, k: WHITE, m: WHITE, n: WHITE, c: CYAN, C: CYAN,
                        l: WHITE, t: WHITE, v: WHITE, f: WHITE,
                        r: RED, R: RED, q: RED, Q: RED, x: SLATE }, layers: [
                ['LbbbbS',
                 'L....S',
                 'L....S',
                 'LdgggS'],
                ['hhhiii',
                 'j....c',
                 'j....c',
                 'kdmCCn'],
                ['lttttv',
                 'l....v',
                 'l....v',
                 'lffffv'],
                ['rrRRrr',
                 'rrRRrr',
                 'rrRRrr',
                 'rrRRrr'],
                ['......',
                 'qqqQQQ',
                 'qqqQQQ',
                 '......'],
                ['......',
                 '....x.',
                 '......',
                 '......'],
                ['......',
                 '....x.',
                 '......',
                 '......']
            ]}
        ],

        hard: [
            // The arms hang from the shoulder bricks, and the hands hang from the arms.
            { id: 'h2-robot', icon: '🤖', name: 'Robot',
              colors: { f: SLATE, F: SLATE, l: SILVER, L: SILVER, n: RED, p: NAVY, a: SILVER,
                        b: BLUE, c: BLUE, C: BLUE, y: YELLOW, t: BLUE, s: NAVY, S: NAVY, k: SLATE,
                        h: SILVER, e: SILVER, g: SILVER, G: SILVER, v: CYAN, x: SLATE, o: RED }, layers: [
                ['.ffFF.',
                 '.ffFF.',
                 '.ffFF.'],
                ['.llLL.',
                 '.llLL.',
                 '......'],
                ['.llLL.',
                 'nllLLn',
                 '......'],
                ['.pppp.',
                 'appppa',
                 '......'],
                ['.bbbb.',
                 'acyyCa',
                 '......'],
                ['.tttt.',
                 'atttta',
                 '......'],
                ['sssSSS',
                 'sssSSS',
                 '......'],
                ['..kk..',
                 '..kk..',
                 '......'],
                ['.hhhh.',
                 '.hhhh.',
                 '......'],
                ['.eeee.',
                 '.gvvG.',
                 '......'],
                ['.hhhh.',
                 '.hhhh.',
                 '......'],
                ['....x.',
                 '......',
                 '......'],
                ['....x.',
                 '......',
                 '......'],
                ['....o.',
                 '......',
                 '......']
            ]},
            // The lintel spans the gate; the layer above it locks the towers to the wall.
            { id: 'h2-castle', icon: '🏰', name: 'Castle Gate',
              colors: { a: GREY, b: SILVER, c: SILVER, d: SILVER, e: SILVER, l: SLATE,
                        f: SILVER, g: SILVER, y: YELLOW, t: GREY, h: GREY, H: GREY,
                        u: SILVER, m: SILVER, r: RED, p: DARK, w: YELLOW }, layers: [
                ['aaaa..aaaa',
                 'aaaa..aaaa'],
                ['bbbc..cbbb',
                 'bbbc..cbbb'],
                ['ddelllledd',
                 'ddelllledd'],
                ['ffffggffff',
                 'ffffyyffff'],
                ['tthhhHHHtt',
                 'tthhhHHHtt'],
                ['uu......uu',
                 'uumm..mmuu'],
                ['tt......tt',
                 'tt......tt'],
                ['rr......rr',
                 'rr......rr'],
                ['p........p',
                 '..........'],
                ['p........p',
                 '..........'],
                ['w........w',
                 '..........']
            ]},
            // The fins are long bricks that reach into the body like a pinwheel; the body
            // layers above them turn by a quarter every time.
            { id: 'h2-rocket', icon: '🚀', name: 'Rocket',
              colors: { n: RED, e: RED, s: RED, w: RED, a: DARK, b: DARK, c: DARK, d: DARK,
                        p: WHITE, q: WHITE, u: WHITE, v: WHITE, f: WHITE, g: WHITE, i: CYAN,
                        P: RED, Q: RED }, layers: [
                ['...n....',
                 '...n....',
                 '..anbb..',
                 '..aneeee',
                 'wwwwsc..',
                 '..ddsc..',
                 '....s...',
                 '....s...'],
                ['........',
                 '...n....',
                 '..anbb..',
                 '..aneee.',
                 '.wwwsc..',
                 '..ddsc..',
                 '....s...',
                 '........'],
                ['........',
                 '........',
                 '..pppp..',
                 '..pppp..',
                 '..qqqq..',
                 '..qqqq..',
                 '........',
                 '........'],
                ['........',
                 '........',
                 '..uuvv..',
                 '..uuvv..',
                 '..uuvv..',
                 '..uuvv..',
                 '........',
                 '........'],
                ['........',
                 '........',
                 '..pppp..',
                 '..pppp..',
                 '..qqqq..',
                 '..fiig..',
                 '........',
                 '........'],
                ['........',
                 '........',
                 '..uuvv..',
                 '..uuvv..',
                 '..uuvv..',
                 '..uuvv..',
                 '........',
                 '........'],
                ['........',
                 '........',
                 '..PPPP..',
                 '..PPPP..',
                 '..QQQQ..',
                 '..QQQQ..',
                 '........',
                 '........'],
                ['........',
                 '........',
                 '...ff...',
                 '..pppp..',
                 '..pppp..',
                 '...gg...',
                 '........',
                 '........'],
                ['........',
                 '........',
                 '........',
                 '...PP...',
                 '...PP...',
                 '........',
                 '........',
                 '........'],
                ['........',
                 '........',
                 '........',
                 '...PP...',
                 '...PP...',
                 '........',
                 '........',
                 '........']
            ]}
        ]
    };

    Object.keys(NEW_SCHEMES).forEach(tier => {
        NEW_SCHEMES[tier].forEach(scheme => { scheme.badge = 'NEW'; });
        SCHEMES[tier].unshift(...NEW_SCHEMES[tier]);
    });
})();
