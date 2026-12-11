---
task: eng-xxxx-description
type: design-system
repo: [current repository]
branch: [current branch name]
sha: [result of git rev-parse HEAD]
---

# [System Design Title]

<!--
  One section carries the design, built out through the interview: how the pieces fit
  together across components, AND how that arrangement changes - what exists today vs.
  what we're building. Show the delta. The in-code shape belongs to the Program Design,
  written next in its own document.

  Keep it high-level and human-readable. Re-work it as decisions land; never let it
  become a list of answers or a changelog. Break it into "####" sub-sections whose
  headers state the takeaway, like good slide titles, and place each diagram or
  contract right beside the prose it supports.
-->

### System Design

[Cross-component architecture: how services, endpoints, schemas, queues, stores, and
external systems interact - and how that changes from what exists today. Use mermaid
diagrams for control/data flow and high-level contracts (type signatures, endpoint /
message shapes, data schemas) for the boundaries between components.]

### What We're Not Doing

[Optional. Scope deliberately left out. Omit the header if there's nothing to exclude.]

### Patterns to Follow

[Existing cross-component patterns the implementation should follow, with file locations.]
