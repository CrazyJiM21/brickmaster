import { test, expect } from '@playwright/test';
import { appendFileSync, readFileSync, readdirSync } from 'node:fs';

test('distribution contains only web assets', () => {
    const paths = readdirSync('dist', { recursive: true, withFileTypes: true });
    const files = [];
    for (const entry of paths) {
        const path = entry.parentPath + '/' + entry.name;
        if (entry.isDirectory()) {
            expect(path).toMatch(/^dist\/(assets|js|lang|vendor)$/);
        } else {
            expect(entry.isFile()).toBe(true);
            expect(path).toMatch(/^dist\/(index\.html|(assets|js|lang|vendor)\/[\w-][\w.-]*\.(js|css|woff2|LICENSE\.txt))$/);
            files.push(path);
        }
    }
    expect(files).toContain('dist/index.html');
});

test.beforeEach(async ({ page }, info) => {
    const log = line => appendFileSync(info.outputPath('console.log'), line + '\n');
    page.on('console', msg => log(msg.type() + ' ' + msg.text()));
    const fail = message => {
        log(message);
        expect.soft(message).toBe('');
    };
    page.on('pageerror', error => fail(error.stack || error.message));
    page.on('requestfailed', req => fail(req.url() + ' ' + req.failure().errorText));
    page.on('request', req => {
        if (new URL(req.url()).pathname.startsWith('/assets/')) fail(req.url());
    });
    page.on('response', res => {
        if (res.status() >= 400) fail(res.status() + ' ' + res.url());
    });
});

async function drop(page, x, y, targetX, targetY) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(targetX, targetY, { steps: 4 });
    await page.mouse.up();
}

async function seedTray(page) {
    // Reproduce the shuffled tray with the default camera at 1280 × 800.
    await page.addInitScript(() => {
        let seed = 42;
        Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    });
}

test('Pages serves the game and accepts the first Duck piece', async ({ page, baseURL }) => {
    await seedTray(page);
    await page.goto('./');
    await expect(page).toHaveURL(baseURL);
    const urls = await page.locator('script[src], link[rel=stylesheet]').evaluateAll(
        nodes => nodes.map(node => node.src || node.href));
    for (const ext of ['js', 'css']) expect(urls.some(url => url.endsWith('.' + ext))).toBe(true);
    for (const url of urls) {
        expect(url.startsWith(baseURL)).toBe(true);
        const response = await page.request.get(url);
        expect(response.status()).toBe(200);
        expect(response.headers()['content-type']).toMatch(url.endsWith('.css')
            ? /^text\/css\b/ : /^(text|application)\/javascript\b/);
        const body = await response.body();
        expect(body.length).toBeGreaterThan(0);
        expect(body.equals(readFileSync('dist/' + url.slice(baseURL.length)))).toBe(true);
    }
    const canvas = page.locator('#canvas-container canvas');
    await expect(canvas).toBeVisible();
    expect(await canvas.evaluate(c => {
        const gl = c.getContext('webgl2') || c.getContext('webgl');
        return !!gl && !gl.isContextLost();
    })).toBe(true);
    await page.locator('#library-btn').click();
    await page.locator('.bp-card').filter({ hasText: 'Duck' }).click();
    // Let the cover close automatically, even on slow software renderers.
    await expect(page.locator('#bk-count')).toHaveText('0 / 6 pieces');
    // The counter appears on the cover. The clock starts only once the tray accepts input.
    await expect(page.locator('#bk-time')).toHaveText(/^(?!0:00$)\d+:\d\d$/, { timeout: 30000 });
    await drop(page, 1056, 348, 616, 508);
    await expect(page.locator('#bk-count')).toHaveText('1 / 6 pieces');
});

test('free build restores the placed brick after reload', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('#tool-build')).toBeEnabled();
    await drop(page, 1032, 130, 480, 400);
    for (let i = 0; i < 2; i++) {
        if (i) await page.reload();
        await page.locator('#builds-btn').click();
        await expect(page.locator('.build-row small')).toHaveText('Pieces: 1');
    }
});

const readSave = page => page.evaluate(() => JSON.parse(localStorage.getItem('brickmaster.save.v1')));

// Observe the rendered scene to locate draggable pieces even after the tray
// compacts. All gameplay actions still go through browser input.
async function observeScene(page) {
    await page.evaluate(() => {
        const original = THREE.Scene.prototype.onBeforeRender;
        const view = window.testView = {};
        THREE.Scene.prototype.onBeforeRender = function (renderer, scene, camera, ...args) {
            if (camera.isPerspectiveCamera) {
                view.camera = camera;
                view.renderer = renderer;
                view.world = this;
            } else if (camera.isOrthographicCamera && renderer.getScissorTest()) {
                view.trayCamera = camera;
                view.tray = this;
            }
            return original.call(this, renderer, scene, camera, ...args);
        };
    });
    await page.waitForFunction(() => window.testView.tray && window.testView.world);
}

async function startSet(page, name, tier = 'easy') {
    await page.locator('#library-btn').click();
    await page.locator('#tab-' + tier).click();
    await page.locator('.bp-card').filter({ hasText: name }).click();
    await expect(page.locator('#cover')).toBeHidden({ timeout: 15000 });
    await expect(page.locator('#bk-time')).toHaveText(/^(?!0:00$)\d+:\d\d$/, { timeout: 30000 });
}

