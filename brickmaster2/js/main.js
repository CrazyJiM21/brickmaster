import { Tween } from './tween.js';
import { Store } from './store.js';
import { I18n } from './i18n.js';
import { Sfx } from './sfx.js';
import { Stage } from './stage.js';
import { Fx } from './fx.js';
import { Tray } from './tray.js';
import { Booklet } from './booklet.js';
import { Drag } from './drag.js';
import { FreeBuild } from './freebuild.js';
import { Puzzle } from './puzzle.js';

// Only the classic UI needs this bridge until R05f.
Object.assign(globalThis, { I18n, Sfx, Store, Stage, Tray, Booklet, FreeBuild, Puzzle });

/*
 * Entry point: starts every module and runs the frame loop.
 *
 * Module map:
 *   config.js    CFG, PALETTE, SHAPES        constants
 *   schemes.js   SCHEMES                     the sets, drawn brick by brick, held by studs
 *   tween.js     Tween, Ease                 animations
 *   sfx.js       Sfx                         sounds
 *   store.js     Store                       localStorage save
 *   pieces.js    Pieces                      piece model, set -> pieces -> steps, meshes
 *   stage.js     Stage                       3D build area, camera, grid, rendering
 *   fx.js        Fx                          confetti
 *   tray.js      Tray                        the tray of loose pieces
 *   booklet.js   Booklet                     step-by-step instruction panel
 *   drag.js      Drag                        dragging a piece from the tray to the build
 *   puzzle.js    Puzzle                      building a set by instructions
 *   freebuild.js FreeBuild                   the sandbox
 *   ui.js        UI                          top bar, library, cover and results cards
 */
(function main() {
    Store.load();
    Stage.init(document.getElementById('canvas-container'));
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
    if (window.ResizeObserver) new ResizeObserver(onResize).observe(document.getElementById('ui-layer'));
    onResize();

    FreeBuild.enter();

    let last = performance.now();
    function frame(now) {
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
