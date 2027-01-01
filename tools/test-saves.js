const assert = require('node:assert/strict');
const { CFG, SHAPES, generatedData } = require('./model-runtime');
const { legacy, current } = require('./fixtures/saves.json');

const key = 'brickmaster.save.v1';
const defaults = { dark: true, sound: true, language: 'en' };
const fresh = {
    stars: {}, best: {}, settings: defaults, activeBuildId: 1,
    builds: [{ id: 1, name: null, sourceId: null, pieces: [] }]
};
const { SCHEMES } = generatedData();
const dependencies = { CFG, SHAPES, SCHEMES };

function check(createStore, input, expected, damaged = false) {
    const raw = damaged ? input : input === null ? null : JSON.stringify(input);
    const storage = new Map([[key, raw]]);
    const warnings = [];
    const store = createStore(dependencies, {
        localStorage: {
            getItem: k => storage.get(k),
            setItem: (k, value) => storage.set(k, value)
        },
        console: { warn: message => warnings.push(message) }
    });
    store.load();
    // Compare the actual JSON persistence format.
    const plain = value => JSON.parse(JSON.stringify(value));
    assert.deepEqual(plain(store.data), expected);
    assert.deepEqual(plain(store.activeBuild()), expected.builds.find(b => b.id === expected.activeBuildId));
    assert.equal(warnings.length, damaged ? 1 : 0);
    if (damaged || input?.builds?.length) assert.equal(storage.get(key), raw);
    else assert.deepEqual(JSON.parse(storage.get(key)), expected);

    store.data.settings.dark = !store.data.settings.dark;
    store.save();
    assert.deepEqual(JSON.parse(storage.get(key)), {
        ...expected, settings: { ...expected.settings, dark: !expected.settings.dark }
    });
    assert.equal(storage.size, 1);
}

import('../brickmaster2/js/store-core.mjs').then(({ createStore }) => {
    check(createStore, null, fresh);
    check(createStore, legacy, {
        ...fresh, stars: legacy.stars, best: legacy.best,
        builds: [{ ...fresh.builds[0], pieces: legacy.sandbox }]
    });
    check(createStore, current, current);
    check(createStore, '[]', { ...fresh, builds: [{ id: 1, name: null, pieces: [] }] }, true);
    check(createStore, {
        ...current, settings: { sound: 1, language: 'xx', dark: null },
        stars: { bad: 4 }, best: { bad: { time: -1, misses: 0 } },
        builds: current.builds.map(b => ({
            ...b, pieces: [...b.pieces, ...[{ rot: 2 }, { x: 1.5 }, { c: false }, { shape: 'constructor' }]
                .map(change => ({ ...legacy.sandbox[0], ...change }))]
        }))
    }, { ...current, settings: defaults, stars: {}, best: {} });
    const unknown = { ...legacy.sandbox[0], shape: 'removed-shape' };
    check(createStore, {
        ...current, builds: current.builds.map(b => ({ ...b, pieces: [...b.pieces, unknown, null] }))
    }, current);
    check(createStore, { sandbox: [unknown, ...legacy.sandbox] }, {
        ...fresh, builds: [{ ...fresh.builds[0], pieces: legacy.sandbox }]
    });

    // A faster run updates time and its miss count independently of best stars.
    let saved;
    const records = createStore(dependencies, {
        localStorage: { getItem: () => saved, setItem: (_, value) => { saved = value; } }
    });
    records.load();
    records.record('e2-duck', 2, 20, 3);
    records.record('e2-duck', 3, 21, 0);
    records.record('e2-duck', 3, 20, 1);
    assert.deepEqual(JSON.parse(saved).best['e2-duck'], { time: 20, misses: 3 });
    records.record('e2-duck', 2, 19, 4);
    assert.equal(JSON.parse(saved).stars['e2-duck'], 3);
    assert.deepEqual(JSON.parse(saved).best['e2-duck'], { time: 19, misses: 4 });
    check(createStore, { ...current, sandbox: legacy.sandbox }, current);
    check(createStore, { builds: [], sandbox: legacy.sandbox }, fresh);
    check(createStore, '{bad', { ...fresh, builds: [{ id: 1, name: null, pieces: [] }] }, true);
    const warnings = [];
    const blocked = createStore(dependencies, {
        get localStorage() { throw new Error('Storage disabled'); },
        console: { warn: message => warnings.push(message) }
    });
    blocked.load();
    assert.equal(blocked.activeBuild().id, 1);
    blocked.record('e2-duck', 2, 20, 1);
    blocked.data.stars['removed-set'] = 3;
    assert.equal(blocked.totalStars(), 2);
    assert.equal(warnings.length, 2);
    console.log('PASS save loading, migration, builds precedence, recovery and blocked storage');
});
