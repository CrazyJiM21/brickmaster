// @ts-check
/*
 * Store: everything that survives a page reload, kept under one localStorage key.
 *   stars    { setId: 1..3 }         best star count per set
 *   best     { setId: { time, misses } }
 *   builds   [{ id, name, sourceId, pieces }]   activeBuildId selects the current draft
 *   settings { dark, sound, language }
 */
/** @param {unknown} value @returns {value is Record<string, unknown>} */
function object(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** @param {unknown} value @returns {value is number} */
function integer(value) {
    return Number.isSafeInteger(value);
}

/**
 * @param {{ CFG: typeof CFG, SHAPES: typeof SHAPES, SCHEMES: typeof SCHEMES }} dependencies
 * @param {{localStorage: Pick<Storage, 'getItem' | 'setItem'>, console: Pick<Console, 'warn'>}} environment
 */
export function createStore({ CFG, SHAPES, SCHEMES }, environment) {
    /** @type {import('./types').Save} */
    const data = { stars: {}, best: {}, builds: [], activeBuildId: null, settings: { dark: true, sound: true, language: 'en' } };

    /** @param {unknown} p @returns {p is import('./types').SavedPiece} */
    function validPiece(p) {
        return object(p) && typeof p.shape === 'string' && Object.hasOwn(SHAPES, p.shape)
            && (p.rot === 0 || p.rot === 1) && integer(p.x) && integer(p.y) && integer(p.z)
            && typeof p.c === 'string' && /^#[0-9a-f]{6}$/i.test(p.c);
    }

    /** @param {unknown} value */
    function validPieces(value) {
        /** @type {unknown[]} */
        const items = Array.isArray(value) ? value : [];
        return items.filter(validPiece);
    }

    function load() {
        let saved;
        try {
            const raw = environment.localStorage.getItem(CFG.SAVE_KEY);
            /** @type {unknown} */
            const parsed = raw == null ? {} : JSON.parse(raw);
            if (!object(parsed)) throw new TypeError('Expected a save object');
            saved = parsed;
        } catch (err) {
            environment.console.warn('BrickMaster: could not read the save, starting fresh', err);
            // Keep the unreadable save intact until the player makes a change.
            data.builds = [{ id: 1, name: null, pieces: [] }];
            data.activeBuildId = 1;
            return;
        }
        if (object(saved.stars)) for (const [id, n] of Object.entries(saved.stars)) {
            if (integer(n) && n >= 1 && n <= 3) data.stars[id] = n;
        }
        if (object(saved.best)) for (const [id, result] of Object.entries(saved.best)) {
            if (id !== '__proto__' && object(result) && typeof result.time === 'number' && Number.isFinite(result.time)
                && result.time >= 0 && integer(result.misses) && result.misses >= 0) {
                data.best[id] = { time: result.time, misses: result.misses };
            }
        }
        const settings = saved.settings;
        if (object(settings)) {
            if (typeof settings.dark === 'boolean') data.settings.dark = settings.dark;
            if (typeof settings.sound === 'boolean') data.settings.sound = settings.sound;
            if (settings.language === 'en' || settings.language === 'ru') data.settings.language = settings.language;
        }

        // A builds array supersedes sandbox, even if both keys are present.
        data.builds = [];
        if (Array.isArray(saved.builds)) for (const b of saved.builds) {
            if (!object(b) || !integer(b.id)) continue;
            data.builds.push({
                id: b.id, name: typeof b.name === 'string' && b.name ? b.name : null,
                sourceId: typeof b.sourceId === 'string' || b.sourceId === null ? b.sourceId : undefined,
                pieces: validPieces(b.pieces)
            });
        }
        if (!data.builds.length) {
            createBuild(null, Array.isArray(saved.builds) ? [] : validPieces(saved.sandbox));
            return;
        }
        data.activeBuildId = integer(saved.activeBuildId) ? saved.activeBuildId : null;
        if (!data.builds.some(b => b.id === data.activeBuildId)) openBuild(data.builds[0].id);
    }

    function activeBuild() {
        const build = data.builds.find(b => b.id === data.activeBuildId);
        if (!build) throw new Error('No active build');
        return build;
    }

    /** @param {number} id */
    function openBuild(id) {
        data.activeBuildId = id;
        save();
    }

    /** @param {string|null} sourceId @param {import("./types").SavedPiece[]} pieces */
    function createBuild(sourceId = null, pieces = []) {
        const id = data.builds.reduce((max, b) => Math.max(max, b.id), 0) + 1;
        data.builds.push({ id, name: null, sourceId, pieces });
        openBuild(id);
    }

    /** @param {number} id @param {string|null} name */
    function renameBuild(id, name) {
        const build = data.builds.find(b => b.id === id);
        if (!build || !name || !name.trim()) return;
        build.name = name.trim();
        save();
    }

    /** @param {import("./types").SavedPiece[]} pieces */
    function savePieces(pieces) {
        activeBuild().pieces = pieces;
        save();
    }

    function save() {
        try {
            environment.localStorage.setItem(CFG.SAVE_KEY, JSON.stringify(data));
        } catch (err) {
            environment.console.warn('BrickMaster: could not save progress', err);
        }
    }

    // Only the sets that exist now count: a save may still hold stars of sets removed since.
    function totalStars() {
        return Object.values(SCHEMES).reduce((sum, sets) =>
            sum + sets.reduce((tierSum, scheme) => tierSum + (data.stars[scheme.id] || 0), 0), 0);
    }

    // Keeps the best result per set.
    /** @param {string} id @param {number} stars @param {number} time @param {number} misses */
    function record(id, stars, time, misses) {
        if (stars > (data.stars[id] || 0)) data.stars[id] = stars;
        const best = data.best[id];
        if (!best || time < best.time) data.best[id] = { time, misses };
        save();
    }

    return { data, load, save, activeBuild, openBuild, createBuild, renameBuild, savePieces,
        totalStars, record, starsFor: /** @param {string} id */ id => data.stars[id] || 0 };
}
