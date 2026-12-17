# 贡献说明

欢迎通过问题记录和合并请求改进数据引擎。先阅读首页并按仓库锁文件安装依赖。

## 本地检查

在仓库根目录执行以下命令。

```sh
npm ci
npm test
node --check examples/browser-demo/demo.js
node --check tools/serve-browser-demo.js
node --check src/browser.js
npm run check:notice
```

CI 在 Node.js 22、24 和 26 上运行安装、测试和上述语法检查。示例静态检查仅验证 JavaScript 语法，涉及交互或画面的改动请额外启动首页静态服务，在真实浏览器检查。

## 提交改动

说明要解决的问题、影响范围、复现方式和回归结果。修改公开 API 时同步更新示例、类型与文档，并为成功和失败路径补测试。保留已有测试判据，出现失败时记录原始错误。

扩展实现请覆盖登记冲突、缺失依赖、非法参数以及保存读回。依赖、复制代码或资产变更需补充来源和许可记录。不要在问题记录、文档或样例中放入个人数据、私有环境配置或访问凭据。
