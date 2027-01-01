import type { Group, Ray, Vector3 } from 'three';
import type { Shape, Scheme, Target, Tier, View } from './types';
import type { Animation } from './tween';

export interface Session {
    tier: Tier; scheme: Scheme; pieces: Target[]; steps: Target[][];
    zone: { x0: number; x1: number; z0: number; z1: number };
    center: Vector3; radius: number;
    phase: 'cover' | 'pour' | 'play' | 'done';
    stepIdx: number; placedCount: number; misses: number;
    hintUsed: boolean; hintActive: boolean; hintTimer?: number;
    startTime: number; finalTime: number; coverTween: Animation | null;
}
import { CFG, SCHEMES } from './data.ts';
import { THREE, Pieces } from './engine.ts';
import { Ease, Tween } from './tween.ts';
import { Booklet } from './booklet.ts';
import { FreeBuild } from './freebuild.ts';
import { Fx } from './fx.ts';
import { Stage } from './stage.ts';
import { Store } from './store.ts';
import { Tray } from './tray.ts';
import { Sfx } from './sfx.ts';

/*
 * Puzzle: one run of building a set by its instructions.
 *
 * Phases:  cover  the finished model spins for a moment
 *          pour   the pieces drop into the tray
 *          play   the player drags pieces to the spots of the current step
 *          done   the model is complete, results are shown
 *
 * The session object `s` is shared with Booklet, which only reads it.
 */
