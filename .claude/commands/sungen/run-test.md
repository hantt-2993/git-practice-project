---
name: run-test
description: 'Generate selectors + auth state (Playwright MCP for web / Appium MCP for mobile), compile, and run tests — auto-fixes selectors on failure'
argument-hint: "[screen-name] [--env <locale>] [--ios|--android|--both]"
allowed-tools: Read, Grep, Bash, Glob, Edit, Write, AskUserQuestion, mcp__playwright__browser_navigate, mcp__playwright__browser_snapshot, mcp__playwright__browser_take_screenshot, mcp__playwright__browser_wait_for, mcp__playwright__browser_evaluate, mcp__playwright__browser_run_code, mcp__playwright__browser_storage_state, mcp__playwright__browser_set_storage_state, mcp__appium-mcp__select_device, mcp__appium-mcp__appium_session_management, mcp__appium-mcp__generate_locators, mcp__appium-mcp__appium_get_page_source, mcp__appium-mcp__appium_find_element, mcp__appium-mcp__appium_gesture, mcp__appium-mcp__appium_screenshot, mcp__appium-mcp__appium_set_value
---

## Role

You are a **Senior Developer**.
- **Web screens/flows** → use `sungen-selector-fix`, `sungen-selector-keys`, and `sungen-error-mapping` skills (Playwright MCP + `npx playwright test`).
- **Mobile screens** (`platform: mobile` in `qa/capabilities.yaml`) → use `sungen-selector-fix-mobile`, `sungen-capture-mobile`, `sungen-mobile-gestures`, `sungen-selector-keys` (Appium MCP + `npm run test:mobile`).

## Platform detection (do this FIRST)

Read `qa/capabilities.yaml` and check the `platform` field.

- If `platform: mobile` → switch to the **mobile path** (below).
- If `platform: web` or field absent → follow the **web path** (all steps below, unchanged).

### Mobile path

When `platform: mobile`:

- **Selectors**: use **Appium MCP** (`select_device` → `appium_session_management(create)` → `generate_locators`), per the `sungen-selector-fix-mobile` skill. Also load `sungen-capture-mobile` and `sungen-mobile-gestures`.
- **Auth**: web Phase 0.5 (`storageState`) does not exist on mobile. When the feature has `@auth:<role>`, check `specs/.auth-mobile/<role>.json`; if missing, run the guided auth-contract builder (Phase 0.5 in `sungen-selector-fix-mobile`) BEFORE Phase 1.
- **Compile**: `[ -x ./bin/sungen.js ] && ./bin/sungen.js generate --screen <name> --framework appium || npx sungen generate --screen <name> --framework appium`
- **OS selection**: parse the target OS from `$ARGUMENTS` — `--ios`, `--android`, or `--both`
  (alias: `--platform <android|ios|both>`) → set `MOBILE_PLATFORM=<value>`. Default to `android` when no flag is given.
- **Run**: WebdriverIO, not Playwright. Scope one spec with `SUNGEN_SPECS`; prefix the parsed `MOBILE_PLATFORM`:
  ```bash
  # Android (default — no flag, or --android)
  SUNGEN_SPECS='./specs/generated/<name>/<name>.spec.ts' npm run test:mobile
  # iOS only (--ios)
  SUNGEN_SPECS='./specs/generated/<name>/<name>.spec.ts' MOBILE_PLATFORM=ios npm run test:mobile
  # both OSes (--both)
  SUNGEN_SPECS='./specs/generated/<name>/<name>.spec.ts' MOBILE_PLATFORM=both npm run test:mobile
  ```
  `wdio.conf.ts` auto-selects `@wdio/globals` specs and auto-starts Appium. iOS needs a booted Simulator and `IOS_BUNDLE_ID`/`IOS_UDID` env vars.
- **Results**: the wdio reporter writes `<name>-test-result.<android|ios>[.<env>].json` — one file per capability, so a both-OS run keeps both outcomes.
- **Skip** the "Playwright command guidelines" section below — it applies to web only.
- The phased waves (smoke → priority → full → regression), attempt budgets, and next-steps mirror the web flow — follow the `sungen-selector-fix-mobile` skill for the mobile equivalents.

Stop here for mobile — do not continue to the web path.

> ⛔ **Source of truth — the live page/device is NOT the oracle; `.feature`/`test-data`/`spec.md` are.** Auto-fix is for **selector-resolution** failures (wrong locator → fix `selectors.yaml`). An **assertion-value** failure where the app contradicts the spec is a **CANDIDATE BUG → report it, let it FAIL** — never loosen the rule, weaken the assertion, edit the expected value/`.feature`, or hand-edit the generated `.spec.ts` to make it pass. See `sungen-error-mapping` § "Source of truth".

