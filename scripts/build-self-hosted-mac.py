#!/usr/bin/env python3
"""Build a macOS desktop app and standalone CLI for a self-hosted HumanLayer instance."""
import argparse
from hashlib import sha256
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
CACHE = Path.home() / "Library/Caches/HumanLayer-Self-Hosted"
PRODUCT = "HumanLayer Self-Hosted"
BUNDLE_ID = "dev.humanlayer.selfhosted"
SCHEME = "humanlayer-self-hosted"
PORTS = {"app": 8447, "cloud": 8443, "api": 8444, "sync": 8445}


def root_host(value):
    origin = https_origin(value)
    parts = urlsplit(origin)
    if parts.port is not None:
        raise argparse.ArgumentTypeError("use a root hostname without a port or supply explicit service origins")
    return parts.netloc


def https_origin(value):
    try:
        parts = urlsplit(value)
        if (re.search(r"\s", value) or parts.scheme != "https" or not parts.hostname
                or parts.path not in ("", "/") or parts.query or parts.fragment
                or not re.fullmatch(r"(?:[a-zA-Z0-9.-]+|\[[a-fA-F0-9:.]+\])(?::[0-9]+)?", parts.netloc)
                or parts.port == 0):
            raise ValueError
    except ValueError:
        raise argparse.ArgumentTypeError("use an HTTPS origin without a path, query, fragment or credentials") from None
    return f"https://{parts.netloc.lower()}"


