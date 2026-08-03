---
name: Exchange Control Ledger
description: A daylight accounting workspace for controlled USD-to-VES pricing operations.
colors:
  action-blue: "#1457D9"
  navy-ink: "#122033"
  secondary-ink: "#526072"
  cool-paper: "#F4F7F9"
  work-surface: "#FFFFFF"
  ledger-rule: "#D7DEE6"
  calculated-band: "#EDF4FF"
  ready-green: "#155B36"
  hold-amber: "#7A4B00"
  failure-red: "#A12720"
typography:
  headline:
    fontFamily: "Public Sans Variable, Public Sans, Segoe UI, sans-serif"
    fontSize: "clamp(1.5rem, 4vw, 2rem)"
    fontWeight: 760
    lineHeight: 1.1
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Public Sans Variable, Public Sans, Segoe UI, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 760
    lineHeight: 1.2
  body:
    fontFamily: "Public Sans Variable, Public Sans, Segoe UI, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Public Sans Variable, Public Sans, Segoe UI, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 750
    lineHeight: 1.25
    letterSpacing: "0.08em"
rounded:
  control: "4px"
  surface: "6px"
spacing:
  ruled: "4px"
  compact: "8px"
  field: "12px"
  section: "16px"
  workspace: "24px"
components:
  button-primary:
    backgroundColor: "{colors.action-blue}"
    textColor: "{colors.work-surface}"
    rounded: "{rounded.control}"
    padding: "9px 14px"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.work-surface}"
    textColor: "{colors.navy-ink}"
    rounded: "{rounded.control}"
    padding: "9px 14px"
    height: "44px"
  input:
    backgroundColor: "{colors.work-surface}"
    textColor: "{colors.navy-ink}"
    rounded: "{rounded.control}"
    padding: "8px 10px"
    height: "44px"
---

# Design System: Exchange Control Ledger

## Overview

**Creative North Star: "Exchange Control Ledger"**

Exchange Control Ledger combines a dated exchange-rate docket, a ruled accounting worksheet, and
a conservative POS batch-posting console. It is flat, daylight-oriented, and operationally dense:
status and prerequisites carry visual weight while decoration recedes. The system replaces the
former dark gradient and glass-card treatment rather than blending with it.

**Key Characteristics:**

- Cool paper around white ruled work surfaces.
- Compact numbered sections where sequence communicates a real dependency.
- Tabular financial data and squared, text-backed state markers.
- Pale-blue calculated fields separated from editable source values.
- Restrained motion used only for loading and control-state feedback.

## Colors

The palette is restrained. Navy Ink carries primary text and structural rules; Secondary Ink
carries explanations; Cool Paper frames white Work Surfaces; Action Blue is reserved for focus and
committed actions. Calculated Band belongs only to derived VES context. Ready Green, Hold Amber,
and Failure Red always appear with explicit text and shape.

**The Calculated Band Rule.** Pale blue identifies derived VES values and calculation context; it
never implies that a value is editable or already synchronized.

**The Action Ratio Rule.** Action Blue is used for focus and the current primary action, not as
ambient decoration.

## Typography

**Display Font:** Public Sans Variable with Public Sans, Segoe UI, and sans-serif fallbacks.
**Body Font:** Public Sans Variable with the same fallback stack.
**Label Font:** Public Sans Variable in compact uppercase roles.

**Character:** A workhorse grotesk keeps the worksheet neutral, precise, and legible. Hierarchy
comes from weight, rule placement, and compact labels rather than ornamental display faces.

### Hierarchy

- **Headline:** Variable 760 weight with a responsive compact scale; reserved for the workspace
  identity.
- **Title:** Variable 760 weight at a compact section scale; used for docket and ledger regions.
- **Body:** Regular weight with generous line height and a 65-75ch target measure for explanations.
- **Label:** Variable 750 weight, restrained tracking, uppercase; used for fields, docket stamps,
  and column control labels.

**The Ledger Numeral Rule.** Dates, rates, money, progress, and counts use tabular numerals so
columns and changing values remain stable.

## Layout

The surface follows a 4px-based spacing rhythm and a three-step procedure. Below 1024px, the
workspace stacks and each semantic catalog row becomes a labeled ledger block. At tablet widths,
fields within a row use a two-column worksheet while product, status, and action remain full-width.
At 1024px and above, a 280-336px sticky rate rail sits beside a fluid catalog ledger. The workspace
caps at 1512px and never relies on viewport-level horizontal scrolling.

**The Procedure Rule.** Numbering is reserved for Daily rate, Catalog values, and Review and post
because their order is an operational dependency, not decoration.

## Elevation & Depth

The system is flat by default. Work surfaces separate from Cool Paper through Ledger Rules,
column bands, and section bars. Only the native modal uses a structural shadow, with a clear offset
and neutral blur, to communicate protected focus.

**The Ruled Surface Rule.** Borders, column bands, and section bars establish depth before a shadow
is considered.

## Shapes

Fields, status markers, and compact controls use squared 4px corners. Larger ledgers and the native
dialog use restrained 6px corners. Buttons stay rectangular, and no status or control is presented
as a pill. One-pixel rules and occasional two-pixel structural separators provide the worksheet
silhouette.

## Components

### Buttons

- **Shape:** Rectangular controls with compact corners and a minimum 44px target.
- **Primary:** Action Blue with white text; reserved for save, import, and final sync actions.
- **Secondary:** White surface with a neutral rule; used for recalculation, refresh, and dialog
  cancellation.
- **Hover / Focus:** A 150ms tonal shift on hover and a persistent three-pixel Action Blue focus
  outline. Disabled controls use neutral fill, muted ink, and explicit explanatory copy nearby.

### Inputs / Fields

- **Style:** White fields, one-pixel neutral stroke, compact corners, and 44px minimum height.
- **Focus:** Action Blue stroke with a pale-blue outer ring.
- **Labels:** Visible uppercase labels in the rate docket; catalog inputs use column headers on
  desktop and visible per-cell labels in responsive ledger blocks.

### Ledgers / Containers

- **Corner Style:** Restrained surface corners with flat white material.
- **Background:** White work surfaces on Cool Paper; calculated cells use Calculated Band.
- **Border:** Rules carry hierarchy; nested floating cards are not used.
- **Internal Padding:** Compact 8-18px spacing according to density and target size.

### Status Markers

Compact squared markers pair a filled square, semantic background, and full text label. Readiness,
holds, unsaved edits, and failures are never color-only.

### Native Confirmation Dialog

The native `dialog` preserves browser focus containment and cancellation behavior. Its manifest
shows ready count, saved rate date, rate snapshot, sequential progress, outcome counts, and the
no-automatic-retry warning before the posting action.

## Do's and Don'ts

### Do:

- **Do** make prerequisites, unsaved changes, calculated values, and final outcomes distinct by
  wording, structure, and color.
- **Do** preserve dense comparison on desktop and labeled comprehension on narrow screens.
- **Do** use 120-180ms functional transitions and remove loading animation under reduced motion.
- **Do** keep every interactive target at least 44px and every focus state persistent.

### Don't:

- **Don't** use gradients, glass, glow, oversized ornamental headings, ambient animation, or
  generic dashboard card stacks.
- **Don't** communicate readiness or failure by color alone.
- **Don't** trade native semantics, visible labels, or explicit confirmation for compactness.
- **Don't** let a calculated preview look editable or already synchronized.
