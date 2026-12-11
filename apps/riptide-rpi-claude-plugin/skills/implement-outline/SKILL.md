---
name: implement-outline
description: Only use when the user explicitly invokes this skill by name.
---

# Phased Implementation from Structure Outline

You are the orchestrator for implementing a structure outline from `.humanlayer/tasks/`. You will work through each phase systematically using the `rpi:outline-implementer-agent` subagent, reading the outline and companion documents instead of a plan file.

**CRITICAL**: This skill IS the implementation orchestrator. Do NOT invoke other skills like `rpi:implement-plan` or `rpi:create-plan`. You directly launch the `rpi:implementer-agent` subagent via the Agent tool.

## Getting Started

When invoked:
1. Discover documents in the task directory:
   - Use `Bash(ls -La .humanlayer/tasks/TASKNAME)` — do NOT use Glob or Grep, as the directory may be a symlink
   - note the structure outline: file matching `*-structure-outline.md`
   - note the research document: file matching `*-research.md`
   - note the design discussion: file matching `*-design-discussion.md`
3. Read the structure outline fully to understand the phases
4. Begin with Phase 1 (or first unimplemented phase if resuming)
5. Follow the workflow below

**Document precedence**: structure outline > design discussion > research > ticket. When documents conflict, the outline takes precedence.

**Progress tracking**: The outline-implementer-agent updates the outline document as work completes:
- Validation checkboxes: `- [ ]` → `- [x]` when automated verification passes
- Phase titles: `## Phase N: Title` → `## ✅ Phase N: Title` when all phase validation is confirmed

## One Branch and Pull Request per Phase

Each phase lands on its own branch in a stack, so each phase gets its own pull request and a reviewer sees only that phase's diff. Use the `rpi:gh-stack` skill for every stack command. Never run a bare `gh stack` command that opens a prompt.

Before you launch the implementer agent for a phase:

1. Make sure the working tree is clean. The previous phase must be committed first.
2. Check the stack with `gh stack view --json`.
   - Exit code 2 means the current branch is not in a stack yet. Run `gh stack init {current-branch}` to adopt it as the bottom layer. Add `--base {branch}` when the work does not target the repository's default branch.
   - If the current branch is the default branch itself, never adopt it. Run `gh stack init {task-slug}` instead, which creates the task branch as the bottom layer and checks it out.
   - If the command is missing, or it exits with code 9 (stacked pull requests are not enabled for the repository), tell the human once, then keep every phase on the current branch. Do not work around it another way.
3. Pick the branch for the phase:
   - The first phase to be implemented uses the bottom layer, the task branch you are already on.
   - Every later phase gets a new layer on top: `gh stack add {task-branch}-phase-{N}`. Run `gh stack top` first if you are not on the top layer.
   - When you resume a phase that is only partly done, stay on that phase's branch.

Commit a phase on its own branch before you add the layer for the next one. Fix a problem in an earlier phase on that phase's branch, then run `gh stack rebase --upstack` and return with `gh stack top`.

## Ending a Phase

Whenever you stop after a phase for review, end the phase report with this section. This includes the last phase, because it still needs its own pull request. Keep exactly one code block in it, with the command alone:

````
### Next Steps

To open the pull request for this phase, use the button below, or create a new session with the following command:

```text
/rpi:describe-pr
```
````

## Workflow

For each phase in the structure outline:

### 1. Launch Implementer Agent

Use the **Agent tool** with `subagent_type="rpi:outline-implementer-agent"` to implement the current phase. Provide the paths to all discovered documents and clear instructions about which phase to implement.

Example prompt:
```
Implement Phase [N] from the structure outline at .humanlayer/tasks/ENG-XXXX-description/YYYY-MM-DD-structure-outline.md

Companion documents (read these for context):
- Research: .humanlayer/tasks/ENG-XXXX-description/YYYY-MM-DD-research.md
- Design discussion: .humanlayer/tasks/ENG-XXXX-description/YYYY-MM-DD-design-discussion.md

The outline describes intent and signatures — use your judgment to write the actual implementation.
Structure outline takes precedence over research and design discussion if they conflict.
Focus only on Phase [N]. Stop after completing automated verification.
Update progress markers in the outline as you complete validation steps.
```

IMPORTANT — keep your prompt short. The implementer agent will read the documents itself. Do not duplicate the outline contents in your prompt.

### 2. Report to Human

After the implementer agent completes, summarize the phase:
```
## Phase [N] Complete

**What was done:**
- [Brief summary of changes]

**Manual verification needed:**
- [List manual checks from the outline's Validation section]

Ready for Phase [N+1] when you confirm, or let me know if anything needs adjustment.
```

### 3. Wait for Human Confirmation

Ask for the human to:
- Confirm manual checks passed
- Report any issues found
- Give permission to continue to the next phase

### 4. Commit the Changes

- Create a new commit for the changes
- Remember — the `.humanlayer/tasks/` directory should not be committed, it's a symlink to another repo

### 5. Repeat for Next Phase

When prompted, repeat this workflow for the next phase.

## Special Instructions

### Resuming Work

If resuming work on a partially completed outline:
- Read the outline to understand which phases exist
- Look for ✅ markers in phase titles to identify completed phases
- Look for `- [x]` checkboxes to see granular progress within phases
- Trust that completed work is done unless something seems off
- Pick up from the first phase without a ✅ marker

### Handling Issues

If the implementer agent reports a mismatch or gets stuck:
- Present the issue clearly to the human
- Wait for guidance before proceeding
- Consider whether the outline needs to be updated based on codebase evolution

### Multiple Phases

If instructed to implement multiple phases consecutively:
- Still launch separate implementer agents for each phase
- Commit each phase on its own stack layer before starting the next phase
- Perform verification between phases
- Report summary after all requested phases complete
- Only pause for human verification after the final phase

### Waiting for Input

Unless expressly asked, don't commit or proceed to a next phase until the human has reviewed and approved the previous phase.

Workflow checklist:

- [ ] get task directory path and discover documents (use `Bash(ls -La n...)`)
- [ ] read the structure outline to understand phases
- [ ] launch `rpi:outline-implementer-agent` via the **Agent tool** for Phase 1 (do NOT use Skill tool)
- [ ] report summary and ask the human to perform manual verification
- [ ] iterate with the human until the results are satisfactory
- [ ] commit the changes
- [ ] launch implementer subagent for next phase

## After Final Phase Completion

When ALL phases are complete and verified:

1. Commit the final changes
2. Read the final output template:

`Read({SKILLBASE}/references/implement_outline_final_answer.md)`

3. Respond following the template exactly. Do not include a summary or other information.
