---
name: sungen-error-mapping
description: 'Error diagnosis and fix strategy — systematic debugging flow, error patterns, fix priorities. Auto-loaded during run-test.'
user-invocable: false
---

## Diagnosis Flow (before fixing anything)

**Step 1: Read the error** — extract: error type, element name, expected vs actual, file:line.

**Step 2: Read error context** — check `test-results/` for the snapshot at failure time. This shows the exact page state when the test failed — more reliable than re-navigating with MCP.

**Step 3: Compare** — match the failing selector against the snapshot. Ask:
- Does the element exist on the page?
- Does the accessible name match exactly?
- Are there multiple matches (strict mode)?
- Is the element inside an iframe or dialog?
- Is the page in the expected state (correct URL, loaded)?

Then choose the fix from the patterns below.

---

## ⛔⛔ HARD RULE — the `.feature` (Gherkin) is FROZEN during run-test

The Gherkin test cases have been **reviewed and approved by QA**. During the run-test auto-fix
loop you **MUST NOT change their content or logic**. Concretely, you may write only:

- ✅ `selectors.yaml` — locators (the normal auto-fix)
- ✅ `test-data.yaml` and other `*.yaml` data files
- ✅ **ONE narrow `.feature` edit:** the **element-type token** on a `[Reference]`
  (e.g. `[Email] field` → `[Email] textbox`, `button` → `link`). This is selector resolution,
  not test logic. NEVER touch the reference name, the step keyword, the expected value, the
  assertion, or the scenario structure.

