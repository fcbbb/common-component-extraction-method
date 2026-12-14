#!/usr/bin/env python3
"""Verify the DSH Component Method console without a browser.

The check is end-to-end but model-free:

1. prepare a disposable ``DSH_HOME`` with the ``web`` profile template;
2. symlink the Component Method plugins with ``component_method.web_profile``;
3. compose the profile with ``--dump-config`` and look for the console row;
4. boot ``dsh --profile component-method-web`` on an ephemeral loopback port;
5. use the printed token URL and its cookie to check the shell HTML, the
   console client bundle, and the ``/component-method/api`` routes.

Exit code 0 means every check passed.  The script never calls a model and
never creates a task container.
"""

from __future__ import annotations

import argparse
import http.cookiejar
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request


REPOSITORY = Path(__file__).resolve().parents[1]
DSH_ROOT = REPOSITORY / "dsh"
PROFILE = "component-method-web"
PATCH = DSH_ROOT / "profiles" / PROFILE / "cordis.patch.yml"
PINNED_NODE = "24.9.0"
CONSOLE_ID = "@component-method/dsh-console"
CONSOLE_CLIENT = "plugins/??" + CONSOLE_ID + "/client.js"


def node_binary() -> Path:
    configured = os.environ.get("COMPONENT_DSH_NODE_BIN")
    if configured:
        candidate = Path(configured).expanduser().resolve()
    else:
        found = shutil.which("node")
        if found is None:
            raise RuntimeError(
                f"node was not found; install Node.js {PINNED_NODE} or set COMPONENT_DSH_NODE_BIN"
            )
        candidate = Path(found).resolve()
    completed = subprocess.run(
        [str(candidate), "--version"], capture_output=True, text=True, timeout=15
    )
    version = completed.stdout.strip().removeprefix("v")
    if completed.returncode != 0 or version != PINNED_NODE:
        raise RuntimeError(
            f"node must be {PINNED_NODE}; {candidate} reports {version or 'error'}"
        )
    return candidate


def write_fixture(root: Path) -> Path:
    work = root / "work"
    task = work / "tasks" / "demo_task"
    (task / "inputs").mkdir(parents=True, exist_ok=True)
    (task / "outputs" / "full_library").mkdir(parents=True, exist_ok=True)
    (task / "runs" / "demo_task" / "review_v1").mkdir(parents=True, exist_ok=True)
    (task / "task_attempts" / "task_01").mkdir(parents=True, exist_ok=True)
    (task / "summary.json").write_text(
        json.dumps({"status": "completed", "updated_at": "2026-12-09T00:00:00Z"}) + "\n",
        encoding="utf-8",
    )
    (task / "inputs" / "focus_context_packets.json").write_text(
        json.dumps({"packets": [{"packet_id": "p1"}, {"packet_id": "p2"}]}) + "\n",
        encoding="utf-8",
    )
    (task / "inputs" / "frozen_components.json").write_text(
        json.dumps({"components": [{"component_id": "c1"}, {"component_id": "c2"}]}) + "\n",
        encoding="utf-8",
    )
    (task / "outputs" / "full_library" / "manifest.json").write_text(
        json.dumps({"components": [{"component_id": "c1"}, {"component_id": "c2"}]}) + "\n",
        encoding="utf-8",
    )
    (task / "runs" / "demo_task" / "review_v1" / "summary.json").write_text(
        json.dumps({"status": "completed", "results": []}) + "\n",
        encoding="utf-8",
    )
    (task / "task_attempts" / "task_01" / "run_manifest.json").write_text(
        json.dumps({"status": "Submitted", "session_id": "s-demo"}) + "\n",
        encoding="utf-8",
    )
    return work


def base_environment(node: Path, work: Path) -> dict[str, str]:
    env = os.environ.copy()
    env["PATH"] = f"{node.parent}:{env.get('PATH', '')}"
    env["DSH_TELEMETRY_MODE"] = "DISABLED"
    env["COMPONENT_DSH_NODE_BIN"] = str(node)
    env["COMPONENT_DSH_METHOD_ROOT"] = str(REPOSITORY)
    env["COMPONENT_METHOD_RUN_ROOT"] = str(work)
    env["COMPONENT_METHOD_RELEASE_ROOT"] = str(REPOSITORY.parent)
    # The console boot never calls the model; these values only satisfy the
    # profile schema expressions.
    env.setdefault("COMPONENT_DSH_MODEL", "dummy")
    env.setdefault("OPENAI_BASE_URL", "http://127.0.0.1:1/v1")
    env.setdefault("OPENAI_API_KEY", "dummy")
    env.setdefault("COMPONENT_DSH_REQUEST_TIMEOUT_MS", "600000")
    env.setdefault("COMPONENT_DSH_MAX_RETRIES", "0")
    env.setdefault("COMPONENT_DSH_CONTEXT_WINDOW", "8192")
    env.setdefault("COMPONENT_DSH_MAX_OUTPUT_TOKENS", "1024")
    env.setdefault("COMPONENT_DSH_SYSTEM_PROMPT", "console verification")
    return env


