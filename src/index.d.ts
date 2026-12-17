import type * as Three from 'three';

export type EngineError = { code: string; path: string; message: string };
export type Result<T> = { ok: true } & T | { ok: false; error?: EngineError; errors?: EngineError[] };
export type Recipe = Record<string, unknown>;
export type SceneObject = {
  id: string;
  recipe: Recipe;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  valueOperators?: string[];
  parameters?: Record<string, unknown>;
};
export type SceneSpec = { format: 'data-engine-scene'; version: 1; objects: SceneObject[] };

export declare const THREE: typeof Three;
export declare function createEngine(): {
  THREE: typeof Three;
  registerPrimitive(entry: object, owner?: string): Result<{ id: string; owner?: string }>;
  registerOperator(entry: object, owner?: string): Result<{ id: string; owner?: string }> & { name?: string };
  registerMacro(entry: object, owner?: string): Result<{ id?: string; name?: string; owner?: string }>;
  registerMaterialBase(entry: object, owner?: string): Result<{ id: string; owner?: string }>;
  registerMaterialFinish(entry: object, owner?: string): Result<{ id: string; owner?: string }>;
  registerTexture(entry: object, owner?: string): Result<{ id: string; version?: number; owner?: string }>;
  registerLayeredTexture(entry: object, owner?: string): Result<{ id: string; version?: number; owner?: string; layers?: object }>;
  register(kind: string, entry: object, owner?: string): Result<{ id?: string; name?: string; owner?: string }>;
  registerValueOperator(entry: { id: string; run(state: { family: string | null; spec: unknown; v: Record<string, unknown> }): unknown }, owner?: string): Result<{ id: string; owner?: string }>;
  registerExpressionFunction(entry: { name: string; params?: string[]; expr?: string; arity?: number; fn?: Function }, owner?: string): Result<{ name?: string; portable?: boolean }>;
  registerMaterial(entry: { id: string; color?: string; roughness?: number; metalness?: number }, owner?: string): Result<{ id: string; owner?: string }>;
  unregister(kind: string, id: string, owner?: string): Result<{ id: string }>;
  list(kind: 'operator'): Array<{ name: string; label: string; params: string[]; portable: boolean; owner: string }>;
  list(kind: 'primitive' | 'macro' | 'expressionFunction' | 'materialBase' | 'materialFinish' | 'texture' | 'layeredTexture' | 'material' | 'valueOperator'): string[];
  list(kind: string): Array<string | { name: string; label: string; params: string[]; portable: boolean; owner: string }>;
  evaluateValue(id: string, inputs: unknown, context?: object): Result<{ id: string; value: number }>;
  runValueOperators(ids: string[], spec?: unknown): Result<{ values: Record<string, unknown> }>;
  buildRecipe(recipe: Recipe, options?: { valueOperators?: string[]; parameters?: Record<string, unknown>; assets?: ((hash: string) => unknown) | { resolve?(hash: string): unknown; pick?(hash: string): unknown }; textures?: boolean }): Result<{ meshes: Array<{ token: string; geometry: Three.BufferGeometry; material: Three.Material }>; stats?: object; validation?: object }>;
  validateScene(spec: SceneSpec): Result<Record<string, never>>;
  assemble(spec: SceneSpec): Result<{ scene: SceneSpec }>;
};
export declare function createSceneGraph(engine: ReturnType<typeof createEngine>, scene: SceneSpec, options?: object): Result<{ scene: Three.Scene; objects: Map<string, Three.Group>; THREE: typeof Three }>;
export declare function createScene(engine: ReturnType<typeof createEngine>, scene: SceneSpec, options: { canvas: HTMLCanvasElement; width?: number; height?: number }): Result<Record<string, unknown>>;
export declare function serializeScene(scene: SceneSpec): string | { ok: false; error: EngineError };
export declare function deserializeScene(input: string | SceneSpec): Result<{ scene: SceneSpec }>;