async function duckMove(page, index) {
    const handle = await page.waitForFunction(i => {
        const { tray, trayCamera, camera } = window.testView;
        const items = [];
        tray.traverse(mesh => {
            if (mesh.visible && mesh.userData.item) items.push(mesh.userData.item);
        });
        if (items.length !== 6 - i || items.some(it => it.mesh.position.distanceToSquared(it.home) > 1e-8)) return false;
        const scheme = SCHEMES.easy.find(s => s.id === 'e2-duck');
        const target = Pieces.planSteps(Pieces.forScheme(scheme), CFG.STEP_SIZE.easy).flat()[i];
        const item = items.find(it => it.shape === target.shape && it.color === target.c);
        if (!item) return false;
        const el = document.querySelector('#tray');
        const box = el.getBoundingClientRect();
        const from = item.home.clone().project(trayCamera);
        const to = target.center.clone().project(camera);
        return [
            box.left + el.clientLeft + (1 + from.x) * el.clientWidth / 2,
            box.top + el.clientTop + (1 - from.y) * el.clientHeight / 2,
            (1 + to.x) * innerWidth / 2, (1 - to.y) * innerHeight / 2
        ];
    }, index, { timeout: 10000 });
    await drop(page, ...await handle.jsonValue());
    await handle.dispose();
}

test('complete Duck, edit a copy and reopen the unchanged original', async ({ page }) => {
    test.slow(); // Two puzzles and seven 3D drags on software WebGL.
    await seedTray(page);
    await page.goto('./');
    await observeScene(page);
    await startSet(page, 'Duck');
    for (let i = 0; i < 6; i++) {
        await duckMove(page, i);
        if (i < 5) await expect(page.locator('#bk-count')).toHaveText((i + 1) + ' / 6 pieces');
    }
    await page.locator('#res-copy').click();
    const won = await readSave(page);
    const copy = won.builds.find(b => b.id === won.activeBuildId);
    expect(copy.sourceId).toBe('e2-duck');
    expect(copy.pieces).toHaveLength(6);
    expect(won.best['e2-duck'].misses).toBe(0);
    await page.waitForFunction(() => {
        let ready = false;
        window.testView.tray.traverse(m => {
            if (m.userData.item?.shape === '1x1' && m.scale.x === 1) ready = true;
        });
        return ready;
    });
    await drop(page, 1032, 130, 740, 410);
    const edited = await readSave(page);
    expect(edited.builds.find(b => b.id === copy.id).pieces).toHaveLength(7);
    await startSet(page, 'Duck');
    await expect(page.locator('#bk-count')).toHaveText('0 / 6 pieces');
    await page.locator('#bk-exit').click();
    await expect(page.locator('#booklet')).toBeHidden();
    await page.reload();
    await page.locator('#builds-btn').click();
    await expect(page.locator('.build-row.current small')).toHaveText('Pieces: 7');
    expect(await readSave(page)).toEqual(edited);
    expect(edited.best).toEqual(won.best);
});

test('both languages and a temporary hint in the unlocked catalog', async ({ page }) => {
    await page.goto('./');
    await page.evaluate(() => {
        const save = JSON.parse(localStorage.getItem('brickmaster.save.v1'));
        save.stars = Object.fromEntries(SCHEMES.easy.slice(0, 4).map(s => [s.id, 3]));
        localStorage.setItem('brickmaster.save.v1', JSON.stringify(save));
    });
    await page.reload();
    await observeScene(page);
    for (const [lang, name] of [['ru', 'Утка'], ['en', 'Duck']]) {
        await page.locator('#language-btn').click();
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await page.locator('#library-btn').click();
        await expect(page.locator('.bp-name').first()).toHaveText(name);
        await page.locator('#library-close').click();
    }
    await startSet(page, 'Polar Penguin', 'medium');
    const outlines = () => page.evaluate(() => window.testView.world.children
        .some(group => group.children.some(child => child.material?.opacity === 0.25)));
    expect(await outlines()).toBe(false);
    await page.locator('#bk-hint').click();
    await expect.poll(outlines).toBe(true);
    await expect.poll(outlines).toBe(false);
    await page.locator('#bk-exit').click();
    await expect(page.locator('#booklet')).toBeHidden();
});

test('unreadable localStorage survives startup until the first change', async ({ page }) => {
    await page.goto('./');
    await page.evaluate(() => localStorage.setItem('brickmaster.save.v1', '{bad'));
    await page.reload();
    await expect(page.locator('#tool-build')).toBeEnabled();
    expect(await page.evaluate(() => localStorage.getItem('brickmaster.save.v1'))).toBe('{bad');
    await page.locator('#language-btn').click();
    expect((await readSave(page)).settings.language).toBe('ru');
});

test('reopening a puzzle releases its zone geometry after every exit', async ({ page }) => {
    // Two warm-ups and ten full UI cycles can exceed a minute on CI software WebGL.
    test.setTimeout(180_000);
    await page.goto('./');
    await observeScene(page);
    const cycle = async () => {
        await page.locator('#library-btn').click();
        await page.locator('.bp-card').filter({ hasText: 'Duck' }).click();
        // The cover auto-closes after 2.4 s. The booklet stays open and calls
        // the same Puzzle.exit even when software rendering delays the click.
        await page.locator('#bk-exit').click();
        await expect(page.locator('#library-btn')).toBeVisible();
        return page.evaluate(() => new Promise(resolve => {
            requestAnimationFrame(() => requestAnimationFrame(() => {
                const { memory, programs } = window.testView.renderer.info;
                resolve({ ...memory, programs: programs.length });
            }));
        }));
    };
    await cycle();
    const warmed = await cycle();
    for (let i = 0; i < 10; i++) expect(await cycle()).toEqual(warmed);
});
