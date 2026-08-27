# Bandwidth

Bandwidth is a calm, local-first capacity planner for deciding what is realistic after fixed commitments, available time, current energy, task difficulty, deadlines, and recurring responsibilities are considered.

It is a personal application: there is no account, backend, analytics, payment system, or cloud synchronization. Planner data stays in IndexedDB in the browser profile where the app is opened.

## Prerequisites

- Node.js 22 or newer
- npm 10 or newer
- A current Chromium, Chrome, Firefox, or Safari browser with IndexedDB support

## Install and run

```sh
npm install
npm run dev
```

Vite prints the local URL, normally `http://localhost:5173`. On first launch, choose a blank planner or demonstration data.

## Commands

```sh
npm run dev          # development server
npm run typecheck    # strict TypeScript
npm run lint         # ESLint
npm run format:check # verify formatting
npm test             # Vitest and Testing Library
npm run test:e2e     # production build + Playwright desktop/Pixel suite
npm run build        # production bundle and offline service worker
npm run preview      # serve the existing production bundle
```

Playwright uses the locally installed Chrome channel. The E2E command builds first so it never tests a stale bundle.

## Local data, export, and recovery

Normal records are stored in normalized IndexedDB tables in the current browser profile. Clearing site data removes the active planner and local backup history.

Open **Data & settings** to:

- download indented, human-readable version 5 JSON;
- preview and validate a version 3, 4, or 5 JSON export before replacement;
- restore one of the recent local pre-destructive backups;
- replace the planner with demonstration data;
- reset to blank data; or
- choose system, light, or dark appearance.

IDs from supported exports are preserved. Invalid fields, duplicate IDs, and broken references are reported without changing stored data. Bandwidth automatically creates a browser-local backup before import replacement, backup restoration, reset, and demo replacement when the active planner contains user records. Export a file as well if the data matters: local backups do not survive browser-profile or site-data deletion.

## Repository architecture

- `src/domain` contains entities, Zod schemas, migrations, integrity rules, deletion operations, recurrence, capacity, and recommendation logic. It does not depend on React or Dexie.
- `src/db` owns Dexie tables and the normalized-table ↔ human-readable-export mapping.
- `src/store` owns Zustand application actions and transactional UI drafts.
- `src/features` and `src/routes` contain focused React workflows.
- `src/components` and `src/styles` contain the shell, CSS Modules, and global design tokens.
- `tests/e2e` contains the desktop and Pixel-sized browser suite.
- `docs/prototype-parity.md` is the behavioral audit and implementation checklist; `docs/data-model.md` and `docs/architecture.md` explain the durable model and boundaries.

Recurring items remain one stored series. Occurrences are calculated directly, including selected weekdays and short months, so long-running rules do not create duplicate records or depend on a bounded scan.

## Current limitations

The production foundation and primary v3 workflows are operational, but a few advanced prototype interactions remain intentionally documented rather than hidden:

- Week items can be planned through date controls and day-specific Add actions; drag-and-drop and a separate touch Move menu are not implemented.
- Weekly priorities currently support text and project-milestone additions without custom groups, advisory maxima, or reordering controls.
- Schedule series support direct selected-weekday recurrence and deletion. Per-occurrence skip/override management and editing an existing series are not yet exposed in the UI, although the schema and calculation engine support exceptions.
- A default capacity profile and date-specific reserve/maximum overrides are usable; a full multi-profile create/reorder editor is not yet exposed.
- Focus includes elapsed time, pause/resume, minimum-version guidance, first-action guidance, and completion. It does not persist timer state across reloads.
- Quick capture intentionally prioritizes one-line Unsorted tasks. Rich metadata parsing and capture-time task/reminder/block switching are not implemented.
- Dialogs are keyboard dismissible and labelled, but focus containment and return-to-trigger behavior need a dedicated accessibility hardening pass.

These gaps do not change the stored version 5 contract, so they can be added without migrating normal planner data.