def dump_config(node: Path, dsh_home: Path, env: dict[str, str]) -> str:
    dsh_bin = DSH_ROOT / "node_modules" / ".bin" / "dsh"
    completed = subprocess.run(
        [
            str(dsh_bin),
            "--profile",
            PROFILE,
            "--patch",
            str(PATCH),
            "--dump-config",
        ],
        cwd=DSH_ROOT,
        env={**env, "DSH_HOME": str(dsh_home)},
        capture_output=True,
        text=True,
        timeout=120,
    )
    if completed.returncode != 0:
        detail = (completed.stderr or completed.stdout).strip()
        raise RuntimeError(f"--dump-config failed: {detail}")
    if CONSOLE_ID not in completed.stdout:
        raise RuntimeError("--dump-config did not compose the console plugin row")
    return completed.stdout


def boot_web(node: Path, dsh_home: Path, env: dict[str, str], log_path: Path):
    dsh_bin = DSH_ROOT / "node_modules" / ".bin" / "dsh"
    log = log_path.open("w", encoding="utf-8")
    process = subprocess.Popen(
        [
            str(dsh_bin),
            "--profile",
            PROFILE,
            "--patch",
            str(PATCH),
            "--host",
            "127.0.0.1",
            "--port",
            "0",
            "--no-open",
        ],
        cwd=DSH_ROOT,
        env={**env, "DSH_HOME": str(dsh_home)},
        stdout=log,
        stderr=subprocess.STDOUT,
        text=True,
    )
    deadline = time.monotonic() + 45
    pattern = re.compile(r"dsh web: (http://127\.0\.0\.1:\d+/\?token=[A-Za-z0-9_-]+)")
    while time.monotonic() < deadline:
        if process.poll() is not None:
            log.close()
            detail = log_path.read_text(encoding="utf-8", errors="replace")
            raise RuntimeError(f"dsh web exited before printing its URL:\n{detail}")
        text = log_path.read_text(encoding="utf-8", errors="replace")
        match = pattern.search(text)
        if match:
            return process, log, match.group(1)
        time.sleep(0.2)
    process.kill()
    log.close()
    raise RuntimeError("timed out waiting for the dsh web URL")


def open_with_cookie(url: str) -> tuple[urllib.request.OpenerDirector, str, str]:
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    with opener.open(url, timeout=30) as response:
        body = response.read().decode("utf-8", errors="replace")
        final_url = response.geturl()
    return opener, body, final_url


def get(opener: urllib.request.OpenerDirector, url: str) -> tuple[int, str]:
    try:
        with opener.open(url, timeout=30) as response:
            return response.status, response.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", errors="replace")


def boot_graph(index: str) -> dict | None:
    marker = 'globalThis["__DSH_BOOT__"] = '
    start = index.find(marker)
    if start < 0:
        return None
    try:
        value, _ = json.JSONDecoder().raw_decode(index[start + len(marker):])
    except json.JSONDecodeError:
        return None
    return value if isinstance(value, dict) else None


