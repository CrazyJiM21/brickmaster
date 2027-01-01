import type { Box3, Vector3 } from 'three';

export type Tier = 'easy' | 'medium' | 'hard';
export type Language = 'en' | 'ru';
export type Shape = '1x1' | '1x2' | '1x3' | '1x4' | '2x2' | '2x3' | '2x4' | 'p2' | 'p3';
export type Cell = [number, number, number];
export interface Point {
    x: number;
    y: number;
    z: number;
}
export interface Placement extends Point {
    shape: Shape;
    rot: 0 | 1;
}
export interface SavedPiece extends Placement {
    c: string;
}
interface Layers {
    layers: string[][];
    colors: Record<string, string>;
}
interface Identity {
    id: string;
    icon: string;
}
export type SourceModel = Identity & { tier: Tier; order: number; name: Record<Language, string> } & (
        | (Layers & { pieces?: never; size?: never })
        | { pieces: SavedPiece[]; size: Cell; layers?: never; colors?: never }
    );
export type Scheme = Identity & Layers;
export interface Target extends SavedPiece {
    cells: Cell[];
    center: Vector3;
    box: Box3;
    step: number;
    filled: boolean;
}
export interface Build {
    id: number;
    name: string | null;
    sourceId?: string | null;
    pieces: SavedPiece[];
}
export interface Save {
    builds: Build[];
    activeBuildId: number | null;
    settings: { dark: boolean; sound: boolean; language: Language };
    stars: Record<string, number>;
    best: Record<string, { time: number; misses: number }>;
}
export type Tool = 'build' | 'delete';
export interface Result {
    tier: Tier;
    id: string;
    stars: number;
    time: number;
    par: number;
    misses: number;
    hintUsed: boolean;
    clean: boolean;
    fast: boolean;
    unlocked: Tier | null;
}
export interface View {
    setMode(mode: 'free' | 'puzzle'): void;
    setTool(tool: Tool): void;
    layoutView(): void;
    showCover(scheme: Scheme, count: number): void;
    hideCover(): void;
    showResults(result: Result): void;
    hideResults(): void;
}
