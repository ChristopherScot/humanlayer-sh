# Tauri + React + Typescript

This template should help get you started developing with Tauri, React and Typescript in Vite.

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)

## Versioning

The `version` committed in `tauri.conf.json`, `package.json`, and `Cargo.toml` is a **base version**, not the released version. Do NOT bump it in regular PRs — there is no per-PR version bump anymore (that's what used to cause constant merge conflicts on these three files).

- **All releases (dev/beta/prod)** derive their version at build time: base patch + the number of merges to main since the base last changed (`ci-scripts/generate-version.ts`). CI stamps the derived version into `tauri.conf.json` and `Cargo.toml` before building (`ci-scripts/stamp-version.ts`); it is never committed. Every merge to main therefore ships a strictly increasing version for the auto-updater without any bump commit — and the same commit produces the same version on every channel.
- **Coordinated releases**: dispatch beta and prod with `ref` pinned to the same SHA (the base-bump merge SHA to ship exactly the base).

To cut a minor/major, or to line up a prod release: edit the base version in all three files in your PR. Keep them in sync, and pick a version above the latest dev build so derived versions never move backwards.

## Self-hosted macOS build

From the repository root on a Mac with Xcode Command Line Tools, stable Rust, Python 3, Node, and the Bun version pinned in `package.json`, run `bun install --frozen-lockfile` and build against your deployment's HTTPS hostname. Use the public WorkOS client ID for that deployment.

```sh
./scripts/build-self-hosted-mac.py --root-url https://humanlayer.example.org --workos-client-id client_example
```

The default layout uses the `app.`, `cloud.`, `api.`, and `sync.` subdomains. With `--layout ports`, the same host serves those four origins on ports 8447, 8443, 8444, and 8445, respectively. You can override any origin with its `--app-origin`, `--cloud-origin`, `--api-origin`, or `--sync-origin` option. If you pass all four, you can omit `--root-url`. Append `--print-config` to check the origins and WorkOS callback before building.

The explicit `--workos-client-id` takes precedence over `WORKOS_CLIENT_ID` in the shell and the Git-ignored root `.env`, in that order. The build embeds the public client ID and service origins in both clients.

The script prints the paths to the ad-hoc-signed `HumanLayer Self-Hosted.app` and standalone `humanlayer` executable. Each distinct build configuration has its own output directory, so keep the app and CLI from the same directory together. Copy the app into `~/Applications` and put the CLI on your `PATH`. Then run `humanlayer login`. The CLI keeps a separate session for each API origin and WorkOS client ID.

For desktop login, register `humanlayer-self-hosted://oauth/callback` as a redirect URI in WorkOS and add `tauri://localhost` as an allowed web origin. To preserve an existing desktop install's identity or keep multiple deployments installed, use `--app-name`, `--bundle-id`, and `--deep-link-scheme`. Register the corresponding callback shown by `--print-config`.
