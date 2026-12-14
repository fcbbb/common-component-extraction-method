"""Prepare a DSH_HOME profile for the Component Method Web console.

The Web surface is the official ``web`` profile template (``dsh-base +
dsh-web-app``).  This helper initializes that profile in a caller-owned
``DSH_HOME`` and symlinks the repository's ``dsh/plugins/*`` packages into the
profile's ``node_modules/@component-method`` directory, so the Loader can
resolve the common-component plugin (and any future Web-only plugin) from the
profile.

It is the Web counterpart of ``DshHeadlessBackend._ensure_profile`` and is
intentionally framework-free: callers pass the DSH root, home, profile name,
and template.
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

from component_method.agent_runtime.dsh_headless import PLUGIN_PACKAGES


# The console package is Web-only: it has no ``dist/index.js`` host bundle, so
# it is deliberately kept out of the headless ``PLUGIN_PACKAGES`` table.  The
# Web profile needs it, the headless profiles do not.
WEB_PLUGIN_PACKAGES = {
    **PLUGIN_PACKAGES,
    "component-method-console": "@component-method/dsh-console",
}

DEFAULT_PROFILE = "component-method-web"
DEFAULT_TEMPLATE = "web"


def repository_root() -> Path:
    return Path(__file__).resolve().parents[2]


def _node_binary(environment: dict[str, str]) -> Path:
    configured = environment.get("COMPONENT_DSH_NODE_BIN")
    if configured:
        return Path(configured).expanduser().resolve()
    found = shutil.which("node", path=environment.get("PATH"))
    if found is None:
        raise RuntimeError(
            "node was not found; install Node.js 24.9.0 or set COMPONENT_DSH_NODE_BIN"
        )
    return Path(found).resolve()


def _dsh_binary(dsh_root: Path) -> Path:
    return dsh_root / "node_modules" / ".bin" / "dsh"


def _initialize_profile(
    *,
    dsh_root: Path,
    dsh_home: Path,
    profile: str,
    template: str,
    timeout: float = 120.0,
) -> Path:
    manifest = dsh_home / "profiles" / profile / "package.json"
    if manifest.is_file():
        return manifest

    dsh_bin = _dsh_binary(dsh_root)
    if not dsh_bin.is_file():
        raise RuntimeError(f"DSH executable is missing: {dsh_bin}")

    environment = os.environ.copy()
    node = _node_binary(environment)
    environment["PATH"] = f"{node.parent}:{environment.get('PATH', '')}"
    environment["DSH_HOME"] = str(dsh_home)
    environment["DSH_TELEMETRY_MODE"] = "DISABLED"

    completed = subprocess.run(
        [
            str(dsh_bin),
            "--profile",
            profile,
            "--from-default-profile",
            template,
            "--dump-config",
        ],
        cwd=dsh_root,
        env=environment,
        capture_output=True,
        text=True,
        timeout=timeout,
    )
    if completed.returncode != 0 or not manifest.is_file():
        detail = (completed.stderr or completed.stdout).strip() or "profile was not created"
        raise RuntimeError(f"could not initialize DSH profile {profile!r}: {detail}")
    return manifest


def _link_plugins(dsh_root: Path, manifest: Path, packages: dict[str, str]) -> list[str]:
    plugin_root = manifest.parent / "node_modules" / "@component-method"
    linked: list[str] = []
    for folder, package in sorted(packages.items()):
        source = (dsh_root / "plugins" / folder).resolve()
        if not source.is_dir():
            raise RuntimeError(f"DSH plugin source is missing: {source}")
        destination = plugin_root / package.split("/")[-1]
        if destination.is_symlink():
            if destination.resolve() != source:
                raise RuntimeError(
                    f"DSH profile plugin link points elsewhere: {destination}"
                )
            linked.append(package)
            continue
        if destination.exists():
            raise RuntimeError(
                f"DSH profile plugin path is not a symlink: {destination}"
            )
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.symlink_to(source, target_is_directory=True)
        linked.append(package)
    return linked


def _validate_console(dsh_root: Path) -> None:
    console = dsh_root / "plugins" / "component-method-console"
    for relative in ("src/index.js", "src/client/index.js", "package.json"):
        path = console / relative
        if not path.is_file():
            raise RuntimeError(f"console plugin file is missing: {path}")


def prepare_web_profile(
    *,
    dsh_root: Path | None = None,
    dsh_home: Path | None = None,
    profile: str = DEFAULT_PROFILE,
    template: str = DEFAULT_TEMPLATE,
) -> dict[str, object]:
    """Initialize the Web profile and link every Component Method plugin."""
    dsh_root = (dsh_root or repository_root() / "dsh").resolve()
    if dsh_home is None:
        configured = os.environ.get("DSH_HOME")
        dsh_home = Path(configured).expanduser() if configured else repository_root() / "work" / "_dsh_home"
    dsh_home = Path(dsh_home).expanduser().resolve()

    _validate_console(dsh_root)
    manifest = _initialize_profile(
        dsh_root=dsh_root,
        dsh_home=dsh_home,
        profile=profile,
        template=template,
    )
    linked = _link_plugins(dsh_root, manifest, WEB_PLUGIN_PACKAGES)
    return {
        "dshRoot": str(dsh_root),
        "dshHome": str(dsh_home),
        "profile": profile,
        "template": template,
        "manifest": str(manifest),
        "plugins": linked,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--profile", default=DEFAULT_PROFILE)
    parser.add_argument("--template", default=DEFAULT_TEMPLATE)
    parser.add_argument("--dsh-home", type=Path)
    parser.add_argument("--dsh-root", type=Path)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args(argv)

    try:
        result = prepare_web_profile(
            dsh_root=args.dsh_root,
            dsh_home=args.dsh_home,
            profile=args.profile,
            template=args.template,
        )
    except (OSError, RuntimeError, subprocess.SubprocessError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    else:
        print(f"profile: {result['manifest']}")
        print(f"plugins: {', '.join(result['plugins'])}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())