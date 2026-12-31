const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { source, catalog, Pieces } = require('./model');

const { CFG, SCHEMES, LANG_EN, LANG_RU } = vm.runInNewContext(
    ['js/config', 'js/schemes', 'lang/en', 'lang/ru'].map(source).join('\n') +
    '\n;({ CFG, SCHEMES, LANG_EN, LANG_RU })');
const { entries, errors } = catalog();
assert.deepEqual(errors, []);
const orders = new Map(entries.map(({ model }) => [model.id, model.order]));
const actual = [];
for (const [tier, schemes] of Object.entries(SCHEMES)) {
    for (const scheme of schemes) {
        const { id } = scheme;
        const plan = Pieces.planSteps(Pieces.fromLayers(scheme), CFG.STEP_SIZE[tier]);
        // Use host arrays for strict comparison across the VM boundary.
        const steps = Array.from(plan, step => Array.from(step,
            p => [p.shape, p.rot, p.x, p.y, p.z, p.c]));
        actual.push({ id, tier, order: orders.get(id), en: LANG_EN[id], ru: LANG_RU[id], steps });
    }
}

const expected = JSON.parse(fs.readFileSync(process.argv[2] || require.resolve('./fixtures/catalog.json'), 'utf8'));
assert.equal(actual.length, expected.length, 'Catalog size');
for (const [index, { steps, ...model }] of actual.entries()) {
    const { steps: reference, ...metadata } = expected[index];
    assert.deepEqual(model, metadata, 'Catalog position ' + (index + 1) + ': ' + model.id);
    assert.equal(steps.length, reference.length, model.id + ' step count');
    steps.forEach((step, i) => assert.deepEqual(step, reference[i], model.id + ' step ' + (i + 1)));
}
console.log('PASS', actual.length, 'catalog entries, bilingual names and ordered build steps');
