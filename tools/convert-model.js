const { analyze, read, check, Pieces } = require('./model');

function convert(model) {
    const { pieces, report: { size } } = analyze(model);
    const [width, depth, height] = size;
    const { id, name, icon, order, tier } = model;
    const base = { id, name, icon, order, tier };
    const local = pieces.map(({ shape, rot, x, y, z, c }) => ({
        shape, rot, x: x + Math.floor(width / 2), y, z: z + Math.floor(depth / 2), c
    }));
    if (model.layers) return { ...base, size, pieces: local };

    // Never let two touching bricks share a mark, including vertical 1x1 runs.
    const grid = Array.from({ length: height }, () =>
        Array.from({ length: depth }, () => Array(width).fill('.')));
    const colors = {};
    const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    for (const p of local) {
        const cells = Pieces.cellsOf(p);
        const adjacent = new Set();
        for (const [x, y, z] of cells) {
            for (const delta of [-1, 1]) {
                adjacent.add(grid[y][z][x + delta]);
                adjacent.add(grid[y][z + delta]?.[x]);
                adjacent.add(grid[y + delta]?.[z][x]);
            }
        }
        let mark = Object.keys(colors).find(k => colors[k] === p.c && !adjacent.has(k));
        if (!mark) {
            const index = Object.keys(colors).length;
            mark = alphabet[index] || String.fromCharCode(0x400 + index);
            colors[mark] = p.c;
        }
        for (const [x, y, z] of cells) grid[y][z][x] = mark;
    }
    const result = { ...base, colors, layers: grid.map(rows => rows.map(row => row.join(''))) };
    const signature = list => list.map(p =>
        [p.x, p.y, p.z, p.c, ...Pieces.dims(p.shape, p.rot)].join(':')).sort().join('|');
    check(signature(analyze(result).pieces) === signature(pieces), 'Geometry changed during conversion');
    return result;
}

if (require.main === module) {
    try {
        if (!process.argv[2]) throw new Error('Usage: node tools/convert-model.js FILE.json');
        console.log(JSON.stringify(convert(read(process.argv[2])), null, 2));
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
module.exports = convert;
