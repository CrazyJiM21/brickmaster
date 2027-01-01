// Classic scripts run before the entry point, including in the offline build.
import type { Tier, Scheme, Shape, Cell, SavedPiece, Placement, Target } from './types';
import type * as Three from 'three';
declare global {
    const LANG_EN: Record<string, string>;
    const LANG_RU: Record<string, string>;
    const SCHEMES: Record<Tier, Scheme[]>;
    const PALETTE: string[];
    const SHAPES: Record<Shape, Cell>;
    const FREE_TRAY_ORDER: Shape[];
    const CFG: {
        CELL: number;
        GRID_CELLS: number;
        MAX_HEIGHT: number;
        GAP: number;
        STUD_RADIUS: number;
        STUD_HEIGHT: number;
        SOFT_WHITE: number;
        STEP_SIZE: Record<Tier, number>;
        SCENE_OUTLINES: Record<Tier, boolean>;
        UNLOCK_STARS: Record<Tier, number>;
        PAR_SECONDS_PER_PIECE: number;
        MAX_MISSES_FOR_STAR: number;
        HINT_MS: number;
        COVER_MS: number;
        ZONE_MARGIN: number;
        TRAY_CELL_PX: number;
        TRAY_STRIP_CELL_PX: number;
        TRAY_TILT: number;
        TRAY_GAP: number;
        SAVE_KEY: string;
    };
    const Pieces: {
        dims(shape: Shape, rot: number): Cell;
        cellsOf(p: Placement): Cell[];
        centerOf(p: Placement): Three.Vector3;
        studLinks<T extends Placement>(pieces: T[]): Map<T, Set<T>>;
        fromLayers(scheme: Scheme): SavedPiece[];
        planSteps(pieces: Target[], size: number): Target[][];
        forScheme(scheme: Scheme): Target[];
        countFor(scheme: Scheme): number;
        makeMesh(
            shape: Shape,
            color: string,
            pool?: string,
        ): Three.Mesh<Three.BufferGeometry, Three.MeshStandardMaterial>;
        material(color: string, pool?: string): Three.MeshStandardMaterial;
        applyPose(mesh: Three.Object3D, p: Placement): void;
        geometry(shape: Shape): Three.BufferGeometry;
        boxGeometry(shape: Shape): Three.BoxGeometry;
        edges(shape: Shape): Three.EdgesGeometry;
    };
}
