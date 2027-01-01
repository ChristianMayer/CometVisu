# Ocean & Alpine — Design Folder Implementation Plan

**Goal:** implement the two designs (*Ocean* and *Alpine*) as design folders for the `pure` and/or `tile` structures, with **no functional changes to the widget/runtime code**. The work is primarily CSS, design assets, configuration examples and screenshot definitions; the only application-code edit is registering the design names.

**Basis:** the corrected requirements in:

- [`EngineeringRequirements_core_Todos.md`](EngineeringRequirements_core_Todos.md)
- [`EngineeringRequirements_pure_Todos.md`](EngineeringRequirements_pure_Todos.md)
- [`EngineeringRequirements_tile_Todos.md`](EngineeringRequirements_tile_Todos.md)

> **Status (2026-12-27):** the design-folder work (§0–§5) is implemented on `feat/design-ocean-alpine`, and the Ocean/Alpine designs have been updated to adopt the capabilities merged upstream (see §9 and §6). Only the still-deferred issues remain open.

---

## 0. Working assumptions

1. **A design is a folder.** CometVisu loads `designs/<structure>/<name>/basic.css`, `mobile.css`, `custom.css` and `design_setup.js` for both structures (`cv.TemplateEngine`).
2. **A design belongs to one structure.** `cv.Config.designStructureMap` maps design names to `pure` or `tile`.
3. **One folder per structure the design targets.** Designs are grouped by structure, so the same design name can exist for `pure` and `tile`. The implemented layout is:
   * pure: `source/resource/designs/pure/ocean/`, `source/resource/designs/pure/alpine/`
   * tile: `source/resource/designs/tile/ocean/`, `source/resource/designs/tile/alpine/`
   `cv.Config.getDesignPath()` resolves `designs/<structure>/<design>`, so `ocean` and `alpine` are valid names for both structures.
4. **No Shadow DOM.** `tile` components are Light DOM; designs style real classes and CSS variables.
5. **Feature requests are not part of this plan.** They are deferred to §6. If a design folder cannot be completed without one, stop and raise it before changing code.

### 0.1 Terminology and target folders

* **Structure** = the rendering engine: `pure` or `tile`.
* **Design** = a folder under `source/resource/designs/<structure>/<name>/` containing CSS, fonts/images and `design_setup.js` for one structure.

Both structures are in scope. Design names are shared between structures and resolved per structure; the implemented mapping is:

| Structure | Design | Folder | Registry |
| --- | --- | --- | --- |
| `pure` | Ocean | `source/resource/designs/pure/ocean/` | `designStructureMap.pure` |
| `pure` | Alpine | `source/resource/designs/pure/alpine/` | `designStructureMap.pure` |
| `tile` | Ocean | `source/resource/designs/tile/ocean/` | `designStructureMap.tile` |
| `tile` | Alpine | `source/resource/designs/tile/alpine/` | `designStructureMap.tile` |

`getStructureName()` prefers the configuration's structure over the design name, so registering the same name in both `designStructureMap` lists is intentional and unambiguous. The implementation phases below use “pure” and “tile” to mean the structures, not the design folders.

### Implementation status

Phases 0–3 are implemented:

* the four folders above exist, and the names `ocean` and `alpine` are registered in both `cv.Config.designStructureMap.pure` and `.tile`;
* tokens, local fonts/icons, shell/layout and widget styling are in place;
* the tile designs use `@use "source/resource/designs/tile/tile/basic"` and inherit the existing tile layout;
* the designs were checked with `?config=demo&design=ocean|alpine` (pure) and `?config=demo-tile&design=ocean|alpine` (tile), at desktop and mobile widths, in light and dark mode.

Phases 4–5 are implemented for this branch:

* the existing `demo` and `demo-tile` configurations are the visual widget test pages;
* design overview screenshots are generated from them and referenced by the EN/DE manual pages
  (definitions in `doc/manual/_screenshots/design_*.json`);
* each design folder has a README with tokens, assets, usage and known limitations;
* the EN/DE manual has a Ocean/Alpine design page and updated design table;
* compile and lint pass, and the Karma suite passed with 1820 tests
  (3 skipped).

### Changes merged from `develop` during implementation

The branch was updated to `develop` on 2026-12-08. Relevant to the designs:

