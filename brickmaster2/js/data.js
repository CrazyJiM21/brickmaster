// The model generator updates these classic scripts independently of disk.js.
const english = LANG_EN;
const russian = LANG_RU;
const schemes = SCHEMES;
export { english as LANG_EN, russian as LANG_RU, schemes as SCHEMES };
export { CFG, SHAPES, PALETTE, dims, cellsOf, studLinks, fromLayers, planSteps } from './model-core.mjs';

// Temporary until R05b. Main and i18n must share the classic Store instance.
const store = Store;
export { store as Store };