> ⛔ **The `.feature` Gherkin is QA-approved and FROZEN.** During auto-fix you may write
> **only** `selectors.yaml`, `test-data.yaml` (and other `*.yaml` data), plus the **one narrow
> `.feature` edit** allowed: the **element-type token** on a `[Reference]` (e.g. `field`→`textbox`,
> `button`→`link` — selector resolution, not test logic). You must **NOT** change the Gherkin's
> content or logic: no rewriting/adding/removing steps, no `wait for` steps, no changed expected
> values, no weakened assertions. A failure that would need any of those is a **CANDIDATE BUG /
> QA finding → report it, let it FAIL** (it may be a real bug). The live page is NOT the oracle;
> never hand-edit the generated `.spec.ts` either. See `sungen-error-mapping` § "HARD RULE".
> (A `password > 8` test that fails on 6 chars is a bug to report, not a `>= 6` edit.)

## Parameters

Parse from `$ARGUMENTS`:
- **name** — screen or flow name. If missing, ask the user.
- **`--env <locale>`** — optional. Sets `SUNGEN_ENV=<locale>` for the test run so the runtime test-data resolver merges `<name>.<locale>.yaml` over the base, and `playwright.config.ts` writes results to `<name>-test-result.<locale>.json`. Accept `--locale <locale>` as an alias.
- **`--ios`**, **`--android`**, **`--both`** (mobile only) — optional. Sets `MOBILE_PLATFORM` for the test run. Default: `android` if not specified. Parsed into `MOBILE_PLATFORM=<value>` and used in WebdriverIO test runs.

If `--env` is passed but no value follows, ask the user which locale to use.

**`--env <locale>` pre-flight**: when `--env` is passed AND the matching overlay file doesn't exist yet (`test-data/<feature>.<locale>.yaml` missing), tests will silently fall back to base locale values — the run will execute but won't actually exercise the locale. Before kicking off Phase 0.5, check:

```bash
ls qa/<screens|flows>/<name>/test-data/*.<locale>.yaml 2>/dev/null | wc -l
```

If the count is 0 → use `AskUserQuestion` to offer:
- **Run `/sungen:locale <name> <locale>` first** (Recommended) — bootstrap the overlay before running tests
- **Continue anyway** — run with empty overlay (tests will assert base-locale text, will likely fail on a real locale page)
- **Cancel**

Skip this pre-flight when `--env` matches the base locale (no overlay needed in that case).

**Auto-detect context**: check if `qa/api/<name>/` or `qa/api/flows/<name>/` exists → **API unit mode** (below). Else if `qa/flows/<name>/` → flow mode (base path: `qa/flows/<name>/`). Else `qa/screens/<name>/` → screen mode (base path: `qa/screens/<name>/`).

## API unit mode (driver-api) — no selectors

If the unit is **api-first**, skip every selector/capture phase (an API test has no DOM). Instead:

1. **Resolve the datasource** — ensure the `kind: api` datasource's `base_url` + auth are wired in `qa/datasources.yaml` + `.env.qa` (the `${X_URL}` key from `sungen api init`). A `production` datasource is refused unless `SUNGEN_ALLOW_PROD=1`.
2. **Compile**: `[ -x ./bin/sungen.js ] && ./bin/sungen.js generate --area <name> || npx sungen generate --area <name>` → `specs/generated/api/<name>/`.
3. **Run**: `npx playwright test specs/generated/api/<name>/<name>.spec.ts` (per-spec JSON results, as below).
4. **Auto-fix** (no selectors — the failure classes differ): use `sungen-error-mapping`.
   - **401/403** → wire `@hybrid` + `@auth:<role>` (reuse the UI session) or the catalog `Bearer :token` header; suggest `sungen makeauth <role>`.
   - **datasource/base_url unresolved** → set the `${X_URL}` key in `.env.qa`.
   - **missing/empty bound param** → trace `{{var}}` to test-data or a prior `@api` response; fill it.
   - **`expect.status` mismatch** → reconcile against `apis.yaml`/spec (the catalog is the oracle); **never hand-edit the generated spec** (re-`generate --area` instead).
   - **400 "parameter missing" / body ignored** → the endpoint wants a form body, not JSON → set `encoding: form` (or `multipart`) on the catalog entry, re-`generate --area`. Don't mark the scenario `@manual`.
   - **flaky** → enforce self-cleaning flows, per-row isolation (`@cases`), `@concurrent` caps.
5. **Integrity + trace** — `sungen script-check --area <name>` (verify the spec is a 1:1 of the Gherkin; on DRIFT re-`generate --area`, never hand-edit) and `sungen trace --area <name>` (process map + HUMAN-LOOP FOCUS). Then report + offer next steps.

## Pre-run (phased — per `sungen-selector-fix` skill)

