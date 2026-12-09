#!/usr/bin/env python3
"""Prove same-path bind mounts work from inside the console container."""

from __future__ import annotations

import os
from pathlib import Path

import docker


def main() -> int:
    run_root = Path(os.environ["COMPONENT_METHOD_RUN_ROOT"]).resolve()
    probe = run_root / "_mount_probe"
    probe.mkdir(parents=True, exist_ok=True)
    target = probe / "hello.txt"
    target.write_text("same-path-bind-mount-ok\n", encoding="utf-8")

    client = docker.from_env()
    image = os.environ.get("CM_SMOKE_IMAGE", "python:3.12-slim")
    output = client.containers.run(
        image,
        ["cat", str(target)],
        volumes={str(target): {"bind": str(target), "mode": "ro"}},
        network_mode="none",
        entrypoint=[],
        remove=True,
    )
    text = output.decode("utf-8", errors="replace").strip()
    if text != "same-path-bind-mount-ok":
        raise SystemExit(f"unexpected output: {text!r}")

    # Also prove a Path(__file__)-derived checker path is visible to the daemon.
    checker = (
        Path(__file__).resolve().parents[1]
        / "src/component_method/component_build/submission.py"
    )
    if not checker.is_file():
        raise SystemExit(f"checker missing: {checker}")
    output = client.containers.run(
        image,
        ["cat", str(checker)],
        volumes={str(checker): {"bind": str(checker), "mode": "ro"}},
        network_mode="none",
        entrypoint=[],
        remove=True,
    )
    if not output.strip():
        raise SystemExit("checker bind mount returned empty output")

    print("PASS same-path bind mount probe")
    print(f"  run root: {run_root}")
    print(f"  checker:  {checker}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
