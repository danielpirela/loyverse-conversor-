# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The primary user is a mobile or tablet operator maintaining local Loyverse pricing. Desktop is
also supported. The operator needs to identify incomplete or unsafe states quickly while working
through a deliberate daily pricing procedure.

## Product Purpose

This local workspace keeps USD cost and price as the editable source of truth, applies a saved
daily BCV USD-to-VES rate, previews calculated VES values, and synchronizes explicitly confirmed
updates to Loyverse. Success means the operator can understand readiness, prevent incomplete
updates, and monitor each sequential outcome before treating a run as complete.

## Positioning

The product combines per-variant USD source control, a dated BCV rate, a local VES calculation
preview, and an auditable sequential posting workflow in one safety-focused operating surface.

## Operating Context

The operator explicitly imports or refreshes the catalog, saves USD cost and price for each
variant, saves the daily BCV rate, recalculates the local preview, reviews readiness, confirms the
run in a native dialog, and monitors sequential outcomes. Import and synchronization are never
automatic. The workspace is intended for local operation under normal daylight conditions.

## Capabilities and Constraints

- USD values remain the source of truth; VES values are calculated previews until confirmation.
- Decimal calculations use the established rounding policy and must not be represented as
  floating-point approximations.
- Synchronization remains explicitly confirmed, sequential, locked while active, and without
  automatic retry of uncertain POST outcomes.
- Existing callbacks, validation, dirty-state guards, live announcements, and native dialog
  cancellation rules are product behavior, not visual implementation details.
- Catalog reads above 1,000 rows, persisted active-run recovery, client-only orchestration, and
  server-action authorization are known unresolved backend constraints.
- The application must not fabricate values, readiness, outcomes, or external capabilities.

## Evidence on Hand

The current application and README document the implemented pricing, import, preview,
confirmation, and sequential synchronization behavior. No external brand assets or claims are
available and none should be invented.

## Product Principles

- Control and safety outrank maximum speed.
- Unsafe or incomplete states must be immediately scannable.
- Every external action must remain explicit and honestly described.
- Dense operational information must remain usable on mobile, tablet, and desktop.
- Calculated previews and persisted or synchronized values must stay visually and verbally
  distinct.

## Accessibility & Inclusion

WCAG 2.2 AA is a formal requirement. The interface must provide keyboard-complete operation,
visible focus, 44px touch targets, non-color status cues, persistent labels where possible,
screen-reader semantics, reduced-motion support, and no information available only through hover
or animation.
