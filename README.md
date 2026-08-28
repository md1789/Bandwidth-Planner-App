# Bandwidth

Bandwidth is a calm, local-first capacity planner for deciding what is realistic after fixed commitments, available time, current energy, task difficulty, deadlines, and recurring responsibilities are considered.

It is a personal application: there is no account, hosted application backend, analytics, payment system, or cloud synchronization. Planner data stays in IndexedDB in the browser profile where the app is opened. An optional localhost companion sends explicitly enabled WhatsApp notifications through Twilio.

## Prerequisites

- Node.js 22 or newer
- npm 10 or newer
- A current Chromium, Chrome, Firefox, or Safari browser with IndexedDB support
- Optional: a Twilio account and WhatsApp Sandbox or approved WhatsApp sender for notifications

## Install and run

```sh
npm install
npm run dev
```

This starts Vite and the localhost notification companion together. Vite prints the browser URL, normally `http://localhost:5173`. On first launch, choose a blank planner or demonstration data.

## Commands

```sh
npm run dev          # web app + localhost notification service
npm run dev:web      # web app only (notifications unavailable)
npm run notifications # notification service only
npm run typecheck    # strict TypeScript
npm run lint         # ESLint
npm run format:check # verify formatting
npm test             # Vitest and Testing Library
npm run test:e2e     # production build + Playwright desktop/Pixel suite
npm run build        # production bundle and offline service worker
npm run preview      # serve the existing production bundle
npm start            # built app + notifications on localhost:8787
```

Playwright uses the locally installed Chrome channel. The E2E command builds first so it never tests a stale bundle.

For a production-style local launch, run `npm run build`, then `npm start`, and open
`http://127.0.0.1:8787`.

## Optional Twilio WhatsApp notifications

Notifications are off by default for every task and reminder. Enable **WhatsApp notification** in
the item editor and choose a date and time. Schedule blocks do not send task notifications.

1. If a credential has ever been pasted into chat, source, or terminal history, rotate it in the
   Twilio Console before continuing.
2. For Sandbox testing, connect your WhatsApp account by sending the displayed `join …` phrase to
   the Twilio Sandbox number.
3. Copy `.env.example` to `.env` and fill in the values locally. `.env` is ignored by Git. Never use
   a `VITE_` prefix for secrets, because Vite exposes those values to browser code.
4. Set `WHATSAPP_TO` to your WhatsApp number and `WHATSAPP_FROM` to the Sandbox or approved sender.
   Both use E.164 format and may include the `whatsapp:` prefix.
5. Run `npm run dev`, open **Data & settings → WhatsApp notifications**, and send a test message.

Use `TWILIO_ACCOUNT_SID` and `TWILIO_AUTH_TOKEN` for new setup. The companion also recognizes the
existing local aliases `SID` and `CLIENT_SECRET`. No credential is returned to the browser or
written to the notification queue.

Free-form WhatsApp messages generally work only during the 24-hour customer-service window after
you message the sender. For dependable scheduled notifications outside that window, create an
approved Twilio Content Template with variable `1` for the item title and variable `2` for its date
and time, then set `TWILIO_CONTENT_SID`.

The companion must be running and the computer must be awake with network access when delivery is
due. Its ignored `.bandwidth-notifications.json` queue survives restarts, retries temporary failures,
and is reconciled from IndexedDB when the app opens. The PWA and all planner data remain usable
offline; Twilio delivery itself necessarily requires a network connection.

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
- `server` contains the localhost-only scheduler and Twilio adapter. It stores no planner database
  and receives only opted-in item IDs, titles, kinds, and notification times.
- `src/components` and `src/styles` contain the shell, CSS Modules, and global design tokens.
- `tests/e2e` contains the desktop and Pixel-sized browser suite.
- `docs/prototype-parity.md` is the behavioral audit and implementation checklist; `docs/data-model.md` and `docs/architecture.md` explain the durable model and boundaries.

Recurring items remain one stored series. Occurrences are calculated directly, including selected weekdays and short months, so long-running rules do not create duplicate records or depend on a bounded scan.

## Advanced workflows

The previously documented advanced-workflow gaps are implemented:

- Week tasks move by desktop drag-and-drop or the keyboard/touch Move selector. Both operations change only the planned work date.
- Weekly priorities support task, project-milestone, and text entries; custom groups; advisory maxima; completion; reordering; removal; and copying to the next week.
- Schedule series can be edited without generating duplicate records. Individual occurrences can be skipped, overridden, or restored through date-specific exceptions.
- Capacity profiles can be created, edited, reordered, and deleted while retaining at least one fallback. Date-specific overrides remain available.
- Focus elapsed time, running/paused state, and away-time progression persist across reloads in local browser storage.
- Quick capture switches among Task, Reminder, and Schedule Block. It previews parsed dates, deadlines, estimates, priorities, energy, areas, projects, and block time ranges before capture.
- The task dialog traps keyboard focus, supports dirty-dismiss confirmation, and returns focus to its opening control.

These additions preserve the version 5 export contract; existing planner data needs no migration.

### Quick capture syntax

Choose **Task**, **Reminder**, or **Block** beside the capture field. Press `n` from outside a form
to focus capture; press Escape to clear and leave it.

Task metadata is optional and is removed from the saved title:

```text
Email Alex @tomorrow ~30m ! energy:low #home-life ^move-house due:2026-09-10
```

- `@today`, `@tomorrow`, or `@YYYY-MM-DD` sets the planned/reminder date.
- `~30m` or `~1h` sets a task estimate.
- `!`, `!high`, `!normal`, or `!low` sets task priority.
- `energy:low`, `energy:moderate`, or `energy:deep` sets energy.
- `activation:easy`, `activation:normal`, or `activation:hard` sets activation difficulty.
- `#area-name` and `^project-name` assign an existing area or project by its hyphenated name.
- `due:YYYY-MM-DD` sets the actual task deadline.
- Blocks use a required 24-hour range such as `Class @tomorrow 09:00-10:30`.

Recognized values appear as chips before Add; unresolved area/project names and incomplete block
times appear as gentle warnings.
