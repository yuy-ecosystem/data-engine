// 个人可编辑入口：材质、构件登记、尺寸参数与场景配方都集中在此文件。
export const model = {
  owner: 'my-local-model',
  params: { mainWidth: 1.35, barCount: 3, plaster: '#d0c5aa', timber: '#65462e', glass: '#416676' },
  validateParameters({ mainWidth, barCount }) {
    return Number.isFinite(mainWidth) && mainWidth >= .9 && mainWidth <= 1.8 && Number.isInteger(barCount) && barCount >= 1 && barCount <= 5
      ? null : { ok: false, error: { code: 'personal-parameters', message: '主窗宽度须为 0.9 到 1.8 米，竖棂须为 1 到 5 的整数' } };
  },
  parameters(spec) {
    const bars = spec.objects.find(item => item.id === 'window-main')?.recipe.root.children?.find(item => item.$op?.name === 'personalVerticalBars')?.$op.args;
    return bars ? { mainWidth: Math.round((bars.width + .18) * 1000) / 1000, barCount: bars.count } : {};
  },
  register(engine) {
    const materials = [
      { id: 'personal-plaster', color: this.params.plaster, roughness: 0.94 },
      { id: 'personal-timber', color: this.params.timber, roughness: 0.78 },
      { id: 'personal-glass', color: this.params.glass, roughness: 0.28, metalness: 0.08 },
    ];
    for (const item of materials) checked(engine.registerMaterial(item, this.owner));
    checked(engine.registerPrimitive({ id: 'PersonalBlock', label: '个人方块构件', params: {
      width: { kind: 'number', def: 0.1, min: 0.02, max: 8 }, height: { kind: 'number', def: 0.1, min: 0.02, max: 8 }, depth: { kind: 'number', def: 0.08, min: 0.02, max: 2 },
    }, triangles: () => 12, build: ({ THREE, p }) => new THREE.BoxGeometry(p.width, p.height, p.depth) }, this.owner));
    checked(engine.registerOperator({ name: 'personalVerticalBars', params: ['count', 'width', 'height', 'depth', 'thickness', 'margin', 'material'], template: {
      $each: { over: { $range: [0, { $param: 'count' }] }, as: 'i', child: { type: 'transform', transform: { position: [{ $expr: 'margin+(i+1)*width/(count+1)' }, 0, 0] }, child: { type: 'PersonalBlock', material: { $param: 'material' }, parameters: { width: { $param: 'thickness' }, height: { $param: 'height' }, depth: { $param: 'depth' } } } } },
    } }, this.owner));
  },
  scene({ mainWidth = this.params.mainWidth, barCount = this.params.barCount } = {}) {
    const box = (width, height, depth, material) => ({ type: 'PersonalBlock', material, parameters: { width, height, depth } });
    const recipe = (root, seed) => ({ format: 'qpet-recipe', recipeVersion: 1, generator: 'personal-window@1.0.0', seed, budget: { nodes: 128, depth: 12, triangles: 30000 }, root });
    const makeWindow = (width, bars, seed) => recipe({ type: 'merge', children: [
      box(.09, 1.45, .12, 'personal-timber'),
      { type: 'transform', transform: { position: [width - .09, 0, 0] }, child: box(.09, 1.45, .12, 'personal-timber') },
      { type: 'transform', transform: { position: [width / 2 - .045, .68, 0] }, child: box(width, .09, .12, 'personal-timber') },
      { type: 'transform', transform: { position: [width / 2 - .045, -.68, 0] }, child: box(width, .09, .12, 'personal-timber') },
      { type: 'transform', transform: { position: [width / 2 - .045, 0, -.035] }, child: box(width - .13, 1.32, .045, 'personal-glass') },
      { type: 'transform', transform: { position: [width / 2 - .045, 0, .025] }, child: box(.068, 1.27, .1, 'personal-timber') },
      { $op: { name: 'personalVerticalBars', args: { count: bars, width: width - .18, height: 1.27, depth: .1, thickness: .035, margin: .09, material: 'personal-timber' } } },
    ] }, seed);
    return { format: 'data-engine-scene', version: 1, objects: [
      { id: 'wall-main', recipe: recipe(box(4.2, 2.8, .28, 'personal-plaster'), 31), position: [0, 1.4, 0] },
      { id: 'window-main', recipe: makeWindow(mainWidth, barCount, 32), position: [-1.72, 1.4, .215] },
      { id: 'window-side', recipe: makeWindow(1.15, 2, 33), position: [.6, 1.4, .215] },
    ] };
  },
};
function checked(result) { if (!result?.ok) throw new Error(result?.error?.message || result?.errors?.map(item => item.message).join('; ') || '模型登记失败'); return result; }
