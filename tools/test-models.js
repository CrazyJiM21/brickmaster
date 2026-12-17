const assert = require('node:assert/strict');
const vm = require('node:vm');
const { source, catalog, analyze, Pieces } = require('./model');
const convert = require('./convert-model');
const { SCHEMES, LANG_EN, LANG_RU } = vm.runInNewContext(
    ['js/schemes', 'lang/en', 'lang/ru'].map(source).join('\n') + '\n;({ SCHEMES, LANG_EN, LANG_RU })');
const { entries, errors } = catalog();
assert.deepEqual(errors, []);
assert.equal(Object.values(SCHEMES).flat().length, entries.length);
const signature = list => JSON.stringify(list.map(p =>
    [p.step, p.x, p.y, p.z, p.c, ...Pieces.dims(p.shape, p.rot)]).sort());
for (const { model } of entries) {
    const { id, tier, icon, name } = model;
    const scheme = SCHEMES[tier].find(s => s.id === id);
    assert.equal(scheme.icon, icon);
    assert.equal(LANG_EN[id], name.en);
    assert.equal(LANG_RU[id], name.ru);
    const expected = signature(analyze(model).pieces);
    assert.equal(signature(analyze({ ...scheme, tier, name, order: model.order }).pieces), expected, id);
    assert.equal(signature(analyze(convert(convert(model))).pieces), expected, id);
}
const base = { id: 'test', tier: 'easy', order: 0, icon: 'X', name: { en: 'Test', ru: 'Тест' } };
const fixture = { ...base, colors: { a: '#ffffff' }, layers: [['aaa']] };
const reject = (patch, pattern) => assert.throws(() => analyze({ ...fixture, ...patch }), pattern);
reject({ layers: [['aa', 'a.']] }, /not a brick/);
reject({ layers: [['a', 'aa']] }, /width/);
reject({ layers: [['b']] }, /Undefined/);
reject({ layers: [['.'], ['a']] }, /plate/);
reject({ layers: [['a.a']] }, /Disconnected/);
reject({ layers: [['.']] }, /Empty/);
reject({ name: { en: 'Test' } }, /name.ru/);
const explicit = convert(fixture);
assert.throws(() => analyze({ ...explicit, pieces: [...explicit.pieces, ...explicit.pieces] }), /Overlap/);
assert.throws(() => analyze({ ...explicit, size: [1, 1, 1] }), /bounds/);
const pillars = analyze({ ...fixture, layers: Array(4).fill(['a']) });
assert.equal(pillars.pieces.map(p => p.shape).join(), 'p2,p2');
console.log('PASS', entries.length, 'models, generated assets, round trips and invalid fixtures');
