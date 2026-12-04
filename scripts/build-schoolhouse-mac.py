#!/usr/bin/env python3
"""Build the Schoolhouse macOS desktop app and standalone CLI from this HumanLayer checkout."""
import argparse
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import tempfile
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
NATIVE = ROOT / "apps/riptide-native"
UI = ROOT / "apps/riptide-ui"
DAEMON = ROOT / "apps/riptide-daemon"
CACHE = Path.home() / "Library/Caches/Schoolhouse-HumanLayer"
PRODUCT = "HumanLayer Schoolhouse"
SCHEME = "humanlayer-schoolhouse"
PORTS = {"app": 8447, "cloud": 8443, "api": 8444, "sync": 8445}


def root_host(value):
    parts = urlsplit(value)
    if (parts.scheme != "https" or not re.fullmatch(r"[a-zA-Z0-9.-]+", parts.netloc)
            or parts.path not in ("", "/") or parts.query or parts.fragment):
        raise argparse.ArgumentTypeError("use an HTTPS root domain without a port, path or credentials")
    return parts.hostname


def checkout_workos_client_id():
    dotenv = ROOT / ".env"
    if not dotenv.is_file():
        return None
    # Parse the file as data. Only the public ID crosses into the build configuration.
    reader = (
        "const { parseEnv } = require('node:util');"
        "const { readFileSync } = require('node:fs');"
        "process.stdout.write(parseEnv(readFileSync(process.argv[1], 'utf8')).WORKOS_CLIENT_ID ?? '');"
    )
    return subprocess.check_output(["node", "-e", reader, str(dotenv)], text=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root-url", required=True, type=root_host,
                        help="HTTPS base domain, e.g. https://humanlayer.example.org")
    parser.add_argument("--layout", choices=["ports", "subdomains"], default="subdomains",
                        help="subdomains (app, cloud, api, sync) or the Schoolhouse tailnet ports")
    parser.add_argument("--workos-client-id", default=os.environ.get("SCHOOLHOUSE_WORKOS_CLIENT_ID"),
                        help="public WorkOS client ID (defaults to SCHOOLHOUSE_WORKOS_CLIENT_ID, then WORKOS_CLIENT_ID in the root .env)")
    parser.add_argument("--print-config", action="store_true", help="show the public build settings and exit")
    args = parser.parse_args()
    if args.workos_client_id is None:
        try:
            args.workos_client_id = checkout_workos_client_id()
        except (OSError, subprocess.CalledProcessError):
            parser.error("reading the root .env requires Node.js with util.parseEnv; alternatively pass --workos-client-id")
    if not args.workos_client_id:
        parser.error("set WORKOS_CLIENT_ID in the root .env, export SCHOOLHOUSE_WORKOS_CLIENT_ID, or pass --workos-client-id")
    if not re.fullmatch(r"client_[a-zA-Z0-9]+", args.workos_client_id):
        parser.error("expected a public WorkOS client ID starting with client_")
    origins = {
        service: (f"https://{args.root_url}:{port}" if args.layout == "ports"
                  else f"https://{service}.{args.root_url}")
        for service, port in PORTS.items()
    }
    print(json.dumps({**origins, "workosClientId": args.workos_client_id,
                      "redirectUri": f"{SCHEME}://oauth/callback"}, indent=2), flush=True)
    if args.print_config:
        return
    if platform.system() != "Darwin":
        parser.error("build on macOS with the Command Line Tools installed")
    config = json.loads((NATIVE / "tauri.conf.json").read_text())
    version = config["version"]
    env = dict(os.environ)
    env["PATH"] = os.pathsep.join([str(ROOT / ".git/local-tools/node_modules/.bin"),
                                   str(Path.home() / ".cargo/bin"), env["PATH"]])
    bun = shutil.which("bun", path=env["PATH"])
    expected = json.loads((ROOT / "package.json").read_text())["packageManager"]
    if not bun or "bun@" + subprocess.check_output([bun, "--version"], text=True).strip() != expected:
        parser.error(f"install {expected} and run bun install --frozen-lockfile in the repository")
    env.update(BUILD_TYPE="local", BUILD_VERSION=version, NODE_ENV="production",
               VITE_PUBLIC_BUILD_TYPE="local", VITE_PUBLIC_REMOTE_DAEMON_BUILD_TYPE="local",
               VITE_PUBLIC_BUILD_VERSION=version, VITE_PUBLIC_DAEMON_VERSION=version,
               VITE_PUBLIC_DEEP_LINK_SCHEME=SCHEME, VITE_PUBLIC_WORKOS_CLIENT_ID=args.workos_client_id,
               VITE_PUBLIC_DEVSTACK_ID="", VITE_PUBLIC_DEVSTACK_COLOR="",
               VITE_PUBLIC_DEVSTACK_OVERRIDE_DEFAULT_CLAUDE_MODEL="", VITE_PUBLIC_POSTHOG_KEY="",
               VITE_PUBLIC_SENTRY_DSN="", RIPTIDE_DAEMON_SENTRY_DSN="", RIPTIDE_NATIVE_SENTRY_DSN="",
               RIPTIDE_NATIVE_SELF_HOSTED="1", SENTRY_AUTH_TOKEN="", CARGO_TARGET_DIR=str(CACHE / "cargo-target"),
               CARGO_NET_GIT_FETCH_WITH_CLI="true")
    if "--max-old-space-size" not in env.get("NODE_OPTIONS", ""):
        env["NODE_OPTIONS"] = (env.get("NODE_OPTIONS", "") + " --max-old-space-size=8192").strip()
    for service, origin in origins.items():
        key = service.upper() + "_ORIGIN"
        env["RIPTIDE_DAEMON_" + key] = origin
        env["VITE_PUBLIC_" + ("RIPTIDE_" if service == "api" else "") + key] = origin

    def run(argv, cwd):
        subprocess.run(argv, cwd=cwd, env=env, check=True)

    # Stage the native project so a rebuild cannot reuse a vendor daemon or overwrite a dev build.
    with tempfile.TemporaryDirectory(prefix="schoolhouse-native-") as tmp:
        stage = Path(tmp)
        for name in ("src", "icons", "capabilities"):
            shutil.copytree(NATIVE / name, stage / name)
        for name in ("Cargo.toml", "Cargo.lock", "build.rs", "Info.plist", "entitlements.plist"):
            shutil.copy2(NATIVE / name, stage / name)
        config.update(productName=PRODUCT, identifier="world.schoolhouse.humanlayer")
        config["build"] = {"frontendDist": "frontend"}
        config["app"]["windows"][0]["title"] = PRODUCT
        config["bundle"].update(targets=["app"], createUpdaterArtifacts=False)
        config["bundle"]["macOS"]["signingIdentity"] = "-"
        config["plugins"]["deep-link"]["desktop"]["schemes"] = [SCHEME]
        config["plugins"]["updater"]["endpoints"] = []
        (stage / "tauri.conf.json").write_text(json.dumps(config))
        (stage / "bin").mkdir()
        env["RIPTIDE_DAEMON_OUTFILE"] = str(stage / "bin/riptided")

        run([bun, "run", "build.ts"], DAEMON)
        run([UI / "node_modules/.bin/vite", "build", "--outDir", stage / "frontend"], UI)
        run([NATIVE / "node_modules/.bin/tauri", "build", "--bundles", "app"], stage)
        bundle = Path(env["CARGO_TARGET_DIR"]) / "release/bundle/macos" / (PRODUCT + ".app")
        run(["codesign", "--verify", "--deep", "--strict", bundle], stage)
        cli = bundle.parent / "humanlayer-schoolhouse"
        with tempfile.TemporaryDirectory(dir=cli.parent) as cli_stage:
            executable = Path(cli_stage) / cli.name
            run([bun, "--no-env-file", "build.ts", "--schoolhouse-outfile", executable], ROOT / "apps/cli")
            run(["codesign", "--force", "--sign", "-", executable], stage)
            run(["codesign", "--verify", "--strict", executable], stage)
            run([executable, "--version"], stage)
            executable.replace(cli)
        print(f"Built {bundle}\nBuilt {cli}")


if __name__ == "__main__":
    main()