export const Puzzle = (() => {
    const C = CFG.CELL;
    // The view after copying on a finished set: wider than the model, to leave room to build.
    const KEEP_VIEW_SCALE = 1.5, KEEP_VIEW_MIN = 90;
    const outlineGroup = new THREE.Group();
    const zoneGroup = new THREE.Group();
    const outlineMaterial = new THREE.LineBasicMaterial({ color: 0xf59e0b });
    let ui: View;
    let s: Session | null = null;
    let coverGroup: Group | null = null;

    const active = () => !!s;
    const canGrab = () => !!s && s.phase === 'play';

    function init(view: View) {
        ui = view;
    }

    function start(tier: Tier, id: string) {
        teardown();
        const scheme = SCHEMES[tier].find(x => x.id === id);
        if (!scheme) throw new Error(`Unknown scheme: ${id}`);
        const pieces = Pieces.forScheme(scheme);
        pieces.forEach(p => { p.filled = false; });
        const steps = Pieces.planSteps(pieces, CFG.STEP_SIZE[tier]);

        // The build zone: the model's footprint plus a margin. It is marked on the plate and
        // drawn in the booklet, so the player can tell where the model stands.
        const box = new THREE.Box3();
        pieces.forEach(p => box.union(p.box));
        const margin = CFG.ZONE_MARGIN * C;
        const zone = { x0: box.min.x - margin, x1: box.max.x + margin, z0: box.min.z - margin, z1: box.max.z + margin };
        const center = new THREE.Vector3((zone.x0 + zone.x1) / 2, (box.min.y + box.max.y) / 2, (zone.z0 + zone.z1) / 2);
        const radius = new THREE.Vector3(zone.x1 - zone.x0, box.max.y - box.min.y, zone.z1 - zone.z0).length() / 2;

        s = {
            tier, scheme, pieces, steps, zone, center, radius,
            phase: 'cover', stepIdx: 0, placedCount: 0,
            misses: 0, hintUsed: false, hintActive: false,
            startTime: 0, finalTime: 0, coverTween: null
        };

        FreeBuild.leave();
        ui.setMode('puzzle');
        Stage.scene.add(zoneGroup, outlineGroup);
        buildZone(s);
        Booklet.open(s);            // open from the start, so the view is framed around it once
        ui.layoutView();
        Stage.frame(center, radius);
        showCover(s);
    }

    function teardown() {
        if (!s) return;
        Tween.cancel(s.coverTween);
        clearTimeout(s.hintTimer);
        if (coverGroup) { Stage.scene.remove(coverGroup); coverGroup = null; }
        clearGroup(outlineGroup);
        clearGroup(zoneGroup);
        Stage.scene.remove(zoneGroup, outlineGroup);
        Stage.controls.autoRotate = false;
        ui.hideCover();
        ui.hideResults();
        Booklet.close();
        Tray.clear();
        Fx.clear();
        Stage.clear();
        s = null;
    }

    function exit() {
        teardown();
        FreeBuild.enter();
    }

    function editCopy() {
        if (!s || s.phase !== 'done') return;
        const center = s.center.clone(), radius = s.radius;
        Store.createBuild(s.scheme.id, FreeBuild.snapshot());
        exit();
        Stage.frame(center, Math.max(radius * KEEP_VIEW_SCALE, KEEP_VIEW_MIN));
    }

    function clearGroup(group: Group) {
        group.children.slice().forEach(child => {
            group.remove(child);
            if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
                // Only the zone owns its geometry. Outlines reuse the Pieces cache.
                if (group === zoneGroup) child.geometry.dispose();
                if (child.material !== outlineMaterial) child.material.dispose();
            }
        });
    }

    function buildZone(s: Session) {
        const { x0, x1, z0, z1 } = s.zone;
        const fill = new THREE.Mesh(
            new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2),
            new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.1, depthWrite: false })
        );
        fill.position.set((x0 + x1) / 2, 0.08, (z0 + z1) / 2);
        const border = new THREE.LineLoop(
            new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(x0, 0.12, z0), new THREE.Vector3(x1, 0.12, z0),
                new THREE.Vector3(x1, 0.12, z1), new THREE.Vector3(x0, 0.12, z1)
            ]),
            new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.7 })
        );
        zoneGroup.add(fill, border);
    }

    // ---- Cover and pour ----

    function showCover(session: Session) {
        const group = new THREE.Group();
        group.position.set(session.center.x, 0, session.center.z);
        session.pieces.forEach(p => {
            const mesh = Pieces.makeMesh(p.shape, p.c);
            Pieces.applyPose(mesh, p);
            mesh.position.x -= session.center.x;
            mesh.position.z -= session.center.z;
            group.add(mesh);
        });
        Stage.scene.add(group);
        coverGroup = group;
        ui.showCover(session.scheme, session.pieces.length);
        session.coverTween = Tween.add({
            duration: CFG.COVER_MS, ease: Ease.inOutCubic,
            update: e => { group.rotation.y = e * Math.PI * 2; },
            done: () => { if (s === session) endCover(); }
        });
    }

    // Also called by the "Start" button to skip the spin.
    function endCover() {
        if (!s || !coverGroup || s.phase !== 'cover') return;
        const session = s;
        const group = coverGroup;
        Tween.cancel(s.coverTween);
        s.phase = 'pour';
        ui.hideCover();
        Tween.add({
            duration: 320, ease: Ease.inCubic,
            update: e => {
                group.scale.setScalar(1 - e * 0.98);
                group.rotation.y += 0.12;
            },
            done: () => {
                Stage.scene.remove(group);
                if (coverGroup === group) coverGroup = null;
                if (s !== session) return;
                Tray.fillPuzzle(s.pieces, () => { if (s === session) beginPlay(session); });
            }
        });
    }

    function beginPlay(s: Session) {
        s.phase = 'play';
        s.startTime = performance.now();
        Booklet.refresh();
        refreshOutlines();
    }

    // ---- Play ----

    // Translucent placeholders for the unfilled spots of the current step.
    // Always on in easy sets; in the others only while a hint is active.
    function refreshOutlines() {
        clearGroup(outlineGroup);
        if (!s || s.phase !== 'play') return;
        if (!CFG.SCENE_OUTLINES[s.tier] && !s.hintActive) return;
        s.steps[s.stepIdx].forEach(p => {
            if (p.filled) return;
            const ghost = new THREE.Mesh(
                Pieces.boxGeometry(p.shape),
                new THREE.MeshBasicMaterial({ color: p.c, transparent: true, opacity: 0.25, depthWrite: false })
            );
            ghost.add(new THREE.LineSegments(Pieces.edges(p.shape), outlineMaterial));
            Pieces.applyPose(ghost, p);
            outlineGroup.add(ghost);
        });
    }

    // The spot a dragged piece should lock onto, or null. A spot matches when it belongs to the
    // current step, is still empty, has the same shape and colour, and the pointer is either
    // over it or within one cell of it. Identical pieces are interchangeable.
    function findTarget(shape: Shape, color: string, ray: Ray, hit: ReturnType<typeof Stage.hitCell>): Target | null {
        if (!s || !canGrab()) return null;
        let best: Target | null = null, bestDistance = Infinity;
        s.steps[s.stepIdx].forEach(p => {
            if (p.filled || p.shape !== shape || p.c !== color) return;
            const near = hit && p.cells.some(([x, y, z]) =>
                Math.abs(x - hit.cell.x) <= 1 && Math.abs(y - hit.cell.y) <= 1 && Math.abs(z - hit.cell.z) <= 1);
            if (!near && !ray.intersectsBox(p.box)) return;
            const distance = ray.distanceSqToPoint(p.center);
            if (distance < bestDistance) { bestDistance = distance; best = p; }
        });
        return best;
    }

    function place(target: Target) {
        if (!s || !canGrab() || target.filled) return;
        target.filled = true;
        s.placedCount++;
        Stage.addPiece(target, { pop: true });
        Sfx.click();

        if (s.placedCount === s.pieces.length) { finish(s); return; }
        if (s.steps[s.stepIdx].every(p => p.filled)) {
            s.stepIdx++;
            Sfx.step();
            Booklet.showStep(s.stepIdx);
        } else {
            Booklet.refresh();
        }
        refreshOutlines();
    }

    function miss(shape: Shape, color: string) {
        if (!s || !canGrab()) return;
        s.misses++;
        Sfx.miss();
        const wanted = s.steps[s.stepIdx].some(p => !p.filled && p.shape === shape && p.c === color);
        Booklet.say(wanted ? 'wrongPlace' : 'wrongPiece');
        Booklet.refresh();
    }

    function hint() {
        if (!s || !canGrab()) return;
        s.hintUsed = true;
        s.hintActive = true;
        refreshOutlines();
        clearTimeout(s.hintTimer);
        const session = s;
        s.hintTimer = setTimeout(() => {
            if (s !== session) return;
            s.hintActive = false;
            refreshOutlines();
        }, CFG.HINT_MS);
    }

    function elapsed() {
        if (!s || !s.startTime) return 0;
        return s.phase === 'done' ? s.finalTime : (performance.now() - s.startTime) / 1000;
    }

    // ---- Finish ----

    function finish(s: Session) {
        s.finalTime = (performance.now() - s.startTime) / 1000;
        s.phase = 'done';
        clearTimeout(s.hintTimer);
        clearGroup(outlineGroup);
        clearGroup(zoneGroup);

        const par = s.pieces.length * CFG.PAR_SECONDS_PER_PIECE;
        const clean = !s.hintUsed && s.misses <= CFG.MAX_MISSES_FOR_STAR;
        const fast = s.finalTime <= par;
        const stars = 1 + (clean ? 1 : 0) + (fast ? 1 : 0);

        const starsBefore = Store.totalStars();
        Store.record(s.scheme.id, stars, s.finalTime, s.misses);
        const starsAfter = Store.totalStars();
        const unlocked = (Object.keys(CFG.UNLOCK_STARS) as Tier[])
            .find(t => starsBefore < CFG.UNLOCK_STARS[t] && starsAfter >= CFG.UNLOCK_STARS[t]) || null;

        Booklet.close();
        ui.layoutView();
        Sfx.fanfare();
        Fx.confetti(new THREE.Vector3(s.center.x, s.center.y * 2 + 10, s.center.z));
        // Aim below the model so it rises clear of the results card, then let it turn.
        Stage.frame(new THREE.Vector3(s.center.x, s.center.y - s.radius * 0.45, s.center.z), s.radius * 1.15);
        Stage.controls.autoRotate = true;
        ui.showResults({
            tier: s.tier, id: s.scheme.id,
            stars, time: s.finalTime, par, misses: s.misses, hintUsed: s.hintUsed, clean, fast, unlocked
        });
    }

    return { init, start, exit, editCopy, endCover, active, canGrab, findTarget, place, miss, hint, elapsed };
})();
