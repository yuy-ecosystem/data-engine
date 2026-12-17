# 扩展指南

[项目首页](../../README.md) · [English](../../README.en.md) · [架构与数据流](../architecture.md)

先调整实例参数或配方，确需新的构建能力时再登记扩展。当前实现支持原语、算子、值算子、表达式函数、材质及纹理相关登记。完整支持种类见 `src/runtime.js` 的 `register()`，各字段约束见对应内核。不要将未来业务插件概念视为已实现 API。

## 值算子登记与撤销

以下代码接在首页示例的 `engine` 与 `requireOk` 后运行。

```js
requireOk(engine.registerValueOperator({
  id: 'doubleWidth',
  run: ({ spec }) => spec.width * 2,
}, 'example'));
console.log(requireOk(engine.evaluateValue('doubleWidth', { width: 2 })).value);
requireOk(engine.unregister('valueOperator', 'doubleWidth', 'example'));
const missing = engine.evaluateValue('doubleWidth', { width: 2 });
if (missing.ok || missing.error.code !== 'value-operator-missing') {
  throw new Error('撤销后的错误结果不符合预期');
}
```

`createEngine()` 不接收 owner，登记函数通过第二参数传入 owner。owner 是登记来源标识，不构成安全权限边界。标识格式和冲突规则以源码校验为准。

## 原语与算子

可参考 `examples/browser-demo/demo.js` 中的完整定义。

- `registerPrimitive({ id, params, triangles, build }, owner)` 的 `build` 接收 `{ THREE, p }`，参数位于 `p`。示例使用 `THREE.BoxGeometry`。
- `registerOperator({ name, params, template }, owner)` 通过模板组合节点。示例展示 `$each`、`$range`、`$param` 与 `$expr`。
- `registerMaterial({ id, color, roughness, metalness }, owner)` 登记材质描述，再由配方的 `material` 引用。
- `registerExpressionFunction()` 的参数和可移植性规则应核对 `src/vendor/expr-eval.cjs`。以 JavaScript 函数登记的实现无法随场景 JSON 自动传输。
- `list(kind)` 查看登记标识，`unregister(kind, id, owner)` 撤销登记。两者的 kind 采用 `primitive`、`operator`、`material` 等单数名称。

## 扩展回归

1. 用合法值、边界值与非法值测试登记和求值，检查错误码及路径。
2. 将扩展加入完整配方，运行 `buildRecipe()`，检查结果并释放不再使用的几何资源。
3. 装配两个实例，只改其中一个的数据。保存、解析、重新登记依赖并再次装配，比较两个实例。
4. 撤销登记后再次引用，验证缺失依赖能被发现。
5. 涉及渲染的改动还需在真实浏览器检查画面、控制台与释放流程。静态检查和 Node 测试不能代替该项。

最终 API 以源码为准。保存读回保留参数数据，应用需要另行管理扩展版本、加载次序和迁移策略。
