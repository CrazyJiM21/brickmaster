import type { OrbitControls as Controls } from 'three/examples/jsm/controls/OrbitControls';
// The classic r128 controls extend the same Three instance used by pieces.js.
// Keep the mesh API out of the DOM-free model adapter.
const engine = globalThis.THREE as typeof import('three') & { OrbitControls: typeof Controls };
const { OrbitControls } = engine;
const pieces = Pieces;

export { engine as THREE, OrbitControls, pieces as Pieces };