def can_derive_subdomains(host):
    # HTTPS URL parsers interpret a final numeric label as an IPv4 address, including aliases.
    final_label = host.rstrip(".").rsplit(".", 1)[-1]
    return not host.startswith("[") and re.fullmatch(r"[0-9]+|0x[0-9a-f]*", final_label) is None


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
    parser.add_argument("--root-url", type=root_host,
                        help="HTTPS base domain, e.g. https://humanlayer.example.org")
    parser.add_argument("--layout", choices=["ports", "subdomains"], default="subdomains",
                        help="app/cloud/api/sync subdomains or ports 8447/8443/8444/8445 on one host")
    for service in PORTS:
        parser.add_argument(f"--{service}-origin", type=https_origin,
                            help=f"explicit HTTPS origin for the {service} service")
    parser.add_argument("--workos-client-id", default=os.environ.get("WORKOS_CLIENT_ID"),
                        help="public WorkOS client ID (defaults to WORKOS_CLIENT_ID in the shell, then root .env)")
    parser.add_argument("--app-name", default=PRODUCT, help="desktop app name")
    parser.add_argument("--bundle-id", default=BUNDLE_ID, help="macOS bundle identifier")
    parser.add_argument("--deep-link-scheme", default=SCHEME, help="desktop WorkOS callback scheme")
    parser.add_argument("--print-config", action="store_true", help="show the public build settings and exit")
    args = parser.parse_args()
    origins = {service: getattr(args, f"{service}_origin") for service in PORTS}
    if (args.root_url and args.layout == "subdomains" and not all(origins.values())
            and not can_derive_subdomains(args.root_url)):
        parser.error("use a DNS hostname for subdomains, or pass --layout ports or explicit service origins")
    for service, port in PORTS.items():
        if not origins[service]:
            if not args.root_url:
                parser.error("pass --root-url or provide all four explicit service origins")
            origins[service] = (f"https://{args.root_url}:{port}" if args.layout == "ports"
                                else f"https://{service}.{args.root_url}")
    if not args.app_name.strip() or args.app_name in (".", "..") or re.search(r"[/\\:\x00-\x1f]", args.app_name):
        parser.error("expected a macOS app name without path separators or control characters")
    if not re.fullmatch(r"[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+", args.bundle_id):
        parser.error("expected a reverse-DNS bundle identifier")
    if not re.fullmatch(r"[a-z][a-z0-9+.-]*", args.deep_link_scheme):
        parser.error("expected a lowercase URL scheme")
    if args.workos_client_id is None:
        try:
            args.workos_client_id = checkout_workos_client_id()
        except (OSError, subprocess.CalledProcessError):
            parser.error("reading the root .env requires Node.js with util.parseEnv; alternatively pass --workos-client-id")
    if not args.workos_client_id:
        parser.error("set WORKOS_CLIENT_ID in the shell or root .env, or pass --workos-client-id")
    if not re.fullmatch(r"client_[a-zA-Z0-9]+", args.workos_client_id):
        parser.error("expected a public WorkOS client ID starting with client_")
    settings = {**origins, "workosClientId": args.workos_client_id,
                "appName": args.app_name, "bundleId": args.bundle_id,
                "redirectUri": f"{args.deep_link_scheme}://oauth/callback"}
    build_id = sha256(json.dumps(settings, sort_keys=True).encode()).hexdigest()[:20]
    cargo_target = CACHE / "builds" / build_id
    output_directory = cargo_target / "release/bundle/macos"
    print(json.dumps({**settings, "outputDirectory": str(output_directory)}, indent=2), flush=True)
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
               VITE_PUBLIC_SELF_HOSTED_MAC="1", VITE_PUBLIC_BUILD_TYPE="local", VITE_PUBLIC_REMOTE_DAEMON_BUILD_TYPE="local",
               VITE_PUBLIC_BUILD_VERSION=version, VITE_PUBLIC_DAEMON_VERSION=version,
               VITE_PUBLIC_DEEP_LINK_SCHEME=args.deep_link_scheme, VITE_PUBLIC_WORKOS_CLIENT_ID=args.workos_client_id,
               VITE_PUBLIC_DEVSTACK_ID="", VITE_PUBLIC_DEVSTACK_COLOR="",
               VITE_PUBLIC_DEVSTACK_OVERRIDE_DEFAULT_CLAUDE_MODEL="", VITE_PUBLIC_POSTHOG_KEY="",
               VITE_PUBLIC_SENTRY_DSN="", RIPTIDE_DAEMON_SENTRY_DSN="", RIPTIDE_NATIVE_SENTRY_DSN="",
               RIPTIDE_NATIVE_SELF_HOSTED="1", SENTRY_AUTH_TOKEN="", CARGO_TARGET_DIR=str(cargo_target),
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
    with tempfile.TemporaryDirectory(prefix="humanlayer-self-hosted-") as tmp:
        stage = Path(tmp)
        for name in ("src", "icons", "capabilities"):
            shutil.copytree(NATIVE / name, stage / name)
        for name in ("Cargo.toml", "Cargo.lock", "build.rs", "Info.plist", "entitlements.plist"):
            shutil.copy2(NATIVE / name, stage / name)
        config.update(productName=args.app_name, identifier=args.bundle_id)
        config["build"] = {"frontendDist": "frontend"}
        config["app"]["windows"][0]["title"] = args.app_name
        config["bundle"].update(targets=["app"], createUpdaterArtifacts=False)
        config["bundle"]["resources"].append("bin/humanlayer")
        config["bundle"]["macOS"]["signingIdentity"] = "-"
        config["plugins"]["deep-link"]["desktop"]["schemes"] = [args.deep_link_scheme]
        config["plugins"]["updater"]["endpoints"] = []
        (stage / "tauri.conf.json").write_text(json.dumps(config))
        (stage / "bin").mkdir()
        env["RIPTIDE_DAEMON_OUTFILE"] = str(stage / "bin/riptided")

        bundled_cli = stage / "bin/humanlayer"
        run([bun, "--no-env-file", "build.ts", "--self-hosted-outfile", bundled_cli], ROOT / "apps/cli")
        run(["codesign", "--force", "--sign", "-", bundled_cli], stage)
        run([bun, "run", "build.ts"], DAEMON)
        run([UI / "node_modules/.bin/vite", "build", "--outDir", stage / "frontend"], UI)
        run([NATIVE / "node_modules/.bin/tauri", "build", "--bundles", "app"], stage)
        bundle = output_directory / (args.app_name + ".app")
        run(["codesign", "--verify", "--deep", "--strict", bundle], stage)
        cli = bundle.parent / "humanlayer"
        with tempfile.TemporaryDirectory(dir=cli.parent) as cli_stage:
            executable = Path(cli_stage) / cli.name
            packaged_cli = bundle / "Contents/Resources/bin/humanlayer"
            run(["codesign", "--verify", "--strict", packaged_cli], stage)
            run([packaged_cli, "--version"], stage)
            shutil.copy2(packaged_cli, executable)
            executable.replace(cli)
        print(f"Built {bundle}\nBuilt {cli}")


if __name__ == "__main__":
    main()
