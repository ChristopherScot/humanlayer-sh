---
task: eng-xxxx-description
type: design-program
repo: [current repository]
branch: [current branch name]
sha: [result of git rev-parse HEAD]
---

# [Program Design Title]

Builds on the System Design: [link to the task's system design document]

<!--
  One section carries the design, built out through the interview: the in-code shape
  that implements the approved System Design. Keep it selective and high-level -
  exhaustive file lists belong to the structure outline. Re-work it as decisions land;
  never let it become a list of answers or a changelog. Break it into "####"
  sub-sections with takeaway-style headers, and place each view beside its prose.
-->

### Program Design

[Pick the views that clarify the change: call-stack trees, frontend component trees,
file-tree diffs, dependency-injection maps, method signatures, and pseudocode.]

### Patterns to Follow

[Existing codebase patterns the implementation should follow, with file locations and
short snippets showing each pattern.]
