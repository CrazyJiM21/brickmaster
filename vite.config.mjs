import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const project = dirname(fileURLToPath(import.meta.url));
// Keep classic scripts in HTML order. Only explicitly referenced game files enter staging.
function stage(root, production) {
    const files = new Map();
    function copy(source, destination) {
        const target = join(root, destination);
        mkdirSync(dirname(target), { recursive: true });
        copyFileSync(source, target);
        files.set(source, target);
    }

    rmSync(root, { recursive: true, force: true });
    let html = readFileSync(join(project, 'index.html'), 'utf8');
    const disk = /<script src="brickmaster2\/disk\.js(?:\?v=[a-f0-9]+)?"><\/script>/g;
    if (html.match(disk)?.length !== 1) throw new Error('Expected exactly one disk entry in index.html');
    html = html.replace(disk, '<script type="module" src="/brickmaster2/js/main.js"></script>');

    // Vite processes the module entry, stylesheet and font URLs. Classic scripts
    // must keep their lexical globals and execute synchronously before main.
    const modules = [
        'main.js', 'data.js', 'store.js', 'store-core.mjs', 'model-core.mjs',
        'i18n.js', 'tween.js', 'sfx.js', 'engine.js', 'stage.js', 'fx.js',
        'tray.js', 'booklet.js', 'drag.js', 'freebuild.js', 'puzzle.js', 'ui.js'
    ];
    for (const file of [...modules.map(name => 'js/' + name), 'css/style.css', 'vendor/latin.woff2', 'vendor/cyrillic.woff2']) {
        copy(join(project, 'brickmaster2', file), 'brickmaster2/' + file);
    }
    for (const name of ['three', 'inter']) {
        const license = name + '.LICENSE.txt';
        copy(join(project, 'brickmaster2/vendor', license), 'public/vendor/' + license);
    }
    html = html.replace(/"brickmaster2\/css\/style\.css(?:\?v=[a-f0-9]+)?"/, '"/brickmaster2/css/style.css"');
    html = html.replace(/src="brickmaster2\/((?:js|lang|vendor)\/[\w.-]+)\.js(?:\?v=[a-f0-9]+)?"/g,
        (_, name) => {
            const source = join(project, 'brickmaster2', name + '.js');
            const hash = production ? '-' + createHash('sha256').update(readFileSync(source)).digest('hex').slice(0, 12) : '';
            const url = '/' + name + hash + '.js';
            copy(source, 'public' + url);
            return 'src="' + url + '"';
        });
    writeFileSync(join(root, 'index.html'), html);
    return files;
}

export default defineConfig(({ command, isPreview }) => {
    const root = join(project, '.vite-game', command);
    const files = isPreview ? new Map() : stage(root, command === 'build');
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