* **#1576 / FR-16 (#1539) — plugin theming through shared design tokens.** Adds `cv.util.DesignTokens`, the `--cv-plugin-*` / `--cv-chart-*` contract in `designs/designglobals.css`, plugin CSS for rss/rsslog/tr064/gauge/upnpcontroller, and token reading in diagram, diagram2, powerspectrum, openweathermap, clock and strftime.
* **#1577 / FR-09 (#1535) — targeted pure inline-style cleanup.** Moves visual inline styles to CSS custom properties in `AbstractWidget`, `Group`, `Image`, `InfoTrigger`, `Audio`, `ColorChooser` and `MultiTrigger`.
* **#1582 (#1581) — CI screenshot generation fixed.** Restores the screenshot pipeline used by the design pages.
* **#1531 / #1575 — optimistic state contract and fix.** Provides `data-pending` / `data-error` / `data-moving`, which the designs style in §9.3.
* Not design-related: **#1580** (Sentry-blocked startup).

> **Build note:** a running automatic build that started before the new folders existed may not serve them until it rescans `source/resource/designs`. If a new design still returns 404 for `resource/designs/<name>/basic.css`, rebuild or restart the automatic build.

---

## 1. The only unavoidable code change

`cv.Config.getStructure()` relies on `cv.Config.designStructureMap`:

```js
designStructureMap: {
  pure: ['discreet', 'discreet_sand', 'discreet_slim', 'metal', 'ocean', 'alpine', 'pitchblack', 'pure'],
  tile: ['tile', 'ocean', 'alpine']
}
```

A design name must be registered here so `getStructureName()` recognises it when the configuration does not set the structure explicitly. The same name may appear in both lists; `getDesignPath()` then resolves `designs/<structure>/<design>`.

**Implemented edits (`source/class/cv/Config.js`):**

* add `ocean` and `alpine` to `designStructureMap.pure`
* add `ocean` and `alpine` to `designStructureMap.tile`

This is the **only** change under `source/class/cv` that the design-folder work needs. Design assets (CSS, fonts, images) are already covered by `@asset(designs/*)` in `cv.Application`, so no asset registration is required.

> **Explicit exception:** the pure structure gained a `themetoggle` widget
> (`cv.ui.structure.pure.ThemeToggle` + parser) so it can switch between the
> light and dark theme like the tile structure. This was requested separately
> from the design-folder work and is used by the pure demo config.

> Auto-discovery is out of scope for now (FR-22, no issue created). Register the names manually as described above.

Nothing else in `cv.ui.structure.*`, `cv.parser.*` or `cv.plugins.*` has to change for the designs to exist.

---

## 2. Deliverables

For each targeted structure, create one design folder:

```text
source/resource/designs/<structure>/<design>/
  basic.css          # or basic.scss if the design uses the existing tile SCSS pipeline
  mobile.css         # or mobile.scss
  custom.css         # user overrides (can be empty)
  design_setup.js    # design-specific JS (can be empty)
  fonts/             # local woff2/ttf (Ocean/Alpine reuse designs/shared/fonts/)
  img/               # local images/SVGs
```

Plus:

* example configurations and/or visual test pages;
* screenshot definitions in `doc/manual/_screenshots/`;
* a short design README and manual entry;
* the `designStructureMap` registration.

---

## 3. Implementation phases

### Phase 0 — Scaffold and registration (0.5–1 day)

1. Confirm names and whether both structures are in scope.
2. Create the design folders with the required files.
3. Add the names to `cv.Config.designStructureMap`.
4. Verify:
   * `npx qx compile`
   * `npm run source`
   * open `http://localhost:8080/source/?design=<name>` and confirm the structure and CSS load.
5. Commit only the skeleton + registry line so later design-folder work is isolated.

**Gate:** the empty design loads with the correct structure; no console errors.

---

### Phase 1 — Design tokens and assets (2–3 days)

1. Define the design tokens in the design CSS (or SCSS):
   * colors, surfaces, borders, typography, radii, spacing, shadows;
   * for `tile`, start from the existing variables (`--appBackground`, `--tileBackground`, `--primaryColor`, `--primaryText`, `--borderColor`, `--pvColor`, …) and override them in the design scope;
   * for `pure`, define design-local variables on `:root` / `body` and use them in the design CSS.
2. Add fonts as local files (`woff2` preferred) with `@font-face` and `font-display: swap`.
3. Reuse the existing icon fonts (Remix Icon for tile, KNX-UF for pure) or add a design-local icon font/SVG. No icon-system code change is required.
4. Do not add remote URLs.

