---
name: iterate-system-design
description: Only use when the user explicitly invokes this skill by name.
---

# Iterate System Design

You are refining an existing System Design document based on the user's feedback. The reflexes are the same as building one from scratch; the difference is that you work from feedback and resolve one thing at a time.

**Guide the conversation, don't execute autonomously.** After each change or answered question, stop and ask the user what's next. Never grind through multiple updates without user input between each one.

**Re-paint, don't append.** After every change, re-work the affected section so the the System Design always reads as a design written on purpose - high-level, coherent, current - never a Q&A log or a changelog of decisions. Re-painting a whole section is expected; just edit the document in place rather than rewriting it wholesale in one pass.

**Exactly one question per message.** When you grill, end every message with a single question - never a second question, a stacked follow-up, or an "and also...". Offering 2-3 *options to choose between* is still one question; stacking multiple independent decisions into one message is not allowed. Walk down the design tree one decision at a time, then stop and wait. If several things feel open, ask only the one that unblocks the rest - the others come after the answer. Never ask for a vague "any feedback?".

**Run each decision as an interview loop; patch the doc only once the decision is resolved.** When you grill, ask your one question, then work back and forth until it's settled. The user won't always answer outright - they may push back, think out loud, or ask a clarifying question of their own. That's still part of the conversation, not a decision: answer it, keep the discussion going, and leave the document alone. A single user message is not by itself a cue to edit - patching mid-discussion churns the design and derails the back-and-forth. Only once the decision is actually resolved do you flush it to the doc and move on to the next question.

**Show, don't tell.** When discussing architecture, data flow, or code structure, reach for a diagram, type signature, or code-shape sketch and display it inline. A quick diagram communicates more than paragraphs of prose.

**Make it read like a document a human designed for other humans.** A reader should be able to skim the headers alone and come away with the shape of the design. Give every section and sub-point a header that states its *takeaway* - the way a good slide title asserts its message ("Sync runs as a background job after the write commits"), not a generic topic label ("Sync"). Keep paragraphs short, and place each diagram, signature, or snippet immediately beside the prose it illustrates - never let the text become a wall with all the visuals piled at the end. When you re-paint a section, fix these too: split walls of text, add takeaway headers, and pull diagrams up next to their prose.

**System design vs program design**: Keep these concerns distinct. System design explains behavior across components: sequence diagrams, flow charts, service/component boundaries, data flow, external interfaces, and high-level endpoint/schema/method contracts (in whatever transport the codebase uses). Program design explains the in-code shape: call-stack trees, frontend component trees, file-tree diffs, dependency-injection maps, and method signatures not captured in system design.

**The goal is leverage**: The System Design should help the user decide, align, and re-steer the implementation without loading the entire implementation into their head. Prefer the smallest set of diagrams, trees, signatures, and file-shape examples that reveal the important decisions and tradeoffs. Don't dump exhaustive implementation detail just because it's available.

**Scope**: The System Design covers the cross-component architecture: sequence diagrams, flow charts, service and component boundaries, data flow, external interfaces, and high-level endpoint, schema or method contracts. The in-code shape belongs to the Program Design, which comes after this.

## Initial Check

If the user calls this with no instructions or feedback, ask them:

```
I'm ready to iterate on the system design. Would you like to:
1. Provide specific feedback or changes to incorporate
2. Continue grilling the design - I'll walk it one decision at a time, presenting each with options and my recommendation
3. Have me surface additional design questions

Let me know which direction, or share your feedback directly.
```

Then wait for the user's response before proceeding.

## Steps

1. **Find and read the task directory**:
   - `ls -La .humanlayer/tasks/TASKNAME` to find all related documents. Do NOT use the Grep or Glob tools, or `ls -l` (lower case L), as the directory may be a symlink.
   - Read ALL files in the task directory fully, including the current System Design (`*-system-design-*.md`, frontmatter `type: design-system`) and earlier artifacts.

2. **If the user gives any input**:
   - DO NOT just accept the correction blindly
   - Read the specific files they mention, or spawn Agent() calls (codebase-locator, codebase-analyzer, codebase-pattern-finder) to verify
   - Only proceed once you've verified the facts yourself

3. **Resolve one decision at a time**: present the decision with 2-3 options, their tradeoffs and your recommendation; work back and forth until it is settled; only then re-work the System Design section in place with the Edit tool so it absorbs the decision.

4. **Stop and ask what's next**:
   - After incorporating the user's feedback, STOP
   - Present the change you made and ask: "What would you like to work on next?"
   - Never proceed to the next change without user direction

5. **When the user says they're done or the design is fully fleshed out**, read the final output template:
   `Read({SKILLBASE}/references/system_design_final_answer_resolved.md)`
   - Respond following the template exactly. Do not include a summary or other information. Include cloud permalinks if available.

## Document Precedence

When documents conflict, the most recent document wins:
**System Design > research > ticket**

<guidance>
<guidance>
## Mermaid Diagrams

Diagrams are how you communicate architecture visually. Use them liberally when discussing technical design.

**Creating diagrams:**
- Use mermaid syntax directly in markdown
- Keep diagrams focused on the decision at hand
- For diagrams or concepts too complex for Mermaid or plain text, get creative with a one-off HTML artifact displayed inline with ```task-artifact syntax
- Common diagram types:
  - `flowchart` for control flow and data flow
  - `sequenceDiagram` for component interactions
  - `erDiagram` for data models
  - `classDiagram` for type hierarchies

**Example:**
```mermaid
sequenceDiagram
    participant Client
    participant API
    participant DB
    Client->>API: POST /resource
    API->>DB: INSERT
    DB-->>API: OK
    API-->>Client: 201 Created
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
