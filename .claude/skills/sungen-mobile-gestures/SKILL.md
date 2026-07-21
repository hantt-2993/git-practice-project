---
name: sungen-mobile-gestures
description: 'Mobile gesture patterns (swipe, long-press, scroll-to, pinch, pull-to-refresh) — Gherkin syntax + Appium MCP mapping. Auto-loaded for @platform:mobile/android/ios screens.'
user-invocable: false
---

## Purpose

Document the **mobile-only interactions** that have no web equivalent, so the AI can (a) drive them
during exploration via Appium MCP and (b) write Gherkin steps for them. These are gestures the web
patterns (`click`, `hover`, `fill`) don't cover.

> Codegen status (Phase 3): the Appium adapter now **compiles** these gesture steps to WebdriverIO:
> - **`tap` / `taps`** — synonym for `click` (→ `.click()`); **`double-tap`** → double-click.
> - **`scroll to [X]`** → `.scrollIntoView()` (shared `scroll-action` template).
> - **`swipe <dir> on [X]`** → `mobile: swipeGesture`.
> - **`long-press [X] [for N seconds]`** → `mobile: longClickGesture`.
> - **`rotate to landscape|portrait`** → `driver.setOrientation(...)`.
> - **`pull-to-refresh on [X]`** → fast `mobile: swipeGesture` (direction down).
> - **`pinch-zoom in|out on [X]`** → `mobile: pinchOpenGesture` / `pinchCloseGesture`.
> - **`send app to background for N seconds`** → `driver.background(N)`.
> - **`open notification panel`** → `driver.openNotifications()`. **Android-only** — XCUITest has no
>   notification-shade automation; on iOS the generated step throws loud. Keep such scenarios `@platform:android`.
> - **`tap top of [X]`** / **`tap [X] at top`** → tap the element's **visible top edge** (`mobile: clickGesture`
>   at top-centre from the element bounds) instead of its centre — use when the centre is occluded by a
>   floating bottom bar so a normal centre tap would hit the bar.
>
> Still exploration-only (no codegen yet): grant/deny permissions, clipboard set/get, dismiss system
> dialog — author with the `appium_*` tool calls below; templates land in a later phase.
>
> 📜 **`scroll to [X]` — two failure modes seen, with the real cause (measured):**
> 1. *"Default scrollable element '//android.widget.ScrollView' not found"* — wdio's mobile scroll runs
>    `$$('//android.widget.ScrollView')` and throws if 0 match. This is **state-dependent**: that node
>    exists on a list/Home screen but NOT on every screen (tool/tab screens may lack it). If scroll runs
>    while the app is on a screen without one → this error. Not "the screen can't scroll".
> 2. **`.scrollIntoView()` is a NO-OP when the target is already inside the scroll viewport** — even if it's
>    visually **occluded by a floating bottom nav**. scrollIntoView only scrolls things that are *off-screen*;
>    it has no concept of z-order occlusion (verified: element bounds identical before/after, centre tap
>    still hit the nav). So scroll **cannot** fix an occluded-by-overlay element → use **`tap top of [X]`**
>    (visible-point tap), not scroll.
>
> `scroll to [X]` is still useful for genuinely **off-screen** items: it uses Android `UiScrollable`
> (accessibility-id targets) or a `mobile: scrollGesture` fallback.
>
> ⚠️ **Flutter note:** `.scrollIntoView()` looks for a native `android.widget.ScrollView`. Flutter
> (and some RN) scrollables don't expose one, and a screen whose content fits the viewport isn't
> scrollable at all — there `scroll to` fails or no-ops. For an element merely **occluded by a floating
> bottom nav** on a non-scrollable screen, neither scroll nor `element.click()` (taps the occluded
> centre) works; that needs a visible-point/coordinate tap (not yet supported) → tag such a scenario
> `@manual` for now.

---

## Gesture catalog

All map to the `appium_gesture` MCP tool (action + params). Element-relative gestures pass `elementUUID`
from `appium_find_element`; screen gestures pass `direction` or coordinates.

| Intent | Proposed Gherkin | `appium_gesture` |
|---|---|---|
| Tap | `User tap [Settings]` | `action=tap, elementUUID` |
| Double-tap | `User double-tap [Photo]` | `action=double_tap, elementUUID` |
| Long-press | `User long-press [Item] for 2 seconds` | `action=long_press, elementUUID, duration=2000` |
| Swipe (dismiss/switch/carousel) | `User swipe left on [Card]` | `action=swipe, elementUUID, direction=left` |
| Pull-to-refresh | `User pull-to-refresh on [Feed]` | `action=swipe, direction=down, speed=fast` |
| Scroll a list | `User scroll down on [Feed]` | `action=scroll, direction=down` |
| Scroll until visible | `User scroll to [Footer]` | `action=scroll_to_element, strategy, selector, direction` |
| Pinch zoom in/out | `User pinch-zoom in on [Map]` | `action=pinch_zoom, elementUUID, scale` (>1 in, <1 out) |
| System back | `User go back` | `action=back` |
| Drag & drop | `User drag [A] onto [B]` | `appium_drag_and_drop` (separate tool) |

Other device-level actions (separate MCP tools, future Gherkin):
- Rotate: `appium_orientation` — `User rotate to landscape`
- Permission dialog: `appium_mobile_permissions` / `appium_alert` — `User grant [Location] permission`
- Background/foreground: `appium_app_lifecycle` — `User send app to background for 5 seconds`
- Clipboard: `appium_mobile_clipboard` — `User paste into [Field]`
- Notifications: open panel via `appium_mobile_device_control`

---

## Authoring guidance

- **Prefer `scroll_to_element` over blind scrolling.** When a target may be off-screen, use
  `appium_gesture action=scroll_to_element` (same strategy+selector as the find) rather than repeated
  `appium_find_element` — it stops when the element appears or the page stops scrolling.
- **Direction semantics**: `swipe` = dismiss / switch screen / carousel / pull-to-refresh (use
  `speed=fast`); `scroll` = browse content in a list/feed. Choose by intent, not interchangeably.
- **Long-press duration**: default 2000ms; pass `duration` for context menus that need a longer hold.
- **Element vs screen**: pass `elementUUID` to gesture relative to an element; omit it (+ `direction`)
  to gesture on the whole screen.
- **Gestures in the navigation recipe**: a `Background:` step like `When User scroll to [X]` or
  `And User swipe up on [Feed]` is a valid nav hop — `sungen-capture-mobile` replays it to reach the
  target screen before scanning (see "Background = the navigation recipe" in `sungen-gherkin-syntax`).

---

## Selectors for gestures

Same rules as `sungen-selector-fix-mobile`: `accessibility-id` first, then `id`, platform-native, xpath.
For `scroll_to_element`, the `strategy`+`selector` you pass are the target you're scrolling toward — keep
them stable (accessibility-id) so the scroll terminates reliably.

---

## What this skill does NOT do

- Does not implement gesture codegen (templates land in a later phase).
- Does not replace `sungen-gherkin-syntax` — it supplements it with the mobile-only step vocabulary.
- Does not cover tap/set-value/assertions (those are the shared Tier-1 patterns already supported).