**Gate:** design renders offline; DevTools shows no external font/icon requests.

---

### Phase 2 — Layout and shell (3–4 days)

#### `pure` structure

1. Keep the existing 12-column layout by default.
2. Optional: enable the existing grid path from `design_setup.js`:
   ```js
   cv.ui.structure.pure.layout.Manager.LAYOUT_MODE = 'GRID';
   ```
   and define the grid in the design CSS. No core change is needed; the `width-*` classes already exist.
3. Style `#top`, `#navbarTop`, `#navbarLeft`, `#main`, `#navbarRight`, `#navbarBottom`, `#bottom` / `.footer`.
4. Use the existing `bind_click_to_widget` attribute for whole-card interaction; no new attribute is needed.
5. Add responsive rules in `mobile.css`.

#### `tile` structure

1. Style `body > header`, `main`, `body > footer`.
2. For a persistent wall-panel rail, use the existing `<aside>` inside `<main>` with `<nav><cv-menu model="pages">`.
3. For a bottom bar, use the existing `<cv-menu appearance="dock">` and `main.has-dock`.
4. Add `fit-viewport` styling in the design (e.g. `cv-page.active { min-height: 100dvh; }`); no attribute is required.
5. Style the existing `.colspan-N` / `.rowspan-N` grid rules and add media-query overrides for 1/2/3–6-column layouts.
6. Style the existing `.modal-popup-blocker` for popups; do not use `::backdrop` (not a native dialog).

**Gate:** wall-panel, tablet and mobile screenshots for both designs; no horizontal/vertical clipping.

---

### Phase 3 — Widget styling (5–8 days)

Work through the widgets using only the existing DOM:

#### `pure` structure

* `switch`, `toggle`, `pushbutton`, `trigger`, `imagetrigger`, `multitrigger`, `infotrigger`, `infoaction`, `slide`, `colorchooser`, `designtoggle`, `audio`, `refresh`, `reload`, `urltrigger`, `info`, `text`, `line`, `break`, `image`, `video`, `web`, `rgb`, `roundbar`, `wgplugin_info`.
* Use:
  * `class` / `custom_<class>` in the XML for per-widget styling;
  * `flavour` for widget variants already implemented;
  * `styling` / `mapping` for state colours;
  * `.switchPressed`, `.switchUnpressed`, `.active`, `.inactive`;
  * `:has()` for outer-card effects;
  * `--primaryColor` etc. if the design defines them.
* For `colorchooser`, use the existing `controls="T:2200-6500"` / RGB / RGBW controls.
* For `slide`, use the existing pointer/throttle behaviour; `sendOnFinish` is already available.
* If an inline style blocks a specific design, override it with a more specific selector in `custom.css` first. Only if that is impossible, open a targeted code issue; do not plan a broad inline-style refactor.

#### `tile` structure

* `cv-switch` / `cv-button`: `whole-tile="true"`, `active`/`inactive`, existing ripple.
* `cv-dimmer` / `cv-slider`: native range + `throttle-interval`; style `::-webkit-slider-thumb` / `::-moz-range-thumb`.
* `cv-rtc`: style the existing `cv-spinner` + `cv-select` + `cv-value` template.
* `cv-shutter`: style the existing position + up/stop/down template.
* `cv-info`, `cv-status`, `cv-small-status`: style the existing `.value` / `.unit` / `.secondary` labels.
* `cv-chart`, `cv-status-chart`: use the existing `curve` (`linear|step|basis|natural`) and `gradient` attributes.
* `cv-energy`: use the existing `--pvColor`, `--gridInjectColor`, `--battery*`, `--powerConsumeColor` variables.
* `cv-media-player`: style the existing transport/volume template.
* `cv-list`, `cv-dynamic`, `cv-web`, `cv-link`: style existing Light DOM classes.
* Use `cv-mapping` / `cv-styling` in `<cv-meta>` for state visuals.

**Gate:** a widget gallery page for each design, screenshots for every widget, light/dark (tile) and desktop/mobile (both).

---

### Phase 4 — Configuration examples and reusable tiles (2 days)

1. Add example configurations or a design demo page that exercises:
   * lighting, dimming, color/tunable white, shutters, RTC/thermostat, media, energy, lists, popups;
   * responsive layouts (rail, dock, bento);
   * state visuals (on/off/pending-like classes).
