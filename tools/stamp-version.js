#!/usr/bin/env node
/*
 * Stamps every local stylesheet and script in index.html with ?v=<hash of the file's content>.
 *
 * A changed file gets a new address, so after a deploy a plain page reload fetches it instead
 * of taking the old copy from the browser cache. Unchanged files keep their address and stay
 * cached.
 *
 * Runs by itself before every commit (.githooks/pre-commit). After a fresh clone, turn the
 * hook on once:
 *     git config core.hooksPath .githooks
 *
 * By hand:
 *     node tools/stamp-version.js            hashes the files as they are on disk
 *     node tools/stamp-version.js --staged   hashes what is staged for the commit (the hook)
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PAGE = path.join(ROOT, 'index.html');
const STAGED = process.argv.includes('--staged');
// href="..." / src="..." pointing at a .css or .js file of this project, with or without ?v=
const LOCAL_ASSET = /\b(href|src)="(?!https?:|\/\/|data:)([^"?#]+\.(?:css|js))(?:\?[^"]*)?"/g;

// What will be deployed: the staged copy when committing, else the file on disk.
function contentOf(file) {
    if (STAGED) {
        try {
            return execFileSync('git', ['show', ':' + file], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] });
        } catch (e) { /* not in git yet: fall back to the disk */ }
    }
    return fs.readFileSync(path.join(ROOT, file));
}

const html = fs.readFileSync(PAGE, 'utf8');
const stamped = html.replace(LOCAL_ASSET, (whole, attribute, file) => {
    const hash = crypto.createHash('sha1').update(contentOf(file)).digest('hex').slice(0, 8);
    return `${attribute}="${file}?v=${hash}"`;
});

if (stamped !== html && process.argv.includes('--check')) {
    console.error('Stale asset versions in index.html. Run node tools/stamp-version.js');
    process.exitCode = 1;
} else if (stamped !== html) {
    fs.writeFileSync(PAGE, stamped);
    console.log('index.html: asset versions updated');
}
