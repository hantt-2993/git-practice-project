---
name: add-flow
description: 'Add a new Sungen flow — scaffolds directories for E2E cross-screen testing, helps fill spec.md, and can capture visuals via the capture skills'
argument-hint: "[flow-name] [--path <start-url>] [--reach <steps>]"
allowed-tools: Read, Grep, Bash, Glob, Edit, Write, AskUserQuestion, mcp__playwright__browser_navigate, mcp__playwright__browser_take_screenshot, mcp__playwright__browser_snapshot, mcp__figma__get_design_context, mcp__figma__get_variable_defs, mcp__figma__get_screenshot, mcp__appium-mcp__select_device, mcp__appium-mcp__appium_session_management, mcp__appium-mcp__generate_locators, mcp__appium-mcp__appium_get_page_source, mcp__appium-mcp__appium_find_element, mcp__appium-mcp__appium_gesture, mcp__appium-mcp__appium_screenshot
---

You are adding a new Sungen flow for E2E cross-screen test generation.

## Platform detection (do this FIRST)

Read `qa/capabilities.yaml` and check the `platform` field.

- If `platform: mobile` → follow the **mobile path** in each step below.
- If `platform: web` or field absent → follow the **web path** (all steps unchanged).

## Parameters

Parse from `$ARGUMENTS`:
- **flow** — flow name (e.g., `award-submission`, `user-onboarding`)
- **--path \<url\>** — starting page URL path for web (default: `/login`). Not used on mobile.
- **--reach \<steps\>** — (mobile only) navigation recipe for the flow's first screen: a `>`-separated list of nav steps from app launch, e.g. `"tap [My Page] tab > tap [Settings] row"`. Scaffolded into the `Background:`. Ignored (with a warning) on web projects.
- **--description \<text\>** — flow description (optional)

If **flow** is missing, ask: "What is the flow name? (e.g., `award-submission`, `user-onboarding`)"
If **path** is missing (web) or **--reach** is missing (mobile), ask for it accordingly — e.g. "What is the starting URL path? (e.g., `/login`)" for web, or "How do you reach the first screen from app launch? (e.g., `tap [My Page] tab > tap [Settings] row`)" for mobile.

## Steps

### 1. Scaffold the flow

**Web:**
```bash
sungen add-flow --flow <name> --path <path>
```

**Mobile** (`platform: mobile` in `qa/capabilities.yaml`):
```bash
sungen add-flow --flow <name> [--reach "tap [My Page] tab > tap [Settings] row"]
# Directories are always qa/flows/<name>/ — there is no qa/mobile/ tree.
```

This creates:
```
qa/flows/<name>/
├── features/<name>.feature        # Gherkin with @flow tag, Background, sample scenarios
├── selectors/<name>.yaml          # Namespaced keys: "login:submit", "awards:submit"
├── test-data/<name>.yaml          # Namespaced data: login.email, submission.nominee
└── requirements/
    ├── spec.md                    # Flow specification
    └── ui/                        # Screenshots, mockups
```

### 1a. Identify the screens in the flow

Ask the user: "Which screens does this flow visit, in order? (e.g., login → dashboard → award-form → confirmation)"

Record the screen list — you will need it for:
- Filling `spec.md` (Step 3)
- Suggesting `[Screen:Element]` namespace prefixes
- Capturing visuals per screen (Step 2)

### 2. Capture visual source

**Mobile path** (`platform: mobile`):

Use `AskUserQuestion`: *"Capture a live screen via Appium MCP now?"*
- **Yes, capture now** (Recommended) — invoke the `sungen-capture-mobile` skill (Appium MCP) for the first screen of the flow. It replays the `--reach` nav recipe from the `Background:`, scans the locator tree, and saves a screenshot to `requirements/ui/`. Repeat for each screen in the flow as needed.
- **Skip** — user will capture later via `/sungen:run-test` or manually.

Do NOT invoke `sungen-capture` (web/Figma) for a mobile project — use `sungen-capture-mobile` only.

**Web path:**

Use `AskUserQuestion`: *"Pick a visual source for this flow's screens:"*
- **Figma designs** (Recommended for pre-launch) — invoke `sungen-capture` skill (mode figma-mcp) for each screen
- **Live page scan** (dev/staging is up) — invoke `sungen-capture` skill (mode live) for each screen URL
- **Local images** — invoke `sungen-capture` skill (mode local) to load from `requirements/ui/`
- **Skip** — user will drop images manually into `requirements/ui/` later

Each capture skill writes outputs into `qa/flows/<name>/requirements/ui/` and reports back a summary. Do not inline capture logic here — always delegate to the skill so behavior stays consistent with `/sungen:create-test`.

### 3. Fill spec.md

Use `AskUserQuestion`: *"Fill `spec.md` now? (You can reference the captured visuals)"* — offer **Yes, fill now (Recommended)** / **Skip, fill later**.

If yes → open `qa/flows/<name>/requirements/spec.md` and help the user fill:
- **Screens list** — ordered list of screens with URL paths
- **Flow steps** — what the user does at each screen
- **Transitions** — what triggers navigation between screens
- **Business rules** — cross-screen validation, state that persists
- **Test data** — what data is entered at each screen

Reference the captured visuals from Step 2 to suggest field names, form elements, and UI states.

### 4. Next steps

Tell the user what was created, then use `AskUserQuestion` to offer next steps:

- **`/sungen:create-test <name>`** — Create test scenarios for the flow (Recommended)
- **Done for now** — I'll come back later

If user picks `/sungen:create-test`, **you MUST use the Skill tool** to invoke it. Do NOT generate test cases yourself — the skill auto-loads `sungen-gherkin-syntax` and `sungen-tc-generation`.

## Key Rules

- Flows are **independent** from screens — own selectors, own test-data
- Selectors use `[Screen:Element]` namespace format with colon
- YAML keys must be **quoted** due to colon: `"login:submit":`
- Test data namespaced by phase: `login.email`, `submission.nominee`
- `@flow` tag required at feature level
- `Background:` should only contain the starting navigation — the URL path (web) or the `--reach` nav recipe (mobile)
- Each scenario = one phase of the journey
- Mobile flows are tagged `@platform:mobile` and run via `/sungen:run-test <flow>` (WebdriverIO, not Playwright)
