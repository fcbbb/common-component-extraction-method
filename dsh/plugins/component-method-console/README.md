# @component-method/dsh-console

DSH Web 的“共性组件”插件。包分两半：

| 半边 | 入口 | 作用 |
| --- | --- | --- |
| Host | `src/index.js` | 在 DSH Web server 上注册 `/component-method/api/*`，读取任务与组件库，并保留 `POST /runs` 的旧接口。 |
| Client | `src/client/index.js` | 在左侧栏注册“共性组件”入口，并把主内容区切换为中文的共性组件管理页。 |

两半都是普通 ESM / classic JavaScript，不需要构建步骤。Client 通过
`window.__ModuleLoader__.load({ id, factory })` 注册，只依赖 DSH shell
已经提供的 `react` 和 client UI 包。

## Host API

所有路由同源，并经过 DSH 的 browser-trust fence
（`ctx.connection.requestRejection`）。

```text
GET  /component-method/api/health
GET  /component-method/api/runtime
GET  /component-method/api/tasks
GET  /component-method/api/tasks/:taskId
GET  /component-method/api/runs
GET  /component-method/api/runs/:runId
GET  /component-method/api/components
GET  /component-method/api/components/:taskId/:bundleId
GET  /component-method/api/library/:taskId
GET  /component-method/api/library/:taskId/components
POST /component-method/api/runs
GET  /component-method/api/sessions/:sessionId/result
GET  /component-method/api/jobs/:jobId
POST /component-method/api/jobs/:jobId/cancel
```

`GET /components` 聚合：

```text
$COMPONENT_METHOD_RUN_ROOT/tasks/<taskId>/outputs/full_library/manifest.json
```

优先读取 `manifest.json`。如果任务只有提取结果、还没有发布 manifest，
则回退扫描 `full_library/<bundleId>/component.json`，并把组件标记为
`published: false`（页面显示“未发布”）。每个组件会读取 `component.json`，
返回标题、类型、能力、语言、适用场景摘要、是否被任务选中、来源与审核信息。
详情接口额外返回完整 `component.json` 和 README（最多 64 KiB）。

`POST /runs` 保留原来的 block 触发能力：

```json
{
  "taskId": "elastic__curator-1175",
  "blocks": ["prepare", "build"],
  "workers": 1,
  "resume": false
}
```

它使用参数列表（不经 shell）启动
`python -m component_method.workflow.run_batch`。读取路由不会启动任何进程。

Host 读取的环境变量：

- `COMPONENT_METHOD_RUN_ROOT` — `tasks/<taskId>/...` 所在目录。
- `COMPONENT_DSH_METHOD_ROOT` — 子进程 cwd，也是仓库根。
- `COMPONENT_DSH_PYTHON_BIN` — `POST /runs` 使用的 Python。

## Client slots

| Slot | Registration |
| --- | --- |
| `main` | key `component-library`，渲染 `ComponentLibraryPage` |
| `sidebar.panellist` | id `component-library`，order `20`，label `共性组件`，图标 `LibraryIcon` |
| `tool.call.toolview` | `component_run_stage`、`component_check_submission` |
| `conversation.chat.turnTail` | `component-method-result` |
| `settings.section` | 共性组件运行时信息 |

左侧栏的“共性组件”是全局面板入口，点击后主内容区切换到组件管理页。
它**不是**旧的 session 级右侧栏 `Pipeline` 页签，也不再注册 `CM` 按钮。

管理页功能：

- 统计组件总数、来源任务数、能力类型数；
- 按任务分组展示所有已发布组件；
- 按名称、适用场景、任务、能力、来源项目、来源任务搜索；
- 按能力过滤；
- 点击组件在右侧查看适用场景、边界、验证方式、映射规则、语义变化、
  注意事项、使用步骤、来源、审核、证据和 README。

## Profile

Web profile 是 `dsh/profiles/component-method-web/`：

```yaml
bundles: ["@deepseek-ai/dsh-base", "@deepseek-ai/dsh-web-app"]
insert:
  - id: component-method-console
    name: '@component-method/dsh-console'
```

准备 `DSH_HOME` 并软链插件：

```bash
PATH="$NODE24/bin:$PATH" PYTHONPATH=src \
python3 -m component_method.web_profile \
  --profile component-method-web \
  --dsh-home /tmp/cm-dsh-home
```

启动：

```bash
DSH_HOME=/tmp/cm-dsh-home \
PATH="$NODE24/bin:$PATH" \
COMPONENT_METHOD_RUN_ROOT=/path/to/work \
node dsh/node_modules/.bin/dsh \
  --profile component-method-web \
  --patch dsh/profiles/component-method-web/cordis.patch.yml \
  --host 127.0.0.1 --port 3080 --no-open
```

`dsh web` 拒绝 wildcard bind；使用具体本地地址。

## 验证

单元测试（Host 路由 + Client slot 注册）：

```bash
cd dsh/plugins/component-method-console
node --test test/*.test.mjs
```

无模型端到端（启动 `dsh web`，检查 shell、client bundle 和读路由）：

```bash
PATH="$NODE24/bin:$PATH" PYTHONPATH=src \
python3 tools/verify_dsh_console.py
```

脚本使用临时 `DSH_HOME` 和 fixture run root，不调用模型，也不创建任务容器。

## 常见问题

- **新建会话失败 `Unknown agent preset: standard`** — Web `standard` preset
  会挂载 `tool-ask-user`，它依赖 `user-questions` 服务。不要在
  `dsh/profiles/component-method-web/cordis.patch.yml` 中禁用
  `user-questions`。
- **新建会话提示凭据错误** — `llm-pi-ai` 从进程环境读取
  `OPENAI_API_KEY`、`OPENAI_BASE_URL`。用 `tools/start_dsh_console.sh`
  启动，或先导出这两个变量。
- **左侧栏没有“共性组件”** — 确认 DSH Web 已重启，并检查浏览器 Console
  是否有 `component-method-console:` 日志。模块加载失败时，client bundle
  会打印 `__ModuleLoader__` 相关错误。
- **组件页为空** — 页面优先读取
  `$COMPONENT_METHOD_RUN_ROOT/tasks/*/outputs/full_library/manifest.json`；
  没有 manifest 时会扫描 `full_library/<bundleId>/component.json`。
  如果两者都没有，先完成组件提取，再点“刷新”。

## 备注

- DSH 必须为 `0.2.2-rc.1`，Node 必须为 `24.9.0`。
- Client 需要 DSH shell 提供 `react`、`react/jsx-runtime` 和
  `package.json` 里 `dsh.client.inject` 列出的 client UI 包。
- 包只用于 Web，不在 headless 的 `PLUGIN_PACKAGES` 表中，因为它没有
  `dist/index.js`。
- 新增文件会改变冻结的 `results/manifest.json` 成员关系；只在发布时运行
  `tools/refresh_manifests.py`。
