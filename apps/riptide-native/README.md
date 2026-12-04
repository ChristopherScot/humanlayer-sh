# Tauri + React + Typescript

This template should help get you started developing with Tauri, React and Typescript in Vite.

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)

## Versioning

The `version` committed in `tauri.conf.json`, `package.json`, and `Cargo.toml` is a **base version**, not the released version. Do NOT bump it in regular PRs — there is no per-PR version bump anymore (that's what used to cause constant merge conflicts on these three files).

- **All releases (dev/beta/prod)** derive their version at build time: base patch + the number of merges to main since the base last changed (`ci-scripts/generate-version.ts`). CI stamps the derived version into `tauri.conf.json` and `Cargo.toml` before building (`ci-scripts/stamp-version.ts`); it is never committed. Every merge to main therefore ships a strictly increasing version for the auto-updater without any bump commit — and the same commit produces the same version on every channel.
- **Coordinated releases**: dispatch beta and prod with `ref` pinned to the same SHA (the base-bump merge SHA to ship exactly the base).

To cut a minor/major, or to line up a prod release: edit the base version in all three files in your PR. Keep them in sync, and pick a version above the latest dev build so derived versions never move backwards.

## Schoolhouse macOS build

From the repository root on a Mac with Xcode Command Line Tools, stable Rust, Node, and the Bun version in `package.json`, install workspace dependencies with `bun install --frozen-lockfile`. Set `WORKOS_CLIENT_ID` once in the checkout’s Git-ignored root `.env` to the public client ID from your WorkOS dashboard. The existing pilot checkout already has this setting. Build for your pilot’s HTTPS hostname (replace the example below).

```sh
./scripts/build-schoolhouse-mac.py --root-url https://pilot.example.ts.net --layout ports
```

For a deployment using subdomains, change the root URL. Use the actual domain assigned to your deployment:

```sh
./scripts/build-schoolhouse-mac.py --root-url https://humanlayer.example.org
```

The subdomain layout uses `app.`, `cloud.`, `api.` and `sync.` under that domain. Append `--print-config` to preview all four origins. An exported `SCHOOLHOUSE_WORKOS_CLIENT_ID` overrides the checkout setting. An explicit `--workos-client-id` takes precedence over both.

The script produces the ad-hoc-signed `HumanLayer Schoolhouse.app` and a standalone `humanlayer-schoolhouse` CLI alongside it. See the [Schoolhouse setup guide](../../schoolhouse/README.md#build-and-install-the-desktop-app-and-cli) for CLI installation and sign-in. Quit any running Schoolhouse copy and copy the new bundle into `~/Applications` using Finder. WorkOS desktop sign-in requires the redirect URI `humanlayer-schoolhouse://oauth/callback` and the web origin `tauri://localhost`. These values stay the same across rebuilds. Configure the web app’s HTTPS sign-in settings separately when its domain changes.