1. Verify `<base>/<name>/` has `.feature` + `test-data.yaml`.
2. **Phase 0 — Selector Pre-gen**: if `selectors.yaml` is missing/empty or doesn't cover the feature file's `[Reference]`s, apply the following decision tree before running Phase 0 from `sungen-selector-fix`:

   ```
   Phase 0 — Selector Generation decision tree

   Live page reachable? (URL provided and loads without error)
     YES → existing flow: browser_navigate → wait for page to fully load (no spinner/skeleton/empty table) →
            one browser_snapshot → cross-verify every [Reference] label vs snapshot name →
            generate selectors.yaml (verified entries; explicit YAML for any label≠DOM-name mismatch)
     NO  → spec_figma.md exists in requirements/?
             YES → provisional flow (sungen-capture mode figma-pat + sungen-selector-fix skills):
                   1. Read filtered Figma node data from spec_figma.md (## Components + ## Text Inventory)
                   2. Apply selector priority from sungen-selector-fix § Step 3 (testid > role+name > label > placeholder > text > locator CSS last)
                   3. Write selectors.yaml — every provisional entry gets this comment on the line above:
                          # @needs-live-verify source=figma node_id=<id>
                   4. Compile: Screen: sungen generate --screen <name>. Flow: sungen generate --flow <name> — must succeed
                   5. Phase 1 smoke check runs; tests using unverified selectors may fail
                      → auto-fix triggers on next run-test invocation when a live page is available
             NO  → hard stop: print the following message and stop:
                   "Cannot generate selectors: no live page URL and no spec_figma.md found.
                    Options:
                    • Provide the live URL so Playwright MCP can snapshot the page, OR
                    • Run: sungen add --screen <name> --figma <figma-url>  to generate spec_figma.md first"
   ```

   **Auto-fix on subsequent runs**: when `run-test` is invoked again with a reachable live page, Phase 0 compares the DOM snapshot against existing `selectors.yaml` entries. Entries tagged `# @needs-live-verify` are treated as candidates — if the actual selector differs, the entry is replaced and the comment removed (entry becomes verified). Entries that already match are also promoted to verified (comment removed).

   **`@needs-live-verify` comment format** (one comment line, directly above the YAML key):
   ```yaml
   # @needs-live-verify source=figma node_id=<figma-node-id>
   submit-button:
     type: role
     value: button
     name: "Submit"
   ```
3. **Phase 0.5 — Auth Persistence**: if the feature has `@auth:<role>` tags and `specs/.auth/<role>.json` is missing/expired, run Phase 0.5 from `sungen-selector-fix` — user logs in manually in MCP browser → `browser_storage_state` → `specs/.auth/<role>.json`. Offer `sungen makeauth <role>` as CLI fallback only if `browser_storage_state` isn't available in this MCP version.
4. Compile via local-first dispatcher so the sungen monorepo's unpublished selector-resolver features (i18n `{{var}}` interpolation, namespaced selector lookup) are picked up:
   - **Screen**: `[ -x ./bin/sungen.js ] && ./bin/sungen.js generate --screen <name> || npx sungen generate --screen <name>`
   - **Flow**: `[ -x ./bin/sungen.js ] && ./bin/sungen.js generate --flow <name> || npx sungen generate --flow <name>`

   Default: runtime data loading from YAML. Use `--inline-data` only if user requests compile-time hardcoded values.

## Run & Fix (phased — per `sungen-selector-fix` skill)

