/*
 * FreeBuild: the sandbox. The tray holds every shape in the chosen colour; pieces are dragged
 * onto the plate or onto other pieces. The build is saved after every change.
 */
const FreeBuild = (() => {
    const CLICK_TOLERANCE = 5;      // px the pointer may move and still count as a click
    let active = false;
    let tool = 'build';             // 'build' | 'delete'
    let color = PALETTE[0];
    let rot = 0;
    let downAt = null;

    function init() {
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

    // Opens the sandbox with the saved build on the plate. When `start` is given (the pieces of
    // a set the player has just finished), those are put on the plate instead. They take the
    // place of the saved build only when the player changes something: until then the old
    // build stays in Store, so just looking at a finished model costs nothing.
    function enter(start) {
        active = true;
        UI.setMode('free');
        Stage.clear();
        (start || Store.data.sandbox).forEach(p => Stage.addPiece(p));
        Tray.fillFree(color, rot);
        UI.layoutView();
        Stage.home();
    }

    // The saved build stays in Store and comes back on the next enter().
    function leave() {
        active = false;
        Stage.clear();
        Tray.clear();           // the shapes must not lie around while a set shows its cover
    }

    function save() {
        Store.data.sandbox = Stage.pieces().map(p => ({ shape: p.shape, rot: p.rot, x: p.x, y: p.y, z: p.z, c: p.c }));
        Store.save();
    }

    function place(p) {
        if (!active) return;
        Stage.addPiece(p, { pop: true });
        Sfx.click();
        save();
    }

    // Grabbing a piece from the tray always means building, so it leaves the delete tool.
    function canGrab() {
        if (active && tool === 'delete') UI.setTool('build');
        return active;
    }

    function setTool(next) {
        tool = next;
    }

    function setColor(next) {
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
        if (!confirm('Clear the current build?')) return;
        Stage.clear();
        save();
    }

    return {
        init, enter, leave, place, canGrab, setTool, setColor, rotate, reset,
        rot: () => rot,
        color: () => color
    };
})();
