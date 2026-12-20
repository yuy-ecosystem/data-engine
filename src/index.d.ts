import type * as Three from 'three';

export type EngineError = { code: string; path: string; message: string };
export type Result<T> = { ok: true } & T | { ok: false; code?: string; error?: EngineError; errors?: EngineError[]; validation?: object };
export type TextureReference = (
  | { id: string; asset?: never }
  | { asset: string; id?: never }
) & Record<string, unknown>;
export type MaterialDefinition = {
  version?: number;
  id: string;
  label?: string;
  color?: string;
  roughness?: number;
  metalness?: number;
  opacity?: number;
  transparent?: boolean;
  emissive?: string;
  emissiveIntensity?: number;
  texture?: TextureReference;
};
export type BuildTextureIssue = { token: string; code: string; why: string; fallback: boolean };
export type Recipe = Record<string, unknown>;
export type RegistrationKind = 'primitive' | 'operator' | 'macro' | 'materialBase' | 'materialFinish'
  | 'texture' | 'layeredTexture' | 'expressionFunction' | 'valueOperator' | 'material';
export type Dependency = { kind: RegistrationKind; id: string; version: number; owner?: string };
export type Registration = Required<Dependency>;
export type DataValue = null | boolean | number | string | DataValue[] | { [field: string]: DataValue };
export type ModelState = Record<string, DataValue>;
export type ModelRule = { id: string; field: string; expr: string; when?: string } & (
  | { target: string; relation?: never }
  | { relation: string; target?: never }
);
export type ModelDomain = { id: string; version: number };
export type ModelSpec = {
  format: 'data-engine-model';
  version: 1;
  revision: number;
  seed: number;
  domain?: ModelDomain;
  valueOperators?: string[];
  dependencies?: Dependency[];
  objects: Array<{ id: string; state: ModelState; kind?: string }>;
  relations: Array<{ id: string; from: string; to: string; state?: ModelState; kind?: string }>;
  rules: ModelRule[];
};
export type ModelConsumer<T> = ModelDomain & { consume(model: ModelSpec): T };
export type ModelFailure = { ok: false; error: EngineError };
export type ModelResult<T = {}> = ({ ok: true } & T) | ModelFailure;
export type RecipeOptions = {
  dependencies?: Dependency[];
  valueOperators?: string[];
  parameters?: Record<string, unknown>;
  assets?: ((hash: string) => unknown) | { resolve?(hash: string): unknown; pick?(hash: string): unknown };
  textures?: boolean;
};
export type SceneObject = {
  dependencies?: Dependency[];
  id: string;
  recipe: Recipe;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  valueOperators?: string[];
  parameters?: Record<string, unknown>;
};
export type SceneSpec = { format: 'data-engine-scene'; version: 1; dependencies?: Dependency[]; objects: SceneObject[] };
export type AuthoringOperation =
  | { op: 'update'; id: string; patch: Partial<SceneObject> }
  | { op: 'add'; id: string; object: SceneObject }
  | { op: 'remove'; id: string };
