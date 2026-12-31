// Keep the generator independent of generated schemes, translations and bundles.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = file => fs.readFileSync(path.join(root, 'brickmaster2', file + '.js'), 'utf8');
const coreSource = source('js/config') + '\n' + source('js/pieces');
const { CFG, SHAPES, PALETTE, Pieces: gamePieces } = vm.runInNewContext(coreSource +
    '\n;({ CFG, SHAPES, PALETTE, Pieces })');

const { dims, cellsOf, studLinks, fromLayers, planSteps } = gamePieces;
const Pieces = { dims, cellsOf, studLinks, fromLayers, planSteps };

function generatedData() {
    return vm.runInNewContext(['js/schemes', 'lang/en', 'lang/ru'].map(source).join('\n') +
        '\n;({ SCHEMES, LANG_EN, LANG_RU })');
}

module.exports = { root, source, coreSource, CFG, SHAPES, PALETTE, Pieces, generatedData };
