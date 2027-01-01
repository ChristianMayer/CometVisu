# Ceramic

Ceramic is a graphite dashboard with a berry identity for the **Pure structure**. A resident should
recognize the room, compare its devices, spot an open window and reach its control
in that order. Existing Pure XML supplies the names, values, units and states.

## 1. The selected tile shares the heading

In *Some Analytics Real Pixels*, one white column rises through the boundary of
the chart heading. Its sides still follow the grid and its bottom meets its
neighbors. The eye finds the selection before it reads the number.

Use that relationship for comparable devices and mutually exclusive choices.
Reserve a shallow strip at the foot of the heading. The selected cell occupies
this strip and continues to the same baseline as its peers. Its label, current
state and hit area belong to the same physical cell. Keep a little material
visible on either side through the shared seam. The heading text has its own
space above the strip, including when a translation wraps.

* Backend state determines which cells extend. Two open windows can both rise.
  A choice control follows its selected value. Before the first update the
  cells stay in the grid and the widget keeps its unknown-value display.
* Switching state preserves the position of every control and the dimensions
  of the panel. Hover changes tone. Reduced motion leaves all cues legible.
* Apply the effect to a **single row** with a shared heading. A wrapped or very
  narrow arrangement uses ordinary pressed keys. Keep the existing XML order.
  Reserve porcelain for selections and slider readouts.

## 2. Compose a room

| Content | Composition |
| --- | --- |
| Routine control | Mixed-case device name and action on a common row. Let long names wrap. Stack when the tile itself becomes narrow. |
| Comparable window states | Group two to four switches under one name. Each cell has the same width, a device label and a comparable state at its foot. |
| Choice of modes | A labelled single-row multitrigger supplies its own heading and cells. The selected mode can borrow the heading strip. |
| Primary reading | Use a large, light, tabular value with its unit. Give a chart or image a larger continuous area where its content needs it. |
| Navigation with a reading | Give the destination and supplementary value separate space in the flow. A badge can meet an edge while both remain readable. |

Use the existing XML class on a named group to ask for the equal-width
composition, e.g. `<group name="Fenster" class="comparison">` with switches for
Wohnzimmer, Balkon and Küche. Mixed groups keep their authored layouts.
Use `bind_click_to_widget="true"` for switches whose whole tile is an action.
A group of numeric Celsius `info` widgets may use `class="temperature-scale"`.
It draws a shared 10–30 °C scale at the foot of the cells. The height comes from
the numeric state, independent of the formatted string. Values outside the scale
keep their full numeric readout. Browsers without numeric CSS `attr()` show the
readouts alone. For power, `class="power-scale"` gives numeric kW readings a
segmented meter on the same 0–6 kW scale. Its printed value remains authoritative
above the scale. The battery gauge beside these readings has its own percent unit.

Compose the page as one sheet of adjacent compartments. At desktop width pair
bands with similar content heights. Align the actual widget faces at both ends
of the row. Use a single 1 px joint between them. The patterned stage is visible
around the composition. On ordinary rows, the final cells share spare horizontal
space. Explicit rowspans retain their two-dimensional grid and authored positions.

Count columns inside the containing group. Give a three-choice mode selector
about four of the page's twelve columns at desktop width. Use
`elementsPerLine="0"` for one run or `elementsPerLine="2"` for a two-by-two
scene selector. On phones give the whole control a row before splitting its
short choices across lines. Stack groups in reading order as soon as the
available page width calls for it. Check the finished layout with sidebars open.

Open `?config=demo_ceramic&testMode=true` to try the linked controls. Change
the living-room setpoint and watch its reading, then open Bad and adjust the
mixer, audio source and volume. Local sample values are confined to test mode.

## 3. Material, colour and type

* A deep plum stage carries a faint geometric grain. Use graphite panels with a cool cast,
  fine seams and one directional bevel. Give room names enough scale and contrast
  to guide the eye across several panels. Use Josefin Sans in mixed case for names.
  Essential device labels start at 14 CSS pixels. Tracked microtype is for metadata.
* The berry default must work on its own. Flavours change local accents, including
  the state bar, slider scale and group identity. In the demo, teal identifies
  climate, amber identifies light and solar power, and violet identifies audio and shading controls.
  Carry the same hue from the heading into the working control or data mark.
  Keep porcelain and labelled state changes legible with any flavour.
* Porcelain and position convey the pressed state. A pending command adds a pip.
  A failed command gets the error treatment. XML mappings may independently
  colour an open-window icon red. Preserve the configured meaning.
* The slider fill follows the actual value. Its ticks communicate tenths of the
  range, and its porcelain handle keeps the formatted value and unit together.
  Leave clearance at both ends of the track. Preserve Pure's measured track
  width and handle transform.
* Keep focus visible on focusable controls. Keyboard activation also depends
  on the underlying Pure widget. Touch targets and focus must be checked on the
  rendered control.

## 4. Implementation map

| Concern | Source and contract |
| --- | --- |
| Palette and atmosphere | `_tokens.scss`, `_flavours.scss`, `_base.scss` supply berry, porcelain, flavour accents and the stage. |
| Page and group layout | `_layout.scss` maps integer spans 1–12 to ordered rows and explicit rowspan grids. Fractional spans and custom column counts need separate compatibility checks. Keep 2D coordinates and authored DOM order. |
| Shared heading and room surfaces | `_surfaces.scss` and `_widgets.scss` style the heading, comparison cells, pressed keys and tick rack. Read the actual Pure actor state. Limit selection to its own widget. |
| Typography and navigation | `_typography.scss` sets the reading hierarchy. `_navbar.scss` keeps the destination and its value together. |
| Supporting widgets | Chart shells, media, infoaction, RGB and controllerinput use the same material and flavour tokens. Preserve each widget's own sizing and data. |

## 5. Acceptance

Open the Ceramic demo and the stock `demo_flat` Einstellungen page at phone and
desktop widths. Use a second flavour as well as berry. Compare all-off, one-on
and two-on states. The selected cell must cross a visible heading boundary while
its neighbors and title stay still. Check at least one long device name, a narrow
container, slider endpoints, and a populated top and side navbar. Read the room
name and state at normal scale before examining the decorative details.

Review the [desktop](review/ceramic-implemented-1440.png),
[tablet](review/ceramic-implemented-768.png) and
[phone](review/ceramic-implemented-390.png) compositions. At 320 px a scene
key must remain reachable, its label legible and the page horizontally contained.
Check that a short widget beside a tall one reaches the same bottom seam and
that an incomplete ordinary row still reaches the right frame. Verify a mixer
change in its colour field, a mode change in its selected segment and a
setpoint change in its readout. Repeat after rotating or resizing the page.
