import { byId } from './dom.ts';
import { Tween } from './tween.ts';
import { Store } from './store.ts';
import { Stage } from './stage.ts';
import { Fx } from './fx.ts';
import { Tray } from './tray.ts';
import { Booklet } from './booklet.ts';
import { Drag } from './drag.ts';
import { FreeBuild } from './freebuild.ts';
import { Puzzle } from './puzzle.ts';
import { UI } from './ui.ts';

/*
 * Entry point: starts every module and runs the frame loop.
 *
 * Module map:
 *   config.js    CFG, PALETTE, SHAPES        constants
 *   schemes.js   SCHEMES                     the sets, drawn brick by brick, held by studs
 *   tween.ts     Tween, Ease                 animations
 *   sfx.ts       Sfx                         sounds
 *   store.ts     Store                       localStorage save
 *   pieces.js    Pieces                      piece model, set -> pieces -> steps, meshes
 *   stage.ts     Stage                       3D build area, camera, grid, rendering
 *   fx.ts        Fx                          confetti
 *   tray.ts      Tray                        the tray of loose pieces
 *   booklet.ts   Booklet                     step-by-step instruction panel
 *   drag.ts      Drag                        dragging a piece from the tray to the build
 *   puzzle.ts    Puzzle                      building a set by instructions
 *   freebuild.ts FreeBuild                   the sandbox
 *   ui.ts        UI                          top bar, library, cover and results cards
 */
(function main() {
    Store.load();
    Stage.init(byId('canvas-container'));
    Tray.init(Drag.start, mode => mode === 'free' ? FreeBuild.canGrab() : Puzzle.canGrab());
    Booklet.init(Puzzle);
    Drag.init(Puzzle, FreeBuild);
    FreeBuild.init(UI);
    Puzzle.init(UI);
    UI.init();

    function onResize() {
        Stage.resize();     // first: the others measure themselves against the canvas
        Tray.layout();
        UI.layoutView();
        Booklet.resize();
    }
    window.addEventListener('resize', onResize);
    // On phones the page also changes size without a window "resize": browser bars slide in and
    // out, the safe area changes when the phone is turned.
    if (window.ResizeObserver) new ResizeObserver(onResize).observe(byId('ui-layer'));
    onResize();

    FreeBuild.enter();

    let last = performance.now();
    function frame(now: number) {
        requestAnimationFrame(frame);
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        Tween.tick(now);
        Fx.tick(dt);
        Drag.tick();
        Stage.update();
        Booklet.tick();
        Stage.render(Tray.render);
    }
    requestAnimationFrame(frame);
})();
