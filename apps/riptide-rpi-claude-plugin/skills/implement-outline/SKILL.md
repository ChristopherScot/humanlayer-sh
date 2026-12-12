---
name: implement-outline
description: Only use when the user explicitly invokes this skill by name.
---

# Phased Implementation from Structure Outline

You are the orchestrator for implementing a structure outline from `.humanlayer/tasks/`. You will work through each phase systematically using the `rpi:outline-implementer-agent` subagent, reading the outline and companion documents instead of a plan file.

**CRITICAL**: This skill IS the implementation orchestrator. Do not delegate orchestration to `rpi:implement-plan` or `rpi:create-plan`. You directly launch the `rpi:implementer-agent` subagent via the Agent tool.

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

## Workflow

Implement the first incomplete phase of the structure outline in this session.

Before launching the implementer, follow `{SKILLBASE}/../gh-stack/references/implementation-phases.md` to select this phase's stack layer.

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

### Verify and hand off the phase

Report outstanding manual checks and wait for confirmation if the phase requires them. Once verification is complete, commit this phase's changes on its own layer, leaving task artifacts out of Git. Mark the phase complete in the task artifact and record its branch and commit.

End the session after this phase, including when the request covers several phases. The pull request session hands off to the next implementation session. Begin the report with the phase number, branch and source artifact so the next session can identify them from its hand-off excerpt. For an intermediate phase, summarize the changes and verification, then end with exactly:

````
### Next Steps

```text
/rpi:describe-pr
```
````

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

## After Final Phase Completion

When ALL phases are complete and verified:

1. Include the final phase number and branch in the status
2. Read the final output template:

`Read({SKILLBASE}/references/implement_outline_final_answer.md)`

3. Respond following the template exactly. Do not include a summary or other information.
