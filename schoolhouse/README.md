# Running and changing the Schoolhouse HumanLayer pilot

The pilot server runs on a Mac and serves the web app over Tailscale. Engineers can use the web app or the Schoolhouse desktop app. Each engineer signs in and connects a daemon on the computer that will run their coding sessions. That computer needs the repository, its build tools, and Claude or Codex credentials. The server Mac must stay online for the team to use the pilot.

## Connect an engineer’s Mac

1. Connect Tailscale with the engineer’s Schoolhouse identity. Get the pilot Mac’s HTTPS origin from the operator. In the commands below, substitute its actual name for `pilot.example.ts.net`.
2. Invite the engineer under **Settings → Members**. Have them accept the WorkOS invitation with the invited address, then open the web app on port **8447**. An accepted invite gives them organization membership. They still need a host under their own account to start sessions.
3. Install the Schoolhouse desktop app and sign in. Open **Settings → Agent sign-in**. Each agent uses its own sign-in across tasks on this Mac. **Signed in** means the app found credentials. Select **Check** to ask that agent for a short response. If prompted, sign in to Claude or ChatGPT. If Claude Code is missing, use **Run** to install it. HumanLayer checks the agent again when sign-in or installation finishes. **Ready** means the agent responded.
4. When you create a task, choose the host, agent, and project or directory for that task. In the minimalist interface, click the project or directory name in the composer to change it. Review the working copy before you start. Keep the app open for local tasks. The Mac needs the repository's normal build tools.
5. Only skills that run commands such as `humanlayer --dev api tasks list` need the separate **HumanLayer CLI** sign-in. If the CLI isn't connected, select **Sign in to the CLI** and complete the browser login with the same account and organization as the app. HumanLayer checks both against the API. The app bundles the matching CLI and puts it on the daemon's command search path.

## How the server fits together

| Port on the pilot Mac’s HTTPS origin | What it serves |
| --- | --- |
| 8447 | Task and session web UI (`apps/riptide-ui`) |
| 8443 | Organization, invites, and web sign-in (`apps/riptide-cloud`) |
| 8444 | HumanLayer API, including token refresh and integration callbacks |
| 8445 | Authenticated Electric sync |
| 8446 | Artifact objects in MinIO |

Tailscale Serve forwards those routes to a loopback Caddy proxy. Caddy checks the Tailscale user’s email domain, serves the two compiled web apps, and forwards the API, sync and artifact requests. The API and sync services also validate the WorkOS identity. The pilot uses Postgres, Electric, Redis and Durable Streams in Docker and a local MinIO process for artifact storage.

**WorkOS settings.** Use the public client ID belonging to this installation. Configure invite-only sign-in and Magic Auth. Register the task UI origin on port 8447 as a web redirect, the cloud URL on port 8443 with `/auth/callback` as the default redirect for invites, and both HTTPS origins as allowed web origins. The desktop redirect is `humanlayer-schoolhouse://oauth/callback`, and its allowed web origin is `tauri://localhost`. macOS uses these last two values to return sign-in to the installed app. Set `WORKOS_REQUIRED_EMAIL_DOMAIN=schoolhouse.world` on the API and Electric proxy for the verified-email restriction.

**What lives on the server Mac.** The pilot uses two checkouts of the fork.

- **The operator’s working checkout** holds the instance configuration in its root `.env`. Under its `.git/local-tools/tailnet/` are the pilot’s Caddyfile, API launcher, deploy script, compiled `ui/` and `cloud/` sites, and the API and Caddy logs. The loopback Compose overrides, local tooling and sync log live one directory above. The overrides also set the pilot’s containers to restart with Docker, so together with the launchd jobs below the pilot comes back on its own after a reboot.
- **A second checkout that follows the fork’s `main`** holds the code the pilot’s API and sync services run from source. Those services never run code from the working checkout, because a restart would put its branch and uncommitted edits live. They do read the working checkout’s `.env`, so an edit to it goes live at the next restart. The API starts through a small entry file in this checkout that binds it to loopback. The file is excluded from Git, so a deploy doesn’t update it and a fresh checkout must restore it.

