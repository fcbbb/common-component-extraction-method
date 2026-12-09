# Docker 运行 DSH Web 控制台

本文对应 `docker/` 和 `tools/docker_*.sh` 的实现。容器只提供运行时，项目仓库通过 **宿主机绝对路径 = 容器绝对路径** 的 bind mount 挂入；这样流水线传给 Docker daemon 的 `Path(__file__)` 路径在宿主机上仍然有效。

## 前提

- Linux 或 WSL2；
- Docker daemon 可用，当前用户在 `docker` 组，或能访问 socket；
- 仓库根目录有 `.env`（模型配置）；
- 跑完整流水线时，`CM_RELEASE_ROOT` 指向包含 `repository/` 和 `offline_artifacts/` 的目录；
- 只启动 UI 时，不要求 release root 完整。

## 快速启动

```bash
cd /home/luoyexx/project/harness/common-component-extraction-method

# 首次或镜像不存在时会构建；之后直接启动
./tools/docker_up.sh -d

# 查看 token URL
docker logs component-method-console 2>&1 | grep 'dsh web:'
```

浏览器打开日志里的完整 URL，例如：

```text
http://localhost:3080/?token=...
```


## 自定义端口 / 地址

```bash
CM_PORT=8080 ./tools/docker_up.sh -d
CM_PORT=8080 ./tools/docker_smoke.sh
```

远程访问：

```bash
CM_BIND_ADDR=0.0.0.0 \
CM_PORT=3080 \
DSH_PUBLIC_URL=http://192.168.1.20:3080 \
DSH_TRUSTED_HOST=192.168.1.20:3080 \
./tools/docker_up.sh -d
```

`DSH_TRUSTED_HOST` 只在非 loopback 地址访问时需要。

## 验收

```bash
./tools/docker_smoke.sh
```

它会检查：

1. `docker_up.sh -d` 启动；
2. 容器健康状态；
3. token URL；
4. `/component-method/api/health`；
5. `tools/verify_docker_mount.py`：同路径 bind mount + `Path(__file__)` checker 路径；
6. `tools/verify_dsh_console.py`：26 项 UI / API 检查。

成功结尾：

```text
PASS same-path bind mount probe
PASS dsh console verification (26 checks)
PASS docker smoke
```

## 关键环境变量

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `CM_REPO_PATH` | 仓库绝对路径 | wrapper 自动导出 |
| `CM_RELEASE_ROOT` | 仓库父目录 | 完整流水线需包含 `repository/`、`offline_artifacts/` |
| `CM_PORT` | `3080` | 宿主端口 |
| `DSH_WEB_PORT` | `3080` | 容器内端口 |
| `CM_BIND_ADDR` | `127.0.0.1` | 宿主绑定地址 |
| `DSH_PUBLIC_URL` | `http://localhost:${CM_PORT}` | DSH 公布的 URL |
| `DSH_TRUSTED_HOST` | 空 | 非 loopback 访问时设置 |
| `CM_IMAGE_TAG` | `local` | 镜像标签 |
| `CM_BASE_IMAGE` | `python:3.12-slim` | 运行镜像基础镜像 |
| `CM_PIP_INDEX_URL` | `https://pypi.org/simple` | pip 源；国内可设镜像加速 |
| `CM_INSTALL_EMBEDDINGS` | `0` | `1` 时安装 torch / embeddings 依赖 |
| `CM_FORCE_BUILD` | `0` | `1` 强制重新构建镜像 |
| `CM_FORCE_BOOTSTRAP` | `0` | `1` 强制在容器内重建 `dsh/node_modules` |

`.env` 只通过 bind mount 在运行时读取，不进入镜像。

## 目录与脚本

```text
docker/
  Dockerfile.runtime
  entrypoint.sh
  healthcheck.mjs
  requirements-runtime.txt
  requirements-embeddings.txt
  docker-compose.yml
  .dockerignore
tools/
  docker_up.sh
  docker_bootstrap.sh
  docker_smoke.sh
  verify_docker_mount.py
```

## 安全边界

应用容器挂载了 `/var/run/docker.sock`，等价于拥有宿主机 Docker 控制权。只运行可信代码；默认只绑定 `127.0.0.1`。任务容器仍由现有代码创建为 `network=none`、`cap_drop=ALL`、只读挂载，且不注入模型密钥。

## 常见问题

### 镜像构建时访问 Docker Hub / PyPI 超时

基础镜像默认使用本地已有的 `python:3.12-slim`；如需 bookworm：

```bash
CM_BASE_IMAGE=python:3.12-slim-bookworm ./tools/docker_up.sh -d
```

pip 慢时使用镜像：

```bash
CM_PIP_INDEX_URL=https://pypi.tuna.tsinghua.edu.cn/simple ./tools/docker_up.sh -d
```

### `bind source path does not exist`

确认 `CM_REPO_PATH` 是绝对路径且仓库已挂入容器：

```bash
docker compose -f docker/docker-compose.yml exec console \
  python -c "from pathlib import Path; print(Path('$PWD/src').is_dir())"
```

### `permission denied` 访问 docker.sock

```bash
stat -c '%g' /var/run/docker.sock
DOCKER_GID=986 ./tools/docker_up.sh -d
```

### `dsh web` 端口/地址

DSH 不允许 `--host 0.0.0.0`；entrypoint 自动绑定容器非 loopback IPv4，并通过 `--public-url` 公布宿主 URL。

### 容器内没有 `dsh/node_modules`

```bash
./tools/docker_bootstrap.sh
# 或
CM_FORCE_BOOTSTRAP=1 ./tools/docker_up.sh -d
```
