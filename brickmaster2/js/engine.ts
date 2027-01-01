// Loaded synchronously before pieces.js in both HTML entries.
declare const THREE: typeof import('../../tools/three-entry.ts');
const engine = THREE;
const { OrbitControls } = engine;
const pieces = Pieces;

export { engine as THREE, OrbitControls, pieces as Pieces };