Five launchd jobs serve the pilot, with plists in `~/Library/LaunchAgents/`: `world.schoolhouse.humanlayer-pilot-api`, `world.schoolhouse.humanlayer-pilot-sync`, `world.schoolhouse.humanlayer-pilot-proxy` (Caddy), `world.schoolhouse.humanlayer-pilot-minio` (artifact storage) and `world.schoolhouse.humanlayer-pilot-docker`, which starts Docker Desktop at login. Until Docker is up after a reboot, the API and sync jobs exit and launchd starts them again. Other `world.schoolhouse.*` jobs on the Mac, such as the desktop app, are not part of the server.

**Optional override: run the working checkout against the pilot.** Two more jobs, off by default, let you try a change on the server Mac before it merges:
- `world.schoolhouse.humanlayer-local-api` is a second API.
- `world.schoolhouse.humanlayer-loopback-daemon` is a daemon for the server Mac, and the only client set up to use that API.

Both run the working checkout’s code. Caddy doesn’t route to the API, deploys don’t touch either job, and launchd neither starts them at login nor restarts them after they exit.

Keep these in mind while the override runs:
- **It writes real data.** The API reads and writes the pilot database, so anything the branch writes is real pilot data.
- **No new migrations.** Don’t run a branch that needs migrations the pilot database doesn’t have.
- **Mixed versions.** The daemon still syncs through the pilot’s sync service, which runs `main`. If the branch has moved far from `main`, expect the version-mismatch symptoms described under deploys.

Start the API first, then the daemon. Stop them in the reverse order, so the daemon can sign off through the API:

```sh
launchctl kickstart "gui/$UID/world.schoolhouse.humanlayer-local-api"
launchctl kickstart "gui/$UID/world.schoolhouse.humanlayer-loopback-daemon"
# when finished
launchctl kill TERM "gui/$UID/world.schoolhouse.humanlayer-loopback-daemon"
launchctl kill TERM "gui/$UID/world.schoolhouse.humanlayer-local-api"
```

The fork carries the source and the build script for the desktop app and CLI. Recreating the server also requires provisioning these services, private configuration and data.

From a Schoolhouse tailnet client, check the running pilot with:

```sh
pilot=https://pilot.example.ts.net
curl -fsS "$pilot:8444/health"
curl -fsS -o /dev/null "$pilot:8446/minio/health/live"
```

## Build and install the desktop app and CLI

Use macOS with Xcode Command Line Tools, stable Rust, Node, Python 3 and the Bun version pinned in the root package manifest (1.3.14 for this checkout). The build reads the public `WORKOS_CLIENT_ID` already configured in the pilot checkout’s Git-ignored root `.env`. For a new checkout, set that field to the literal public client ID from your WorkOS dashboard. You can also export `WORKOS_CLIENT_ID` for a shell override, or pass `--workos-client-id` for a single build. Run these commands from the repository root with your actual pilot URL.

```sh
export SCHOOLHOUSE_URL=https://pilot.example.ts.net
bun install --frozen-lockfile
set -- --root-url "$SCHOOLHOUSE_URL" --layout ports \
  --app-name "HumanLayer Schoolhouse" --bundle-id world.schoolhouse.humanlayer \
  --deep-link-scheme humanlayer-schoolhouse
./scripts/build-self-hosted-mac.py "$@" --print-config
./scripts/build-self-hosted-mac.py "$@"
```

Check the four service origins printed by the first command. These identity options preserve the pilot's installed app and registered WorkOS callback. The second script invocation builds the desktop app and a standalone `humanlayer` CLI for the build Mac’s architecture. It embeds the same service origins and public WorkOS client ID in both and prints both output paths. Quit the Schoolhouse app, then use Finder to copy `HumanLayer Schoolhouse.app` from the printed output directory into `~/Applications/`. Reopen it and check the online host. Updates are manual. Distribution beyond the pilot would need its own signing, notarization and update process.

