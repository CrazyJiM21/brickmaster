import { LinearSRGBColorSpace, ColorManagement, WebGLRenderer as Renderer, type WebGLRendererParameters } from 'three';

// r128 authored palette values and framebuffer output are both linear.
ColorManagement.enabled = false;
export class WebGLRenderer extends Renderer {
    constructor(options?: WebGLRendererParameters) {
        super(options);
        this.outputColorSpace = LinearSRGBColorSpace;
    }
}

// One classic bundle for the game, offline entry and model previews.
export {
    REVISION, AmbientLight, Box3, BoxGeometry, BufferAttribute, BufferGeometry, Color,
    CylinderGeometry, DirectionalLight, EdgesGeometry, Group, HemisphereLight,
    InstancedMesh, Line, LineBasicMaterial, LineLoop, LineSegments, MathUtils,
    Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial,
    OrthographicCamera, PCFSoftShadowMap, PerspectiveCamera, Plane, PlaneGeometry,
    Quaternion, Raycaster, Scene, ShadowMaterial, Vector2, Vector3
} from 'three';
export { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
