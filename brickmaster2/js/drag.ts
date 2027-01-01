import type { Mesh, MeshStandardMaterial, Quaternion, LineSegments, EdgesGeometry, LineBasicMaterial } from 'three';
import type { Shape, SavedPiece, Target } from './types';
import type { Item } from './tray';
import type { Puzzle } from './puzzle';
import type { FreeBuild } from './freebuild';
interface DragState {
    item: Item; mesh: Mesh; material: MeshStandardMaterial;
    outline: LineSegments<EdgesGeometry, LineBasicMaterial>;
    free: boolean; shape: Shape; color: string; rot: number;
    startQuat: Quaternion; startScale: number; progress: number;
    zone: 'tray' | 'ui' | 'board'; hit: ReturnType<typeof Stage.hitCell>;
    target: Target | null; placement: SavedPiece | null;
}
import { THREE, Pieces } from './engine.ts';
import { Stage } from './stage.ts';
import { Ease, Tween } from './tween.ts';
import { Sfx } from './sfx.ts';
import { Tray } from './tray.ts';

/*
 * Drag: carries one piece from the tray to the build area.
 *
 * While dragged, the piece lives in Stage.dragGroup, which is drawn last, on top of both the
 * build area and the tray. Every frame it is re-positioned under the pointer:
 *   - over the plate it snaps to the grid;
 *   - in a puzzle, near a matching free spot of the current step, it turns the right way and
 *     locks onto that spot (the white outline shows the lock);
 *   - elsewhere it simply floats under the pointer.
 */
