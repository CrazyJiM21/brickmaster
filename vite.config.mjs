import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const project = dirname(fileURLToPath(import.meta.url));
const three = join(project, 'node_modules/three');
const vendor = [
    ['https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', 'build/three.min.js'],
    ['https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js', 'examples/js/controls/OrbitControls.js']
];

// Keep classic scripts in HTML order. Only explicitly referenced game files enter staging.
function stage(root) {
    const files = new Map();
    function copy(source, destination) {
        const target = join(root, destination);
        mkdirSync(dirname(target), { recursive: true });
        copyFileSync(source, target);
        files.set(source, target);
    }

    rmSync(root, { recursive: true, force: true });
    let html = readFileSync(join(project, 'index.html'), 'utf8');
    for (const [url, path] of vendor) {
        if (!html.includes(url)) throw new Error('Review Three.js script in index.html: ' + url);
        const local = '/vendor/' + path.split('/').pop();
        copy(join(three, path), 'public' + local);
        html = html.replace(url, local);
    }
    copy(join(three, 'LICENSE'), 'public/vendor/three.LICENSE.txt');
    html = html.replace(/"(brickmaster2\/(?:js|lang|css)\/[\w-]+\.(js|css))\?v=[a-f0-9]{8}"/g,
        (tag, path, ext) => {
            copy(join(project, path), ext === 'js' ? 'public/' + path : path);
            return ext === 'js' ? tag.replace('brickmaster2/', '/brickmaster2/') : '"/' + path + '"';
        });
    writeFileSync(join(root, 'index.html'), html);
    return files;
}

export default defineConfig(({ command, isPreview }) => {
    const root = join(project, '.vite-game', command);
    const files = isPreview ? new Map() : stage(root);
    return {
        root,
        base: process.env.BASE_URL || '/',
        build: { outDir: join(project, 'dist'), emptyOutDir: true },
        plugins: [{
            name: 'brickmaster-classic',
            configureServer(server) {
                const page = join(project, 'index.html');
                server.watcher.add([page, ...files.keys()]);
                server.watcher.on('change', path => {
                    if (path === page) server.restart();
                    else if (files.has(path)) copyFileSync(path, files.get(path));
                });
            }
        }]
    };
});
