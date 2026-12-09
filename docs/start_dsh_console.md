# 从零启动 DSH Web 控制台

本文从一台干净的机器开始，启动本项目的 DSH Web UI（含 `Pipeline` 页签）。
只启动 UI 不需要 Docker 和模型；要真正跑任务才需要 Docker、任务镜像和模型凭证。

---

## 0. 你需要什么

| 依赖 | 版本 | 用途 |
| --- | --- | --- |
| Python | 3.12 | 项目后端、profile 准备 |
| Node.js | **24.9.0** | DSH 运行时（必须精确匹配） |
| Git | 任意 | 拉取仓库 |
| Docker | 任意较新版本 | 仅跑任务时需要 |
| 模型 API | OpenAI-compatible | 仅让 Agent 真正工作时需要 |

> DSH 版本固定为 `0.2.2-rc.1`，Node 固定为 `24.9.0`；不要用 `latest`。

---

## 1. 安装项目 Python 依赖

```bash
cd /path/to/common-component-extraction-method

python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -e '.[embeddings,test]'
```

只启动 UI 时，`src/` 已足够；但建议一次性装好，后面跑任务不用再补。

---

## 2. 安装 Node 24.9.0 和 DSH

```bash
# 如果使用 nvm
nvm install 24.9.0
nvm use 24.9.0
node --version     # 必须是 v24.9.0

cd dsh
npm ci
npm run build
cd ..
```

检查：

```bash
test -x dsh/node_modules/.bin/dsh && echo "dsh ok"
```

> 如果 `npm ci` 因为新增 workspace 包报 lockfile 不一致，改用 `npm install` 一次，
> 然后重新 `npm run build`。

---

## 3. 配置模型（可选）

只启动 UI、只看历史任务时，可以跳过。

需要让 Agent 真正调用模型时：

```bash
cp .env.example .env
# 编辑 .env：
#   OPENAI_API_BASE=...
#   OPENAI_API_KEY=...
#   MODEL_NAME=...
set -a
. ./.env
set +a

# Web profile 使用 OPENAI_BASE_URL / COMPONENT_DSH_MODEL 这两个名字
export OPENAI_BASE_URL="$OPENAI_API_BASE"
export COMPONENT_DSH_MODEL="$MODEL_NAME"
```

不要把 `.env` 提交到 Git。

---

## 4. 一键启动（推荐）

仓库里已经提供了启动脚本：

```bash
./tools/start_dsh_console.sh
```

它会自动：

1. 找到 Node 24.9.0；
2. 读取 `.env`；
3. 准备 `DSH_HOME` profile（`work/dsh_web_home`）；
4. 软链 `dsh/plugins/*`；
5. 启动 `dsh web`。

常用参数：

```bash
./tools/start_dsh_console.sh --port 8080 --open
./tools/start_dsh_console.sh --run-root /path/to/work
./tools/start_dsh_console.sh --dsh-home /tmp/cm-dsh-home
./tools/start_dsh_console.sh --host 127.0.0.1
```

启动成功后会打印：

```text
dsh web: http://127.0.0.1:3080/?token=...
```

**把这个完整 URL（含 token）复制到浏览器打开。** 直接打开 `http://127.0.0.1:3080/`
会提示需要认证；token URL 会设置 cookie 并跳转。

---

## 5. 手动启动（等价步骤）

如果你不想用脚本：

```bash
cd /path/to/common-component-extraction-method

# Node
export NODE24="$HOME/.nvm/versions/node/v24.9.0/bin"
export PATH="$NODE24:$PATH"
node --version    # v24.9.0

# 模型（可选）
if [ -f .env ]; then set -a; . ./.env; set +a; fi
export OPENAI_BASE_URL="${OPENAI_API_BASE:-http://127.0.0.1:1/v1}"
export COMPONENT_DSH_MODEL="${MODEL_NAME:-dummy}"

# 路径
export PYTHONPATH="$PWD/src"
export DSH_HOME="$PWD/work/dsh_web_home"
export COMPONENT_METHOD_RUN_ROOT="$PWD/work"
export COMPONENT_DSH_METHOD_ROOT="$PWD"
export COMPONENT_DSH_NODE_BIN="$NODE24/node"
export COMPONENT_DSH_PYTHON_BIN="$PWD/.venv/bin/python"
export DSH_TELEMETRY_MODE=DISABLED

# 准备 profile
"$COMPONENT_DSH_PYTHON_BIN" -m component_method.web_profile \
  --profile component-method-web \
  --dsh-home "$DSH_HOME"

# 启动
"$PWD/dsh/node_modules/.bin/dsh" \
  --profile component-method-web \
  --patch "$PWD/dsh/profiles/component-method-web/cordis.patch.yml" \
  --host 127.0.0.1 \
  --port 3080 \
  --no-open
```

注意：

- 不要写成 `dsh ... web ...`；自定义 profile 已经包含 `dsh-web-app`，直接传
  `--host/--port/--no-open` 即可。
- `--host` 必须是具体的本地 IP（`127.0.0.1` 或本机网卡 IP）；DSH 拒绝 `0.0.0.0`。
- `--port 0` 让操作系统分配端口，适合临时使用。

---

## 6. 打开 UI 后怎么用