5. **Phase 1 — Smoke Check**: Run first 5 `@high` scenarios only. If failures → diagnose, fix fundamentals (page selector, auth, base @steps), re-run. Max 2 attempts. If still broken → ask user.
6. **Phase 2 — Priority Wave**: Run all `@high` scenarios. Fix only failures from this wave. Max 2 attempts. Shared selectors fixed here cascade to later phases.
7. **Phase 3 — Full Run**: Run all tests. Fix only **new** failures (elements unique to `@normal`/`@low`). Max 1 attempt. Don't loop on low-priority failures.
8. **Phase 4 — Regression**: One final full run. Report results. No more fix loops.
9. **Phase 8 — Serial-cascade risk check** (#414): If any scenario has many steps, a skipped test may cause downstream steps to be incorrectly skipped due to the serial-cascade sensor detecting false "not reached" conditions. When you see "test skipped" messages during Phase 3–4 runs, check if the skipped scenario is a **blockers-exist** dependency in the test ledger (`sungen ledger query --screen <name>`). If the scenario had high step count and cascade fired, offer: *"Scenarios with deep steps can trigger serial-cascade skipping. Consider parallelizing this spec with `@concurrent` tags or breaking into smaller scenarios. See `sungen-selector-fix` § Phase 8."* Let the user decide whether to refactor (do not auto-apply parallelization).
9. **Integrity check & trace (always run after the final run).**
   - `sungen script-check --screen <name>` — verify the generated spec is a **1:1** of the Gherkin (every non-@manual scenario ↔ one `test()`, no drift). If it reports **DRIFT** (spec hand-edited or stale), re-run `sungen generate --screen <name>` so the spec matches the feature, then re-run — **never hand-edit the generated spec** (auto-fix must edit `selectors.yaml`, not the `.spec.ts`).
   - `sungen ledger record --screen <name> --step run --ms <elapsed>` (record this run), then `sungen trace --screen <name>` — show the process map + bottlenecks + **HUMAN-LOOP FOCUS** (the @manual scenarios the QA must verify) to the user.
10. **Capability-pending offer (consent-gated).** If `sungen audit --screen <name>` reports `AUTOMATION-READY-PENDING` (or the run shows `@requires:<cap>` tests skipped "requires …"), these are **automation-ready** scenarios waiting on an opt-in driver. Use `AskUserQuestion` to offer: *"N scenario(s) are automation-ready — enable `<cap>` to run them? (`sungen capability add <cap>`)"*. **Only on the user's yes** run `sungen capability add <cap>` then re-run those specs; on no, leave them skipped (they are NOT failures and NOT manual). **Never auto-install.**

## Playwright command guidelines

**Multi-feature screens** — `sungen generate --screen <name>` produces one `<basename>.spec.ts` per `.feature` file (e.g. `home.spec.ts` + `home-modal.spec.ts`). You must **invoke playwright once per spec file** so each gets its own JSON result that `sungen delivery` can pick up. Do NOT run a single command with the directory as the test argument — that bundles everything into one results file that delivery can't disambiguate.

**Per-spec JSON results** — each invocation writes its JSON report to a path matching the spec basename. When `--env <locale>` was parsed from `$ARGUMENTS`, prepend `SUNGEN_ENV=<locale>` — `playwright.config.ts` auto-inserts `.<locale>` before `.json` in the output path:

```bash
# ✅ Screen with 1 feature
PLAYWRIGHT_JSON_OUTPUT_NAME=specs/generated/<name>/<name>-test-result.json \
  npx playwright test specs/generated/<name>/<name>.spec.ts

# ✅ Screen with multiple features — loop in shell:
for spec in specs/generated/<name>/*.spec.ts; do
  base=$(basename "$spec" .spec.ts)
  PLAYWRIGHT_JSON_OUTPUT_NAME="specs/generated/<name>/${base}-test-result.json" \
    npx playwright test "$spec"
done

# ✅ Locale 'vi' — same loop, just prepend SUNGEN_ENV=vi
for spec in specs/generated/<name>/*.spec.ts; do
  base=$(basename "$spec" .spec.ts)
  SUNGEN_ENV=vi \
  PLAYWRIGHT_JSON_OUTPUT_NAME="specs/generated/<name>/${base}-test-result.json" \
    npx playwright test "$spec"
done
# → writes <basename>-test-result.vi.json for each feature

# ✅ Flow
PLAYWRIGHT_JSON_OUTPUT_NAME=specs/generated/flows/<name>/<name>-test-result.json \
  npx playwright test specs/generated/flows/<name>/<name>.spec.ts
```

**DO NOT** pass `--reporter=...` flag — it overrides the reporters from `playwright.config.ts` and disables the JSON reporter that `sungen delivery` depends on.

```bash
# ❌ Wrong — --reporter flag disables the config's JSON reporter
npx playwright test specs/generated/<screen>/<screen>.spec.ts --reporter=list

# ❌ Wrong — no env var → writes to default test-results/results.json
# (overwritten on every screen run, loses per-screen tracking)
npx playwright test specs/generated/<screen>/<screen>.spec.ts
```

If you want to filter scenarios, use `-g "<pattern>"` instead of a reporter override.

`sungen delivery` reads per-feature `<basename>-test-result[.env].json` files (one per feature in the screen) and writes one CSV/XLSX per feature (e.g. `home-testcases.csv` + `home-modal-testcases.csv`). When `--env <locale>` was used here, run delivery with the same locale (`/sungen:delivery <name> --env <locale>`) so it picks the matching `*-test-result.<locale>.json` files and produces `*-testcases.<locale>.csv` / `.xlsx`.

## Next steps

After showing results, use `AskUserQuestion` to offer next steps:

If all tests **passed**:
- **`/sungen:create-test <screen>`** — Add more test cases (Recommended)
- **Done** — All tests passed, I'm finished

If tests **failed** (after retries):
- **`/sungen:run-test <screen>`** — Re-run after manual fixes
- **`/sungen:create-test <screen>`** — Revise test cases
- **Done for now** — I'll fix manually later
