const assert = require('node:assert/strict');
const vm = require('node:vm');
const { source } = require('./model-runtime');
const { legacy, current } = require('./fixtures/saves.json');

const key = 'brickmaster.save.v1';
const defaults = { dark: true, sound: true, language: 'en' };
const fresh = {
    stars: {}, best: {}, settings: defaults, activeBuildId: 1,
    builds: [{ id: 1, name: null, sourceId: null, pieces: [] }]
};
const script = new vm.Script(['config', 'store'].map(name => source('js/' + name)).join('\n') + '\nStore');

function check(input, expected, damaged = false) {
    const raw = damaged ? input : input === null ? null : JSON.stringify(input);
    const storage = new Map([[key, raw]]);
    const warnings = [];
    const store = script.runInNewContext({
        localStorage: {
            getItem: k => storage.get(k),
            setItem: (k, value) => storage.set(k, value)
        },
        console: { warn: message => warnings.push(message) }
    });
    store.load();
    // Normalize cross-realm objects to the actual JSON persistence format.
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

check(null, fresh);
check(legacy, {
    ...fresh, stars: legacy.stars, best: legacy.best,
    builds: [{ ...fresh.builds[0], pieces: legacy.sandbox }]
});
check(current, current);
check({ ...current, sandbox: legacy.sandbox }, current);
check({ builds: [], sandbox: legacy.sandbox }, fresh);
check('{bad', { ...fresh, builds: [{ id: 1, name: null, pieces: [] }] }, true);
console.log('PASS save loading, migration, builds precedence and recovery');
