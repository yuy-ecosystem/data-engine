# 可保存的对象、关系与规则

在仓库根目录运行 `node examples/run-stock-flow.js`。示例从仓库的 12 件库存、货架的 3 件库存开始，每一步按仓库余量的四分之一向下取整补货。第一步得到 9 和 6。程序保存模型，在新引擎中重新登记函数、恢复模型并推进一步，得到 7 和 8。统计消费者核对总量，柱图消费者把同一份结果转成两个可编辑的场景对象。

[示例定义](../examples/stock-flow.js) 和 [运行入口](../examples/run-stock-flow.js) 可以分别复用。Node 通过 `data-engine` 导入 `createEngine`，浏览器通过 `data-engine/browser` 导入同名函数。浏览器沿用模块共享的登记表，Node 每个实例独立。

## 最小模型

```js
import { createEngine } from 'data-engine';

const engine = createEngine();
const model = {
  format: 'data-engine-model', version: 1, seed: 17, revision: 0,
  objects: [
    { id: 'meter', state: { value: 6 } },
    { id: 'display', state: { value: 0 } },
  ],
  relations: [{ id: 'signal', from: 'meter', to: 'display', state: { gain: 2 } }],
  rules: [
    { id: 'read', relation: 'signal', field: 'value', when: 'from.value >= 0', expr: 'from.value * edge.gain' },
  ],
};
const step = engine.stepModel(model);
if (!step.ok) throw new Error(step.error.message);
console.log(step.model.objects[1].state.value); // 12
const text = engine.serializeModel(step.model);
if (typeof text !== 'string') throw new Error(text.error.message);
const loaded = engine.deserializeModel(text);
if (!loaded.ok) throw new Error(loaded.error.message);
console.log(loaded.model.revision); // 1
```

## 一步的语义

- `version` 固定模型格式，当前取 1。`revision` 从非负安全整数开始，每次成功推进加一。`seed` 为安全整数。对象、关系和规则各自按标识去重。标识以英文字母开头，最多 64 字符，后续可含数字、点、连字符和下划线。
- `state` 可保存嵌套 JSON 数据。公式直接读写有限数值字段，字段名以字母或下划线开头，后续可加数字，最多 64 字符。关系的两端必须存在。指定 `relation` 时，`from.x`、`to.x`、`edge.x` 分别读取源对象、目标对象和关系自身的状态，结果写入目标对象的 `field`。指定 `target` 时，`from` 和 `to` 都指向该对象。两种写法互斥。
- 所有规则读同一修订的快照。一个数值字段每步最多有一条写入规则，条件互斥也不例外。`when` 等于 0 时跳过求值。任一运行错误会中止整步，输入保持原状。宿主扩展自身的副作用无法撤销。
- `seed`、`revision` 和 `random` 可用于公式。每条规则用已有配方构建器的随机算法按种子、修订号和规则标识生成一个位于 `[0,1)` 的值，同一步内多次读到同一个值。规则顺序不影响该值。复现要求扩展为纯函数且语义一致。
- 可选的 `valueOperators` 按声明顺序在每步开始时执行一次。算子从 `state.spec` 读取整份输入模型的副本，经 `state.v` 共享中间值。每个算子需产生有限数值，公式通过 `value.算子标识` 读取结果。此处标识不能重复或含连字符。校验和读档只检查登记状态。
- `engine.evaluateExpression(expr, values)` 与配方的 `$expr` 共享函数登记和语法，成功返回 `{ ok: true, value }`。模型表达式上限 4096 字符。`validateModel` 检查数据、依赖、变量、语法与调用参数个数，不调用登记函数。除零、函数执行错误和非有限结果在实际求值时报告。失败返回 `{ ok: false, error: { code, path, message } }`。
- `serializeModel` 和 `deserializeModel` 均校验模型。模型只接受普通 JSON 数据，容器嵌套最多 128 层，拒绝循环引用、稀疏数组、访问器、负零和非有限数值。共享引用在读回和每步输出时展开为独立副本。

## 固定扩展版本

沿用[十类登记](capabilities.md)，登记定义的 `version` 默认为 1，显式版本必须为正安全整数，纹理仍受原有上限约束。官方、用户和插件内容经相同入口登记。调用 `engine.registration(kind, id)` 可取得本实例通过公开入口登记的 `{ kind, id, version, owner }` 副本，未登记时返回 `null`。预装原语与内置函数随引擎版本提供。两种纹理共用底层标识空间，依赖按实际登记类别区分。

模型、场景或单个场景对象可在 `dependencies` 数组中列出依赖。单配方通过 `engine.validateRecipe(recipe, { dependencies })` 和 `engine.buildRecipe(recipe, { dependencies })` 传入。可用 `engine.checkDependencies(dependencies)` 单独检查。版本精确匹配，提供 `owner` 时一并核对。未声明的依赖沿用既有行为。宿主负责声明传递依赖、更新版本和安装兼容实现。归属标识不提供权限隔离，版本号也无法检测相同版本下的代码变化。

场景继续使用 `serializeScene`、`deserializeScene` 和 `createSceneGraph`。场景读回先检查外层格式，装配或构建时检查登记依赖。模型读回前就要登记匹配的扩展。存档只含数据，执行代码、外部资源、缓存与 GPU 对象由宿主管理。

## 领域消费者

模型可声明 `domain: { id, version }`。调用 `engine.consumeModel(model, { id, version, consume })` 时，引擎检查标识和版本，向宿主提供的同步函数传入模型副本，并把返回值放进 `output`。函数抛出异常时返回 `model-consumer-failed`。消费者自有的业务状态和返回协议由宿主管理。要扩展物理、动画、行为或模拟，需要实现相应的数据约束、时间推进、资源预算和消费者。本库提供通道与库存示例。
