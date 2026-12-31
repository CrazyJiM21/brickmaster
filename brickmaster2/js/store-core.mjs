/*
 * Store: everything that survives a page reload, kept under one localStorage key.
 *   stars    { setId: 1..3 }         best star count per set
 *   best     { setId: { time, misses } }
 *   builds   [{ id, name, sourceId, pieces }]   activeBuildId selects the current draft
 *   settings { dark, sound, language }
 */
export function createStore({ CFG, SHAPES, SCHEMES }, environment) {
    const data = { stars: {}, best: {}, builds: [], activeBuildId: null, settings: { dark: true, sound: true, language: 'en' } };

    function validPieces(pieces) {
        return Array.isArray(pieces) ? pieces.filter(p => p && SHAPES[p.shape]) : [];
    }

    function load() {
        let saved;
        try {
            saved = JSON.parse(environment.localStorage.getItem(CFG.SAVE_KEY) || 'null') || {};
        } catch (err) {
            environment.console.warn('BrickMaster: could not read the save, starting fresh', err);
            // Keep the unreadable save intact until the player makes a change.
            data.builds = [{ id: 1, name: null, pieces: [] }];
            data.activeBuildId = 1;
            return;
        }
        Object.assign(data.stars, saved.stars);
        Object.assign(data.best, saved.best);
        Object.assign(data.settings, saved.settings);

        // A builds array supersedes sandbox, even if both keys are present.
        const migrated = Array.isArray(saved.builds);
        data.builds = migrated ? saved.builds.filter(b => b && Number.isSafeInteger(b.id)).map(b => ({
            id: b.id, name: b.name || null, sourceId: b.sourceId, pieces: validPieces(b.pieces)
        })) : [];
        if (!data.builds.length) {
            createBuild(null, migrated ? [] : validPieces(saved.sandbox));
            return;
        }
        data.activeBuildId = saved.activeBuildId;
        if (!activeBuild()) openBuild(data.builds[0].id);
    }

    function activeBuild() {
        return data.builds.find(b => b.id === data.activeBuildId);
    }

    function openBuild(id) {
        data.activeBuildId = id;
        save();
    }

    function createBuild(sourceId = null, pieces = []) {
        const id = data.builds.reduce((max, b) => Math.max(max, b.id), 0) + 1;
        data.builds.push({ id, name: null, sourceId, pieces });
        openBuild(id);
    }

    function renameBuild(id, name) {
        const build = data.builds.find(b => b.id === id);
        if (!build || !name || !name.trim()) return;
        build.name = name.trim();
        save();
    }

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
    function record(id, stars, time, misses) {
        if (stars > (data.stars[id] || 0)) data.stars[id] = stars;
        const best = data.best[id];
        if (!best || time < best.time) data.best[id] = { time, misses };
        save();
    }

    return { data, load, save, activeBuild, openBuild, createBuild, renameBuild, savePieces,
        totalStars, record, starsFor: id => data.stars[id] || 0 };
}
