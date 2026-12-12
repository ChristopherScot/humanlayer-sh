# Implement one phase

Read the gh-stack skill for command behavior. Resolve the publication remote before changing branches. Use the only remote in a single-remote checkout. With multiple remotes, read `git config --get remote.pushDefault` and check its push URL against the intended repository. If the setting is missing, invalid, or points elsewhere, stop and ask the user to select the push remote. Do not change the repository's configuration on their behalf.

1. Read the task's outline or plan and identify the phase to implement. Inspect the working tree and `gh stack view --json` before changing it. Preserve unrelated edits. Resume partially completed work on the existing layer for that phase.
2. For a new stack (view exits 2), start with a clean tree. Run `gh stack init {task-branch}` for the first phase. Adopt an existing task branch or create one from the intended trunk with `--base {trunk}`. Never adopt trunk itself. If a stack already exists, verify it belongs to this task.
3. For a later phase, identify the preceding phase's branch from the task artifact. Check that the new phase's layer is already checked out or add it from its parent at the top of the stack with `gh stack add {task-branch}-phase-{N}`. If the expected layer already exists, use it. Verify the checked-out branch before editing. Resolve any unexpected branch, dirty checkout, or stack error before continuing.
4. After verification, record the phase number, branch and commit in the task artifact. Include the phase number and branch in the phase report so the PR session can verify the layer it is publishing.

If the extension is missing or stacked PRs are unavailable, report the prerequisite and stop. If publication failed partway, inspect the existing remote branches and PRs before retrying.