1. 浏览器打开打印出的 token URL；
2. 用以下任意方式打开 **`Pipeline`** 页签：
   - 左侧栏底部 **`CM`** 按钮；
   - 右侧栏顶部 **`+`** 菜单 → **Pipeline**；
   - 快捷键 **`Ctrl+Alt+M`**（macOS 为 `Cmd+Alt+M`）；
3. 右侧栏会展开并显示 **`Pipeline`** 页签；

> 如果你还停留在欢迎页（没有打开任何 session），`CM` 会先尝试创建一个 session
> 并打开它。若自动创建失败，先在 DSH 里点 **New session/新建会话**，再点 `CM`。
> `Pipeline` 是 session 级右侧栏页签，必须有当前 session 才能显示。
4. `Pipeline` 页签会列出：
   ```text
   $COMPONENT_METHOD_RUN_ROOT/tasks/<task_id>/
   ```
   下的任务；
5. 点击任务，可以看到：
   - packet 数、组件数、library 状态；
   - review / retrieval / task 的 run 列表；
   - `Summary` JSON；
6. 页面底部有 **Trigger block**：
   - 选择 `prepare/build/audit/publish/retrieval/task`；
   - 点击 `Run`；
   - 日志会按 job 轮询显示；
7. 设置页 → **Component Method** 可以看到：
   - Node/DSH 版本；
   - release root / run root / method root。

> 如果 `Pipeline` 页签是空的：`COMPONENT_METHOD_RUN_ROOT` 下还没有 `tasks/`，
> 或者路径指错了。

---

## 7. 先创建一个任务（可选）

`Pipeline` 页签只展示已经存在的任务工作区。第一次使用可以先准备一个：

```bash
. .venv/bin/activate
python tools/prepare_workspace.py \
  --task elastic__curator-1175 \
  --materialize-sources
```

这会在 `work/tasks/elastic__curator-1175/` 下生成工作区。
然后你可以：

- 在 UI 的 `Pipeline` 页签里点 `Run`；
- 或者用命令行：
  ```bash
  python -m component_method.workflow.run_batch \
    --task elastic__curator-1175 \
    --blocks prepare,build \
    --no-report
  ```

真正跑 `retrieval` / `task` 时需要：

- Docker daemon 可用；
- 对应的任务镜像；
- 模型凭证。

只启动 UI 时不需要这些。

---

## 8. 无模型自检

不需要 Docker、不需要模型：

```bash
PATH="$HOME/.nvm/versions/node/v24.9.0/bin:$PATH" \
PYTHONPATH=src \
.venv/bin/python tools/verify_dsh_console.py
```

期望最后一行：

```text
PASS dsh console verification (all checks)
```

它会在临时目录里创建 profile 和 fixture，启动一次 `dsh web`，检查：

- profile 软链；
- `--dump-config`；
- 首页 `__DSH_BOOT__`；
- console client bundle；
- `/health`、`/tasks`、`/tasks/:id`、`/sessions/:id/result`、`/runtime`。

---

## 9. 常见问题

### `node` 版本不对

```bash
node --version
# 必须 v24.9.0
export PATH="$HOME/.nvm/versions/node/v24.9.0/bin:$PATH"
```

### `dsh: profile "component-method-web" does not exist`

先运行：

```bash
.venv/bin/python -m component_method.web_profile \
  --profile component-method-web \
  --dsh-home work/dsh_web_home
```

### `dsh is not installed`

```bash
cd dsh && npm ci && npm run build && cd ..
```

### 端口被占用

```bash
./tools/start_dsh_console.sh --port 8081
```

### 打开根 URL 提示 authentication required

必须使用启动时打印的 **带 token 的完整 URL**；token 会设置 cookie。

### `Pipeline` 页签为空

检查：

```bash
echo "$COMPONENT_METHOD_RUN_ROOT"
ls "$COMPONENT_METHOD_RUN_ROOT/tasks"
```

### 新建会话失败：`Unknown agent preset: standard`

Web profile 的 `standard` preset 会挂载 `tool-ask-user`，它依赖 `user-questions`
服务。**不要**在 `dsh/profiles/component-method-web/cordis.patch.yml` 里禁用
`user-questions`，否则新建会话会失败。当前仓库的 profile 已经保留该行。

另外确认模型环境已经加载：

```bash
echo "$OPENAI_API_KEY" | wc -c
echo "$OPENAI_BASE_URL"
echo "$COMPONENT_DSH_MODEL"
```

用 `./tools/start_dsh_console.sh` 启动会自动 source `.env` 并映射变量。

### Trigger block 失败

检查：

- `COMPONENT_DSH_PYTHON_BIN` 是否指向可用的 Python；
- `COMPONENT_DSH_METHOD_ROOT` 是否是仓库根；
- 任务工作区是否已经由 `prepare_workspace.py` 创建；
- 跑 `task` 时 Docker 是否可用。

### 想停止 UI

在启动终端按 `Ctrl+C`。

### 想清空 UI 的 profile 状态

```bash
rm -rf work/dsh_web_home
```

下次启动会重新初始化。

---

## 10. 目录说明

```text
dsh/plugins/component-method-console/   # UI 插件（host + client）
dsh/profiles/component-method-web/      # Web profile
src/component_method/web_profile.py     # profile 准备
tools/start_dsh_console.sh              # 一键启动
tools/verify_dsh_console.py             # 无模型验收
work/dsh_web_home/                      # UI 自己的 DSH_HOME（可删除）
work/tasks/                             # Pipeline 页签读的任务目录
```