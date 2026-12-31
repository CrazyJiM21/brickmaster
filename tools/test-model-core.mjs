import assert from 'node:assert/strict';
import vm from 'node:vm';
import runtime from './model-runtime.js';

// Simulate the browser's preceding classic scripts in this test process.
// Lexical globals (const) must work without assigning anything to window.
vm.runInThisContext(runtime.coreSource);
const app = await import('../brickmaster2/js/model-core.mjs');
for (const key of ['CFG', 'SHAPES', 'PALETTE']) {
    assert.deepEqual(app[key], structuredClone(runtime[key]));
}
for (const name of ['dims', 'cellsOf', 'studLinks', 'fromLayers', 'planSteps']) {
    assert.equal(typeof runtime.Pieces[name], 'function');
    assert.equal(typeof app[name], 'function');
    assert.equal(app[name], Pieces[name]);
}
for (const { fromLayers, planSteps } of [runtime.Pieces, app]) {
    const pieces = fromLayers({
        id: 'stack', colors: { ab: runtime.PALETTE[0] }, layers: [['a'], ['b']]
    });
    const steps = planSteps(pieces, runtime.CFG.STEP_SIZE.easy);
    assert.deepEqual(Array.from(steps, step => Array.from(step, p => p.y)), [[0], [1]]);
}
console.log('PASS model core in Node and application adapter without DOM or Three.js');