**Forbidden in `.feature` (all of these are content/logic — report, don't edit):**
adding/removing/rewriting steps, adding `wait for` steps, changing expected values or rules,
weakening assertions, "fixing" an unknown step pattern, adding table-scope steps. If a failure
needs any of these, it is a **finding for QA** — surface it in the run summary and let the test
**FAIL**. A failing test may be a **real bug**; do not edit the QA-approved Gherkin to make it pass.

## ⛔ Source of truth — classify EVERY failure before you "fix" it

`.feature` + `test-data.yaml` + `spec.md` are the **oracle**. The **live page is NOT** — it may be the thing that's broken. A failing test is not automatically a test to "make pass". Classify first:

- **Selector-resolution failure** (element not found / wrong locator / strict-mode / wrong element type) → the test looked in the wrong place. **Fix the locator in `selectors.yaml`** (re-snapshot, copy the exact accessible name). Legit auto-fix.
- **Assertion-value failure** (element FOUND, but observed value ≠ expected) → STOP and ask the decisive question: ***does `spec.md` PIN this exact value?***
  - **Spec PINS the value and live contradicts it** (spec mandates X, app shows Y) → **CANDIDATE BUG**. **Report it** (let the test FAIL). **NEVER** change the expected, loosen the rule, weaken the assertion (`toHaveText`→`toContainText`), shrink a boundary (`>8`→`>=6`), or edit `.feature`/`.spec.ts` to pass.
  - **Spec does NOT pin the exact string, and your expected was your own transcription/guess** (whitespace, casing, punctuation, or a label the spec only *describes* narratively) while the live value is the legitimate, spec-consistent truth → **accuracy fix (allowed):** set `test-data.yaml`/`.feature` to the **real** value — *not* weakening, the claim is unchanged. (e.g. hero `<h1>` renders `AutomationExercise`; spec says "the Automation Exercise logo" but pins no string → fix `hero_title` to `"AutomationExercise"`, don't leave it failing.)
  - Expected is wrong **relative to a value `spec.md` DOES state** (typo vs the spec) → fix to the **spec** value, never the live page.

> **Accuracy fix vs weakening — the line:** an *accuracy fix* matches a spec-consistent reality the spec didn't pin (cosmetic, meaning preserved). *Weakening* changes the **oracle** to dodge a real discrepancy. **If the spec pins it, or you're unsure → treat as a bug and leave it failing.**

> **Cardinal sin (do NOT do this):** a `password > 8 chars` rule fails on a 6-char input → "fix" it to `>= 6` so the test passes. The logic is now meaningless. A failing assertion is a **finding**, not a chore.

**Auto-fix loop scope:** the run-test auto-fix loop engages ONLY on **selector-resolution** failures. On an assertion-value failure where the app contradicts the spec → **HALT and report**, do not loop it into passing.

**Never hand-edit the generated `.spec.ts`** (e.g. inserting `page.evaluate`/`fetch` to bypass a broken control). `sungen script-check` regenerates the spec from `.feature` and flags any edit as DRIFT — regenerate, don't patch.

---

## Fix Priority (try in order)

1. **Auth issue** — page redirected to login? Fix auth first, everything else is noise
2. **Element not found** — wrong name/type/value in selectors.yaml. Re-snapshot, copy exact name
3. **Multiple matches** — add `nth`, `exact: true`, or `scope` to narrow down
4. **Wrong assertion** — `toHaveText` vs `toHaveValue` mismatch, wrong expected data
5. **Timing** — SPA not loaded, async content. Prefer tuning waits/caching in `specs/base.ts` (see Performance section). Do NOT add a `wait for` step to `.feature` — if the test genuinely needs a wait step, **report it** as a Gherkin gap for QA; the auto-fix loop must not edit the approved Gherkin.

---

## Playwright Errors

### Selector errors → fix in `selectors.yaml`

| Error | Diagnosis | Fix |
|---|---|---|
| strict mode violation | Multiple elements match | Add `nth: 0`, `exact: true`, or more specific `name` |
| Timeout / not found | Element doesn't exist or name wrong | Re-snapshot → copy exact accessible name. Check iframe/dialog scope |
| Element is not an input | Wrong element type targeted | Change `type` or `value` to match actual element |
| not a select | Custom dropdown, not native `<select>` | Set `variant: 'custom'` |
| Frame not found | iframe selector wrong or doesn't exist | Fix `frame` value, verify iframe in snapshot |

### Assertion errors → apply the Source-of-truth gate above FIRST

> The "Fix" column below applies **only when the expected value was wrong relative to `spec.md`** (a test defect). If the app's value contradicts the spec, the row is a **candidate bug → report it, do not edit the expected to match live**. Never weaken `toHaveText`→`toContainText` just to pass.

| Error | Diagnosis | Fix (only if the TEST was wrong per spec) |
|---|---|---|
| toHaveText mismatch | Expected text differs from actual | If the test's expected was wrong per spec → fix value in **test-data** (not `.feature`). If element is an input → change only the **element-type token** in `.feature` (e.g. `field`/`textarea`, the allowed selector-type edit). If the app value contradicts spec → **report as bug, let it FAIL**. |
| toHaveValue mismatch | Expected value differs from actual | Fix value in test-data |
| toContainText mismatch | Partial text not found | Fix expected partial text in test-data |
| toBeVisible timeout | Element exists but hidden, or name wrong | Check: is element conditionally visible? Wrong name? Inside dialog? |
| toHaveCount mismatch | Row count differs | Fix expected count in test-data. Verify: is table loaded? Filtered? If `Received: 0` while a dialog is open → aria-hidden trap, see **Table-Specific Errors** |

### Assertion type rule

Sungen picks assertion based on element type:
- **Input** (`field`, `textarea`, `search`, `dropdown`, `slider`) → `toHaveValue()`
- **Text** (everything else: `message`, `heading`, `label`, `row`) → `toHaveText()`
- **Partial** (`contains` keyword) → `toContainText()`

If `toHaveText` fails on an input → the Gherkin step has the wrong target type. Fix: change **only the element-type token** in `.feature` (e.g. `[Email] message` → `[Email] field`). This is the one permitted `.feature` edit — do not change the reference name, value, or anything else.

---

## Table-Specific Errors

| Error | Diagnosis | Fix |
|---|---|---|
| `tableRow is not defined` | Column assertion without preceding row scope step | The Gherkin is missing a row-scope step — this is a **QA authoring gap → report it, let it FAIL**. Do NOT add the step during run-test (the Gherkin is frozen). |
| `toHaveText` on cell fails (with columns) | Wrong column index in `columns` config | Re-count columns in snapshot (0-indexed). Fix `index` in selectors.yaml |
| `toBeVisible` on cell fails (no columns) | `filter({ hasText })` didn't match | Check exact cell text in snapshot. Fix value in test-data |
| Row/cell count reads 0 while a dialog is open, rows visibly present behind it | **aria-hidden trap**: the modal (Radix/MUI/HeadlessUI…) sets `aria-hidden="true"` on the background; plain `getByRole('row'/'cell')` reads the a11y tree, which is empty behind a modal. Twin symptom: count-0 assertions (`table is empty`, `row not exists`) false-PASS under the same condition | Re-run `sungen generate` — table locators from sungen ≥3.2.8 emit `getByRole(…, { includeHidden: true }).filter({ visible: true })` and are immune. Do NOT edit the expected count or weaken the assertion — the rows exist; the old locator measured the wrong tree |
| Row filter matches 0 rows | Filter text doesn't match any row content | Re-snapshot → find actual row text. Fix filter value in test-data |
| Row filter matches multiple rows | Filter text is too generic (matches multiple rows) | Use more specific filter text (unique identifier like email, ID) |
| Table not found | Wrong table name or table not rendered | Re-snapshot → copy exact table accessible name |

---

## Auth Errors

| Symptom | Fix |
|---|---|
| Redirect to login page | Auth expired. Ask user to log in manually via MCP browser |
| `storageState` file not found | Ask user to log in manually via MCP browser, then save storage state |
| Most tests timeout on first step | Auth expired — ask user to re-authenticate via MCP browser |
| Page shows home instead of target | SPA + expired auth. Re-authenticate via MCP browser. (If a wait is genuinely needed, tune `specs/base.ts` — do NOT add a `wait for` step to the frozen `.feature`.) |

**Never use `sungen makeauth`.** Always let the user log in manually via the MCP browser.

---

## Sungen Compile Errors

| Error | Fix |
|---|---|
| Unknown step pattern | The Gherkin uses a step the compiler doesn't recognize — a **QA authoring issue → report it, let it FAIL**. Do NOT rewrite the step during run-test (the Gherkin is frozen; fix belongs in create-test/review). |
| Missing selector | Add key to `selectors.yaml` |
| Missing variable | Add key to `test-data.yaml` |
| Invalid selector type | Use: role/testid/placeholder/label/text/locator/page/upload/frame |

---

## Flow-Specific Errors

| Error | Diagnosis | Fix |
|---|---|---|
| Navigation timeout between screens | Cross-screen transition takes too long or URL mismatch | Verify the target URL path; tune navigation waits in `specs/base.ts`. Do NOT add a `wait for page` step to `.feature` — if the flow genuinely needs one, **report it** as a Gherkin gap for QA. |
| Selector `"screen:element"` not found | Namespace key missing or wrong format | Ensure colon-namespaced key in `selectors.yaml` is **quoted**: `"login:submit":`. Check screen prefix matches `[Screen:Element]` ref in Gherkin |
| Test data `screen.key` undefined | Phase namespace mismatch | Verify `test-data.yaml` uses dot-namespaced keys: `login.email`, `submission.nominee`. Keys must match `{{screen.key}}` refs in `.feature` |
| State lost between screens | Auth/session expired during multi-screen flow | Ensure all screens in the flow share the same `@auth:role` tag. Check if the app invalidates sessions on navigation |
| Duplicate selector key across screens | Two screens use same element name without namespace | Always use `[Screen:Element]` format in flow `.feature`. Selectors must use `"screen:element":` quoted keys |

---

## API Request Errors (`@api` / catalog)

| Error | Diagnosis | Fix |
|---|---|---|
| `400 "Unexpected field"` on a file upload | Endpoint accepts **multiple files under one field**, but the catalog declared a single file (one part sent) | In `apis.yaml`, make that `files:` field an **array** — one `:param` per file: `files: { gift_image: [":gift_image_1", ":gift_image_2"] }`. Add matching `test-data` paths. This is a real automatable case — do NOT defer to `@manual`. |
| `415 Unsupported Media Type` on upload | Sent multipart where the endpoint wants a raw binary body (or vice-versa) | Use `bodyFile:` (raw binary body) instead of `files:` (multipart part), or the reverse — they are mutually exclusive. |
| `fixture "…" not found` | The referenced file isn't on disk | Drop the sample file under `qa/fixtures/` and reference it by name from `test-data`. |

---

## Performance & Infrastructure Errors → Fix in `specs/base.ts`

All generated `.spec.ts` import from `specs/base.ts` — shared context caching, navigation, overlay cleanup. AI **can and should** tune `base.ts` to match the project.

| Symptom | Root cause | Fix |
|---|---|---|
| Server 429 (rate limited) | Too many browser contexts | Fix `contextCache` to reuse sessions per `storageState` |
| Tests slow with `--workers=1` | Redundant navigation | Fix goto patch: skip if `currentPath === url` |
| Previous test's modal blocks next | Overlay not cleaned up | Add/improve Escape + backdrop click in cleanup hook |
| All tests fail on first navigation | `page.url()` is `about:blank` | Add try/catch in goto patch |
| Flaky timeouts on SPA pages | Default timeout too short for app | Increase `actionTimeout` / `navigationTimeout` |
| Tests pass individually but fail in batch | Shared state leaking between tests | Isolate context per test or reset state in `beforeEach` |

### What AI CAN fix in `base.ts`

- Timeout tuning (increase for slow APIs, decrease for fast apps)
- Custom overlay/modal dismiss logic (project has unique close patterns)
- Navigation wait strategy (`networkidle` vs `domcontentloaded` vs custom)
- Context caching strategy (per-role, per-session)
- Cookie/localStorage cleanup between tests

### What AI should NOT move into `base.ts`

- Individual selector fixes → belong in `selectors.yaml`
- Test data values → belong in `test-data.yaml`
- Single-test workarounds → belong in the `.spec.ts` directly

---

## Smart Fix Strategy

### When multiple tests fail on the same element
Fix the **root cause once** — don't fix each test individually. Group by selector key, fix selectors.yaml, recompile, re-run batch.

### When you're unsure about the fix
**Re-snapshot** — `browser_navigate` to the failing page, take `browser_snapshot`, compare the live state against what the test expects. This is faster than guessing.

### When the fix might break other tests
After fixing selectors.yaml, run ALL tests (not just the failing one) to catch regressions from renamed/changed selectors.

### When nothing works after 3 attempts
Ask the user. The issue might be: dynamic content, race condition, environment-specific state, or a real application bug.
