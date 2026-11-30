# Chapter style — beginner first, then exam

Audience: someone new to AWS who wants to **understand** and pass **SAA-C03**.

## Required section order

1. **Title + pills + one short lede** (plain English, one or two sentences).
2. **`Start here — the W questions`** inside `<div class="fundamentals">` with a `.w-grid` of cards:
   - **Why** does this exist? (the human problem)
   - **What** is it? (simple definition, no jargon pile)
   - **Where** does it live? (global / Region / AZ / edge / VPC)
   - **Which** pieces matter for SAA? (3–6 named building blocks only)
3. **Core knowledge** — short subsections that teach foundations before features. Define every term the first time you use it.
4. **How it works** — prefer the flow from official AWS docs. Use `<div class="doc-figure">` + Mermaid that mirrors the AWS numbered steps, and link the official page in the caption. Invent a new diagram only when AWS has no clear overview.
5. **Use cases** — real “you need X when…” scenarios with a small diagram each if helpful.
6. **How to choose** — table of stem language → pick → not.
7. **Practice questions** — 3–5 interactive exam-style questions under one `<h2 id="practice">Practice questions</h2>`. Each one is tagged with the exam-guide task it tests (see below).
8. **Tricky points** — distractors, still explained simply.
9. **Official AWS docs** + **Related pages**.

## Writing rules

- Short paragraphs (2–4 sentences). Prefer “Route 53 is AWS’s DNS service” over dense clause stacks.
- Explain **why** before **how**. Never open with exam traps.
- When you must use a term (alias, TTL, Multi-AZ), define it in the same paragraph.
- Do not write cheat-sheet dumps or “memorize this list” walls.
- Links to AWS docs are required; captions should say which official concept the diagram follows.

## HTML snippets

```html
<div class="fundamentals">
  <h2>Start here — the W questions</h2>
  <div class="w-grid">
    <div class="w-card"><h3>Why</h3><p>...</p></div>
    <div class="w-card"><h3>What</h3><p>...</p></div>
    <div class="w-card"><h3>Where</h3><p>...</p></div>
    <div class="w-card"><h3>Which pieces matter</h3><p>...</p></div>
  </div>
</div>
```

```html
<div class="doc-figure">
  <div class="mermaid">...</div>
  <p class="caption">Follows the flow in <a href="..." target="_blank" rel="noopener">AWS docs: …</a>. Open that page to see AWS’s official diagram.</p>
</div>
```

## Practice questions (interactive)

`site/assets/js/quiz.js` turns each block into a multiple-choice question: options shuffle on every load, picking one reveals why each option is right or wrong, and results are remembered in the browser. The generator adds the task chip, collects every question into `practice/index.html`, and refuses to build if a block is malformed.

```html
<div class="case quiz" id="q-<chapter>-<n>" data-task="2.1">
  <h3>Question 1 · neutral topic, never the answer</h3>
  <p class="stem">Scenario … Which solution meets these requirements?</p>
  <div class="opt lose"><p class="choice">A plausible distractor.</p><p class="why">Why it fails, in one or two sentences.</p></div>
  <div class="opt win"><p class="choice">The answer.</p><p class="why">Why it meets every constraint.</p></div>
  <!-- 4 options for single answer; 5 options and two .win for "(Choose two.)" -->
  <div class="q-note"><p>Optional takeaway and an AWS docs link, shown after answering.</p></div>
</div><!-- /quiz -->
```

- `data-task` is an official task statement from the SAA-C03 exam guide (1.1–4.4). The list is `TASKS` in `tools/generate_site.py`.
- Options shuffle, so never refer to a letter (“unlike B…”) in a choice, why, or note.
- Distractors should be real AWS services used for the wrong constraint, not jokes. Keep option lengths similar so the longest answer isn’t always right.
- Keep the `<!-- /quiz -->` end marker; the generator uses it to find each block.
