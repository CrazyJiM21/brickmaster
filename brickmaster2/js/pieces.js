/*
 * Pieces: everything about a single Lego piece.
 *
 * A piece is { shape, rot, x, y, z, c }:
 *   shape  key of SHAPES            rot  0 or 1 (a quarter turn around the vertical axis)
 *   x,y,z  its lowest corner cell   c    colour as '#rrggbb'
 *
 *   split()       cuts a voxel blueprint into pieces (the old sets)
 *   fromLayers()  reads a set drawn brick by brick (the NEW sets)
 *   planSteps()   orders the pieces into booklet steps
 *   geometry() / material() / makeMesh()   cached three.js resources
 */
const Pieces = (() => {
    const C = CFG.CELL;
    const geometries = new Map();
    const edgeGeometries = new Map();
    const boxGeometries = new Map();
    const materials = new Map();
    const splits = new Map();

    // ---- Geometry of a piece on the grid ----

    function dims(shape, rot) {
        const [w, h, d] = SHAPES[shape];
        return rot & 1 ? [d, h, w] : [w, h, d];
    }

    function cellsOf(p) {
        const [sx, sy, sz] = dims(p.shape, p.rot);
        const cells = [];
        for (let dx = 0; dx < sx; dx++)
            for (let dy = 0; dy < sy; dy++)
                for (let dz = 0; dz < sz; dz++)
                    cells.push([p.x + dx, p.y + dy, p.z + dz]);
        return cells;
    }

    function centerOf(p) {
        const [sx, sy, sz] = dims(p.shape, p.rot);
        return new THREE.Vector3((p.x + sx / 2) * C, (p.y + sy / 2) * C, (p.z + sz / 2) * C);
    }

    function boxOf(p) {
        const [sx, sy, sz] = dims(p.shape, p.rot);
        return new THREE.Box3(
            new THREE.Vector3(p.x * C, p.y * C, p.z * C),
            new THREE.Vector3((p.x + sx) * C, (p.y + sy) * C, (p.z + sz) * C)
        );
    }

    // Puts a mesh made by makeMesh() exactly where piece p belongs.
    function applyPose(mesh, p) {
        mesh.position.copy(centerOf(p));
        mesh.rotation.set(0, p.rot & 1 ? Math.PI / 2 : 0, 0);
        mesh.scale.setScalar(1);
    }

    // ---- Blueprint -> pieces ----

    // Cuts voxels into pieces. Deterministic: the same blueprint always gives the same pieces.
    // In every layer, neighbouring voxels of one colour are greedily covered with the largest
    // brick that fits; leftover single voxels stacked in one colour become pillars.
    function split(blocks) {
        const voxels = new Map();
        blocks.forEach(b => {
            const k = b.x + ',' + b.y + ',' + b.z;
            if (!voxels.has(k)) voxels.set(k, { x: b.x, y: b.y, z: b.z, c: b.c.toLowerCase() });
        });

        const layers = new Map();     // "y|colour" -> voxels
        voxels.forEach(v => {
            const k = v.y + '|' + v.c;
            if (!layers.has(k)) layers.set(k, []);
            layers.get(k).push(v);
        });

        const pieces = [];
        layers.forEach(list => {
            list.sort((a, b) => a.x - b.x || a.z - b.z);
            const free = new Set(list.map(v => v.x + ',' + v.z));
            const { y, c } = list[0];
            BRICK_FIT_ORDER.forEach(shape => {
                const [w, , d] = SHAPES[shape];
                const rots = w === d ? [0] : [0, 1];
                list.forEach(v => {
                    for (const rot of rots) {
                        const sx = rot ? d : w, sz = rot ? w : d;
                        let fits = true;
                        for (let i = 0; i < sx && fits; i++)
                            for (let j = 0; j < sz; j++)
                                if (!free.has((v.x + i) + ',' + (v.z + j))) { fits = false; break; }
                        if (!fits) continue;
                        for (let i = 0; i < sx; i++)
                            for (let j = 0; j < sz; j++) free.delete((v.x + i) + ',' + (v.z + j));
                        pieces.push({ shape, rot, x: v.x, y, z: v.z, c });
                        break;
                    }
                });
            });
        });

        return mergePillars(pieces, p => p.c).sort(bottomUp);
    }

    const bottomUp = (a, b) => a.y - b.y || a.x - b.x || a.z - b.z;

    // Joins 1x1 pieces standing on each other into pillars, when `kind` gives them the same value.
    function mergePillars(pieces, kind) {
        const out = pieces.filter(p => p.shape !== '1x1');
        const columns = new Map();    // "x,z,kind" -> single voxels
        pieces.filter(p => p.shape === '1x1').forEach(p => {
            const k = p.x + ',' + p.z + ',' + kind(p);
            if (!columns.has(k)) columns.set(k, []);
            columns.get(k).push(p);
        });
        columns.forEach(list => {
            list.sort((a, b) => a.y - b.y);
            let i = 0;
            while (i < list.length) {
                let run = 1;
                while (i + run < list.length && list[i + run].y === list[i].y + run) run++;
                let y = list[i].y, left = run;
                while (left > 0) {
                    const take = left === 4 ? 2 : Math.min(3, left);
                    out.push({
                        shape: take === 3 ? 'p3' : take === 2 ? 'p2' : '1x1',
                        rot: 0, x: list[i].x, y, z: list[i].z, c: list[i].c
                    });
                    y += take;
                    left -= take;
                }
                i += run;
            }
        });
        return out;
    }

    // ---- Drawn set -> pieces ----

    // Reads a set drawn layer by layer (the format is described in schemes-new.js): in every
    // layer each group of equal characters is one brick, and 1x1 bricks of one character
    // standing on each other become a pillar.
    function fromLayers(scheme) {
        const fail = text => { throw new Error(`Set "${scheme.name}": ${text}`); };
        const depth = scheme.layers[0].length, width = scheme.layers[0][0].length;
        const shiftX = -Math.floor(width / 2), shiftZ = -Math.floor(depth / 2);   // centre the model
        const pieces = [];
        scheme.layers.forEach((rows, y) => {
            if (rows.length !== depth || rows.some(row => row.length !== width)) fail(`layer ${y} is not ${width}x${depth}`);
            const seen = new Set();
            for (let z = 0; z < depth; z++)
                for (let x = 0; x < width; x++) {
                    const mark = rows[z][x];
                    if (mark === '.' || seen.has(x + ',' + z)) continue;
                    // Collect the group of equal characters this cell belongs to.
                    const group = [];
                    const queue = [[x, z]];
                    seen.add(x + ',' + z);
                    while (queue.length) {
                        const [cx, cz] = queue.pop();
                        group.push([cx, cz]);
                        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz]) => {
                            const nx = cx + dx, nz = cz + dz, k = nx + ',' + nz;
                            if (nx < 0 || nx >= width || nz < 0 || nz >= depth) return;
                            if (rows[nz][nx] !== mark || seen.has(k)) return;
                            seen.add(k);
                            queue.push([nx, nz]);
                        });
                    }
                    // The group must be a full rectangle the size of one of the bricks.
                    const x0 = Math.min(...group.map(cell => cell[0])), z0 = Math.min(...group.map(cell => cell[1]));
                    const w = Math.max(...group.map(cell => cell[0])) - x0 + 1;
                    const d = Math.max(...group.map(cell => cell[1])) - z0 + 1;
                    const shape = BRICK_FIT_ORDER.find(name => {
                        const [sw, , sd] = SHAPES[name];
                        return (sw === w && sd === d) || (sw === d && sd === w);
                    });
                    if (!shape || group.length !== w * d) fail(`"${mark}" in layer ${y} is not a brick`);
                    if (!scheme.colors[mark]) fail(`"${mark}" has no colour`);
                    pieces.push({
                        shape, rot: SHAPES[shape][0] === w ? 0 : 1,
                        x: x0 + shiftX, y, z: z0 + shiftZ, c: scheme.colors[mark].toLowerCase(), mark
                    });
                }
        });
        const result = mergePillars(pieces, p => p.mark).sort(bottomUp);
        result.forEach(p => { delete p.mark; });

        const loose = looseCount(result);
        if (loose) console.warn(`Set "${scheme.name}": ${loose} piece(s) are not held by studs`);
        return result;
    }

    // Which pieces are joined by studs: piece -> the pieces right under it and right on top of it.
    function studLinks(pieces) {
        const owner = new Map();
        pieces.forEach(p => (p.cells || cellsOf(p)).forEach(c => owner.set(c.join(','), p)));
        const links = new Map(pieces.map(p => [p, new Set()]));
        pieces.forEach(p => (p.cells || cellsOf(p)).forEach(([x, y, z]) => {
            const below = owner.get(x + ',' + (y - 1) + ',' + z);
            if (below && below !== p) {
                links.get(p).add(below);
                links.get(below).add(p);
            }
        }));
        return links;
    }

    // How many pieces are not part of the clump that holds on to the first piece by studs.
    // Zero means the model could be lifted off the plate in one piece.
    function looseCount(pieces) {
        const links = studLinks(pieces);
        const held = new Set([pieces[0]]);
        const queue = [pieces[0]];
        while (queue.length)
            links.get(queue.pop()).forEach(other => {
                if (!held.has(other)) { held.add(other); queue.push(other); }
            });
        return pieces.length - held.size;
    }

    // ---- Sets ----

    function piecesOf(scheme) {
        if (!splits.has(scheme.id)) splits.set(scheme.id, scheme.layers ? fromLayers(scheme) : split(scheme.blocks));
        return splits.get(scheme.id);
    }

    // Pieces of a set from SCHEMES, as fresh copies with cells, centre and box filled in.
    function forScheme(scheme) {
        return piecesOf(scheme).map(p => {
            const piece = Object.assign({}, p);
            piece.cells = cellsOf(piece);
            piece.center = centerOf(piece);
            piece.box = boxOf(piece);
            return piece;
        });
    }

    function countFor(scheme) {
        return piecesOf(scheme).length;
    }

    // Groups pieces into steps, bottom-up. A piece can only enter a step when it has something
    // from an earlier step to hold on to, so every step can be built in any order.
    //   old voxel sets:            the plate, or any piece it touches, even sideways
    //   drawn sets (studsOnly):    the plate, or a piece it is joined to by studs - the one it
    //                              sits on or the one it hangs from
    // Sets piece.step (1-based) and returns the steps as arrays of pieces.
    function planSteps(pieces, stepSize, studsOnly) {
        const owner = new Map();
        pieces.forEach(p => p.cells.forEach(c => owner.set(c.join(','), p)));
        const placed = new Set();
        const remaining = new Set(pieces);
        const links = studsOnly ? studLinks(pieces) : null;
        const supported = studsOnly
            ? p => p.y === 0 || [...links.get(p)].some(other => placed.has(other))
            : p => p.y === 0 || p.cells.some(([x, y, z]) =>
                NEIGHBORS.some(([dx, dy, dz]) => {
                    const other = owner.get((x + dx) + ',' + (y + dy) + ',' + (z + dz));
                    return other && other !== p && placed.has(other);
                }));

        const steps = [];
        while (remaining.size) {
            let candidates = [...remaining].filter(supported).sort(bottomUp);
            // A part that touches nothing (should not happen in our sets) still gets built.
            if (!candidates.length) candidates = [...remaining].sort(bottomUp).slice(0, 1);
            const step = candidates.slice(0, stepSize);
            step.forEach(p => {
                p.step = steps.length + 1;
                placed.add(p);
                remaining.delete(p);
            });
            steps.push(step);
        }
        return steps;
    }

    // ---- three.js resources ----

    function mergeGeometries(parts) {
        const flat = parts.map(g => (g.index ? g.toNonIndexed() : g));
        const count = flat.reduce((n, g) => n + g.attributes.position.count, 0);
        const position = new Float32Array(count * 3);
        const normal = new Float32Array(count * 3);
        let offset = 0;
        flat.forEach(g => {
            position.set(g.attributes.position.array, offset);
            normal.set(g.attributes.normal.array, offset);
            offset += g.attributes.position.count * 3;
        });
        const merged = new THREE.BufferGeometry();
        merged.setAttribute('position', new THREE.BufferAttribute(position, 3));
        merged.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
        merged.computeBoundingBox();
        merged.computeBoundingSphere();
        return merged;
    }

    // Body plus one stud per top cell, centred on the piece's bounding box.
    function geometry(shape) {
        if (!geometries.has(shape)) {
            const [w, h, d] = SHAPES[shape];
            const gap = CFG.GAP;
            const body = new THREE.BoxGeometry(w * C - gap * 2, h * C - gap, d * C - gap * 2);
            body.translate(0, gap / 2, 0);
            const parts = [body];
            for (let i = 0; i < w; i++)
                for (let j = 0; j < d; j++) {
                    const stud = new THREE.CylinderGeometry(CFG.STUD_RADIUS, CFG.STUD_RADIUS, CFG.STUD_HEIGHT, 14);
                    stud.translate((i - (w - 1) / 2) * C, h * C / 2 + CFG.STUD_HEIGHT / 2, (j - (d - 1) / 2) * C);
                    parts.push(stud);
                }
            geometries.set(shape, mergeGeometries(parts));
        }
        return geometries.get(shape);
    }

    // The piece's full cell box, used for outlines and translucent placeholders.
    function boxGeometry(shape) {
        if (!boxGeometries.has(shape)) {
            const [w, h, d] = SHAPES[shape];
            boxGeometries.set(shape, new THREE.BoxGeometry(w * C, h * C, d * C));
        }
        return boxGeometries.get(shape);
    }

    function edges(shape) {
        if (!edgeGeometries.has(shape)) edgeGeometries.set(shape, new THREE.EdgesGeometry(boxGeometry(shape)));
        return edgeGeometries.get(shape);
    }

    // One material per colour and per pool. Each scene (main, tray, booklet) uses its own pool:
    // three.js re-validates a material every time it meets a different light setup.
    function material(color, pool = 'main') {
        const k = pool + color;
        if (!materials.has(k)) materials.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0 }));
        return materials.get(k);
    }

    function makeMesh(shape, color, pool = 'main') {
        const mesh = new THREE.Mesh(geometry(shape), material(color, pool));
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        return mesh;
    }

    return {
        dims, cellsOf, centerOf, boxOf, applyPose,
        split, fromLayers, studLinks, forScheme, countFor, planSteps,
        geometry, boxGeometry, edges, material, makeMesh
    };
})();
