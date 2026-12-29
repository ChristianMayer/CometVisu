# Guidelines for a good home visualization

These guidelines are strong defaults, not a certification. The matching XSD and
the CometVisu manual remain authoritative for syntax and runtime behavior.

## Structure

- Start with Home, Rooms, Functions, Routines and Attention. Keep only useful destinations.
- One shared page tree and one configuration where the requirements fit.
- On Home, show actionable exceptions, a few frequent controls and relevant active overrides.
- Room pages: room name, exceptions, everyday scenes and direct controls; group the rest by function.
- Keep navigation and commands visibly distinct. Keep a visible route back out of every page.
- Aim for one activation for a reversible local action and up to three for other daily controls.

## Widget choice

- Use the simplest widget that matches the behavior: read-only text for sensors;
  labeled switch for reliable binary state; verb button for pulses/scenes;
  named choices for exclusive modes; level control for dimming.
- Show units with meaningful precision. Distinguish measured value, target, mode and override.
- Keep technical plumbing (bus addresses, diagnostics) out of ordinary navigation.

## Truthful state and safe commands

- Verify every read and write independently; never derive feedback from a command address.
- Never display unknown as off, closed or safe.
- Keep pending, reported, stale, unavailable and unknown states distinct.
- Show an explicit Stop where supported during movement.
- Use explicit scoped actions for groups and never silently narrow or expand a group.
- Omit unsupported actions; do not fabricate attributes, plugins or scripts.

## Accessibility

- Target WCAG 2.2 AA for web output: contrast, visible labels, keyboard focus,
  non-color state cues, non-drag alternatives and accessible names.
- Treat touch areas around 44 x 44 CSS pixels as the goal.
- Keep main tasks usable on a narrow screen and at 200 % text zoom.

## Output

- Prefer native templates and definitions over duplicated controls.
- Generate complete, valid files only for verified parts.
- Report unresolved questions separately from the generated configuration.
