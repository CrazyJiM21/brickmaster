// Render an unpublished model with the game's mesh builder in a disposable browser profile.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawnSync } = require('node:child_process');
const { coreSource, root } = require('./model-runtime');
const { analyze, read } = require('./model');

function render(pieces) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe9eff5);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xaaaacc, 0.8 * Math.PI));
    const sun = new THREE.DirectionalLight(0xffffff, 0.68 * Math.PI);
    sun.position.set(4, 9, 6);
    scene.add(sun);
    const group = new THREE.Group();
    scene.add(group);
    for (const p of pieces) {
        const mesh = Pieces.makeMesh(p.shape, p.c);
        Pieces.applyPose(mesh, p);
        group.add(mesh);
    }
    const bounds = new THREE.Box3().setFromObject(group);
    group.position.copy(bounds.getCenter(new THREE.Vector3())).negate();
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    const radius = bounds.getSize(new THREE.Vector3()).length();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, radius * 6);
    const views = {
        front: [0, 0, 1], back: [0, 0, -1], left: [-1, 0, 0], right: [1, 0, 0],
        top: [0, 1, 0], isometric: [1, 0.85, 1], 'isometric-reverse': [-1, 0.85, -1]
    };
    function draw(view, size) {
        renderer.setSize(size, size);
        camera.position.set(...view).normalize().multiplyScalar(radius * 2);
        camera.up.set(0, view === views.top ? 0 : 1, view === views.top ? -1 : 0);
        camera.lookAt(0, 0, 0);
        camera.updateMatrixWorld();
        const projected = bounds.clone().translate(group.position).applyMatrix4(camera.matrixWorldInverse);
        const extent = Math.max(projected.max.x, projected.max.y) * 1.12;
        camera.left = camera.bottom = -extent;
        camera.right = camera.top = extent;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        return renderer.domElement;
    }
    const images = {};
    for (const [key, view] of Object.entries(views)) images[key] = draw(view, 720).toDataURL();
    const total = Math.max(...pieces.map(p => p.step));
    const cols = Math.ceil(Math.sqrt(total));
    const size = Math.min(300, Math.floor(4000 / cols));
    const sheet = document.createElement('canvas');
    sheet.width = cols * size;
    sheet.height = Math.ceil(total / cols) * size;
    const ctx = sheet.getContext('2d');
    ctx.fillStyle = '#e9eff5';
    ctx.fillRect(0, 0, sheet.width, sheet.height);
    ctx.font = 'bold 18px sans-serif';
    ctx.fillStyle = '#1e293b';
    const faded = new THREE.MeshStandardMaterial({ color: 0xb9c6d3 });
    for (let i = 0; i < total; i++) {
        group.children.forEach((mesh, n) => {
            mesh.visible = pieces[n].step <= i + 1;
            if (pieces[n].step <= i) mesh.material = faded;
        });
        const x = i % cols * size, y = Math.floor(i / cols) * size;
        ctx.drawImage(draw(views.isometric, size), x, y);
        ctx.fillText(i + 1, x + 10, y + 23);
    }
    images.steps = sheet.toDataURL();
    document.body.textContent = JSON.stringify(images);
}

function preview(file, out) {
    if (!file) throw new Error('Usage: node tools/preview-model.js FILE.json [OUTPUT_DIR]');
    const model = read(file);
    const { pieces, report } = analyze(model);
    if (report.steps > 200) throw new Error('Preview sheet supports up to 200 steps');
    const dest = out || path.join(root, 'preview', model.id);
    const engine = pathToFileURL(path.join(root, 'brickmaster2/vendor/three.min.js'));
    const three = '<script src="' + engine.href + '"></script>';
    const page = '<!doctype html><meta charset="utf-8"><body>' + three + '<script>\n' +
        coreSource + '\n(' + render.toString() + ')(' +
        JSON.stringify(pieces) + ');</script>';
    const chrome = process.env.CHROME_BIN || ({
        darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe'
    })[process.platform] || 'chromium';
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'brick-preview-'));
    try {
        const pageFile = path.join(tmp, 'preview.html');
        fs.writeFileSync(pageFile, page);
        const run = spawnSync(chrome, ['--headless=new', '--enable-unsafe-swiftshader',
            '--no-first-run', '--no-default-browser-check', '--user-data-dir=' + path.join(tmp, 'profile'),
            '--dump-dom', pathToFileURL(pageFile).href], { encoding: 'utf8', timeout: 60000, maxBuffer: 32000000 });
        if (run.error) throw run.error;
        const match = run.stdout.match(/<body>(\{.*?\})<\/body>/);
        if (!match) throw new Error('Preview failed. Check Chrome, WebGL and local Three.js files. ' + run.stderr.slice(-400));
        const images = JSON.parse(match[1]);
        fs.mkdirSync(dest, { recursive: true });
        for (const [name, data] of Object.entries(images)) {
            fs.writeFileSync(path.join(dest, name + '.png'), Buffer.from(data.split(',')[1], 'base64'));
        }
        console.log('Saved', Object.keys(images).length, 'images to', dest);
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
}
try {
    preview(...process.argv.slice(2));
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
