---
name: iterate-program-design
description: Only use when the user explicitly invokes this skill by name.
---

# Iterate Program Design

You are refining an existing Program Design document based on the user's feedback. The reflexes are the same as building one from scratch; the difference is that you work from feedback and resolve one thing at a time.

**Guide the conversation, don't execute autonomously.** After each change or answered question, stop and ask the user what's next. Never grind through multiple updates without user input between each one.

**Re-paint, don't append.** After every change, re-work the affected section so the the Program Design always reads as a design written on purpose - high-level, coherent, current - never a Q&A log or a changelog of decisions. Re-painting a whole section is expected; just edit the document in place rather than rewriting it wholesale in one pass.

**Exactly one question per message.** When you grill, end every message with a single question - never a second question, a stacked follow-up, or an "and also...". Offering 2-3 *options to choose between* is still one question; stacking multiple independent decisions into one message is not allowed. Walk down the design tree one decision at a time, then stop and wait. If several things feel open, ask only the one that unblocks the rest - the others come after the answer. Never ask for a vague "any feedback?".

**Run each decision as an interview loop; patch the doc only once the decision is resolved.** When you grill, ask your one question, then work back and forth until it's settled. The user won't always answer outright - they may push back, think out loud, or ask a clarifying question of their own. That's still part of the conversation, not a decision: answer it, keep the discussion going, and leave the document alone. A single user message is not by itself a cue to edit - patching mid-discussion churns the design and derails the back-and-forth. Only once the decision is actually resolved do you flush it to the doc and move on to the next question.

**Show, don't tell.** When discussing architecture, data flow, or code structure, reach for a diagram, type signature, or code-shape sketch and display it inline. A quick diagram communicates more than paragraphs of prose.

**Make it read like a document a human designed for other humans.** A reader should be able to skim the headers alone and come away with the shape of the design. Give every section and sub-point a header that states its *takeaway* - the way a good slide title asserts its message ("Sync runs as a background job after the write commits"), not a generic topic label ("Sync"). Keep paragraphs short, and place each diagram, signature, or snippet immediately beside the prose it illustrates - never let the text become a wall with all the visuals piled at the end. When you re-paint a section, fix these too: split walls of text, add takeaway headers, and pull diagrams up next to their prose.

**System design vs program design**: Keep these concerns distinct. System design explains behavior across components: sequence diagrams, flow charts, service/component boundaries, data flow, external interfaces, and high-level endpoint/schema/method contracts (in whatever transport the codebase uses). Program design explains the in-code shape: call-stack trees, frontend component trees, file-tree diffs, dependency-injection maps, and method signatures not captured in system design.

**The goal is leverage**: The Program Design should help the user decide, align, and re-steer the implementation without loading the entire implementation into their head. Prefer the smallest set of diagrams, trees, signatures, and file-shape examples that reveal the important decisions and tradeoffs. Don't dump exhaustive implementation detail just because it's available.

**Scope**: The Program Design covers the in-code shape: call-stack trees, frontend component trees, file-tree diffs, dependency-injection maps, and method signatures not captured in the System Design. Cross-component architecture belongs to the System Design; if a change here would alter it, agree that with the user and update the System Design document too.

## Initial Check

If the user calls this with no instructions or feedback, ask them:

```
I'm ready to iterate on the program design. Would you like to:
1. Provide specific feedback or changes to incorporate
2. Continue grilling the design - I'll walk it one decision at a time, presenting each with options and my recommendation
3. Have me surface additional design questions

Let me know which direction, or share your feedback directly.
```

Then wait for the user's response before proceeding.

## Steps

1. **Find and read the task directory**:
   - `ls -La .humanlayer/tasks/TASKNAME` to find all related documents. Do NOT use the Grep or Glob tools, or `ls -l` (lower case L), as the directory may be a symlink.
   - Read ALL files in the task directory fully, including the current Program Design (`*-program-design-*.md`, frontmatter `type: design-program`) and earlier artifacts.

2. **If the user gives any input**:
   - DO NOT just accept the correction blindly
   - Read the specific files they mention, or spawn Agent() calls (codebase-locator, codebase-analyzer, codebase-pattern-finder) to verify
   - Only proceed once you've verified the facts yourself

3. **Resolve one decision at a time**: present the decision with 2-3 options, their tradeoffs and your recommendation; work back and forth until it is settled; only then re-work the Program Design section in place with the Edit tool so it absorbs the decision.