2. For tile, use existing `cv-meta` mappings/stylings and existing widget slots. Do not add new templates to the core `templates.xml`; reuse the existing templates and `cv-widget`/slot composition. A new reusable tile template is a feature request.
3. Add the examples to the documentation and screenshot definitions.

---

### Phase 5 — Validation and documentation (2 days)

1. Screenshots:
   ```bash
   npx qx compile
   grunt screenshots-pw --source=cache/widget_examples/manual --forced
   ```
   Add/refresh the design definitions in `doc/manual/_screenshots/design_*.json` (and, for the widget gallery, `cache/widget_examples/manual/`) and update their `hash` when the config changes.
2. Regression:
   ```bash
   npx qx compile
   grunt karma:ci
   ```
   No functional test should change; the only code diff is the registry.
3. Manual matrix:
   * Chromium, Firefox, WebKit;
   * 1920×1080 wall panel, 1024×768 tablet, 390×844 phone;
   * `?design=<name>` for every new design;
   * offline mode (DevTools).
4. Documentation:
   * design README with token list and screenshots;
   * EN/DE manual entry if the design is shipped publicly;
   * mention the `designStructureMap` registration for maintainers.

---

## 4. Work breakdown

| Work item | Files | Size |
| --- | --- | --- |
| Registry entry | `source/class/cv/Config.js` | S |
| Design skeleton (pure) | `source/resource/designs/<name>/*` | S |
| Design skeleton (tile) | `source/resource/designs/<name>_tile/*` | S |
| Tokens/assets | design CSS + `fonts/`, `img/` | M |
| Pure shell/layout | `basic.css`, `mobile.css`, `custom.css`, `design_setup.js` | M |
| Tile shell/layout | `basic.scss`/`basic.css`, `mobile.scss`, `custom.css`, `design_setup.js` | M |
| Widget styling | design CSS | L |
| Example configs/screenshots | `doc/manual/_screenshots/` + `cache/widget_examples/manual/` | M |
| Validation/docs | manual + screenshots | M |

---

## 5. Design-folder cookbook (use before requesting code)

| Need | Existing mechanism |
| --- | --- |
| Whole-card click (pure) | `bind_click_to_widget="true"` |
| Whole-tile click (tile) | `whole-tile="true"` |
| State colours | `styling`, `mapping`, `.switchPressed`, `.active`, `:has()` |
| Tunable white | `controls="T:min-max"` / `<cv-color controls="…;T:…">` |
| Throttled slider | `sendOnFinish` (pure), `throttle-interval` (tile) |
| Pure grid | set `LAYOUT_MODE='GRID'` in `design_setup.js` + CSS |
| Tile persistent rail | `<aside><nav><cv-menu model="pages">` |
| Tile bottom bar | `<cv-menu appearance="dock">` |
| Tile popup backdrop | `.modal-popup-blocker` |
| Energy colours | `--pvColor`, `--gridInjectColor`, `--battery*`, `--powerConsumeColor` |
| Chart curve/gradient | `curve="…"`, `gradient="true"` |
| Floorplan | `<cv-plugin name="svg">` / pure `svg` plugin |
| Camera snapshots | `<cv-image refresh="…">` |
| Scene selection | `cv-select`, `cv-switch`, `cv-list` |
| RTC / shutter / media | existing templates; style their DOM |
| Responsive spans | media queries over `.colspan-N` / `.rowspan-N` |
| Local fonts/icons | design folder + `@font-face` / existing icon font |

---

## 6. Deferred backlog (do not implement now)

