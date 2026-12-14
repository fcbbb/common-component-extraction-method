# Common Component Extraction Method

本仓库包含共性组件抽取流水线的实现和实验证据，并在 20 个 SWE-rebench 任务上完成验证。

流水线先冻结生产 Python 源码，在不引入任务信息的条件下建立语义与结构关系、生成协议感知候选、组织核心代码与上下文分组、抽取并审核组件、发布只读组件库；组件库冻结后，才针对后续任务执行组件检索和交付。

## 最终结果

| 实验条件 | 通过数 | 总任务数 | 通过率 |
| --- | ---: | ---: | ---: |
| 直接基线 | 6 | 20 | 30% |
| 共性组件方法 | 10 | 20 | 50% |

20 个源码快照均形成了非空组件库，共发布 486 个组件，最终选择 63 个组件。完整实验说明见 `docs/final_report_20_tasks.md`，逐任务结果见 `results/per_task.csv`。
Agent runtime 的 DeepSeek Harness 迁移设计见 `docs/dsh_migration_plan.md`。

新增的多语言流水线支持 Python、C++ 和 Java 的独立候选图、多文件制品、隔离运行验证、发布与检索交付。
配置和运行说明见 [多语言实现状态](docs/multilanguage_implementation_status.md)，配置模板见
[multilanguage_pipeline.json](config/reference/multilanguage_pipeline.json)。上述 20 任务结果仍对应原有 Python 实验。

## 仓库内容

- `src/component_method/source_scan/`：扫描生产源码并切分代码单元。
- `src/component_method/signal_analysis/`：计算结构、重复代码和语义信号。
- `src/component_method/protocol_candidates/`：生成、压缩和冻结协议候选。
- `src/component_method/component_build/`：抽取、审核、修复和运行时验证组件。
- `src/component_method/library_publish/`：发布只读组件库和 Agent 交付包。
- `src/component_method/retrieval/`：针对后续任务检索和物化组件。
- `src/component_method/task_execution/`：运行直接基线、组件方案及正式评测。
- `src/component_method/reporting/`：汇总最终 20 个任务结果。
- `src/component_method/workflow/`：按上述顺序编排完整实验，不承载阶段实现。
- `config/`：公开配置模板、提示词、结构定义和最终 20 任务映射。
- `tests/`：组件抽取、验证和检索行为的重点测试。
- `results/`：精简汇总结果、逐任务结果与文件清单。
- `tools/`：独立工作区准备、环境预检、清单刷新和完整性校验工具。

## 环境安装

参考运行环境为 Python 3.12：

```bash
python -m venv .venv
. .venv/bin/activate
python -m ensurepip --upgrade --default-pip
python -m pip install \
  --index-url https://download.pytorch.org/whl/cpu \
  'torch>=2.6'
python -m pip install -e '.[embeddings,test]'
```

参考环境使用 CPU-only PyTorch。不要直接用裸 `pip install` 安装全部 extras，
否则 Linux 默认软件源可能同时下载不需要的 CUDA 和 `nvidia-*` 运行库。

DSH 后端固定使用 Node.js 24.9.0 和 `@deepseek-ai/dsh` 0.2.2-rc.1。
在 WSL 中先加载 Linux 侧 NVM，再安装固定 lockfile 并构建受控工具：

```bash
nvm install 24.9.0
nvm use 24.9.0
cd dsh
npm ci
npm run build
cd ..
```

`command -v node` 和 `command -v npm` 应指向 WSL Linux 路径，不能位于
`/mnt/`。Agent runtime 固定使用 DSH；`AGENT_BACKEND` 省略时默认为 `dsh`，
当前内置注册项也只有 `dsh`。

业务流水线通过 `agent_runtime.create_agent_backend()` 创建 Agent，而不直接依赖
具体实现。后续增加其他 Agent 时，实现 `AgentBackend` 的 `validate_runtime()`、
`run()` 和 `runtime_identity()`，再用 `register_agent_backend()` 注册名称即可；组件
抽取、检索、任务执行、preflight 和 batch identity 不需要增加后端分支。

模型服务通过环境变量配置。将 `.env.example` 复制为 Git 忽略的 `.env`，
填写接口地址和密钥后加载到当前 shell：

```bash
cp .env.example .env
# 编辑 .env，填写 OPENAI_API_BASE 和 OPENAI_API_KEY
. ./.env
```

不要提交 `.env`，也不要把真实密钥写入其他仓库文件。

冻结输入和完整任务证据位于本仓库同级的 `offline_artifacts/` 目录。

## 独立运行

先为一个任务生成可写工作区，并从对应任务镜像提取完整源码：

```bash
python tools/prepare_workspace.py \
  --task elastic__curator-1175 \
  --materialize-sources
python tools/preflight.py \
  --task elastic__curator-1175 \
  --require-model-env
```

随后可以按原子块运行：

```bash
export COMPONENT_METHOD_RUN_ROOT="$PWD/work"
python -m component_method.workflow.run_stage \
  --task-root work/tasks/elastic__curator-1175 \
  --stage prepare
python -m component_method.workflow.run_batch \
  --task elastic__curator-1175 \
  --blocks prepare,build,audit,publish,deliver \
  --task-workers 1 \
  --extraction-workers 1 \
  --review-workers 1
```

