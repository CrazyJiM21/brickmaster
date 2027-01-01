import type { SavedPiece, Tool, View } from './types';
import { PALETTE } from './data.ts';
import { I18n } from './i18n.ts';
import { Stage } from './stage.ts';
import { Store } from './store.ts';
import { Tray } from './tray.ts';
import { Sfx } from './sfx.ts';

/*
 * FreeBuild: the sandbox. The tray holds every shape in the chosen colour; pieces are dragged
 * onto the plate or onto other pieces. The build is saved after every change.
 */
export const FreeBuild = (() => {
    const CLICK_TOLERANCE = 5;      // px the pointer may move and still count as a click
    let active = false;
    let tool: Tool = 'build';             // 'build' | 'delete'
    let color = PALETTE[0];
    let rot = 0;
    let downAt: { x: number; y: number } | null = null;

    let ui: View;
    function init(view: View) {
        ui = view;
        // Delete tool: a click (not a camera drag) on a piece removes it.
        const canvas = Stage.canvas;
        canvas.addEventListener('pointerdown', e => { downAt = { x: e.clientX, y: e.clientY }; });
        canvas.addEventListener('pointerup', e => {
            if (!active || tool !== 'delete' || !downAt) return;
            if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > CLICK_TOLERANCE) return;
            const piece = Stage.pieceAt(e.clientX, e.clientY);
            if (!piece) return;
            Stage.removePiece(piece, { animate: true });
            Sfx.tick();
            save();
        });
    }

    function enter() {
        active = true;
        ui.setMode('free');
        Stage.clear();
        Store.activeBuild().pieces.forEach(p => Stage.addPiece(p));
        Tray.fillFree(color, rot);
        ui.layoutView();
        Stage.home();
    }

    // The saved build stays in Store and comes back on the next enter().
    function leave() {
        active = false;
        Stage.clear();
        Tray.clear();           // the shapes must not lie around while a set shows its cover
    }

    function snapshot() {
        return Stage.pieces().map(p => ({ shape: p.shape, rot: p.rot, x: p.x, y: p.y, z: p.z, c: p.c }));
    }

    function save() {
        Store.savePieces(snapshot());
    }

    function place(p: SavedPiece) {
        if (!active) return;
        Stage.addPiece(p, { pop: true });
        Sfx.click();
        save();
    }

    // Grabbing a piece from the tray always means building, so it leaves the delete tool.
    function canGrab() {
        if (active && tool === 'delete') ui.setTool('build');
        return active;
    }

    function setTool(next: Tool) {
        tool = next;
    }

    function setColor(next: string) {
        color = next;
        Tray.recolor(color);
    }

    function rotate() {
        rot ^= 1;
        Tray.setFreeRot(rot);
        return rot;
    }

    function reset() {
        if (!active || !Stage.pieces().length) return;
        if (!confirm(I18n.t('clearConfirm', { name: I18n.buildName(Store.activeBuild()) }))) return;
        Stage.clear();
        save();
    }

    return {
        init, enter, leave, snapshot, place, canGrab, setTool, setColor, rotate, reset,
        rot: () => rot,
        color: () => color
    };
})();
