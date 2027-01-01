import { byId } from './dom.ts';
import type { Vector3, Quaternion, Scene, DirectionalLight, Raycaster, OrthographicCamera, WebGLRenderer } from 'three';
import type { Animation } from './tween';
import type { Target, Shape } from './types';

// Layout assigns home before the meshes are attached. Creating meshes earlier
// would consume random values before the shuffled tray has been laid out.
export class Item {
    home!: Vector3;
    mesh!: ReturnType<typeof Pieces.makeMesh>;
    homeQuat!: Quaternion;
    taken = false;
    constructor(public shape: Shape, public color: string, public lying = false,
        public hx = 0, public hz = 0, public r = 0, public yaw = 0) {}
}
type Mode = 'free' | 'puzzle';
type StartDrag = (item: Item, event: PointerEvent) => void;
type CanGrab = (mode: Mode | null) => boolean;
import { THREE, Pieces } from './engine.ts';
import { Stage } from './stage.ts';
import { CFG, SHAPES } from './data.ts';
import { I18n } from './i18n.ts';
import { Ease, Tween } from './tween.ts';
import { Sfx } from './sfx.ts';

/*
 * Tray: the box of loose pieces next to the build area.
 *
 * It is drawn by the main renderer into the rectangle of the #tray element, with its own scene
 * and a tilted orthographic camera. Two fill modes:
 *   puzzle  every piece of the set lies separately, shuffled, at a random angle, never overlapping
 *   free    one of every shape in neat rows, endless supply, all in the chosen colour
 *
 * Layout uses two axes: "cross" (fixed by the tray size) and "along" (the scroll direction).
 * A side panel scrolls along world Z; a bottom strip on narrow screens scrolls along world X.
 */