These items are tracked as GitHub issues. Status as of 2026-12-27: implemented are FR-01 (#1529/#1574), FR-03 (#1530), FR-04 (#1531), FR-07 (#1533), FR-09 (#1535/#1577), FR-10 (#1536), FR-11 (#1537), FR-12 (#1538), FR-16 (#1539/#1576), FR-17 (#1540) and FR-18 (#1541). Still deferred: FR-05 (#1532), FR-08 (#1534), FR-19 (#1542); the designs do not depend on them.

| Ref | Issue | Applies to |
| --- | --- | --- |
| FR-01 | [#1529](https://github.com/CometVisu/CometVisu/issues/1529) — live light/dark mode — **done (#1529/#1574)** | `pure` structure |
| FR-03 | [#1530](https://github.com/CometVisu/CometVisu/issues/1530) — ambient standby / burn-in — **done (#1530)** | `pure` and `tile` structures |
| FR-04 | [#1531](https://github.com/CometVisu/CometVisu/issues/1531) — optimistic state contract — **done (#1531)** | `pure` and `tile` structures |
| FR-05 | [#1532](https://github.com/CometVisu/CometVisu/issues/1532) — `send-mode` / pointer capture | `pure` and `tile` structures |
| FR-07 | [#1533](https://github.com/CometVisu/CometVisu/issues/1533) — kiosk / device attributes — **done (#1533)** | `pure` and `tile` structures |
| FR-08 | [#1534](https://github.com/CometVisu/CometVisu/issues/1534) — camera / live stream | `tile` structure |
| FR-09 | [#1535](https://github.com/CometVisu/CometVisu/issues/1535) — targeted inline-style cleanup — **done (#1577)** | `pure` structure |
| FR-10 | [#1536](https://github.com/CometVisu/CometVisu/issues/1536) — `data-colspan*` / grid path — **done (#1536)** | `pure` structure |
| FR-11 | [#1537](https://github.com/CometVisu/CometVisu/issues/1537) — state attributes on containers — **done (#1537)** | `pure` structure |
| FR-12 | [#1538](https://github.com/CometVisu/CometVisu/issues/1538) — nav/footer/page hooks — **done (#1538)** | `pure` structure |
| FR-16 | [#1539](https://github.com/CometVisu/CometVisu/issues/1539) — plugin theming / legacy DOM — **done (#1576)** | `pure` structure plugins |
| FR-17 | [#1540](https://github.com/CometVisu/CometVisu/issues/1540) — `design_setup.js` lifecycle API — **done (#1540)** | design-folder scripts |
| FR-18 | [#1541](https://github.com/CometVisu/CometVisu/issues/1541) — host-state propagation — **done (#1541)** | `tile` structure |
| FR-19 | [#1542](https://github.com/CometVisu/CometVisu/issues/1542) — portable layout attributes | `tile` structure |

**Out of scope for now (no issue created):** FR-02, FR-06, FR-13, FR-14, FR-15, FR-20, FR-21, FR-22.

See [`EngineeringRequirements_FeatureRequests.md`](EngineeringRequirements_FeatureRequests.md) for the issue index.

---

## 7. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| A design for the `tile` structure is not registered | Add the name to `designStructureMap.tile`; otherwise `getStructure()` falls back to `pure`. |
| Pure inline styles block a design | Override in `custom.css` first; only then raise a targeted issue. |
| Pure live light/dark is expected | The pure `themetoggle` widget switches `data-theme` on `<html>` and stores the choice in `localStorage`; both pure designs ship light and dark token blocks. A backend/circadian binding remains #1529. |
| Fonts/icons are not offline | Keep all fonts/icons inside the design folder; no remote URLs. |
| Screenshots are not regenerated | Update the `doc/manual/_screenshots/design_*.json` (and `cache/widget_examples/manual/*.json`) hashes and run `grunt screenshots-pw --forced`. |
| Design-folder work accidentally changes core | Review the diff: only `source/class/cv/Config.js` (registry) should be touched under `source/class/cv`. |
| Responsive spans behave differently across column counts | Add media-query overrides in the design CSS and test 1/2/3/6-column layouts. |

---

## 8. Definition of done

* Every design folder loads via `?design=<name>` in the correct structure.
* The application-code diff is limited to the `designStructureMap` registration and the explicitly requested pure `themetoggle` widget/parser.
* All fonts/icons/images are local.
* Widget gallery and real-page screenshots exist for desktop, tablet, mobile and (tile) light/dark.
* `npx qx compile` and `grunt karma:ci` pass.
* The design README documents tokens, supported widgets and any known limitations.
* Any remaining gaps are tracked in `EngineeringRequirements_FeatureRequests.md`; they are not silently implemented as part of the design-folder work.

---

## 9. Next steps (post-implementation roadmap)

The design folders exist and load. The work below integrates them with capabilities that landed on `develop` during implementation and completes the specification. Keep the design-folder boundary: changes stay in `resource/designs/**` unless a tracked issue is explicitly pulled into scope.

> **Status (2026-12-27):** §9.1 (plugin/chart tokens), §9.2 (inline-style re-alignment), §9.3 (state visuals), §9.4 (screensaver/burn-in integration) and §9.6 (documentation follow-up) are implemented in the Ocean/Alpine designs. §9.5 remains the deferred backlog (#1532, #1534, #1542).

### 9.1 Adopt the shared plugin/chart token contract (P1)

`develop` added `cv.util.DesignTokens` and the `--cv-plugin-*` / `--cv-chart-*` contract in `source/resource/designs/designglobals.css` (#1539). Canvas/SVG plugins (gauge, diagram, diagram2, powerspectrum, rss, rsslog, tr064, upnp, openweathermap) read these tokens; a design opts in by defining them.

* **Pure designs do not opt in yet.** `designs/pure/{ocean,alpine}/basic.css` define only `--cv-*` and `--ocean-*` / `--alpine-*` tokens, not the tile variables (`--primaryText`, `--secondaryText`, `--borderColor`, `--tileBackground`, `--buttonBackground`, `--primaryColor`) that `--cv-plugin-*` maps from. Plugins therefore keep neutral defaults and an orange accent. Map the pure tokens to these variables (or set `--cv-plugin-*` directly) for `:root` and `[data-theme='dark']`.
* **Add the missing 5th chart series.** Every design defines `--chart-series-1..4`; `--cv-chart-series-5` falls back to purple `#9440ed`. Add `--chart-series-5` per design and mode.
* **Theme chart surfaces and gauge.** Define `--chart-background`, `--chart-label-color`, `--chart-legend-background`, `--chart-legend-border`, `--tooltip-background`, `--tooltip-border`, `--tooltip-text`, `--gauge-surface`, `--gauge-value` and `--gauge-pointer` per design and mode. The tile designs currently set only `--chart-grid-color`.
* **Verify live re-theme.** Both structures set `data-theme` on `<html>` and dispatch `cv.design.modeChanged`; `DesignTokens.onModeChange` clears its cache. Confirm charts/gauge repaint on toggle via `themetoggle`.

### 9.2 Re-align with the pure inline-style cleanup (P1)

#1577 moved pure inline styles to CSS custom properties (`--cv-progress` etc.). Replace design CSS that targeted the old inline styles and drop unnecessary `!important` overrides. Re-run the `InlineStyles-spec` and `PluginTheming-spec` Karma suites.

### 9.3 Complete the signature states (P2)

The optimistic contract (#1531) is in the tree. Add the §7 visual states to both structures:

* `[data-pending="true"]` — ember/breathing pulse on the control edge (Alpine) / active line (Ocean);
* `[data-error="true"]` — subtle revert/error styling;
* `[data-moving="true"]` — moving chevron on the shutter.

Use `:has()` on the enclosing card/tile now; switch to host attributes when #1537 (pure containers) and #1541 (tile `<cv-tile>` host) land.

### 9.4 Integrate ambient standby / burn-in (P2, gated)

The ambient standby and burn-in protection (#1530) are now merged into `develop`. The Ocean/Alpine designs theme the savers and burn-in via `--cv-screensaver-*` / `--cv-burn-in-radius` and style the overlays per §7 (documented on the design manual pages, not in the generic screensaver chapter).

### 9.5 Pull deferred features as they land (P3)

Adopt per design when the corresponding issue is merged: #1532 (`send-mode`), #1533 (kiosk/device attributes), #1534 (`<cv-camera>`), #1536 (pure grid attributes), #1537/#1541 (state propagation), #1538 (nav/footer hooks), #1540 (`design_setup.js` lifecycle), #1542 (tile layout attributes).

### 9.6 Documentation follow-up (P4)

* Update the design READMEs to document the plugin/chart token contract each design opts into.
* Keep the requirement documents and design specs consistent: the Ocean design ships as `ocean` (the `DesignSpecification_OCEAN_Todos.md` title says *Pelagic*).
* Regenerate design screenshots after CSS changes (`grunt screenshots-pw --forced`) and refresh the `hash` in `doc/manual/_screenshots/design_*.json`.

### 9.7 Validation checklist for every step

```bash
npx qx compile
grunt karma:ci           # DesignTokens-spec, PluginTheming-spec, InlineStyles-spec
grunt screenshots-pw --forced
```

Manual: `?config=demo&design=ocean|alpine` and `?config=demo-tile&design=ocean|alpine` at desktop/tablet/mobile, light and dark.
