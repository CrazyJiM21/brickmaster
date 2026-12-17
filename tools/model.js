// Run the game's actual grid parser and step planner without a DOM or WebGL.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const source = file => fs.readFileSync(path.join(root, 'brickmaster2', file + '.js'), 'utf8');
const { CFG, Pieces, SHAPES, PALETTE } = vm.runInNewContext(
    source('js/config') + '\n' + source('js/pieces') + '\n;({ CFG, Pieces, SHAPES, PALETTE })');
const tiers = Object.keys(CFG.STEP_SIZE);
const models = path.join(root, 'models');
const files = () => tiers.flatMap(tier => fs.readdirSync(path.join(models, tier)).sort()
    .filter(name => name.endsWith('.json')).map(name => path.join(models, tier, name)));
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const integer = n => Number.isInteger(n) && n >= 0;
const color = c => typeof c === 'string' && PALETTE.includes(c);

function check(ok, message) {
    if (!ok) throw new Error(message);
}

function metadata(m) {
    check(record(m) && typeof m.id === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(m.id), 'Invalid id');
    check(tiers.includes(m.tier), 'Expected tier easy, medium or hard');
    check(integer(m.order), 'Expected a non-negative integer order');
    for (const [key, text] of [['icon', m.icon], ['name.en', m.name?.en], ['name.ru', m.name?.ru]]) {
        check(typeof text === 'string' && text.trim() && !/[<>&{}]/.test(text), 'Invalid ' + key);
    }
    const fields = ['id', 'tier', 'order', 'icon', 'name', ...('layers' in m ? ['layers', 'colors'] : ['size', 'pieces'])];
    for (const key of Object.keys(m)) check(fields.includes(key), 'Unexpected field ' + key);
}

function parse(m) {
    metadata(m);
    const layered = 'layers' in m;
    const size = layered ? [m.layers?.[0]?.[0]?.length, m.layers?.[0]?.length, m.layers?.length] : m.size;
    check(Array.isArray(size) && size.length === 3 && size.every(n => integer(n) && n > 0) &&
        size[0] <= CFG.GRID_CELLS && size[1] <= CFG.GRID_CELLS && size[2] <= CFG.MAX_HEIGHT,
        'Expected size [width, depth, height] within the plate and height limits');
    const [w, d, h] = size;
    if (layered) {
        check(Array.isArray(m.layers) && record(m.colors), 'Expected layers and colors');
        const marks = new Set();
        for (const [key, c] of Object.entries(m.colors)) {
            check(key.length && color(c), 'Invalid color for ' + key);
            for (const char of key) {
                check(char.length === 1 && !/[.\s]/.test(char) && !marks.has(char), 'Invalid or duplicate mark ' + char);
                marks.add(char);
            }
        }
        m.layers.forEach((rows, y) => {
            check(Array.isArray(rows) && rows.length === d, 'Invalid depth at y=' + y);
            rows.forEach((row, z) => {
                check(typeof row === 'string' && row.length === w, 'Invalid width at y=' + y + ', z=' + z);
                for (let x = 0; x < w; x++) check(row[x] === '.' || marks.has(row[x]),
                    'Undefined mark ' + row[x] + ' at ' + [x, y, z]);
            });
        });
        check(m.layers.some(rows => rows.some(row => /[^.]/.test(row))), 'Empty model');
        return { size, pieces: Pieces.fromLayers(m) };
    }
    check(Array.isArray(m.pieces) && m.pieces.length, 'Expected nonempty pieces');
    const occupied = new Map();
    const pieces = m.pieces.map((p, i) => {
        check(record(p) && Object.keys(p).length === 6 && typeof p.shape === 'string' &&
            Object.hasOwn(SHAPES, p.shape) && [0, 1].includes(p.rot) && color(p.c) &&
            [p.x, p.y, p.z].every(integer), 'Invalid piece ' + i);
        for (const cell of Pieces.cellsOf(p)) {
            const [x, y, z] = cell;
            check(x < w && y < h && z < d, 'Out of bounds at piece ' + i + ', cell ' + cell);
            const key = cell.join(',');
            check(!occupied.has(key), 'Overlap at ' + key + ' between pieces ' + occupied.get(key) + ' and ' + i);
            occupied.set(key, i);
        }
        return { ...p, x: p.x - Math.floor(w / 2), z: p.z - Math.floor(d / 2), c: p.c.toLowerCase() };
    });
    return { size, pieces };
}

function analyze(m) {
    const { size, pieces } = parse(m);
    const links = Pieces.studLinks(pieces);
    const held = new Set([pieces[0]]);
    for (const p of held) for (const neighbor of links.get(p)) held.add(neighbor);
    const loose = pieces.findIndex(p => !held.has(p));
    if (loose >= 0) {
        const { x, y, z } = pieces[loose];
        throw new Error('Disconnected piece ' + loose + ' at centered ' + [x, y, z]);
    }
    check(pieces.some(p => p.y === 0), 'No contact with the plate');
    const steps = Pieces.planSteps(pieces, CFG.STEP_SIZE[m.tier]);
    const placed = new Set();
    for (const step of steps) {
        for (const p of step) check(p.y === 0 || [...links.get(p)].some(q => placed.has(q)),
            'No earlier support for piece ' + pieces.indexOf(p));
        step.forEach(p => placed.add(p));
    }
    check(placed.size === pieces.length, 'Incomplete plan');
    const [min, max] = { easy: [6, 25], medium: [26, 65], hard: [66, 120] }[m.tier];
    const warnings = [];
    if (pieces.length < min || pieces.length > max) warnings.push('Target piece count ' + min + '–' + max);
    const report = { id: m.id, tier: m.tier, size, pieces: pieces.length, steps: steps.length,
        colors: new Set(pieces.map(p => p.c)).size, warnings };
    return { report, pieces, steps };
}

module.exports = { root, source, files, read, analyze, check, Pieces, tiers, PALETTE, SHAPES };

// The generated section comes after the hand-maintained UI strings.
function dictionary(lang) {
    const text = source('lang/' + lang);
    const marker = '    // Generated model names';
    const start = text.indexOf(marker);
    check(start > 0, 'Missing dictionary marker for ' + lang);
    const prefix = text.slice(0, start);
    const ui = JSON.parse(prefix.slice(prefix.indexOf('{')).trimEnd().replace(/,$/, '') + '}');
    return { prefix, marker, ui };
}

function catalog(selected = files()) {
    const reserved = new Set(['en', 'ru'].flatMap(lang => Object.keys(dictionary(lang).ui)));
    const ids = new Map();
    const errors = [];
    const entries = [];
    const wanted = new Set(selected.map(file => path.resolve(file)));
    for (const file of new Set([...files(), ...wanted])) {
        try {
            const model = read(file);
            const id = model.id;
            check(!ids.has(id), 'Duplicate id ' + id + ' in ' + ids.get(id));
            ids.set(id, file);
            check(!reserved.has(id) && !Object.hasOwn(Object.prototype, id), 'Reserved id ' + id);
            if (!wanted.has(file)) continue;
            const { report } = analyze(model);
            if (file.startsWith(models + path.sep)) {
                check(file === path.join(models, model.tier, id + '.json'), 'Expected models/' + model.tier + '/' + id + '.json');
            }
            entries.push({ model, report });
        } catch (error) {
            errors.push({ file: path.relative(root, file), message: error.message });
        }
    }
    return { entries, errors };
}
module.exports.dictionary = dictionary;
module.exports.catalog = catalog;
