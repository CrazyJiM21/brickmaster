// @ts-check
// config.js and pieces.js are classic scripts shared with the authoring tools.
// Their lexical bindings are visible here but aren't properties of window.
const config = CFG;
const shapes = SHAPES;
const palette = PALETTE;
const { dims, cellsOf, studLinks, fromLayers, planSteps } = Pieces;

export { config as CFG, shapes as SHAPES, palette as PALETTE,
    dims, cellsOf, studLinks, fromLayers, planSteps };
