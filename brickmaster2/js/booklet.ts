import type { Scene, Group, WebGLRenderer, PerspectiveCamera, OrthographicCamera, LineBasicMaterial, MeshLambertMaterial, MeshStandardMaterial } from 'three';
import type { Session, Puzzle } from './puzzle';
import type { Shape } from './types';
import { byId } from './dom.ts';
import { THREE, Pieces } from './engine.ts';
import { Stage } from './stage.ts';
import { CFG, SHAPES } from './data.ts';
import { I18n } from './i18n.ts';

/*
 * Booklet: the instruction panel, modelled on a paper Lego booklet.
 *   - "Step N / M" with arrows to look back at finished steps
 *   - the step picture: the model as it looks after the step, new pieces in full colour with an
 *     outline, earlier ones dimmed. It turns together with the main camera and enlarges on click
 *   - the parts box: which pieces this step needs, with thumbnails and counts
 *
 * It has its own small WebGL renderer and only reads the Puzzle session.
 */
export const Booklet = (() => {
    const C = CFG.CELL;
    const THUMB_PX_PER_UNIT = 1.5;
    const NARROW_SCREEN = 760;      // px; same breakpoint as the stylesheet
    const SMALL_PICTURE = 110;      // px; below this the step picture is only a thumbnail
    const THEMES = {
        dark: { line: 0xffffff, dim: 0x52525b, plate: 0x2c2c33 },
        light: { line: 0x18181b, dim: 0xc4c4cc, plate: 0xd4d4d8 }
    };

    let el: HTMLElement;
    const dom: Record<string, HTMLElement> = {};
    let renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera;
    let modelGroup: Group, thumbScene: Scene, thumbCamera: OrthographicCamera;
    let lineMaterial: LineBasicMaterial, plateMaterial: MeshLambertMaterial, studMaterial: MeshLambertMaterial;   // plate and studs need separate materials: one is instanced
    const studGeometry = new THREE.CylinderGeometry(CFG.STUD_RADIUS, CFG.STUD_RADIUS, CFG.STUD_HEIGHT, 8);
    const dimMaterials = new Map<string, MeshStandardMaterial>();
    const thumbs = new Map<string, { url: string; size: number }>();
    let theme = THEMES.dark;
    let s: Session | null = null;               // the Puzzle session, or null when closed
    let viewIdx = 0;            // the step on display; can be behind the current one
    let distance = 100;
    let pictureSize = { w: 0, h: 0 };
    let messageTimer: number | undefined;

    let elapsed: () => number;
    function init(puzzle: typeof Puzzle) {
        elapsed = puzzle.elapsed;
        el = byId('booklet');
        ['name', 'time', 'prev', 'next', 'step', 'progress', 'count', 'picture', 'parts', 'msg', 'hint', 'exit', 'misses']
            .forEach(k => { dom[k] = byId('bk-' + k); });

        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setClearColor(0x000000, 0);
        dom.picture.appendChild(renderer.domElement);

        scene = new THREE.Scene();
        modelGroup = new THREE.Group();
        scene.add(modelGroup);
        addLights(scene);
        camera = new THREE.PerspectiveCamera(35, 1, 1, 5000);

        thumbScene = new THREE.Scene();
        addLights(thumbScene);
        thumbCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1000);
        thumbCamera.position.set(120, 150, 200);
        thumbCamera.lookAt(0, 0, 0);

        lineMaterial = new THREE.LineBasicMaterial({ color: theme.line });
        plateMaterial = new THREE.MeshLambertMaterial({ color: theme.plate });
        studMaterial = new THREE.MeshLambertMaterial({ color: theme.plate });

        dom.prev.addEventListener('click', () => showStep(viewIdx - 1));
        dom.next.addEventListener('click', () => showStep(viewIdx + 1));
        dom.picture.addEventListener('click', () => {
            el.classList.toggle('big');
            resize();
        });
        dom.hint.addEventListener('click', puzzle.hint);
        dom.exit.addEventListener('click', puzzle.exit);
    }

    function addLights(target: Scene) {
        target.add(new THREE.AmbientLight(0xaaaaaa, Math.PI));
        const sun = new THREE.DirectionalLight(0xffffff, 0.8 * Math.PI);
        sun.position.set(120, 320, 200);
        target.add(sun);
    }

    // ---- Open / close ----

    function open(session: Session) {
        s = session;
        el.hidden = false;
        el.classList.remove('big');
        dom.hint.hidden = CFG.SCENE_OUTLINES[s.tier];
        dom.msg.textContent = '';
        fitDistance(s);
        showStep(0);
    }

    function close() {
        s = null;
        el.hidden = true;
        clearTimeout(messageTimer);
        clearModel();
    }

    // Matches the drawing size to the picture box. The box changes with the window, with the
    // "big" toggle and, on narrow screens, with the height of the parts list next to it.
    function resize() {
        if (!s) return;
        const w = dom.picture.clientWidth, h = dom.picture.clientHeight;
        if (!w || !h || (w === pictureSize.w && h === pictureSize.h)) return;
        pictureSize = { w, h };
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        fitDistance(s);
    }

    // How far the picture camera must stand for the whole model to fit, in a wide or a tall box.
    function fitDistance(s: Session) {
        const vertical = THREE.MathUtils.degToRad(camera.fov / 2);
        const horizontal = Math.atan(Math.tan(vertical) * camera.aspect);
        // A thumbnail-sized picture is framed tighter: there the model matters more than the margin.
        const small = pictureSize.w && Math.min(pictureSize.w, pictureSize.h) < SMALL_PICTURE;
        distance = s.radius / Math.sin(Math.min(vertical, horizontal)) * (small ? 0.8 : 1.08);
    }

    // ---- Step display ----

    function showStep(index: number) {
        if (!s) return;
        viewIdx = Math.min(Math.max(index, 0), s.stepIdx);
        buildPicture(s);
        refresh();
    }

    // Called after every placed piece or miss.
    function refresh() {
        if (!s) return;
        dom.name.textContent = s.scheme.icon + ' ' + I18n.t(s.scheme.id);
        if (dom.msg.textContent) dom.msg.textContent = I18n.t(dom.msg.dataset.key!);
        const past = viewIdx < s.stepIdx;
        dom.step.textContent = I18n.t('step', { n: viewIdx + 1, total: s.steps.length }) + (past ? ' ✓' : '');
        dom.prev.toggleAttribute('disabled', viewIdx === 0);
        dom.next.toggleAttribute('disabled', !past);
        dom.progress.style.width = (s.placedCount / s.pieces.length * 100) + '%';
        dom.count.textContent = I18n.t('progress', { n: s.placedCount, total: s.pieces.length });
        dom.misses.textContent = I18n.t('misses', { n: s.misses });
        renderParts(s);
        resize();
    }

    function clearModel() {
        modelGroup.children.slice().forEach(child => modelGroup.remove(child));
    }

    function buildPicture(s: Session) {
        clearModel();
        // The build zone as a small studded plate, so positions can be counted in studs.
        const { x0, x1, z0, z1 } = s.zone;
        const plate = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 2, z1 - z0), plateMaterial);
        plate.position.set(0, -1 - s.center.y, 0);
        modelGroup.add(plate);
        const cols = Math.round((x1 - x0) / C), rows = Math.round((z1 - z0) / C);
        const studs = new THREE.InstancedMesh(studGeometry, studMaterial, cols * rows);
        const matrix = new THREE.Matrix4();
        let n = 0;
        for (let i = 0; i < cols; i++)
            for (let j = 0; j < rows; j++) {
                matrix.makeTranslation(
                    x0 + (i + 0.5) * C - s.center.x, CFG.STUD_HEIGHT / 2 - s.center.y, z0 + (j + 0.5) * C - s.center.z
                );
                studs.setMatrixAt(n++, matrix);
            }
        studs.frustumCulled = false;
        modelGroup.add(studs);

        s.pieces.forEach(p => {
            if (p.step > viewIdx + 1) return;
            const isNew = p.step === viewIdx + 1;
            const mesh = new THREE.Mesh(
                Pieces.geometry(p.shape),
                isNew ? Pieces.material(p.c, 'book') : dimMaterial(p.c)
            );
            Pieces.applyPose(mesh, p);
            mesh.position.sub(s.center);
            if (isNew) mesh.add(new THREE.LineSegments(Pieces.edges(p.shape), lineMaterial));
            modelGroup.add(mesh);
        });
    }

    // Earlier pieces keep a hint of their colour but fade towards grey.
    function dimMaterial(color: string) {
        if (!dimMaterials.has(color)) {
            const faded = new THREE.Color(color).lerp(new THREE.Color(theme.dim), 0.6);
            dimMaterials.set(color, new THREE.MeshStandardMaterial({ color: faded, roughness: 0.6 }));
        }
        return dimMaterials.get(color)!;
    }

    // The parts box: one entry per shape and colour, like "2x" in a paper booklet.
    function renderParts(s: Session) {
        const groups = new Map<string, { shape: Shape; color: string; total: number; done: number }>();
        s.steps[viewIdx].forEach(p => {
            const k = p.shape + '|' + p.c;
            if (!groups.has(k)) groups.set(k, { shape: p.shape, color: p.c, total: 0, done: 0 });
            const g = groups.get(k)!;
            g.total++;
            if (p.filled) g.done++;
        });
        dom.parts.innerHTML = '';
        const scale = window.innerWidth <= NARROW_SCREEN ? 0.6 : 1;     // smaller thumbnails on phones
        groups.forEach(g => {
            const image = thumb(g.shape, g.color);
            const size = Math.round(image.size * scale);
            const part = document.createElement('div');
            const complete = g.done === g.total;
            part.className = 'part' + (complete ? ' done' : '');
            const status = complete ? '<span class="part-check">✓</span>'
                : g.done ? `<span class="part-left">${I18n.t('left', { n: g.total - g.done })}</span>` : '';
            part.innerHTML =
                `<img src="${image.url}" width="${size}" height="${size}" alt="${g.shape}">` +
                `<span class="part-count">${g.total}×</span>${status}`;
            dom.parts.appendChild(part);
        });
    }

    // A small image of a piece. All thumbnails share one scale, so sizes compare correctly.
    function thumb(shape: Shape, color: string) {
        const k = shape + color;
        if (!thumbs.has(k)) {
            const [w, h, d] = SHAPES[shape];
            const radius = Math.hypot(w, h + 0.3, d) * C / 2 + 1;
            const size = Math.ceil(radius * 2 * THUMB_PX_PER_UNIT);
            const mesh = new THREE.Mesh(Pieces.geometry(shape), Pieces.material(color, 'book'));
            thumbScene.add(mesh);
            thumbCamera.left = -radius; thumbCamera.right = radius;
            thumbCamera.top = radius; thumbCamera.bottom = -radius;
            thumbCamera.updateProjectionMatrix();
            const before = renderer.getSize(new THREE.Vector2());
            renderer.setSize(size, size, false);
            renderer.render(thumbScene, thumbCamera);
            const url = renderer.domElement.toDataURL();
            renderer.setSize(before.x, before.y, false);
            thumbScene.remove(mesh);
            thumbs.set(k, { url, size });
        }
        return thumbs.get(k)!;
    }

    // A short note under the parts box, e.g. after a miss.
    function say(key: string) {
        dom.msg.dataset.key = key;
        dom.msg.textContent = I18n.t(key);
        clearTimeout(messageTimer);
        messageTimer = setTimeout(() => { dom.msg.textContent = ''; }, 2400);
    }

    function setTheme(dark: boolean) {
        theme = dark ? THEMES.dark : THEMES.light;
        lineMaterial.color.set(theme.line);
        plateMaterial.color.set(theme.plate);
        studMaterial.color.set(theme.plate);
        dimMaterials.clear();
        if (s) buildPicture(s);
    }

    function formatTime(seconds: number) {
        const t = Math.floor(seconds);
        return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
    }

    // Every frame: the clock, and the picture seen from the same side as the main view.
    function tick() {
        if (!s) return;
        dom.time.textContent = formatTime(elapsed());
        const direction = Stage.camera.position.clone().sub(Stage.controls.target).normalize();
        camera.position.copy(direction.multiplyScalar(distance));
        camera.lookAt(0, 0, 0);
        renderer.render(scene, camera);
    }

    return { init, open, close, resize, showStep, refresh, say, setTheme, tick, formatTime };
})();