export type AuthoringFailure = { ok: false; error?: { code: string; [key: string]: unknown }; errors?: EngineError[] };
export type Authoring = {
  context(): { revision: number; brief: string; objects: Array<Pick<SceneObject, 'id' | 'recipe' | 'position' | 'rotation' | 'scale'>>; impact: { objectCount: number; objectIds: string[] }; pendingTargets: string[]; hasPreview: boolean };
  query(id: string): SceneObject | { ok: false; error: { code: string; id: string } };
  preview(input: { revision: number; ops: AuthoringOperation[] }): AuthoringFailure | { ok: true; revision: number; preview: SceneSpec; targets: string[] };
  accept(input: { revision: number }): AuthoringFailure | { ok: true; revision: number; spec: SceneSpec };
  discard(input: { revision: number }): AuthoringFailure | { ok: true; revision: number; spec: SceneSpec };
  undo(input: { revision: number }): AuthoringFailure | { ok: true; revision: number; spec: SceneSpec };
  snapshot(): SceneSpec;
};
export type DiscoveryItem = { id: string; kind: 'object' | 'material' | 'primitive' | 'operator' | 'valueOperator'; [key: string]: unknown };
export type DiscoveryResult = { ok: true; items: DiscoveryItem[]; total: number; truncated: boolean } | { ok: false; error: EngineError };
export type ObserverFrame = { ok: true; frameRef: string; image: string; width: number; height: number; revision: string | number; focusId?: string };
export type ObserverPick = { ok: true; frameRef: string; revision: string | number; objectId: string | null; point: [number, number, number]; distance: number; faceIndex: number; materialIndex: number } | { ok: false; error: { code: string; [key: string]: unknown } };
export type Observer = {
  capture(input: { revision: string | number; focusId?: string }): ObserverFrame | { ok: false; error: { code: string; [key: string]: unknown } };
  pick(input: { frameRef: string; x: number; y: number; revision: string | number }): ObserverPick;
  dispose(): void;
};
export type SceneActionResult = { ok: true } | { ok: false; error: EngineError };
export type SceneReadyResult = { ok: true } | { ok: false; errors: EngineError[] };
export type SceneView = {
  scene: Three.Scene;
  camera: Three.Camera;
  renderer: Three.WebGLRenderer;
  canvas: HTMLCanvasElement;
  THREE: typeof Three;
  objects: Map<string, Three.Group>;
  ready: Promise<SceneReadyResult>;
  render(): SceneActionResult;
  updateObject(id: string, patch: Partial<SceneObject>): Result<{ scene: SceneSpec }>;
  resize(width: number, height: number): { ok: true };
  dispose(): void;
  spec(): SceneSpec;
};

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
  registerValueOperator(entry: { id: string; version?: number; run(state: { family: string | null; spec: unknown; v: Record<string, unknown> }): unknown }, owner?: string): Result<{ id: string; owner?: string }>;
  registerExpressionFunction(entry: { name: string; version?: number; params?: string[]; expr?: string; arity?: number; fn?: Function }, owner?: string): Result<{ name?: string; portable?: boolean }>;
  registerMaterial(entry: MaterialDefinition, owner?: string): Result<{ id: string; owner?: string }>;
  unregister(kind: string, id: string, owner?: string): Result<{ id: string }>;
  list(kind: 'operator'): Array<{ name: string; label: string; params: string[]; portable: boolean; owner: string }>;
  list(kind: 'expressionFunction'): Array<{ name: string; arity: [number, number]; portable: boolean; builtin: boolean; owner: string }>;
  list(kind: 'primitive' | 'macro' | 'materialBase' | 'materialFinish' | 'texture' | 'layeredTexture' | 'material' | 'valueOperator'): string[];
  list(kind: string): Array<string | { name: string; label: string; params: string[]; portable: boolean; owner: string } | { name: string; arity: [number, number]; portable: boolean; builtin: boolean; owner: string }>;
  registration(kind: RegistrationKind, id: string): Registration | null;
  checkDependencies(dependencies?: Dependency[]): ModelResult;
  evaluateExpression(expr: string, values?: Record<string, number>): ModelResult<{ value: number }>;
  validateModel(model: unknown): ModelResult;
  stepModel(model: ModelSpec): ModelResult<{ model: ModelSpec }>;
  consumeModel<T>(model: ModelSpec, consumer: ModelConsumer<T>): ModelResult<{ output: T }>;
  serializeModel(model: ModelSpec): string | ModelFailure;
  deserializeModel(input: string | ModelSpec): ModelResult<{ model: ModelSpec }>;
  validateRecipe(recipe: Recipe, options?: RecipeOptions): Result<{ stats?: object; warnings?: object[] }>;
  evaluateValue(id: string, inputs: unknown, context?: object): Result<{ id: string; value: number }>;
  runValueOperators(ids: string[], spec?: unknown): Result<{ values: Record<string, unknown> }>;
  buildRecipe(recipe: Recipe, options?: RecipeOptions): Result<{ meshes: Array<{ token: string; geometry: Three.BufferGeometry; material: Three.Material; textureReport?: object }>; stats?: object; validation?: object; warnings?: object[]; textureErrors?: BuildTextureIssue[] }>;
  validateScene(spec: SceneSpec): Result<Record<string, never>>;
  assemble(spec: SceneSpec): Result<{ scene: SceneSpec }>;
};
export declare function createSceneGraph(engine: ReturnType<typeof createEngine>, scene: SceneSpec, options?: object): Result<{ scene: Three.Scene; objects: Map<string, Three.Group>; THREE: typeof Three; ready: Promise<SceneReadyResult> }>;
export declare function createSceneGraphAsync(engine: ReturnType<typeof createEngine>, scene: SceneSpec, options?: { signal?: AbortSignal; objectsPerFrame?: number; visibleIds?: string[]; yieldFrame?: () => Promise<unknown>; onBatch?: (batch: { scene: Three.Scene; objects: Map<string, Three.Group>; completed: number; total: number; ids: string[] }) => unknown | Promise<unknown>; [key: string]: unknown }): Promise<Result<{ scene: Three.Scene; objects: Map<string, Three.Group>; THREE: typeof Three; ready: Promise<SceneReadyResult> }>>;
export declare function createScene(engine: ReturnType<typeof createEngine>, scene: SceneSpec, options: { canvas: HTMLCanvasElement; width?: number; height?: number; pixelRatio?: number; [key: string]: unknown }): Result<SceneView>;
export declare function serializeScene(scene: SceneSpec): string | { ok: false; error: EngineError };
export declare function deserializeScene(input: string | SceneSpec): Result<{ scene: SceneSpec }>;
export declare function createAuthoring(engine: ReturnType<typeof createEngine>, spec: SceneSpec, options?: { brief?: string }): Authoring;
export declare function discoverAssets(engine: ReturnType<typeof createEngine>, spec: SceneSpec, options?: { query?: string; kind?: DiscoveryItem['kind']; limit?: number }): DiscoveryResult;
export declare function createObserver(view: SceneView): Observer;