执行单元是六个单任务原子块（外加工作区级的 `report`），不再有九个绑定子阶段：

| 块 | 包含步骤 | 产物 |
| --- | --- | --- |
| `prepare` | 源码扫描、packet 冻结 | `inputs/focus_context_packets.json` |
| `build` | `extract → curate → prepare_reviews` | `inputs/frozen_components.json` |
| `audit` | `review → finalize_review` | `runs/<task>/review_v1/summary.json` |
| `publish` | 组件库发布 | `outputs/full_library/manifest.json` |
| `retrieval` | 检索、校验选择并物化 bundle | `attempts/<attempt>/result.json`；配置了目标时另写 `component_bundle/` |
| `task` | 运行任务 | `task_attempts/<attempt>/run_manifest.json` |
| `report` | 工作区汇总（`run_batch`） | 工作区 `summary.json` |

`deliver` 保留为兼容组合，等价于 `retrieval,task`。

用 `--blocks` 或任务配置模板 `pipeline_config.template.json` 的 `blocks` 字段选择本次要做的块，例如只抽取组件不实现任务：

```bash
python -m component_method.workflow.run_batch \
  --task elastic__curator-1175 --blocks prepare,build --no-report
```

只检索并实现任务（组件库已存在时）：

```bash
python -m component_method.workflow.run_batch \
  --task elastic__curator-1175 --blocks deliver --no-report
```

块的前置条件由 [blocks.py](src/component_method/workflow/blocks.py) 统一判断。运行前可检查：

```bash
python -m component_method.workflow.run_stage \
  --task-root work/tasks/elastic__curator-1175 --stage build --check
```

`--check` 只读取磁盘产物并返回 `ready` / `blocked`，不会调用模型。

`prepare_workspace.py` 默认把运行输出写到 `repository/work/`。离线证据和冻结结果保持只读。

审核默认采用“修订后再次审核”的严格模式。若实验明确限制只能调用一次审核模型，
可在任务配置中设置 `apply_review_revisions_without_rereview=true`，`audit` 块会执行
`finalize_review` 步骤。该模式只应用审核器已经给出的完整字段替换并执行本地协议
校验，不会伪装成二次审核；发布审计状态会记录为
`revisions_applied_without_rereview`。

如果实验要求跳过审核，设置 `publish_mode` 为 `unreviewed`（或运行
`run_stage --stage publish --publish-mode unreviewed`）。该模式从 `build` 冻结的组件
直接发布，manifest 记录 `review_status: not_run`，审计文件标记为 `unreviewed`，
不会与已审核组件库混淆。

## DSH Web 控制台

项目附带一个 DSH Web 插件 `dsh/plugins/component-method-console`。它不 fork
DSH 前端，而是在 `dsh web` 的左侧栏增加一个 **“共性组件”** 全局入口：

- 点击后主内容区切换为中文的共性组件管理页；
- 展示 `work/tasks/<task_id>/outputs/full_library/` 下所有已发布组件；
- 支持按任务分组、搜索、能力过滤和组件详情；
- 不再使用旧的 `CM` 按钮或右侧栏 `Pipeline` 页签；
- 保留 `component_run_stage` / `component_check_submission` 工具卡片、
  turn-tail 结果卡和设置页运行时信息。

准备 `DSH_HOME` profile 并启动：

```bash
PATH="$NODE24/bin:$PATH" PYTHONPATH=src \
python3 -m component_method.web_profile \
  --profile component-method-web \
  --dsh-home /tmp/cm-dsh-home

DSH_HOME=/tmp/cm-dsh-home \
PATH="$NODE24/bin:$PATH" \
COMPONENT_METHOD_RUN_ROOT=/path/to/work \
node dsh/node_modules/.bin/dsh \
  --profile component-method-web \
  --patch dsh/profiles/component-method-web/cordis.patch.yml \
  --host 127.0.0.1 --port 3080 --no-open
```

无模型验收：

```bash
PATH="$NODE24/bin:$PATH" PYTHONPATH=src python3 tools/verify_dsh_console.py
```

详细说明见 `dsh/plugins/component-method-console/README.md`。

## Docker 运行

仓库提供 `docker/` 运行镜像和 `tools/docker_*.sh` 启动脚本。默认方式是
**单应用容器 + 宿主机 Docker socket + 仓库同路径 bind mount**：

```bash
cd /home/luoyexx/project/harness/common-component-extraction-method
./tools/docker_up.sh -d
docker logs component-method-console 2>&1 | grep 'dsh web:'
```

打开日志里的完整 token URL。验收：

```bash
./tools/docker_smoke.sh
```

完整说明见 [Docker 运行](docs/docker_deployment.md)。

## 完整性校验

```bash
python tools/verify_release.py
pytest
```

校验器会检查以下内容：

- 最终任务集合严格为 20 个任务；
- 发布组件总数为 486，最终选择总数为 63；
- 直接基线和组件方法通过数分别为 6 和 10；
- 两个正式重跑任务使用正确的 `task_02` 结果；
- 文件清单和 SHA-256 哈希完整一致；
- 不包含原始模型轨迹、检查点、运行日志、符号链接、工作区绝对路径或凭证。

## 制品完整性

`config/` 中的流水线提示词和 `offline_artifacts/` 中的组件说明属于实验输入或冻结制品，其内容由文件清单和 SHA-256 哈希约束。
