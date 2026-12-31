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

test('Pages serves the game and accepts the first Duck piece', async ({ page, baseURL }) => {
    // Reproduce the shuffled tray with the default camera at 1280 × 800.
    await page.addInitScript(() => {
        let seed = 42;
        Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    });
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