For use in a terminal outside the app, distribute the standalone CLI. Engineers can run it on a Mac of the same architecture with access to the deployment. On the build Mac, install the executable with the commands below. On another Mac, substitute the path to the copy you received.

```sh
mkdir -p "$HOME/.local/bin"
install -m 755 "/path/from/build/output/humanlayer" "$HOME/.local/bin/"
export PATH="$HOME/.local/bin:$PATH"
command -v humanlayer
humanlayer login
humanlayer api auth user organizations list
```

If another HumanLayer CLI is installed, put `~/.local/bin` first in your login shell’s PATH, after any Node version manager setup. Check that `command -v humanlayer` prints the path you just installed. Existing skills can then call `humanlayer` from any directory. The Schoolhouse build accepts the `--dev`, `--beta` and `--local` flags used by existing commands. They all target the instance selected at build time. The executable includes its runtime and deployment settings. Engineers upgrading from the original pilot CLI need to sign in once with the new build. Rebuilds for the same API origin and public client ID reuse the stored session. The older `humanlayer_schoolhouse` shell function has its own login cache.

## What changed in this checkout

| Area | Change and where to edit it |
| --- | --- |
| Server sign-in | The [shared WorkOS claims parser](../packages/schemas/src/effect/workos-access-token.ts), [API token validator](../apps/riptide-api/src/auth/jwt-validator.ts), [refresh handler](../apps/riptide-api/src/orpc/api/auth/token-refresh.ts) and [Electric proxy validator](../apps/riptide-electric-proxy/src/auth/effect/jwt-validator.service.ts) enforce the configured verified email domain on the WorkOS paths. |
| CLI and artifact uploads | The [CLI auth code](../apps/cli/src/auth) uses the access token’s actual expiry, serializes concurrent refreshes, saves the session atomically and preserves the organization during refresh. This fixes uploads failing between token expiry and the former one-hour cache deadline. |
| Desktop packaging | The [build script](../scripts/build-self-hosted-mac.py) embeds matching service origins in the UI and bundled daemon and registers the Schoolhouse deep link. The [native shell](../apps/riptide-native/src) skips the vendor CLI auto-update for this build. Like the standard Tauri build, it lets `RIPTIDE_API_ORIGIN`, `RIPTIDE_SYNC_ORIGIN`, `RIPTIDE_APP_ORIGIN` and `RIPTIDE_CLOUD_ORIGIN` override the daemon’s built-in addresses. The daemon takes them, when it starts, from your login-shell profile or the app’s own launch environment. An empty value counts as unset. An override sends the daemon’s sign-in token, artifact sync and links to that server, while the app’s own UI and the bundled `humanlayer` CLI stay on their built-in addresses, so the daemon logs a `Service origin overridden from the environment` warning for each. |
| Artifact links | The [task document preview](../apps/riptide-ui/src/components/TaskDocumentLink.tsx) resolves recognized workspace Markdown links against the owning task’s synced artifact and highlights the cited line. A shareable reference should point to the synced artifact. |
| Diff review | The [diff viewer](../packages/ui/src/components/diff-review/code-view-stack.tsx) sizes split-view comments against the file pane so WebKit keeps the caret and comment controls visible. |

## Make, test and ship a change

1. **Preserve the pilot changes in your fork.** In the existing checkout, use `git status --short`, `git diff` and `git ls-files --others --exclude-standard`. Review and commit the intended source, tests and lockfile on a branch. Check the destination with `git remote -v` before pushing.
2. **Develop against an isolated stack.** In a separate worktree with development credentials, install the pinned dependencies, use `bun --bun run devstack help`, then `bun --bun run devstack sync --compose --seed` and `bun --bun run riptide`. Docker must be running. The seed step writes to the selected development stack. Use `bun --bun run devstack status` for its routes and API health. The Schoolhouse tailnet routes and production WorkOS settings are separate operator configuration. [Devstack reference](../.claude/skills/test-it-locally/references/devstack.md)
3. **Test the affected package.** For example, run these from the repository root. For shared changes also run the repository checks in [CONTRIBUTING.md](../CONTRIBUTING.md).

   ```sh
   (cd apps/cli && bun --bun vitest run test/auth-resolver.test.ts)
   (cd packages/schemas && bun --bun vitest run test/workos-access-token.test.ts)
   (cd apps/riptide-ui && bun --bun vitest run test/components/MarkdownRendererFull.task-artifacts.test.tsx)
   ```

