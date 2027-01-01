import { CFG, SHAPES, SCHEMES } from './data.ts';
import { createStore } from './store-core.mjs';

// Access localStorage inside load/save so browsers that deny access can still start.
export const Store = createStore({ CFG, SHAPES, SCHEMES }, globalThis);