export const Drag = (() => {
    const UP = new THREE.Vector3(0, 1, 0);
    const pointer = { x: 0, y: 0 };
    let drag: DragState | null = null;

    let puzzle: typeof Puzzle, freeBuild: typeof FreeBuild;
    function init(puzzleMode: typeof Puzzle, freeMode: typeof FreeBuild) {
        puzzle = puzzleMode;
        freeBuild = freeMode;
        document.addEventListener('keydown', e => {
            if (e.code === 'KeyR' && !e.metaKey && !e.ctrlKey) rotate();
        });
    }

    // R turns the piece a quarter. In free build the turn is remembered for the next pieces.
    function rotate() {
        if (puzzle.active()) {
            if (drag) drag.rot ^= 1;
        } else {
            const rot = freeBuild.rotate();
            if (drag) drag.rot = rot;
        }
    }

    const clampScale = (v: number) => Math.min(3, Math.max(0.3, v));

    function start(item: Item, e: PointerEvent) {
        if (drag) return;
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        const free = !puzzle.active();
        const { quat } = Tray.take(item);

        const material = Pieces.material(item.color).clone();
        material.transparent = true;
        const mesh = new THREE.Mesh(Pieces.geometry(item.shape), material);
        const outline = new THREE.LineSegments(Pieces.edges(item.shape), new THREE.LineBasicMaterial({ color: 0xffffff }));
        outline.visible = false;
        mesh.add(outline);
        Stage.dragGroup.add(mesh);

        // The piece starts at its tray size and angle, then eases into its real size, upright.
        const at = Stage.viewPlanePoint(pointer.x, pointer.y);
        const current: DragState = {
            item, mesh, material, outline, free,
            shape: item.shape, color: item.color,
            rot: free ? freeBuild.rot() : 0,
            startQuat: quat,
            startScale: clampScale(Tray.cellPx() / Stage.cellPxAt(at)),
            progress: 0,
            zone: 'tray', hit: null, target: null, placement: null
        };
        drag = current;
        Tween.add({ duration: 180, update: e2 => { current.progress = e2; } });

        Stage.controls.enabled = false;
        document.body.classList.add('dragging');
        document.addEventListener('pointermove', onMove);
        document.addEventListener('pointerup', onUp);
        document.addEventListener('pointercancel', onCancel);
        Sfx.pick();
        update();
    }

    function zoneAt(x: number, y: number) {
        if (Tray.contains(x, y)) return 'tray';
        const under = document.elementFromPoint(x, y);
        return under && under.closest('.ui-block') ? 'ui' : 'board';
    }

    function update() {
        if (!drag) return;
        const d = drag;
        d.zone = zoneAt(pointer.x, pointer.y);
        d.hit = null;
        d.target = null;
        d.placement = null;
        let position = null;
        let rot = d.rot;

        if (d.zone === 'board') {
            d.hit = Stage.hitCell(pointer.x, pointer.y);
            if (d.free) {
                if (d.hit) {
                    const placement = Stage.restPlacement(d.hit, d.shape, d.rot, true);
                    if (placement) {
                        d.placement = { ...placement, c: d.color };
                        position = Pieces.centerOf(d.placement);
                    }
                }
            } else {
                d.target = puzzle.findTarget(d.shape, d.color, Stage.ray(), d.hit);
                if (d.target) {
                    position = d.target.center;
                    rot = d.target.rot;
                } else if (d.hit) {
                    position = Pieces.centerOf(Stage.restPlacement(d.hit, d.shape, d.rot, false));
                }
            }
        }
        if (!position) position = Stage.viewPlanePoint(pointer.x, pointer.y);

        const locked = !!(d.target || d.placement);
        const upright = new THREE.Quaternion().setFromAxisAngle(UP, rot & 1 ? Math.PI / 2 : 0);
        d.mesh.position.copy(position);
        d.mesh.quaternion.copy(d.startQuat).slerp(upright, d.progress);
        d.mesh.scale.setScalar(d.startScale + (1 - d.startScale) * d.progress);
        d.outline.visible = locked;
        d.material.opacity = locked ? 1 : (d.zone === 'board' ? 0.7 : 0.92);
    }

    function onMove(e: PointerEvent) {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
    }

    function onUp(e: PointerEvent) {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        update();
        finish(false);
    }

    function onCancel() {
        finish(true);
    }

    function finish(cancelled: boolean) {
        if (!drag) return;
        const d = drag;
        drag = null;
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        document.removeEventListener('pointercancel', onCancel);
        document.body.classList.remove('dragging');
        Stage.controls.enabled = true;

        if (!cancelled && d.target) {
            discard(d);
            Tray.consume(d.item);
            puzzle.place(d.target);
        } else if (!cancelled && d.placement) {
            discard(d);
            freeBuild.place(d.placement);
        } else if (d.free) {
            vanish(d);
        } else {
            // Dropped on the build area but not on a valid spot: that is a miss.
            if (!cancelled && d.zone === 'board' && d.hit) puzzle.miss(d.shape, d.color);
            flyBack(d);
        }
    }

    function discard(d: DragState) {
        Stage.dragGroup.remove(d.mesh);
        d.material.dispose();
        d.outline.material.dispose();
    }

    function vanish(d: DragState) {
        const from = d.mesh.scale.x;
        Tween.add({
            duration: 150, ease: Ease.inCubic,
            update: e => d.mesh.scale.setScalar(Math.max(0.01, from * (1 - e))),
            done: () => discard(d)
        });
    }

    // The piece flies back to the empty spot it left in the tray.
    function flyBack(d: DragState) {
        d.outline.visible = false;
        const slot = Tray.slotScreen(d.item);
        const to = Stage.viewPlanePoint(slot.x, slot.y);
        const from = d.mesh.position.clone();
        const fromQuat = d.mesh.quaternion.clone();
        const fromScale = d.mesh.scale.x;
        const toScale = clampScale(Tray.cellPx() / Stage.cellPxAt(to));
        Tween.add({
            duration: 260, ease: Ease.inOutCubic,
            update: e => {
                d.mesh.position.lerpVectors(from, to, e);
                d.mesh.quaternion.copy(fromQuat).slerp(d.startQuat, e);
                d.mesh.scale.setScalar(fromScale + (toScale - fromScale) * e);
            },
            done: () => {
                discard(d);
                Tray.putBack(d.item);
            }
        });
    }

    return { init, start, tick: update, active: () => !!drag };
})();
