import type { Mesh, MeshLambertMaterial, Scene, PerspectiveCamera, WebGLRenderer, Raycaster, Vector3 } from 'three';
import type { Cell, SavedPiece, Placement, Shape } from './types';
import type { Animation } from './tween';
export interface Placed extends SavedPiece { cells: Cell[]; mesh: Mesh }
import { CFG } from './data.ts';
import { THREE, OrbitControls, Pieces } from './engine.ts';
import { Ease, Tween } from './tween.ts';

/*
 * Stage: the 3D build area.
 *   - owns the WebGL renderer, the main camera and the orbit controls
 *   - keeps the pieces standing on the baseplate and a cell -> piece occupancy map
 *   - converts pointer positions into grid cells
 *   - draws the frame in three passes: build area, tray, then the piece being dragged on top
 */
export const Stage = (() => {
    const C = CFG.CELL;
    const HALF = CFG.GRID_CELLS / 2;
    const SIZE = CFG.GRID_CELLS * C;
    const THEMES = {
        dark: { background: 0x09090b, plate: 0x2c2c33 },
        light: { background: 0xf4f4f5, plate: 0xa8a8ad }
    };
    const VIEW_DIRECTION = new THREE.Vector3(0.5, 0.58, 0.8).normalize();
    const HOME_TARGET = new THREE.Vector3(0, 10, 0);
    const HOME_RADIUS = 110;           // free build starts with this much of the plate in view

    let scene: Scene, camera: PerspectiveCamera, renderer: WebGLRenderer;
    let controls: InstanceType<typeof OrbitControls>, raycaster: Raycaster, host: HTMLElement;
    // Size of the canvas, px. Taken from its box and not from the window: on phones the browser
    // bars and the status bar change what is visible, and the box is what the page really gets.
    const view = { w: 1, h: 1 };
    let plateMaterial: MeshLambertMaterial, studMaterial: MeshLambertMaterial;
    const dragScene = new THREE.Scene();
    const dragGroup = new THREE.Group();
    const placed: Placed[] = [];                 // piece records standing on the plate
    const occupancy = new Map<string, Placed>();       // "x,y,z" -> piece record
    const rayTargets: Mesh[] = [];             // ground plane + piece meshes
    const insets = { left: 0, right: 0, top: 0, bottom: 0 };   // window edges covered by panels, px
    const ndc = new THREE.Vector2();
    let theme = THEMES.dark;
    let cameraTween: Animation | null = null;

    function init(container: HTMLElement) {
        host = container;
        scene = new THREE.Scene();
        camera = new THREE.PerspectiveCamera(45, 1, 1, 5000);       // resize() sets the real aspect
        camera.position.copy(HOME_TARGET).addScaledVector(VIEW_DIRECTION, 400);

        renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.autoClear = false;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        container.appendChild(renderer.domElement);

        controls = new OrbitControls(camera, renderer.domElement);
        controls.target.copy(HOME_TARGET);
        controls.maxPolarAngle = Math.PI / 2 - 0.04;
        controls.minDistance = 40;
        controls.maxDistance = 900;
        controls.autoRotateSpeed = 1.6;

        raycaster = new THREE.Raycaster();
        addLights(scene, true);
        addLights(dragScene, false);
        dragScene.add(dragGroup);
        buildPlate();
        resize();
    }

    function addLights(target: Scene, withShadows: boolean) {
        target.add(new THREE.AmbientLight(0xaaaaaa, Math.PI));
        const sun = new THREE.DirectionalLight(0xffffff, 0.8 * Math.PI);
        // From the left of the default view, so shadows fall sideways where they can be seen.
        sun.position.set(-150, 320, 170);
        if (withShadows) {
            sun.castShadow = true;
            sun.shadow.mapSize.set(2048, 2048);
            const cam = sun.shadow.camera;
            cam.left = -360; cam.right = 360; cam.top = 360; cam.bottom = -360;
            cam.near = 50; cam.far = 900;
            sun.shadow.bias = -0.0006;
            sun.shadow.normalBias = 0.4;
        }
        target.add(sun);
    }

    // A studded baseplate instead of a line grid: the studs show the cells.
    function buildPlate() {
        plateMaterial = new THREE.MeshLambertMaterial({ color: theme.plate });
        studMaterial = new THREE.MeshLambertMaterial({ color: theme.plate });

        const plate = new THREE.Mesh(new THREE.BoxGeometry(SIZE, 4, SIZE), plateMaterial);
        plate.position.y = -2;
        plate.receiveShadow = true;
        scene.add(plate);

        const studGeometry = new THREE.CylinderGeometry(CFG.STUD_RADIUS, CFG.STUD_RADIUS, CFG.STUD_HEIGHT, 10);
        const studs = new THREE.InstancedMesh(studGeometry, studMaterial, CFG.GRID_CELLS * CFG.GRID_CELLS);
        const matrix = new THREE.Matrix4();
        let i = 0;
        for (let x = -HALF; x < HALF; x++)
            for (let z = -HALF; z < HALF; z++) {
                matrix.makeTranslation((x + 0.5) * C, CFG.STUD_HEIGHT / 2, (z + 0.5) * C);
                studs.setMatrixAt(i++, matrix);
            }
        studs.receiveShadow = true;
        studs.frustumCulled = false;
        scene.add(studs);

        // Invisible flat plane: what the pointer actually hits when it is over the plate.
        const ground = new THREE.Mesh(
            new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2),
            new THREE.MeshBasicMaterial({ visible: false })
        );
        scene.add(ground);
        rayTargets.push(ground);
    }

    // ---- Pieces on the plate ----

    function addPiece(p: SavedPiece, { pop = false } = {}) {
        const record: Placed = {
            shape: p.shape, rot: p.rot, x: p.x, y: p.y, z: p.z, c: p.c,
            cells: Pieces.cellsOf(p), mesh: Pieces.makeMesh(p.shape, p.c)
        };
        record.mesh.userData.piece = record;
        Pieces.applyPose(record.mesh, record);
        scene.add(record.mesh);
        placed.push(record);
        rayTargets.push(record.mesh);
        record.cells.forEach(cell => occupancy.set(cell.join(','), record));
        if (pop) popIn(record.mesh);
        return record;
    }

    // The piece lands with a small squash, like being pressed onto the studs.
    function popIn(mesh: Mesh) {
        const y = mesh.position.y;
        Tween.add({
            duration: 260, ease: Ease.linear,
            update: t => {
                const e = Ease.outBack(t);
                mesh.scale.set(1 + 0.16 * (1 - e), 1 - 0.2 * (1 - e), 1 + 0.16 * (1 - e));
                mesh.position.y = y + 5 * (1 - Ease.outCubic(t));
            }
        });
    }

    function removePiece(record: Placed, { animate = false } = {}) {
        const index = placed.indexOf(record);
        if (index === -1) return;
        placed.splice(index, 1);
        rayTargets.splice(rayTargets.indexOf(record.mesh), 1);
        record.cells.forEach(cell => occupancy.delete(cell.join(',')));
        const mesh = record.mesh;
        if (!animate) { scene.remove(mesh); return; }
        Tween.add({
            duration: 160, ease: Ease.inCubic,
            update: e => mesh.scale.setScalar(1 - e),
            done: () => scene.remove(mesh)
        });
    }

    function clear() {
        placed.forEach(record => scene.remove(record.mesh));
        placed.length = 0;
        occupancy.clear();
        rayTargets.length = 1;      // keep the ground plane
    }

    function isFree(cells: Cell[]) {
        return cells.every(cell => !occupancy.has(cell.join(',')));
    }

    // ---- Pointer -> world ----

    function setRay(clientX: number, clientY: number) {
        ndc.set((clientX / view.w) * 2 - 1, -(clientY / view.h) * 2 + 1);
        raycaster.setFromCamera(ndc, camera);
    }

    // What the pointer rests on: the first free cell in front of the surface under it.
    // Returns { point, cell, piece } or null when the pointer is off the plate.
    function hitCell(clientX: number, clientY: number) {
        setRay(clientX, clientY);
        const hits = raycaster.intersectObjects(rayTargets, false);
        if (!hits.length) return null;
        const hit = hits[0];
        const normal = hit.face
            ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
            : new THREE.Vector3(0, 1, 0);
        const point = hit.point.clone().add(normal);
        return {
            point,
            cell: { x: Math.floor(point.x / C), y: Math.max(0, Math.floor(point.y / C)), z: Math.floor(point.z / C) },
            piece: (hit.object.userData.piece as Placed | undefined) || null
        };
    }

    function pieceAt(clientX: number, clientY: number): Placed | null {
        setRay(clientX, clientY);
        const hits = raycaster.intersectObjects(rayTargets, false);
        return hits.length ? hits[0].object.userData.piece || null : null;
    }

    // Where a piece of this shape would sit if dropped at `hit`, centred under the pointer.
    // With raise = true it climbs until all its cells are free (like stacking on the highest stud).
    type Hit = NonNullable<ReturnType<typeof hitCell>>;
    function restPlacement(hit: Hit, shape: Shape, rot: number, raise: false): Placement;
    function restPlacement(hit: Hit, shape: Shape, rot: number, raise: true): Placement | null;
    function restPlacement(hit: Hit, shape: Shape, rot: number, raise: boolean) {
        const [sx, sy, sz] = Pieces.dims(shape, rot);
        const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
        const p: Placement = {
            shape, rot: (rot & 1) ? 1 : 0,
            x: clamp(Math.round(hit.point.x / C - sx / 2), -HALF, HALF - sx),
            y: hit.cell.y,
            z: clamp(Math.round(hit.point.z / C - sz / 2), -HALF, HALF - sz)
        };
        if (raise) {
            while (p.y + sy <= CFG.MAX_HEIGHT && !isFree(Pieces.cellsOf(p))) p.y++;
            if (p.y + sy > CFG.MAX_HEIGHT) return null;
        }
        return p;
    }

    // A point under the pointer on the plane that faces the camera and passes through the
    // orbit centre. Used to float a dragged piece when it is not over the plate.
    function viewPlanePoint(clientX: number, clientY: number) {
        setRay(clientX, clientY);
        const normal = camera.getWorldDirection(new THREE.Vector3());
        const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, controls.target);
        return raycaster.ray.intersectPlane(plane, new THREE.Vector3()) || controls.target.clone();
    }

    // On-screen size of one cell at a world point, in CSS pixels.
    function cellPxAt(point: Vector3) {
        const direction = camera.getWorldDirection(new THREE.Vector3());
        const depth = Math.max(1, point.clone().sub(camera.position).dot(direction));
        return C * view.h / (2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    }

    // ---- Camera ----

    function moveCamera(toPosition: Vector3, toTarget: Vector3, instant: boolean) {
        Tween.cancel(cameraTween);
        if (instant) {
            camera.position.copy(toPosition);
            controls.target.copy(toTarget);
            return;
        }
        const fromPosition = camera.position.clone();
        const fromTarget = controls.target.clone();
        cameraTween = Tween.add({
            duration: 600, ease: Ease.inOutCubic,
            update: e => {
                camera.position.lerpVectors(fromPosition, toPosition, e);
                controls.target.lerpVectors(fromTarget, toTarget, e);
            }
        });
    }

    // Points the camera at a sphere so that it fits the part of the window the panels leave free,
    // whichever of its two sides is tighter.
    function frame(center: Vector3, radius: number, instant = false) {
        const { w, h } = view;
        const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        const vertical = Math.atan(tanHalf * Math.max(80, h - insets.top - insets.bottom) / h);
        const horizontal = Math.atan(tanHalf * Math.max(80, w - insets.left - insets.right) / h);
        const distance = Math.max(110, radius / Math.sin(Math.min(vertical, horizontal)) * 1.3);
        moveCamera(center.clone().add(VIEW_DIRECTION.clone().multiplyScalar(distance)), center.clone(), instant);
    }

    function home(instant = false) {
        frame(HOME_TARGET, HOME_RADIUS, instant);
    }

    // Panels cover parts of the window, so the view centre is shifted into the area left free.
    function setInsets(next: Partial<typeof insets>) {
        Object.assign(insets, { left: 0, right: 0, top: 0, bottom: 0 }, next);
        resize();
    }

    function resize() {
        const w = view.w = Math.max(1, host.clientWidth), h = view.h = Math.max(1, host.clientHeight);
        camera.aspect = w / h;
        camera.setViewOffset(w, h, (insets.right - insets.left) / 2, (insets.bottom - insets.top) / 2, w, h);
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
    }

    function setTheme(dark: boolean) {
        theme = dark ? THEMES.dark : THEMES.light;
        plateMaterial.color.set(theme.plate);
        studMaterial.color.set(theme.plate);
    }

    function update() {
        controls.update();
    }

    function render(renderTray: (renderer: WebGLRenderer) => void) {
        const { w, h } = view;
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, w, h);
        renderer.setClearColor(theme.background, 1);
        renderer.clear();
        renderer.render(scene, camera);

        renderTray(renderer);

        if (dragGroup.children.length) {
            renderer.setViewport(0, 0, w, h);
            renderer.clearDepth();
            renderer.render(dragScene, camera);
        }
    }

    return {
        init, update, render, resize, setInsets, setTheme, frame, home,
        addPiece, removePiece, clear, isFree,
        hitCell, pieceAt, restPlacement, viewPlanePoint, cellPxAt,
        dragGroup, view,
        pieces: () => placed,
        ray: () => raycaster.ray,
        get scene() { return scene; },
        get camera() { return camera; },
        get controls() { return controls; },
        get canvas() { return renderer.domElement; }
    };
})();