export const Tray = (() => {
    const C = CFG.CELL;
    const TILT = CFG.TRAY_TILT;
    const PAD = 6;                        // margin inside the tray, world units
    const LABEL_PX = { z: 30, x: 20 };    // room for the caption at the top: side tray, bottom strip
    const DROP_HEIGHT = 260;
    const REVEAL_BELOW = 3;               // fewer pieces than this in view: the tray moves on by itself
    const BACKGROUNDS = { dark: 0x18181b, light: 0xe4e4e7 };
    const UP = new THREE.Vector3(0, 1, 0);
    const LYING = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);

    let el: HTMLElement, titleEl: HTMLElement, countEl: HTMLElement, barEl: HTMLElement;
    let scene: Scene, camera: OrthographicCamera, light: DirectionalLight, raycaster: Raycaster;
    const group = new THREE.Group();
    let items: Item[] = [];                       // { shape, color, piece?, mesh, home, homeQuat, r, taken }
    let mode: Mode | null = null;                      // 'puzzle' | 'free'
    let rect = { x: 0, y: 0, w: 1, h: 1 };
    let axis: 'x' | 'z' = 'z';
    let cross = 100, visible = 100, along = 100, scroll = 0;
    let glide: Animation | null = null, wheelTarget: number | null = null, wheelTime = 0;
    let gesture: (() => void) | null = null;
    let background = BACKGROUNDS.dark;
    let freeAngle = 0, turnTween: Animation | null = null;
    let fillToken = 0;                    // invalidates animations of a previous fill
    let slideId = 0;                      // the latest closing-up slide; an older one stops

    // On-screen size of one cell: smaller in the bottom strip, where room is scarce.
    const cellPx = () => (axis === 'x' ? CFG.TRAY_STRIP_CELL_PX : CFG.TRAY_CELL_PX);
    const pxPerUnit = () => cellPx() / C;

    let startDrag: StartDrag, canGrab: CanGrab;
    function init(onDrag: StartDrag, canGrabPiece: CanGrab) {
        startDrag = onDrag;
        canGrab = canGrabPiece;
        el = byId('tray');
        titleEl = byId('tray-title');
        countEl = byId('tray-count');
        barEl = byId('tray-bar');

        scene = new THREE.Scene();
        scene.add(new THREE.AmbientLight(0xaaaaaa, Math.PI));
        light = new THREE.DirectionalLight(0xffffff, 0.8 * Math.PI);
        light.castShadow = true;
        light.shadow.mapSize.set(2048, 2048);
        const cam = light.shadow.camera;
        cam.left = -420; cam.right = 420; cam.top = 420; cam.bottom = -420;
        cam.near = 10; cam.far = 1200;
        light.shadow.bias = -0.0008;
        light.shadow.normalBias = 0.4;
        scene.add(light, light.target);

        const floor = new THREE.Mesh(
            new THREE.PlaneGeometry(8000, 8000).rotateX(-Math.PI / 2),
            new THREE.ShadowMaterial({ opacity: 0.32 })
        );
        floor.receiveShadow = true;
        scene.add(floor, group);

        camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2500);
        raycaster = new THREE.Raycaster();

        el.addEventListener('pointerdown', onPointerDown);
        el.addEventListener('wheel', onWheel, { passive: false });
        measure();
        updateCamera();
    }

    // ---- Geometry of the tray on screen ----

    function measure() {
        const box = el.getBoundingClientRect();
        rect = {
            x: Math.round(box.left + el.clientLeft), y: Math.round(box.top + el.clientTop),
            w: Math.max(1, el.clientWidth), h: Math.max(1, el.clientHeight)
        };
        axis = rect.w > rect.h * 1.4 ? 'x' : 'z';
        const s = pxPerUnit();
        const spanX = rect.w / s;
        const spanZ = rect.h / (s * Math.cos(TILT));      // the floor is foreshortened by the tilt
        cross = axis === 'z' ? spanX : spanZ;
        visible = axis === 'z' ? spanZ : spanX;
        camera.left = -rect.w / (2 * s);
        camera.right = rect.w / (2 * s);
        camera.top = rect.h / (2 * s);
        camera.bottom = -rect.h / (2 * s);
        camera.updateProjectionMatrix();
    }

    function updateCamera() {
        const maxScroll = Math.max(0, along - visible);
        scroll = Math.min(Math.max(scroll, 0), maxScroll);
        const focus = axis === 'z'
            ? new THREE.Vector3(cross / 2, 0, visible / 2 + scroll)
            : new THREE.Vector3(visible / 2 + scroll, 0, cross / 2);
        camera.position.set(focus.x, Math.cos(TILT) * 800, focus.z + Math.sin(TILT) * 800);
        camera.lookAt(focus);
        camera.updateMatrixWorld();
        light.position.set(focus.x - 130, 420, focus.z + 170);
        light.target.position.copy(focus);
        light.target.updateMatrixWorld();

        // Scroll indicator
        if (maxScroll <= 0.5) { barEl.hidden = true; return; }
        barEl.hidden = false;
        const size = Math.max(0.12, visible / along) * 100;
        const start = (scroll / maxScroll) * (100 - size);
        barEl.style.cssText = axis === 'z'
            ? `right:3px;top:${start}%;width:4px;height:${size}%`
            : `bottom:3px;left:${start}%;height:4px;width:${size}%`;
    }

    function labelPad() {
        return LABEL_PX[axis] / (pxPerUnit() * Math.cos(TILT));
    }

    function toScreen(point: Vector3) {
        const v = point.clone().project(camera);
        return { x: rect.x + (v.x + 1) / 2 * rect.w, y: rect.y + (1 - v.y) / 2 * rect.h };
    }

    // ---- Layout ----

    function shuffle(list: Item[]) {
        for (let i = list.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [list[i], list[j]] = [list[j], list[i]];
        }
        return list;
    }

    // Do two pieces lying at (ax, az) and (bx, bz) come closer than TRAY_GAP? Each piece is a
    // rectangle (its footprint, half-sizes hx/hz) turned by its yaw; this is the separating-axis test.
    function tooClose(a: Item, ax: number, az: number, b: Item, bx: number, bz: number) {
        const gap = CFG.TRAY_GAP;
        const dx = bx - ax, dz = bz - az;
        if (Math.hypot(dx, dz) >= a.r + b.r + gap) return false;
        const axes = [a, b].flatMap(it => {
            const cos = Math.cos(it.yaw), sin = Math.sin(it.yaw);
            return [[cos, -sin], [sin, cos]];       // the rectangle's long and short directions
        });
        const reach = (it: Item, [x, z]: number[]) => {
            const cos = Math.cos(it.yaw), sin = Math.sin(it.yaw);
            return (it.hx + gap / 2) * Math.abs(cos * x - sin * z) + (it.hz + gap / 2) * Math.abs(sin * x + cos * z);
        };
        return axes.every(axisDir => Math.abs(dx * axisDir[0] + dz * axisDir[1]) < reach(a, axisDir) + reach(b, axisDir));
    }

    // Half the length a lying piece takes up along the scroll axis.
    function halfAlong(it: Item) {
        const cos = Math.abs(Math.cos(it.yaw)), sin = Math.abs(Math.sin(it.yaw));
        return axis === 'z' ? it.hx * sin + it.hz * cos : it.hx * cos + it.hz * sin;
    }

    // Slides every piece towards the start of the tray as far as it goes without coming too close
    // to another one. The scattered pile settles into a dense one, and when a piece is built into
    // the model, the ones behind it move up and close its spot.
    function compact() {
        const start = axis === 'z' ? labelPad() : PAD;
        const acrossKey = axis === 'z' ? 'x' : 'z';
        const settled: Item[] = [];
        let end = start;
        items.slice().sort((a, b) => a.home[axis] - b.home[axis]).forEach(it => {
            const across = it.home[acrossKey];
            const near = settled.filter(o => Math.abs(o.home[acrossKey] - across) < it.r + o.r + CFG.TRAY_GAP);
            const free = (at: number) => near.every(o => (axis === 'z'
                ? !tooClose(it, across, at, o, o.home.x, o.home.z)
                : !tooClose(it, at, across, o, o.home.x, o.home.z)));
            const half = halfAlong(it);
            let at = it.home[axis];
            while (!free(at)) at += 1;          // a piece that settled before this one took its place
            [5, 1].forEach(step => {
                while (at - step >= start + half && free(at - step)) at -= step;
            });
            it.home[axis] = at;
            settled.push(it);
            end = Math.max(end, at + half);
        });
        along = end + PAD;
    }

    // Random spots for every item so that none overlap, then settled into a pile. The tray grows
    // along its scroll axis until everything fits.
    function scatter() {
        const gap = CFG.TRAY_GAP;
        const alongStart = axis === 'z' ? labelPad() : PAD;
        const crossStart = axis === 'z' ? PAD : labelPad();
        const usableCross = cross - crossStart - PAD;
        const area = items.reduce((sum, it) => sum + (it.hx * 2 + gap) * (it.hz * 2 + gap), 0);
        const density = axis === 'x' ? 0.5 : 0.4;     // the low strip is packed tighter, to show more
        let length = Math.max(visible - alongStart - PAD, area / density / usableCross);
        const settled: Item[] = [];
        shuffle(items.slice()).forEach(it => {
            for (let tries = 1; ; tries++) {
                const c = crossStart + it.r + Math.random() * Math.max(0, usableCross - it.r * 2);
                const a = alongStart + it.r + Math.random() * Math.max(0, length - it.r * 2);
                const x = axis === 'z' ? c : a, z = axis === 'z' ? a : c;
                if (settled.every(o => !tooClose(it, x, z, o, o.home.x, o.home.z))) {
                    it.home = new THREE.Vector3(x, C / 2, z);
                    settled.push(it);
                    break;
                }
                if (tries % 120 === 0) length *= 1.12;
            }
        });
        compact();
    }

    // Neat rows for the free-build tray. Every shape gets a square slot so it can turn in place.
    function flow() {
        const gap = 14;
        const slots = items.map(it => {
            const [w, h, d] = SHAPES[it.shape];
            return { it, size: Math.max(w, d) * C, height: h * C, lift: (h - 1) * C * Math.tan(TILT) };
        });
        if (axis === 'z') {
            const rows: (typeof slots)[] = [];
            let row: typeof slots = [], width = 0;
            slots.forEach(slot => {
                if (row.length && width + gap + slot.size > cross - PAD * 2) { rows.push(row); row = []; width = 0; }
                width += (row.length ? gap : 0) + slot.size;
                row.push(slot);
            });
            if (row.length) rows.push(row);
            let z = labelPad() + 4;
            rows.forEach(r => {
                const rowWidth = r.reduce((sum, slot) => sum + slot.size, 0) + gap * (r.length - 1);
                const depth = Math.max(...r.map(slot => slot.size));
                z += Math.max(...r.map(slot => slot.lift));
                let x = (cross - rowWidth) / 2;
                r.forEach(slot => {
                    slot.it.home = new THREE.Vector3(x + slot.size / 2, slot.height / 2, z + depth / 2);
                    x += slot.size + gap;
                });
                z += depth + gap;
            });
            along = z + PAD;
        } else {
            let x = PAD + 8;
            const z = labelPad() + (cross - labelPad()) / 2;
            slots.forEach(slot => {
                slot.it.home = new THREE.Vector3(x + slot.size / 2, slot.height / 2, z);
                x += slot.size + gap;
            });
            along = x + PAD;
        }
    }

    // ---- Filling ----

    function clear() {
        stopScroll();
        fillToken++;
        items.forEach(it => group.remove(it.mesh));
        items = [];
        scroll = 0;
        mode = null;
        updateLabel();
    }

    // Puzzle mode: pours the pieces in. Calls onDone when the last one has landed.
    function fillPuzzle(pieces: Target[], onDone: ()=>void) {
        clear();
        mode = 'puzzle';
        measure();
        const token = fillToken;
        items = pieces.map(p => {
            const [w, h, d] = SHAPES[p.shape];
            const lying = h > 1;                       // pillars lie on their side, like in a real pile
            const hx = (lying ? h : w) * C / 2 + 1;    // half-sizes of the footprint on the tray floor
            const hz = (lying ? 1 : d) * C / 2 + 1;
            return new Item(p.shape, p.c, lying, hx, hz, Math.hypot(hx, hz), Math.random() * Math.PI * 2);
        });
        scatter();
        updateCamera();

        const order = shuffle(items.slice());
        const stagger = Math.min(40, 1400 / order.length);
        order.forEach((it, i) => {
            const mesh = Pieces.makeMesh(it.shape, it.color, 'tray');
            const quat = new THREE.Quaternion().setFromAxisAngle(UP, it.yaw);
            if (it.lying) quat.multiply(LYING);
            mesh.quaternion.copy(quat);
            mesh.position.copy(it.home);
            mesh.position.y += DROP_HEIGHT;
            mesh.visible = false;
            mesh.userData.item = it;
            it.mesh = mesh;
            it.homeQuat = quat.clone();
            group.add(mesh);
            Tween.add({
                delay: i * stagger, duration: 520, ease: Ease.outBounce,
                update: e => {
                    if (token !== fillToken) return;
                    mesh.visible = !it.taken;
                    mesh.position.set(it.home.x, it.home.y + DROP_HEIGHT * (1 - e), it.home.z);
                },
                done: () => {
                    if (token !== fillToken) return;
                    if (i % 3 === 0) Sfx.tick();
                    if (i === order.length - 1 && onDone) onDone();
                }
            });
        });
        updateLabel();
    }

    // Free mode: one of every shape, endless supply.
    function fillFree(color: string, rot: number) {
        clear();
        mode = 'free';
        Tween.cancel(turnTween);
        freeAngle = (rot & 1) * Math.PI / 2;
        measure();
        items = FREE_TRAY_ORDER.map(shape => new Item(shape, color));
        flow();
        updateCamera();
        items.forEach((it, i) => {
            const mesh = Pieces.makeMesh(it.shape, it.color, 'tray');
            mesh.position.copy(it.home);
            mesh.scale.setScalar(0.01);
            mesh.userData.item = it;
            it.mesh = mesh;
            group.add(mesh);
            Tween.add({ delay: i * 25, duration: 260, ease: Ease.outBack, update: e => mesh.scale.setScalar(Math.max(0.01, e)) });
        });
        orientFreePieces();
        updateLabel();
    }

    function recolor(color: string) {
        if (mode !== 'free') return;
        items.forEach(it => {
            it.color = color;
            it.mesh.material = Pieces.material(color, 'tray');
        });
    }

    function setFreeRot(rot: number) {
        if (mode !== 'free') return;
        Tween.cancel(turnTween);
        const from = freeAngle, to = (rot & 1) * Math.PI / 2;
        turnTween = Tween.add({ duration: 200, update: e => { freeAngle = from + (to - from) * e; } });
    }

    // The tray camera faces along -Z. Compensate for the build camera's orbit only here.
    function orientFreePieces() {
        const { position } = Stage.camera;
        const { target } = Stage.controls;
        const yaw = freeAngle - Math.atan2(position.x - target.x, position.z - target.z);
        for (const it of items) {
            if (it.mesh.rotation.y !== yaw) it.mesh.rotation.y = yaw;
        }
    }

    function updateLabel() {
        if (!titleEl) return;
        titleEl.textContent = I18n.t(mode === 'free' ? 'shapes' : 'pieces');
        countEl.textContent = mode === 'puzzle' ? I18n.t('left', { n: items.length }) : '';
    }

    // ---- Taking pieces out and putting them back (used by Drag) ----

    function pick(clientX: number, clientY: number): Item | null {
        const ndc = new THREE.Vector2(
            ((clientX - rect.x) / rect.w) * 2 - 1,
            -((clientY - rect.y) / rect.h) * 2 + 1
        );
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(group.children.filter(m => m.visible), false);
        if (hits.length) return hits[0].object.userData.item;
        // Small pieces are hard to hit exactly, so accept a near miss.
        let best: Item | null = null, bestDistance = 26;
        items.forEach(it => {
            if (it.taken) return;
            const at = toScreen(it.home);
            const distance = Math.hypot(at.x - clientX, at.y - clientY);
            if (distance < bestDistance) { bestDistance = distance; best = it; }
        });
        return best;
    }

    // The piece leaves the tray. In puzzle mode its spot waits for it until it is built in (see
    // consume) or comes back (putBack); in free mode the piece stays.
    function take(item: Item) {
        if (mode === 'free') return { quat: new THREE.Quaternion().setFromAxisAngle(UP, freeAngle) };
        const quat = item.mesh.quaternion.clone();
        if (mode === 'puzzle') {
            item.taken = true;
            item.mesh.visible = false;
        }
        return { quat };
    }

    function putBack(item: Item) {
        if (!items.includes(item)) return;
        item.taken = false;
        const mesh = item.mesh;
        mesh.visible = true;
        mesh.position.copy(item.home);
        mesh.quaternion.copy(item.homeQuat);
        Tween.add({ duration: 220, ease: Ease.outBack, update: e => mesh.scale.setScalar(0.7 + 0.3 * e) });
    }

    // The piece was built into the model and is gone from the tray for good.
    function consume(item: Item) {
        const index = items.indexOf(item);
        if (index === -1 || mode !== 'puzzle') return;
        items.splice(index, 1);
        group.remove(item.mesh);
        updateLabel();
        closeUp();
    }

    // The pieces left in the tray slide together over the spot of the one that has just gone, and
    // the tray gets shorter with them.
    function closeUp() {
        const lengthFrom = along;
        compact();
        const lengthTo = along;
        along = lengthFrom;
        const moves = items.filter(it => !it.taken).map(it => ({ it, from: it.mesh.position.clone() }));
        const id = ++slideId, token = fillToken;
        Tween.add({
            duration: 260,
            update: e => {
                if (id !== slideId || token !== fillToken) return;
                moves.forEach(({ it, from }) => it.mesh.position.lerpVectors(from, it.home, e));
                along = lengthFrom + (lengthTo - lengthFrom) * e;
                updateCamera();
            },
            done: () => {
                if (id === slideId && token === fillToken) reveal();
            }
        });
    }

    // When the part of the tray in view runs low on pieces, glides to where the most of the
    // remaining ones can be seen at once, so the player is not left staring at an empty tray.
    function reveal() {
        if (gesture || glide || wheelTarget !== null) return;
        const at = (it: Item) => (axis === 'z' ? it.home.z : it.home.x);
        const left = items.filter(it => !it.taken);
        const inView = (start: number) => left.filter(it => at(it) > start && at(it) < start + visible).length;
        if (!left.length || inView(scroll) >= Math.min(REVEAL_BELOW, left.length)) return;
        const maxScroll = Math.max(0, along - visible);
        let to = scroll, most = inView(scroll);
        left.forEach(it => {
            // Views that start right before this piece or end right after it.
            [at(it) - it.r - PAD, at(it) + it.r + PAD - visible].forEach(raw => {
                const start = Math.min(Math.max(raw, 0), maxScroll);
                const count = inView(start);
                if (count > most || (count === most && Math.abs(start - scroll) < Math.abs(to - scroll))) {
                    to = start;
                    most = count;
                }
            });
        });
        glideTo(to, 450, Ease.inOutCubic);
    }

    // Where the item's spot is on screen, kept inside the tray even when scrolled away.
    function slotScreen(item: Item) {
        const at = toScreen(item.home);
        return {
            x: Math.min(rect.x + rect.w - 10, Math.max(rect.x + 10, at.x)),
            y: Math.min(rect.y + rect.h - 10, Math.max(rect.y + 10, at.y))
        };
    }

    // On-screen positions of the pieces lying in the tray. Handy for tests and debugging.
    function slots() {
        return items.filter(it => !it.taken).map(it => Object.assign({ shape: it.shape, color: it.color }, toScreen(it.home)));
    }

    function contains(clientX: number, clientY: number) {
        const box = el.getBoundingClientRect();
        return clientX >= box.left && clientX <= box.right && clientY >= box.top && clientY <= box.bottom;
    }

    // ---- Input ----

    function onPointerDown(e: PointerEvent) {
        if (e.target instanceof Element && e.target.closest('button')) return;
        e.preventDefault();
        if (gesture) return;
        stopScroll();
        const item = pick(e.clientX, e.clientY);
        if (!canGrab(mode) || !item) startScroll(e);
        else if (e.pointerType === 'touch' && along > visible) startScroll(e, item);
        else startDrag(item, e);
    }

    function scrollUnits(px: number) {
        return px / (pxPerUnit() * (axis === 'z' ? Math.cos(TILT) : 1));
    }

    function stopScroll() {
        Tween.cancel(glide);
        glide = wheelTarget = null;
        if (gesture) gesture();
    }

    function glideTo(to: number, duration: number, ease = Ease.outCubic) {
        stopScroll();
        const from = scroll;
        if (from === to) return;
        glide = Tween.add({
            duration, ease,
            update: e => {
                scroll = from + (to - from) * e;
                updateCamera();
            },
            done: () => { glide = wheelTarget = null; }
        });
    }

    function startScroll(e: PointerEvent, pendingItem: Item | null = null) {
        const position = (ev: PointerEvent) => axis === 'z' ? ev.clientY : ev.clientX;
        let last = position(e), time = e.timeStamp, speed = 0;
        const move = (ev: PointerEvent) => {
            if (ev.pointerId !== e.pointerId) return;
            const now = position(ev);
            // Lock the gesture once the finger moves beyond normal tap jitter.
            if (pendingItem) {
                const towardBoard = axis === 'z' ? e.clientX - ev.clientX : e.clientY - ev.clientY;
                const travel = Math.abs(now - last);
                if (Math.max(travel, Math.abs(towardBoard)) < 8) return;
                if (towardBoard > travel) {
                    stop();
                    startDrag(pendingItem, ev);
                    return;
                }
                pendingItem = null;
            }
            const dt = Math.max(1, ev.timeStamp - time);
            const before = scroll;
            scroll += scrollUnits(last - now);
            updateCamera();
            // Filter short fluctuations in pointer speed (world units per ms).
            if (dt > 80 || scroll === before) speed = 0;
            speed += ((scroll - before) / dt - speed) * (1 - Math.exp(-dt / 35));
            last = now;
            time = ev.timeStamp;
        };
        const stop = (ev?: PointerEvent) => {
            if (ev && ev.pointerId !== e.pointerId) return;
            gesture = null;
            document.removeEventListener('pointermove', move);
            document.removeEventListener('pointerup', stop);
            document.removeEventListener('pointercancel', stop);
            if (!ev || ev.type !== 'pointerup' || ev.timeStamp - time > 80) return;
            if (Math.abs(speed) < scrollUnits(0.05)) return;
            // Match the initial slope of outCubic to the release speed.
            const duration = 550;
            const distance = Math.min(Math.abs(speed) * duration / 3, visible * 1.5);
            glideTo(scroll + Math.sign(speed) * distance, duration);
        };
        gesture = stop;
        document.addEventListener('pointermove', move);
        document.addEventListener('pointerup', stop);
        document.addEventListener('pointercancel', stop);
    }

    function onWheel(e: WheelEvent) {
        e.preventDefault();
        if (gesture) return;
        const unit = e.deltaMode === 1 ? scrollUnits(16) : e.deltaMode === 2 ? visible : scrollUnits(1);
        const delta = axis === 'x' && Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (!delta) return;
        // Accumulate wheel ticks, discarding pending travel on direction changes.
        const base = wheelTarget !== null && (wheelTarget - scroll) * delta > 0 ? wheelTarget : scroll;
        const to = Math.max(0, Math.min(along - visible, base + delta * unit));
        if (wheelTarget === null) {
            stopScroll();
            wheelTime = performance.now();
        }
        wheelTarget = to;
    }

    // Follow the target once per frame, even when several wheel events arrive per frame.
    function advanceWheel() {
        if (wheelTarget === null) return;
        const now = performance.now();
        wheelTarget = Math.min(wheelTarget, Math.max(0, along - visible));
        scroll += (wheelTarget - scroll) * (1 - Math.exp(-(now - wheelTime) / 55));
        wheelTime = now;
        if (Math.abs(wheelTarget - scroll) < scrollUnits(0.25)) {
            scroll = wheelTarget;
            wheelTarget = null;
        }
        updateCamera();
    }

    // ---- Resize, theme, drawing ----

    function layout() {
        stopScroll();
        const previousAxis = axis, previousCross = cross;
        measure();
        const changed = previousAxis !== axis || Math.abs(previousCross - cross) > 1;
        if (mode === 'puzzle' && items.length) {
            slideId++;                      // a slide in progress ends here, at the new spots
            if (changed) scatter();
            else compact();
        }
        if (mode === 'free') flow();
        if (mode) items.forEach(it => it.mesh.position.copy(it.home));
        updateCamera();
    }

    // How much of the window the tray takes from the build area.
    function viewInsets() {
        const box = el.getBoundingClientRect();
        return axis === 'z'
            ? { right: Stage.view.w - box.left, bottom: 0 }
            : { right: 0, bottom: Stage.view.h - box.top };
    }

    function setTheme(dark: boolean) {
        background = dark ? BACKGROUNDS.dark : BACKGROUNDS.light;
    }

    function render(renderer: WebGLRenderer) {
        if (mode === 'free') orientFreePieces();
        if (wheelTarget !== null) advanceWheel();
        const y = Stage.view.h - rect.y - rect.h;       // WebGL counts from the bottom
        renderer.setViewport(rect.x, y, rect.w, rect.h);
        renderer.setScissor(rect.x, y, rect.w, rect.h);
        renderer.setScissorTest(true);
        renderer.setClearColor(background, 1);
        renderer.clear();
        renderer.render(scene, camera);
        renderer.setScissorTest(false);
    }

    return {
        init, layout, updateLabel, viewInsets, cellPx, setTheme, render,
        clear, fillPuzzle, fillFree, recolor, setFreeRot,
        take, putBack, consume, slotScreen, slots, contains
    };
})();
