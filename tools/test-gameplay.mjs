import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import * as three from 'three';
import runtime from './model-runtime.js';

// Same classic bindings as index.html. Keep the actual scene, meshes and occupancy
// map, replacing only the canvas and browser controls in this Node process.
vm.runInThisContext(runtime.coreSource);
Object.assign(globalThis, runtime.generatedData(), {
    window: { devicePixelRatio: 1 },
    THREE: {
        ...three,
        WebGLRenderer: class { shadowMap = {}; setPixelRatio() {} setSize() {} },
        OrbitControls: class { target = new three.Vector3(); }
    }
});
const { Stage } = await import('../brickmaster2/js/stage.ts');
const { Puzzle } = await import('../brickmaster2/js/puzzle.ts');
const { Booklet } = await import('../brickmaster2/js/booklet.ts');
const { FreeBuild } = await import('../brickmaster2/js/freebuild.ts');
const { Tray } = await import('../brickmaster2/js/tray.ts');
const { Tween } = await import('../brickmaster2/js/tween.ts');
const { Sfx } = await import('../brickmaster2/js/sfx.ts');
const { Fx } = await import('../brickmaster2/js/fx.ts');
const { Store } = await import('../brickmaster2/js/store.ts');

Stage.init({ clientWidth: 1280, clientHeight: 800, appendChild() {} });
const drop = (shape, rot, x, y, z) => Stage.restPlacement({
    point: { x: x * 10, z: z * 10 }, cell: { y }
}, shape, rot, true);

test('a rotated brick stays inside all four edges of the 50×50 plate', () => {
    for (const [rot, width, depth] of [[0, 4, 2], [1, 2, 4], [2, 4, 2], [3, 2, 4]]) {
        const brick = drop('2x4', rot, 25, 0, 25);
        assert.deepEqual(brick, { shape: '2x4', rot: rot % 2, x: 25 - width, y: 0, z: 25 - depth });
        assert.deepEqual(drop('2x4', rot, -25, 0, -25), { ...brick, x: -25, z: -25 });
        assert.equal(Pieces.cellsOf(brick).length, 8);
    }
});

test('one occupied corner raises the whole brick and a pillar must fit below height 40', () => {
    const pillar = Stage.addPiece({ ...drop('p3', 0, 1.5, 0, 0.5), c: '#ef4444' });
    assert.equal(drop('2x4', 0, 0, 0, 0).y, 3);
    assert.equal(drop('2x4', 1, 0, 0, 0).y, 0);
    Stage.removePiece(pillar);
    assert.equal(drop('2x4', 0, 0, 0, 0).y, 0);
    assert.equal(drop('p3', 0, 0, 37, 0).y, 37);
    assert.equal(drop('p3', 0, 0, 38, 0), null);
});

for (const [ms, misses, hint, stars] of [
    [36000, 2, false, 3], [36001, 2, false, 2],
    [36000, 3, false, 2], [36001, 3, false, 1], [36000, 0, true, 2]
]) {
    test(`Duck: ${ms} ms, ${misses} misses, hint=${hint} stars=${stars}`, t => {
        let now = 1000, session, result;
        const noop = () => {};
        t.mock.method(performance, 'now', () => now);
        t.mock.timers.enable({ apis: ['setTimeout'] });
        for (const [obj, names] of [
            [FreeBuild, ['leave', 'enter']], [Booklet, ['refresh', 'showStep', 'say', 'close']],
            [Fx, ['confetti', 'clear']], [Tray, ['clear']], [Stage, ['frame']],
            [Sfx, ['click', 'step', 'miss', 'fanfare']], [Store, ['record']]
        ]) for (const name of names) t.mock.method(obj, name, noop);
        t.mock.method(Booklet, 'open', s => { session = s; });
        t.mock.method(Tray, 'fillPuzzle', (_, ready) => ready());
        Puzzle.init({ setMode: noop, layoutView: noop, showCover: noop, hideCover: noop,
            hideResults: noop, showResults: r => { result = r; } });
        Puzzle.start('easy', 'e2-duck');
        Puzzle.miss('1x1', '#ffffff');
        assert.equal(session.misses, 0);
        Puzzle.endCover();
        Tween.tick(now += 320);
        assert.ok(Puzzle.canGrab());
        if (hint) {
            Puzzle.hint();
            t.mock.timers.tick(1999);
            assert.ok(session.hintActive);
            t.mock.timers.tick(1);
            assert.equal(session.hintActive, false);
        }
        for (let i = 0; i < misses; i++) Puzzle.miss('1x1', '#ffffff');
        now += ms;
        for (const target of session.steps.flat()) Puzzle.place(target);
        Puzzle.miss('1x1', '#ffffff');
        assert.equal(session.misses, misses);
        assert.equal(result.stars, stars);
        assert.deepEqual(Store.record.mock.calls.map(c => c.arguments), [['e2-duck', stars, ms / 1000, misses]]);
        Puzzle.exit();
    });
}
