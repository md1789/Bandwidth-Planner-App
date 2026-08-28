# Bandwidth architecture

## Goals

Bandwidth is a local-first personal capacity planner. The architecture keeps durable data,
business rules, and presentation separate so changing a screen does not change recurrence,
capacity, recommendation, or deletion behavior.

The browser is the complete planner runtime. There is no hosted application backend, account,
analytics, or cloud synchronization. The optional `server` companion binds only to `127.0.0.1` and
uses Twilio's API solely for explicitly enabled WhatsApp notifications. Planner behavior and
persistence never depend on that service being available.

## Layers

1. **Domain (`src/domain`)** — TypeScript entities, Zod schemas, import migrations, referential
   integrity, recurrence, capacity, recommendations, and pure entity operations. Domain code does
   not import React, Zustand, or Dexie.
2. **Persistence (`src/db`)** — Dexie schema, normalized tables, serialization between tables and
   the human-readable v5 export shape, backups, and transaction helpers. Export schema versions are
   independent from IndexedDB schema versions.
3. **Feature state (`src/store`, `src/features`)** — Zustand coordinates loaded records, UI drafts,
   filters, view-local state, and calls to domain/persistence operations. A task editor draft is
   never a database record.
4. **Presentation (`src/components`, `src/routes`)** — React routes and focused components. They
   render already-calculated results and dispatch named operations; business rules do not live in
   components.
5. **Application shell (`src/app`)** — router, startup, persistent navigation/quick capture,
   top-level error/loading states, PWA registration, and theme.
6. **Optional notification companion (`server`)** — localhost HTTP boundary, persistent delivery
   queue, retry scheduler, and Twilio adapter. It cannot read IndexedDB and never receives notes,
   project data, estimates, or other planner records.

## Data flow

User intent flows in one direction:

`React event → Zustand action → domain validation/operation → Dexie transaction → store refresh`

For an opted-in notification, the completed local transaction is followed by a best-effort request
to the localhost companion. A notification failure cannot roll back or block the planner save:

`successful local save → localhost queue upsert → due-time scheduler → Twilio WhatsApp API`

Derived recurrence, capacity, and recommendation results are calculated from loaded records and a
date/energy input. They are not persisted as generated occurrence rows. This avoids stale derived
data and duplicate recurring records.

## Transaction boundaries

- Opening any create editor creates only Zustand UI draft state.
- Save validates a complete candidate before starting a write.
- Multi-record mutations such as deleting an area/project, replacing an import, restoring a backup,
  and completing recurrence use one transaction.
- A failed validation or transaction leaves both durable state and visible saved state unchanged.
- A failed notification request leaves the successful local mutation intact and shows a gentle
  warning. Notifications are never enabled implicitly.
- Import replacement creates a durable backup in the same higher-level workflow before replacement.

## Persistence and compatibility

Dexie tables normalize nested prototype collections such as milestones, ideas, subtasks,
dependencies, and completion history. `src/db/serialization.ts` is the only mapping between that
shape and the v5 JSON contract.

Import handling has three explicit stages:

1. Detect and migrate a known v3/v4/v5 shape without mutating the input.
2. Parse every field with Zod.
3. Validate cross-record references and report all problems.

Unknown schema versions are rejected. Existing IDs are retained whenever supplied. Export remains
indented JSON so it is inspectable without Bandwidth.

## Notification security and reliability

- Twilio credentials are read only by the Node process from ignored environment files. They are
  never bundled by Vite, exposed through a status endpoint, logged, or stored in IndexedDB.
- The service binds to loopback and its API requires a non-simple local-client header, preventing a
  normal cross-origin browser form from scheduling messages.
- The ignored queue stores only item ID, title, kind, scheduled time, delivery state, and bounded
  error text. Atomic file replacement keeps it recoverable across restarts.
- The planner reconciles all enabled notifications at startup and after data replacement. The
  scheduler has a startup grace period so normal launches can remove stale jobs before delivery.
- Delivery retries use bounded backoff. Completing or deleting an item removes its pending job.
- WhatsApp template mode is recommended because business-initiated messages outside the 24-hour
  conversation window require an approved template.

## Routing

React Router supplies addressable top-level and detail views. Missing entity IDs render a calm
not-found state rather than a broken reference. Date/week context belongs in route parameters or
search parameters where deep linking is useful; short-lived editor and popover state does not.

## Styling and accessibility

Global CSS contains only tokens, resets, and truly shared primitives. Components and features use
CSS Modules. The visual source is the v3 prototype: warm neutral ground, quiet surfaces, restrained
accent, thin borders, muted metadata, and no gamification or dashboard clutter.

Dialogs use labelled semantic dialog behavior, keyboard dismissal, focus containment,
dirty-dismiss confirmation, and return-to-trigger behavior.
Mobile Week uses deliberate horizontal day panels rather than a seven-day vertical stack.

## Testing strategy

- Pure unit tests cover migrations, integrity, deletion, recurrence, capacity, scoring, and copy
  explanations.
- Persistence tests run Dexie against fake IndexedDB and verify normalized round trips and atomic
  replacement.
- React Testing Library covers startup rendering; store/persistence integration tests cover draft
  transaction behavior and multi-entity workflows.
- Playwright covers a small set of highest-value desktop and Pixel-sized workflows plus offline
  loading.

Tests use fixed dates where calendar behavior matters. Demonstration data is a fixture dependency of
demo-loading tests only; domain code never imports it.