4. **Merge, then deploy the fork’s `main`.** The pilot’s code comes only from `main`. Its configuration comes from the working checkout’s `.env` and private launch files. In the working checkout, run `.git/local-tools/tailnet/deploy.sh`.
   - **Before it touches the database or restarts anything:** the script refuses to run if the pilot’s checkout has local changes. It brings that checkout up to `main` and builds both web apps. It rejects any build that doesn’t point at the pilot.
   - **Going live:** only then does it apply database migrations and restart the API and sync jobs. Once they answer, it swaps in the new web apps.
   - **The desktop app:** shared UI or bundled daemon changes need a new desktop bundle. Add `--desktop` to also rebuild and reinstall it on the server Mac. That quits the app there and stops its sessions. Every other engineer’s Mac still needs the manual install described above.

   Deploy the API and web apps together. A web app built from a different commit than the API can fail in ways that look like data bugs, such as a task diff that shows far more than the pull request. For the same reason, if the script stops partway, fix the cause and run it again: the pilot’s checkout is already on the new commit, and launchd restarts a crashed job from it.

   The previous web builds stay beside the live ones for one deploy. Swapping them back would leave the web apps on a different commit from the API and the migrated database. To roll back, revert on `main` and deploy again. A revert doesn’t undo migrations. If the change included one the old code can’t run against, write a migration that reverses it and ship that instead.

   If you restart a job by hand, use `launchctl kickstart -k`, not a plain `SIGTERM`. On `SIGTERM` the API waits for open connections to close, connected daemons never close theirs, and the API stops answering without exiting. The forced restart is why `launchctl list` shows `-9` as these jobs’ last exit status.

   For CLI changes, rebuild and replace the installed executable.
5. **Verify through the user’s entry point.** For sign-in, use an invited account and check the organization, then confirm the host can start a session. For an artifact change, open a synced document from its owning task. For a split-diff change, type a draft on each side in the Mac app and discard it.

### Moving the service to GCP

Once the new deployment serves `app.`, `cloud.`, `api.` and `sync.` under a root domain, preview and build against it. Replace the example domain with the deployed one:

```sh
set -- --root-url https://humanlayer.example.org \
  --app-name "HumanLayer Schoolhouse" --bundle-id world.schoolhouse.humanlayer \
  --deep-link-scheme humanlayer-schoolhouse
./scripts/build-self-hosted-mac.py "$@" --print-config
./scripts/build-self-hosted-mac.py "$@"
```

Pass `--workos-client-id` to both commands if the environment changes. Update web redirect URIs and allowed origins in WorkOS, server-side origins and artifact storage URLs, and the GitHub and Linear callback registrations. The desktop scheme stays the same. The build command produces both clients for that deployment. Provisioning the GCP services and migrating Postgres and artifact data are separate work. The repository’s [self-hosting reference](../.claude/skills/self-host-humanlayer/SKILL.md) describes the service dependencies.

### Keeping a public fork clean

Commit source and sanitized example configuration. Keep the real `.env`, signing keys, integration credentials, daemon credentials, local session stores, logs and task worktrees private. The pilot’s `.git/local-tools/` contains both ordinary launch scripts and sensitive files, so extract only reviewed, parameterized examples when documenting a new deployment. Use an example hostname and synthetic accounts in public docs and tests. Review the staged patch with `git diff --cached` before publishing.