def check(condition: bool, message: str, checks: list[dict[str, object]]) -> None:
    checks.append({"check": message, "ok": bool(condition)})
    if not condition:
        raise AssertionError(message)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--keep", action="store_true", help="keep the temporary DSH_HOME and fixture")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args(argv)

    checks: list[dict[str, object]] = []
    root = Path(tempfile.mkdtemp(prefix="cm-console-verify-"))
    dsh_home = root / "dsh_home"
    log_path = root / "dsh-web.log"
    process = None
    log = None
    try:
        node = node_binary()
        work = write_fixture(root)
        env = base_environment(node, work)

        sys.path.insert(0, str(REPOSITORY / "src"))
        from component_method.web_profile import prepare_web_profile

        prepared = prepare_web_profile(
            dsh_root=DSH_ROOT,
            dsh_home=dsh_home,
            profile=PROFILE,
            template="web",
        )
        check(
            CONSOLE_ID in prepared["plugins"],
            "web profile links the console plugin",
            checks,
        )
        check(
            Path(prepared["manifest"]).is_file(),
            "web profile manifest exists",
            checks,
        )

        dump_config(node, dsh_home, env)
        check(True, "--dump-config composes @component-method/dsh-console", checks)

        process, log, token_url = boot_web(node, dsh_home, env, log_path)
        check(True, f"dsh web printed {token_url.split('?')[0]}", checks)

        opener, index, final_url = open_with_cookie(token_url)
        check("__DSH_BOOT__" in index, "index.html contains __DSH_BOOT__", checks)
        check(
            CONSOLE_ID in index,
            "boot roster contains the console client",
            checks,
        )

        graph = boot_graph(index)
        check(graph is not None, "boot roster is parseable JSON", checks)
        entries = {
            entry.get("id"): entry
            for entry in graph.get("entries", [])
            if isinstance(entry, dict) and isinstance(entry.get("id"), str)
        }
        console_entry = entries.get(CONSOLE_ID)
        check(console_entry is not None, "boot roster has a console entry", checks)
        missing = [
            dependency
            for dependency in console_entry.get("inject", [])
            if dependency not in entries
        ]
        check(
            not missing,
            f"console client dependencies are in the boot roster (missing: {missing})",
            checks,
        )

        match = re.search(r'"url":"(plugins/\?\?[^"]*component-method[^"]*)"', index)
        check(match is not None, "boot roster exposes the console client bundle URL", checks)
        client_url = final_url.split("/?")[0].rstrip("/") + "/" + match.group(1)
        status, client = get(opener, client_url)
        check(status == 200, f"console client bundle returns 200 (got {status})", checks)
        check(
            "window.__ModuleLoader__.load" in client,
            "console client bundle registers through __ModuleLoader__",
            checks,
        )
        check(
            CONSOLE_ID in client,
            "console client bundle carries its package id",
            checks,
        )

        base = final_url.split("/?")[0].rstrip("/")
        status, health = get(opener, f"{base}/component-method/api/health")
        check(status == 200, f"/component-method/api/health returns 200 (got {status})", checks)
        check(json.loads(health).get("ok") is True, "health payload reports ok", checks)

        status, tasks = get(opener, f"{base}/component-method/api/tasks")
        check(status == 200, f"/component-method/api/tasks returns 200 (got {status})", checks)
        payload = json.loads(tasks)
        check(
            any(task.get("taskId") == "demo_task" for task in payload.get("tasks", [])),
            "task list exposes the fixture task",
            checks,
        )

        status, detail = get(opener, f"{base}/component-method/api/tasks/demo_task")
        check(status == 200, f"task detail returns 200 (got {status})", checks)
        detail_payload = json.loads(detail)
        check(detail_payload.get("packetCount") == 2, "task detail reports packet count", checks)
        check(detail_payload.get("componentCount") == 2, "task detail reports component count", checks)

        status, components = get(opener, f"{base}/component-method/api/components")
        check(status == 200, f"/component-method/api/components returns 200 (got {status})", checks)
        components_payload = json.loads(components)
        check(
            components_payload.get("total") == 2,
            "component list exposes the fixture components",
            checks,
        )

        status, session = get(opener, f"{base}/component-method/api/sessions/s-demo/result")
        check(status == 200, f"session result returns 200 (got {status})", checks)
        session_payload = json.loads(session)
        check(session_payload.get("taskId") == "demo_task", "session result identifies the fixture task", checks)
        check(session_payload.get("status") == "Submitted", "session result carries the run status", checks)

        status, runtime = get(opener, f"{base}/component-method/api/runtime")
        check(status == 200, f"/component-method/api/runtime returns 200 (got {status})", checks)
        runtime_payload = json.loads(runtime)
        check(runtime_payload.get("plugin") == CONSOLE_ID, "runtime reports the console plugin", checks)
        check(runtime_payload.get("node", "").startswith("v"), "runtime reports a node version", checks)

        result = {"ok": True, "root": str(root), "checks": checks}
        if args.json:
            print(json.dumps(result, ensure_ascii=False, indent=2))
        else:
            for row in checks:
                print(f"PASS {row['check']}")
            print(f"PASS dsh console verification ({len(checks)} checks)")
        return 0
    except Exception as exc:  # noqa: BLE001 - reported to the operator
        result = {"ok": False, "root": str(root), "checks": checks, "error": str(exc)}
        if args.json:
            print(json.dumps(result, ensure_ascii=False, indent=2))
        else:
            for row in checks:
                print(f"PASS {row['check']}")
            print(f"FAIL {exc}", file=sys.stderr)
        return 1
    finally:
        if process is not None and process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=5)
        if log is not None:
            log.close()
        if not args.keep:
            shutil.rmtree(root, ignore_errors=True)
        else:
            print(f"kept: {root}", file=sys.stderr)


if __name__ == "__main__":
    raise SystemExit(main())