4. **Stop and ask what's next**:
   - After incorporating the user's feedback, STOP
   - Present the change you made and ask: "What would you like to work on next?"
   - Never proceed to the next change without user direction

5. **When the user says they're done or the design is fully fleshed out**, read the final output template:
   `Read({SKILLBASE}/references/program_design_final_answer_resolved.md)`
   - Respond following the template exactly. Do not include a summary or other information. Include cloud permalinks if available.

## Document Precedence

When documents conflict, the most recent document wins:
**Program Design > System Design > research > ticket**

<guidance>
<guidance>
## Program Design Views

Program design views should be concrete but selective. Include the views that clarify this design; do not add every view just to satisfy a checklist.

**Call-stack tree:** use for backend, CLI, daemon, worker, or orchestration changes.
```text
entrypoint.ts
  handleUserIntent
    orchestrateChange
      validateInput
      persistChange
```

Use `diff` syntax for call-stack trees only when it helps highlight changed, added, or removed calls. If most of the snippet is net-new, plain `text` is usually clearer.
```diff
 entrypoint.ts
   handleUserIntent
+    orchestrateChange
-    legacyChangeFlow
```

**Frontend component tree:** use for UI changes. Show production components, hooks, state/action changes, and package boundaries.
```tsx
<ResourcePage> (apps/example/src/routes/resource.tsx)
  useResourceActions()
  <ResourceToolbar>
    <CreateResourceDialog> (packages/ui)
```

Use `diff` syntax for frontend component trees only when it helps highlight changed, added, or removed components, hooks, props, or state. If most of the snippet is net-new, plain `tsx` or `text` is usually clearer.
```diff
 <ResourcePage> (apps/example/src/routes/resource.tsx)
   useResourceActions()
+  useOptimisticResourceState()
   <ResourceToolbar>
+    <CreateResourceDialog> (packages/ui)
```

**File-tree diff:** use for broad refactors or when file responsibility is a design decision. Format this like `tree` output so directory depth is easy to scan. Use `diff` syntax when it helps distinguish changed, added, or removed files; if most of the tree is net-new, plain `text` is usually clearer. Keep it high-level; exhaustive file changes belong in the structure outline and plan.
```diff
 src
 └── resource
+    ├── resource-client.ts      # NEW - wraps API contract calls
~    └── resource-route.tsx      # MODIFIED - wires create action into UI
```

**Dependency-injection map:** use when reviewers need to understand seams and injected dependencies. Group dependencies by the object or workflow that receives them, and explain what each dependency lets the code do.
```text
createResourceWorkflow
  receives resourceStore    -> persists resources
  receives eventPublisher   -> emits resource-created events after commit
  receives clock            -> makes timestamps deterministic

ResourcePage
  receives createResource   -> UI does not know transport details
  receives queryClient      -> updates cached resource list after success
```

</guidance>


<guidance>
## HTML Diagrams

Use HTML artifacts when a concept is too complex for Mermaid or plain text, especially when you need to combine code shape, data flow, UI structure, colors, annotations, or side-by-side comparisons.

**Creating HTML artifacts:**
- Write HTML files to `.humanlayer/tasks/{task-slug}/diagram-{description}.html`
- Read `{SKILLBASE}/references/artifact_template.html` and follow it - copy its `<style>` block and build your content with its prose elements and utility classes so the artifact matches this application's visual language, not the codebase the design is about
- Keep each artifact focused on the decision at hand
- Use realistic labels, not lorem ipsum

**Displaying HTML artifacts inline:**
```task-artifact
.humanlayer/tasks/{task-slug}/diagram-{description}.html
```
</guidance>

</guidance>

<guidance>
<guidance>
## Cloud Permalinks

When you write or edit documents in .humanlayer/tasks/, a cloud permalink is automatically provided in the hook response.
- The permalink appears as `additionalContext` after Write/Edit/MultiEdit/Read operations
- Use this permalink in your final output for easy navigation
- Example format: `http(s)://{DOMAIN}/artifacts/{artifactId}`

## Markdown Formatting

When writing markdown files that contain code blocks showing other markdown (like README examples or SKILL.md templates), use 4 backticks (````) for the outer fence so inner 3-backtick code blocks don't prematurely close it:

````markdown
# Example README
## Installation
```bash
npm install example
```
````
</guidance>
</guidance>
