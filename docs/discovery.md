# 场景资产发现

## 入口与使用

模块提供显式的按名导入接口。

```js
import { createEngine } from './src/index.js';
import { discoverAssets } from './src/discovery.js';

const engine = createEngine();
engine.registerOperator({
  name: 'exampleBlock',
  params: ['width'],
  template: {
    type: 'BoxGeometry',
    parameters: { width: { $param: 'width' }, height: 1, depth: 1 },
  },
}, 'example');

const spec = { format: 'data-engine-scene', version: 1, objects: [] };
const found = discoverAssets(engine, spec, {
  query: 'example', kind: 'operator', limit: 10,
});
if (found.ok) {
  console.log(found.items[0].parameters); // 当前登记的参数名
  console.log(found.items[0].owner); // 登记归属
  console.log(found.items[0].license); // 未提供许可时为 null
}
```

浏览器将上例引擎导入改为 `import { createEngine } from './src/browser.js'`，继续从 `./src/discovery.js` 导入同一函数。已有浏览器共享运行时规则保持不变。模块没有 Node 专用 API，不读取全局产品对象，不建立第二登记表，不调用网络、账号或密钥服务。

本模块采用 `.js` 相对路径。包入口导出、类型声明和打包名单由集成任务维护。

## 查询选项

签名为 `discoverAssets(engine, spec, { query?, kind?, limit? } = {})`。

| 选项 | 约定 |
|---|---|
| `query` | 缺省为空，最长 256 字符，去除首尾空白后进行大小写不敏感的子串匹配 |
| `kind` | 可省略，支持 `object`、`material`、`primitive`、`operator`、`valueOperator` |
| `limit` | 缺省 20，取 1 到 100 的整数 |

搜索范围包含标识、名称、配方说明、明确声明的来源和许可、登记归属、参数名、依赖标识和使用路径。不搜索函数体或整份配方。查询按当前场景顺序返回对象及其内联材料，再按引擎列表顺序返回登记材料、原语、算子和值算子。可按 kind 和 query 缩小上下文。有 query 时先返回标识或名称直接命中的资产，再返回间接依赖和说明命中，同级保持原顺序。

每次调用通过 `engine.list()` 获取当前登记，没有跨调用缓存。成功撤销后，登记项立即从结果消失。撤销失败时依旧反映真实登记。查询不执行扩展、不展开算子模板、不替换参数，也不创建 Three.js 资源。

## 返回数据

成功结果有以下字段。

| 字段 | 含义 |
|---|---|
| `ok` | 为 `true` |
| `items` | 最多为 limit 个条目 |
| `total` | 本次扫描已发现的匹配数 |
| `totalExact` | 未截断场景扫描时为 `true` |
| `truncated` | 数量、详情或扫描任一处截断时为 `true` |
| `scanTruncated` | 场景扫描达到预算或深度上限时为 `true` |
| `limit` | 本次采用的数量上限 |

每个条目均有 `id`、`kind`、`label`、`source`、`license`、`parameters`、`parameterGuide`、`dependencies`、`uses` 和 `available`。

- 登记项的 `available: true` 表示仍在当前有效登记列表中，不保证任意参数都可执行。
- 对象和内联材料的 `validated` 为 `false`。静态发现不验证完整配方，有明确缺失依赖时 `available` 为 `false`，其他情况为 `null`。
- `null` 表示当前公开接口无法确认。`dependencies: null` 表示定义内部依赖没有公开，空数组表示静态范围内没有发现直接依赖。
- 对象参数来自 `parameters` 键及 `$param` 引用。算子参数来自实时登记的 `params`。原语、值算子和登记材料目前只公开标识，`parameters` 为 `null`，`parameterGuide` 说明如何传值或引用。原语的 `observedParameters` 只列出场景中出现的参数键，不表示扩展的完整规范、默认值或有效范围。
- `owner` 单列表示登记归属，不作为许可、身份权限或来源证明。列表没有公开来源和许可时返回 `null`。对象明确声明的 source、license 作为声明返回，不代表许可已经核验。材料配方不支持来源字段，不从不合法的附加字段中推断出处。
- `uses` 采用 `objects[0].recipe.root.material` 这样的场景字段路径。依赖条目也有自身 `uses`，便于定位修复。
- 内联材料有 `inline: true` 和对象 `scope`。同名令牌在两个对象内分别列出，内联使用路径不会归给全局材料。跨对象复用需同时检查 kind、scope 和 inline。
- 纹理和宏通过各自 `engine.list()` 确认直接依赖。mesh 和纹理的外部哈希作为 `asset` 依赖返回。本接口未接收资产适配器，外部资产的 `available` 为 `null`。这些依赖类型不是额外顶层 kind。

## 禁用、未知和截断

公开引擎当前用 `unregister()` 撤销条目，没有独立禁用方法。宿主列表描述、场景对象或内联材料若带 `enabled: false`、`disabled: true`，或 `status` 为 `disabled`、`revoked`，发现时排除。该过滤仅用于发现，不改变执行权限，也不把附加状态字段加入配方语法。

未知原语、算子、材料和值算子引用保留在对象依赖中，标记 `available: false`，不会创建新的可用登记项。merge、transform 等组合节点沿用既有配方语法，不被误报为缺失原语。

场景扫描预算为 10000 个读取项，配方最大扫描深度为 64。达到上限返回已扫描部分，并设置 `scanTruncated: true` 和 `totalExact: false`。零匹配也可能只是未扫描到。每个数组详情最多返回 24 项，每个字符串最多 240 字符，受影响条目带 `detailsTruncated: true`。长路径可能被裁剪，操作前应回到原场景核对。模块不返回整份配方、材料值、函数或素材。

错误返回 `{ ok: false, error: { code, path, message } }`。覆盖场景版本、对象重复、缺失配方、循环引用、选项类型及范围、登记读取错误，路径指向具体字段。深层几何及材料合法性仍需使用 `engine.validateScene()`、`buildRecipe()` 或 `createSceneGraph()` 检查。

## 可复核测试

在仓库根目录执行。

```powershell
node --test test/discovery.test.js
node --test
```

专项覆盖真实登记和撤销、错误 owner、登记失败、无执行副作用、合法内联材料构建、同名作用域、纹理与外部资产、禁用描述、未知依赖、过滤、错误路径、循环及截断。浏览器 ESM 入口在 Node 中复用同一实现，该检查不等于真实浏览器或 WebGL 视觉验收。

回滚本单仅涉及新增的 `src/discovery.js`、`test/discovery.test.js`、`docs/discovery.md`，由集成负责人同步处理自己拥有的导出与引用。不要覆盖或清理其他任务的改动。
