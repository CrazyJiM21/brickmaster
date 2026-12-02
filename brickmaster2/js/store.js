/*
 * Store: everything that survives a page reload, kept under one localStorage key.
 *   stars    { setId: 1..3 }         best star count per set
 *   best     { setId: { time, misses } }
 *   sandbox  [{ shape, rot, x, y, z, c }]   the free build
 *   settings { dark, sound }
 */
const Store = (() => {
    const data = { stars: {}, best: {}, sandbox: [], settings: { dark: true, sound: true } };

    function load() {
        try {
            const saved = JSON.parse(localStorage.getItem(CFG.SAVE_KEY) || 'null');
            if (!saved) return;
            Object.assign(data.stars, saved.stars);
            Object.assign(data.best, saved.best);
            Object.assign(data.settings, saved.settings);
            if (Array.isArray(saved.sandbox)) data.sandbox = saved.sandbox.filter(p => p && SHAPES[p.shape]);
        } catch (err) {
            console.warn('BrickMaster: could not read the save, starting fresh', err);
        }
    }

    function save() {
        try {
            localStorage.setItem(CFG.SAVE_KEY, JSON.stringify(data));
        } catch (err) {
            console.warn('BrickMaster: could not save progress', err);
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

    return { data, load, save, totalStars, record, starsFor: id => data.stars[id] || 0 };
})();
