# Created Feature Request Issues

**Status: mostly implemented (2026-12-27).** The design-folder work is implemented on `feat/design-ocean-alpine`. Implemented: FR-01 (#1529), FR-03 (#1530), FR-04 (#1531), FR-07 (#1533), FR-09 (#1535), FR-10 (#1536), FR-11 (#1537), FR-12 (#1538), FR-16 (#1539), FR-17 (#1540), FR-18 (#1541). Still deferred: FR-05 (#1532), FR-08 (#1534), FR-19 (#1542).

The following feature requests were created in **`CometVisu/CometVisu`**. Every issue states whether it affects the `pure` structure, the `tile` structure, or both.

| Ref | Issue | Applies to | Title | Status |
| --- | --- | --- | --- | --- |
| FR-01 | [#1529](https://github.com/CometVisu/CometVisu/issues/1529) | `pure` structure | Add live light/dark mode support to the `pure` structure | Implemented (#1529, #1574) |
| FR-03 | [#1530](https://github.com/CometVisu/CometVisu/issues/1530) | `pure` and `tile` structures | Add an optional ambient standby overlay with burn-in protection | Implemented (#1530) |
| FR-04 | [#1531](https://github.com/CometVisu/CometVisu/issues/1531) | `pure` and `tile` structures | Add an optimistic state contract for widgets (`data-pending`, `data-error`, `data-moving`) | Implemented (#1531, fix #1575) |
| FR-05 | [#1532](https://github.com/CometVisu/CometVisu/issues/1532) | `pure` and `tile` structures | Unify `send-mode` and pointer capture for continuous controls | Deferred |
| FR-07 | [#1533](https://github.com/CometVisu/CometVisu/issues/1533) | `pure` and `tile` structures | Add kiosk mode and device ergonomics attributes | Implemented (#1533) |
| FR-08 | [#1534](https://github.com/CometVisu/CometVisu/issues/1534) | `tile` structure | Add a camera/live-stream component with visibility-aware reconnect | Deferred |
| FR-09 | [#1535](https://github.com/CometVisu/CometVisu/issues/1535) | `pure` structure | Clean up targeted inline styles in the `pure` structure | Implemented (#1577) |
| FR-10 | [#1536](https://github.com/CometVisu/CometVisu/issues/1536) | `pure` structure | Emit `data-colspan*` attributes and improve the `pure` structure grid path | Implemented (#1536) |
| FR-11 | [#1537](https://github.com/CometVisu/CometVisu/issues/1537) | `pure` structure | Add state attributes to `pure` structure widget containers | Implemented (#1537) |
| FR-12 | [#1538](https://github.com/CometVisu/CometVisu/issues/1538) | `pure` structure | Add semantic navigation, footer slots and page-transition hooks to the `pure` structure | Implemented (#1538) |
| FR-16 | [#1539](https://github.com/CometVisu/CometVisu/issues/1539) | `pure` structure plugins (also `tile` via `<cv-plugin>`) | Modernize plugin theming and legacy plugin DOM | Implemented (#1576) |
| FR-17 | [#1540](https://github.com/CometVisu/CometVisu/issues/1540) | design-folder scripts for either structure | Add a documented `design_setup.js` lifecycle API | Implemented (#1540) |
| FR-18 | [#1541](https://github.com/CometVisu/CometVisu/issues/1541) | `tile` structure | Propagate state to the `<cv-tile>` host | Implemented (#1541) |
| FR-19 | [#1542](https://github.com/CometVisu/CometVisu/issues/1542) | `tile` structure | Add portable layout attributes to the `tile` structure (`fit-viewport`, responsive spans, pair ratio) | Deferred |

**Intentionally not created:** FR-02, FR-06, FR-13, FR-14, FR-15, FR-20, FR-21 and FR-22.
