# Bandwidth prototype parity audit

Status: implementation and final verification complete for the production foundation, primary
workflows, and the advanced hardening pass. Any remaining narrower prototype differences are marked
`[~]` below.

Authoritative reference: `docs/reference/bandwidthv3.html` (schema version 5).

Audit method:

- Read the complete HTML, CSS, state factories, migrations, operations, recurrence engine, capacity engine, recommendation engine, render functions, editors, event handlers, and demonstration-data builder.
- Exercised the prototype in Chrome at a desktop viewport and at 412 × 915 (Pixel-sized mobile).
- Verified first launch, blank data, navigation, draft cancellation, task creation, area/project creation, week day-add choices, a Tuesday/Thursday recurring block, export, and mobile layout.
- Live observations included: opening and discarding a normal New Task draft left the stored task count at zero; a selected-weekday block stored one rule with weekdays `[2, 4]`; the desktop week showed seven columns; and the mobile week became one 2,154px-tall column inside a 4,913px page.

This document separates behavior to preserve from defects and implementation debt that must not be copied.

## Product invariants

The rewrite should preserve these characteristics across every route and workflow:

- Calm, warm, low-noise visual presentation with thin borders, muted metadata, restrained accent color, compact controls, and plain-language feedback.
- Local-first behavior with no account, backend, analytics, or network dependency.
- Tasks, reminders, and schedule blocks remain distinct concepts.

The React application adds an optional, user-requested WhatsApp notification extension. It does not
change prototype parity: notifications are off by default, planner saves remain local-first, and
Twilio/network availability cannot block any core workflow.

- Planned work dates remain separate from actual deadlines. Planning or moving work never changes a deadline.
- Fixed commitments reduce discretionary capacity only when their `subtractsCapacity` setting says they do.
- Recommendations are requested by the user, deterministic, explained, and never applied automatically.
- Optional task support fields are progressively disclosed and never presented as required.
- Recurring records remain single series with calculated occurrences, not generated permanent copies.
- Destructive relationship changes are explicit. The interface must never render a dangling “project deleted” reference.
- Demo content is a replaceable fixture and is not read by business logic.

## 1. Views and surfaces

| Surface                                    | Prototype behavior to preserve                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First launch                               | Full-screen choice between “Start with a blank planner” and “Explore with demonstration data.” It states that data stays in the browser and that demo data can be cleared and will not return automatically. Existing users can start blank and import from More → Data.                                                                                                   |
| Today                                      | Shows the date and matching capacity profile; a planning-window/fixed-block timeline; available time summary; fixed commitments; current energy selector; reminders; the user's plan split at the capacity line without changing it; available routines; on-demand suggestions; and urgent work above current energy. Links to Schedule and a one-day capacity adjustment. |
| This Week (`Week` in prototype navigation) | Shows seven dated days, each day's capacity, planned load, fixed blocks, deadlines, tasks, due routines, reminders, and a day-specific Add menu. Supports previous/current/next week, moving tasks by drag or menu, weekly priorities, and an unplanned list. Summarizes remaining weekly time and overloaded days in calm language.                                       |
| Upcoming                                   | Chronological groups with explicit type labels: Hard deadline, Calendar block, Reminder, Planned work, and Routine. Includes project target dates. Copy explicitly says planned dates are movable guesses, not deadlines.                                                                                                                                                  |
| Tasks                                      | One source-of-truth list with tabs for All, Unsorted, Planned, Waiting, Someday, and Completed. Supports title/notes search; area, project, type, planned-date, and deadline filters; six sort modes; inline processing for Unsorted; task/reminder creation; completion; planning; focus; and editing.                                                                    |
| Areas                                      | Active area cards with description, project/open-task counts, order controls, project creation, and edit actions. Also shows actionable no-area tasks and a disclosure for archived areas.                                                                                                                                                                                 |
| Area detail                                | Area description/status, project creation, task creation, active/paused projects, loose tasks, area schedule blocks, inactive projects, and completed tasks.                                                                                                                                                                                                               |
| Project detail                             | Outcome, status, target date, milestone progress/management, selected next action, open/waiting/someday/completed tasks, and an idea shelf. Ideas do not become actionable until explicitly promoted.                                                                                                                                                                      |
| Schedule                                   | Recurring and one-time blocks, past one-time disclosure, ordered capacity profiles, and future one-day capacity adjustments. Series management supports skips, one-occurrence changes, series end dates, and undoing exceptions.                                                                                                                                           |
| Someday                                    | Parked tasks with “Make actionable” and Details actions. Copy: “Parked on purpose. Nothing here is late.”                                                                                                                                                                                                                                                                  |
| Data/settings                              | Stored-record summary, schema version, last-saved time, export text/file download, import file/paste and preview, most recent backup restore, reset to blank, and replace with demo data. Theme is in the More menu rather than this page.                                                                                                                                 |
| Focus mode                                 | Full-screen task focus with title/minimum version, area and duration, definition of done, first action, subtasks, count-up/countdown timer, pause/resume, complete, edit, and “This is too much” alternatives. Alternatives can use the minimum version, add smaller steps, find lower-energy work, or return without changing placement.                                  |
| Quick capture                              | Persistent bottom capture bar with Task, Reminder, and Schedule block choices. Parses task metadata as the user types and previews chips. `n` focuses it; Enter captures; Escape clears and blurs it.                                                                                                                                                                      |
| Editors and feedback                       | Task/reminder side panel; modal editors for other records; anchored planning/add menus; confirmation/prompt dialogs; first-launch overlay; and polite toast status messages.                                                                                                                                                                                               |

## 2. Entities and fields

The prototype stores one schema-v5 state object in `localStorage`. The React application should preserve the concepts but normalize them into Dexie tables where useful.

### Root metadata and settings

| Entity       | Fields and values                                                                                                                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Export root  | `schemaVersion`; `meta`; `settings`; lists for areas, projects, tasks, blocks, block exceptions, capacity profiles, capacity overrides, priority groups, and weekly priorities.                                           |
| App metadata | `createdAt`, `updatedAt`, `initialized`, `seededFrom`.                                                                                                                                                                    |
| App settings | `theme` (`system`, `light`, `dark`); `energy` (`depleted`, `functional`, `focused`); `weekStartsOn` (weekday number, default Monday/1); `lastView`. The prototype exposes theme and energy, but not a week-start control. |

### Planning entities

| Entity                  | Fields and relationships                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Area                    | `id`, `name`, `description`, `accent`, `position`, `archived`, `createdAt`, `updatedAt`. Projects, tasks, and blocks may point to it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Project                 | `id`, nullable `areaId`, `name`, `outcome`, nullable `targetDate`, `status` (`active`, `paused`, `completed`, `archived`), `position`, nested `milestones`, nested `ideas`, nullable `nextActionTaskId`, `createdAt`, `updatedAt`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Project milestone       | `id`, `title`, `done`, nullable `completedAt`, `position`. Owned by one project. A weekly priority may reference it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Project idea            | `id`, `text`, `createdAt`. Owned by one project and deliberately non-actionable until promoted.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Task/reminder record    | `id`, `kind` (`task` or `reminder`), `unsorted`, `title`, `notes`, nullable `areaId`, nullable `projectId`, `status` (`actionable`, `waiting`, `completed`, `archived`, `someday`), nullable `deadline`, nullable `plannedDate`, nullable `plannedStart`, nullable `estimateMin`, `energy` (`low`, `moderate`, `deep`), `activation` (`easy`, `normal`, `hard`), `priority` (`low`, `normal`, `high`), `definitionOfDone`, `firstAction`, `minTitle`, nullable `minEstimateMin`, nested `subtasks`, `dependsOn` task-ID list, `waitingFor`, nullable `recurrence`, `recurrenceBasis` (`scheduled` or `completion`), nullable `lastCompletedAt`, `completions`, `createdAt`, `updatedAt`, nullable `completedAt`. |
| Reminder specialization | Uses the shared record identity/title/date/time/recurrence/area/notes/status fields. The UI removes estimates, project, effort, help-to-start, waiting, and dependency fields. It never consumes capacity or enters recommendations.                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Subtask                 | `id`, `title`, `done`. Owned by one task.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Task completion history | Prototype representation is the task's `completions` timestamp array plus `lastCompletedAt`; the rewrite should use a normalized history table while preserving timestamps and the task relationship.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

### Schedule and capacity entities

| Entity                          | Fields and relationships                                                                                                                                                                                                                                                               |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schedule block                  | `id`, `title`, nullable `areaId`, nullable one-time `date`, nullable `recurrence`, `start`, `end`, `locationMode` (`unspecified`, `home`, `work`, `campus`, `travel`), `subtractsCapacity`, `notes`, `createdAt`, `updatedAt`. Exactly one of one-time date or recurrence is expected. |
| Schedule-block exception        | `id`, `blockId`, `date`, `type` (`skip` or `override`), `patch`, `createdAt`. Override UI currently changes title/start/end.                                                                                                                                                           |
| Recurrence rule                 | `freq` (`daily`, `weekly`, `monthly`), integer `interval`, `weekdays` (0 Sunday through 6 Saturday), `monthMode` (`day` or `last`), `monthDay` (1–31), nullable `start`, nullable `end`.                                                                                               |
| Capacity profile                | `id`, `name`, `days`, `windowStart`, `windowEnd`, `reserveMin`, nullable `maxPlannedMin`, `note`, `position`. First ordered profile matching a weekday wins.                                                                                                                           |
| Date-specific capacity override | `id`, `date`, nullable `windowStart`, nullable `windowEnd`, nullable `reserveMin`, nullable `maxPlannedMin`, `note`. Blank fields inherit from the profile.                                                                                                                            |

### Weekly planning entities

| Entity                | Fields and relationships                                                                                                                                                                                                               |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Weekly priority group | `id`, `name`, nullable recommended `max`, `position`. Maximums are advisory, never enforced.                                                                                                                                           |
| Weekly priority       | `id`, `week`, `type` (`task`, `milestone`, `text`), nullable `taskId`, nullable `projectId`, nullable `milestoneId`, `text`, nullable `groupId`, `position`, `done`, `createdAt`. Exactly one target shape is meaningful for its type. |

Stable IDs, timestamps, positions, archive/status values, and relationships are part of import/export compatibility. In the rewrite, milestones, ideas, subtasks, and completion history may be separate tables but must reconstruct this export shape.

## 3. Navigation behavior

- Primary navigation order is Today, Week, Upcoming, Tasks, Areas, Schedule.
- More contains Someday, Data/export/reset, and System/Light/Dark theme choices.
- The Tasks navigation item displays the current Unsorted count on desktop.
- Area and Project detail make Areas appear selected.
- Navigating clears visible recommendations, persists `lastView`, rerenders, and scrolls to the top.
- Reload restores top-level `lastView`; an Area or Project detail reload intentionally falls back to Today in the prototype.
- Week previous/current/next navigation changes an in-memory week anchor.
- Task planning has an anchored menu with Today, Tomorrow, each day of the visible week, arbitrary date, remove planned date, and a separate deadline action.
- Keyboard shortcuts: `1` Today, `2` Week, `3` Upcoming, `4` Tasks, `5` Areas, `6` Schedule, `n` quick capture, Escape closes the topmost popover/focus/modal/panel, and Enter/Space opens a focused week task chip.
- The prototype uses in-memory view state and `href="#"`, not addressable routes. React Router should add stable URLs and browser history while keeping the same information architecture and shortcut behavior.

## 4. Creation and editing workflows

### Tasks

1. New Task can be opened globally, from Tasks, from an Area, from a Project, or from a day in Week. Context preselects area/project/planned date.
2. A new task exists only in the panel's draft state until Save. Normal Cancel, close, Escape, or scrim dismissal creates no record. A dirty close asks “Discard unsaved changes?” and states that nothing has been created.
3. Essential fields appear first: title; compatible area/project; planned work date; actual deadline; estimate; recurrence; and optional energy, activation, priority, status, and start time.
4. Disclosures contain Task details (notes and subtasks), Help me start (definition of done, first physical action, minimum version/title and minutes), and Blocking (waiting-for text and dependencies).
5. Selecting a project sets its area. Changing to an incompatible area clears the project. The project selector can create a project in a modal, then return to the still-unsaved task with that project selected.
6. Save validates title, derives `unsorted` from absence of area/project, and persists once. Edit Save updates the existing stable ID.
7. Existing tasks can be converted to reminders, completed/reopened, focused, planned, or deleted. Deleting cleans direct task weekly priorities, project next-action links, and other tasks' dependency lists.
8. Completing a non-recurring task toggles `completed` and `completedAt`. Completing a recurring task appends a completion timestamp, keeps the record actionable, and calculates the next occurrence.

### Reminders

- New Reminder defaults to today, or to the selected Week day.
- Editor fields are title, date, optional time, recurrence/basis, optional area, and notes.
- Save forces `kind=reminder`, clears estimate and project, and preserves the lightweight model.
- Completion uses the same completion action, including recurrence advancement, but reminders never use capacity or recommendation scoring.
- An existing reminder can be converted to a task.

### Quick capture

- Task text parsing recognizes the user's existing areas/projects by `#Area`, `@Project`, or sufficiently long bare names; minutes/hours; `every N day/week/month`; `every Monday`; explicitly marked deadlines (`due`, `deadline`, `by`, `before`); planned language (`today`, `tonight`, `tomorrow`, `next week`, weekday, month/day); and a standalone `!` for high priority.
- A parsed project supplies its area. Recurrence parsing occurs before ordinary date parsing so “every Monday” is not mistaken for a planned Monday.
- Only explicit deadline words create a deadline. Ordinary date language creates a planned date.
- Metadata preview chips expose the parser's interpretation before capture.
- Title-only task capture is actionable and Unsorted. Parsed area/project assigns it and clears Unsorted.
- Reminder capture opens an unsaved reminder editor with parsed title/area/date/recurrence. Schedule-block capture opens an unsaved block editor with the entered title.
- The “Correct before saving” task path is a known defect: it currently inserts the task first and then opens an edit panel. The rewrite must instead open a true unsaved draft.

### Unsorted processing and task list

- Unsorted is a flag on the same task, not a separate inbox entity or a move between lists.
- Inline actions assign area/project, plan Today/Tomorrow/another day, set a deadline, mark Sorted without assigning context, park in Someday, or delete.
- Assigning area/project through normal operations clears Unsorted.
- Filters combine; search covers title and notes. Default sorting is planned date then deadline. Other orders are deadline, priority then deadline, area then title, project then title, and newest first.

### Areas

- Create/edit name, optional description, and one of ten accent swatches.
- Reorder active areas, archive/restore without changing tasks, and create a project directly from either Areas or Area detail.
- Delete presents counts, takes a backup, and requires one of: keep projects/tasks with no area; move them to another area; or delete them too. Associated blocks are detached in all strategies.

### Projects, milestones, and ideas

- Create/edit name, outcome, area, status, target date, and optional newline-separated first milestones.
- Creation is available from Areas, Area detail, empty states, and the task editor.
- Project detail can add/toggle/reorder/rename/delete milestones and pin an open milestone to this week's priorities.
- A project next action can be selected only from that project's non-completed/non-archived tasks and can be launched into Focus.
- Ideas are added and deleted inside their project. “Make a task” creates an actionable task with the project's area/project and removes the idea.
- Project deletion always asks whether to detach and keep its tasks or delete them too; milestone priorities are removed in either case, and task priorities are removed when their tasks are deleted.

### Schedule blocks and series

- Create/edit title, start/end, recurrence or one-time date, location mode, optional area, whether it takes time out of the day, and optional notes.
- Week's day Add preselects a one-time date. “Add recurring schedule” opens with Selected weekdays already chosen as the mode.
- Series actions choose a date, then skip only that occurrence, override its title/start/end, end the series on that date, or clear the exception. Deleting a block removes all its exceptions.

### Capacity profiles and day overrides

- Create/edit/reorder/delete profiles with name, weekdays, planning window, reserve, optional maximum planned minutes, and note.
- The UI explains that the first matching profile wins.
- A date-specific editor can override date, window start/end, reserve, maximum planned time, and note. Removing it restores profile behavior.
- At least one profile must remain.

### Weekly priorities

- Add an existing open task, an open milestone from a non-archived project, or standalone text.
- Assign no group, an existing group, or create a group in place.
- Rows can be marked done, opened, reordered, moved to next week, or removed.
- Groups have an optional recommended maximum. Exceeding it produces a note, never a block.
- Deleting a group detaches priorities from the group without deleting priorities.
- Optional preset groups are offered only on request and are not required by logic.

### Focus

- Starts immediately with a target based on the task estimate, falling back to 15 minutes. In Depleted energy, a defined minimum version is selected automatically.
- The timer counts toward zero and then displays overtime; pause/resume does not alter task state.
- Completing records normal or recurring completion. “Minimum version done. That counts.” is preserved.
- “This is too much” can switch full/minimum versions, add generic starter steps, set energy to Depleted and open a lower-energy suggestion, or return unchanged.

## 5. Recurrence behavior

- Supported modes: every day, every N days, selected weekdays weekly, every N weeks on selected weekdays, monthly on a numbered day, and monthly on the last day.
- Optional inclusive start and end dates apply to every rule.
- Weekly cadence uses calendar week boundaries. With interval 1, every selected weekday matches after the anchor. With interval N, selected weekdays match only in every Nth anchor week.
- Monthly numbered dates clamp to the actual last day of shorter months: day 31 becomes February 28/29 or day 30 as appropriate. “Last day” always resolves to the calendar month's final day.
- Selected weekdays are prominent and include Mon–Fri, Tue & Thu, Mon/Wed/Fri, weekend, and every-day presets. A Tuesday/Thursday class is one block with one recurrence rule.
- Scheduled-basis recurring completion finds the next calendar occurrence after completion while retaining the series anchor. Completion-basis daily/monthly rules advance from the actual completion day; selected-weekday weekly rules find the next permitted weekday.
- Task/reminder recurrence uses one record plus completion history. Block recurrence uses one series plus exceptions. Neither should generate permanent occurrence records.
- When a recurrence end is passed, the next occurrence is `null` and it is no longer eligible/visible as due.

## 6. Capacity calculations

For a date:

1. Sort profiles by `position`; use the first whose `days` contains that weekday.
2. Overlay non-null fields from the date-specific override.
3. Convert the planning window to minutes.
4. Expand schedule blocks for the date and apply skip/override exceptions.
5. Keep only blocks with `subtractsCapacity=true`, clip them to the planning window, merge overlapping/touching intervals, and total the union. This prevents double subtraction.
6. Calculate `raw = window length - blocked minutes - reserve` and floor at zero.
7. If `maxPlannedMin` exists, available time is `min(raw, maxPlannedMin)`.
8. Planned load is the sum of estimates for actionable non-reminder tasks whose `plannedDate` is the date. Reminders never consume capacity.

Today preserves the user's order and plan. It walks planned tasks, using the energy-aware effective estimate, and places work after the capacity line into “Planned, but past what today holds.” It never reschedules or deletes it. The first planned item remains above the line even if it alone is too large.

Week compares planned estimates with capacity from today onward, reports the approximate surplus/shortfall, and names days over capacity by more than ten minutes. Copy is advisory: “Nothing has been moved or removed.”

## 7. Recommendation scoring

Eligibility is evaluated before score:

- Exclude reminders, completed, archived, Someday, waiting, dependency-blocked, and not-yet-due recurring tasks.
- Exclude raw Unsorted captures when they have neither a planned date nor deadline.
- Exclude energy/activation-incompatible work from automatic suggestions.
- Today's request also excludes tasks already in today's plan.

The score is the sum of named contributions:

| Factor                            |                          Weight/rule | Explanation copy                                                             |
| --------------------------------- | -----------------------------------: | ---------------------------------------------------------------------------- |
| Explicitly planned for viewed day |                               `+3.0` | “you planned it for this day”                                                |
| Planned earlier and unfinished    |                               `+2.0` | Names the earlier planned date.                                              |
| Deadline proximity                | up to `+2.2` on a linear 21-day ramp | Due today/tomorrow/in N days; overdue says deadline passed.                  |
| Deadline passed                   |                               `+1.0` | Names the passed deadline. This is additional to the capped proximity score. |
| High priority                     |                               `+0.8` | “you marked it high priority”                                                |
| Low priority                      |                               `-0.5` | Negative contribution.                                                       |
| Energy fit                        |                compatibility × `1.0` | Names task energy and current energy state.                                  |
| Activation fit                    |                compatibility × `0.7` | Scored but has no explanation text in the prototype.                         |
| Fits remaining time               |                               `+0.9` | Names the effective duration and says it fits.                               |
| Recurring task is due             |                               `+1.2` | “it is available again” or last-done age.                                    |
| Project next action               |                               `+0.4` | “it is the next action for its project”                                      |

Energy compatibility matrices:

- Focused accepts deep/moderate/low at 1.00/0.85/0.60; activation easy/normal/hard at 0.70/1.00/1.00.
- Functional excludes deep, accepts moderate/low at 1.00/0.90; activation easy/normal/hard at 0.95/1.00/0.55.
- Depleted excludes deep, accepts moderate/low at 0.35/1.00; activation easy/normal/hard at 1.00/0.40/excluded.

Effective estimate is the minimum-version estimate in Depleted when both minimum title and estimate exist; otherwise the normal estimate; otherwise 15 minutes. Results sort descending and return at most three. The explanation uses up to the three highest-weight contributions that have human-readable reasons. Suggestions remain hidden until requested and are explicitly described as “ranked, not applied.”

Urgent incompatible work remains visible outside suggestions when it is high priority, planned for today or earlier, or has a deadline within 30 days (including overdue). Planned incompatible work stays in the plan with a gentle marker.

The rewrite should make weights runtime-validated configuration rather than rendering constants, while retaining these defaults and factor names.

## 8. Import, export, persistence, and migration

### Prototype behavior

- Current state key: `bandwidth.state`; backup key: `bandwidth.backup`; earlier-prototype key: `bandwidth.proto.v3`.
- Every operation writes the whole valid-looking state to `localStorage` and updates `meta.updatedAt`. Storage failure leaves the in-memory session usable and warns the user to export.
- Export is indented, human-readable schema-v5 JSON. It can be copied or downloaded as `bandwidth-YYYY-MM-DD.json`.
- Import accepts pasted JSON or a `.json` file, deep-clones, migrates, fills missing root/default setting fields, validates, and shows counts for areas/projects/tasks/blocks/profiles/priorities before replacement.
- Replacement requires a second destructive confirmation and takes one automatic backup first.
- Backup is a single most-recent snapshot with timestamp and reason. Prototype backup creation occurs before import replacement, clearing, demo replacement, area deletion, and project deletion.
- Reset to blank leaves schema metadata/settings lists and a default capacity profile; demo data does not reappear.
- A stored version newer than supported is not overwritten and produces a warning.

### v3 to v4 mapping

- Builds areas from legacy task/project area slugs.
- Rebuilds projects, outcomes, target dates, milestones, and ideas; maps tasks and legacy statuses; maps deadline/planned date/estimate/effort/help fields/subtasks/waiting information.
- Converts legacy recurrence units and last-completed information.
- Converts courses and work hours into recurring schedule blocks.
- Creates weekday-evening, weekend, and default capacity profiles from settings.
- Carries theme and current energy when recognized.

### v4 to v5 mapping

- Adds `kind=task` where absent.
- Converts status `inbox` into `status=actionable` plus `unsorted=true`; area/project assignment clears an inconsistent Unsorted flag.
- Renames weekly outcomes/categories to weekly priorities/groups and `categoryId` to `groupId`.
- Drops priorities with missing task/project/milestone targets or blank text and detaches missing groups.

### Rewrite requirements beyond prototype

- Dexie/IndexedDB becomes the operational store with explicit numbered schema migrations and transactional mutations.
- Import/export adapters must read representative v3, v4, and v5 fixtures; preserve source IDs whenever present; validate all fields and references with Zod; show a complete preview/problem report; and never silently repair destructive ambiguity.
- Export should remain human-readable and should be possible offline.
- Import replacement, blank reset, demo replacement, and relationship cascades should be transactional and leave a recoverable backup.

## 9. Empty state and demonstration data

- An uninitialized store always asks Blank versus Demo; it never silently seeds demo content.
- Blank starts with zero areas/projects/tasks/blocks/priorities and one default everyday capacity profile (17:00–22:00, 45-minute reserve).
- Empty-state copy teaches concepts and offers one relevant next action. Examples include “A project is anything with an outcome and an end,” “A reminder is a nudge, not a work item,” and “Anything you are not doing now but do not want to lose belongs here.”
- Demonstration data is built relative to today and contains 7 areas, 6 projects, 36 task records (34 tasks and 2 reminders), 6 schedule blocks, 4 capacity profiles, 3 weekly priority groups, and 3 weekly priorities. It includes 3 Someday tasks and 2 Unsorted captures.
- Demo content exercises scheduled and completion recurrence, last-day monthly recurrence, Tue/Thu blocks, non-capacity blocks, deadlines versus planned dates, overload, energy mismatch, waiting work, minimum versions, subtasks, milestones, ideas, next actions, and all three weekly-priority target types.
- Demo construction is isolated below application logic; no business rule reads demo names or IDs.

## 10. Responsive behavior

### Behavior worth preserving

- Desktop uses a sticky 190px left navigation, content widths of 900px/1240px, a fixed quick-capture bar, seven visible week columns, a right-side editor panel, and hover/focus-revealed row actions.
- At 700px and below, navigation becomes a fixed bottom bar with icons/short labels, the quick-capture bar sits above it, form grids become one column, Upcoming becomes single-column, the editor becomes full width, and touch devices keep actions visible.
- Tables and dense controls allow horizontal overflow where needed. Focus mode, modals, and launch screen remain viewport overlays.
- Reduced-motion preference shortens transitions.

### Required change

At 980px and below the prototype changes the week to one column. Live testing at 412 × 915 produced seven 384px-wide days stacked into a 2,154px week grid and a 4,913px page. This violates the requested mobile behavior and must not be reproduced. The React version should use focused-day navigation on phone (with an obvious day strip and previous/next controls) or a deliberate horizontally scrollable seven-day grid. Desktop must retain simultaneous seven-day visibility.

## 11. Important UI copy

Preserve the tone and meaning of this copy; exact punctuation may be normalized where the source encoding is damaged.

- Product: “A planner built around the time and energy actually left after everything fixed.”
- Privacy: “Everything stays in this browser.” / “Nothing is sent anywhere.”
- Quick capture: “Add anything — a title is enough.”
- Reminder: “A reminder is a nudge, not a work item. It never uses capacity unless you turn it into a task with an estimate.”
- Planned versus deadline: “Planned work date” / “Actual deadline”; “Planned dates never change a deadline”; “Deadlines come from the tasks themselves. Planned dates are a guess you can move.”
- Capacity overflow: “Planned, but past what today holds”; “Nothing has been moved or removed.”
- Suggestions: “Suggestions are ranked, not applied. Your plan above is unchanged until you add one.” / “It never changes your plan on its own.”
- Energy mismatch: “It stays in your plan.” / “It stays visible so it is not a surprise later.”
- Minimum version: “Minimum version done. That counts.”
- Someday: “Parked on purpose. Nothing here is late.”
- Ideas: “Ideas stay out of Today and This Week until you promote one.”
- Priority groups: “That is a note, not a limit.” / “They do not change where a task lives.”
- Capacity profile: “The first profile that matches a day wins.”
- Recurrence: “One record covers every day you pick — a Tuesday and Thursday class is a single series, not two.”
- Draft discard: “This has not been created yet. Closing now leaves nothing behind.”
- Destructive import: “Your current data is backed up first and can be restored from the Backup section.”
- Blank reset: “Demonstration data is not restored.”
- Focus escape: “Nothing is lost. The task stays exactly where it is.”

## 12. Prototype defects and implementation debt not to reproduce

| ID  | Finding                                                                                                                                                                                                                                 | Required treatment                                                                                                                                                      |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D01 | `nextOccurrence` scans at most 1,500 days. Long-lived, sparse, or far-future rules can incorrectly return no occurrence.                                                                                                                | Use direct date arithmetic by frequency and bounded validation only; test dates well beyond 1,500 days.                                                                 |
| D02 | Mobile Week stacks all seven days vertically and creates an excessively long page.                                                                                                                                                      | Implement focused-day mobile navigation or horizontal week scrolling.                                                                                                   |
| D03 | Quick capture's “Correct before saving” calls `commitCapture` before opening the editor. Cancel therefore leaves a saved task despite the label.                                                                                        | Parse into a UI draft and write only after Save. All task-creation entry points share this transaction rule.                                                            |
| D04 | Area/project cascade deletion removes task arrays directly instead of using task cleanup. Other tasks can retain deleted dependency IDs.                                                                                                | Centralize deletion policies and transactionally clean/detach dependencies, next actions, priorities, and all foreign keys.                                             |
| D05 | The v3 migration generates new area/project/task IDs even when legacy records have stable IDs.                                                                                                                                          | Preserve source entity IDs when present; deterministically map slug-only concepts and report collisions.                                                                |
| D06 | Import validation is shallow: it omits several entity lists/fields and does not fully validate dependency IDs, next-action IDs, exception block IDs, override dates, nested IDs, completion timestamps, or duplicate IDs outside tasks. | Define complete Zod schemas plus a separate referential-integrity pass. Report every actionable problem before replacement.                                             |
| D07 | An unknown schema gap is stamped as current before validation. This can misrepresent an unsupported file.                                                                                                                               | Reject unsupported/unknown versions with an explicit message; never stamp without a known migration.                                                                    |
| D08 | Selected-weekday recurrence can be saved with no weekdays; calculation silently falls back to the anchor weekday.                                                                                                                       | Require at least one selected weekday for weekly modes and show an inline error.                                                                                        |
| D09 | A missing task estimate counts as zero in weekly/planned totals but as 15 minutes in recommendation fitting and Today's capacity-line split.                                                                                            | Choose one documented effective-estimate policy for capacity displays, or clearly show “unknown” outside totals; test consistency.                                      |
| D10 | The mutable operations often assign a patch before validating and still save when validation reports an error.                                                                                                                          | Validate a candidate first, then commit atomically; failed mutations must leave stored state unchanged.                                                                 |
| D11 | `plannedDate` also acts as a recurring task's stored next-due date. This blurs explicit planning with calculated recurrence state in some views.                                                                                        | Keep the user-planned date distinct from calculated recurrence occurrence/due state while matching visible behavior intentionally.                                      |
| D12 | Custom `weekStartsOn` is stored/imported but has no UI, and week key reconstruction assumes ISO/Monday semantics.                                                                                                                       | Either support it completely in settings, keys, navigation, and migration tests, or explicitly lock v1 to Monday while preserving imported intent for future migration. |
| D13 | Prototype navigation has no real URLs/history and cannot deep-link to an area/project/week.                                                                                                                                             | Use React Router routes with stable IDs/query parameters and graceful missing-record states.                                                                            |
| D14 | Dialogs/panels do not implement a full focus trap/return-to-trigger model, and the side panel declares `aria-modal=false` while using a scrim.                                                                                          | Use accessible dialog semantics, focus containment/restoration, labelled controls, and keyboard-tested dismissal/dirty guards.                                          |
| D15 | Weekly priority milestone selection includes unfinished milestones from any non-archived project, including completed projects.                                                                                                         | Define “valid open milestone” as unfinished and belonging to an allowed project status; apply the same predicate in picker, import, cleanup, and rendering.             |
| D16 | A malformed newer stored state is assigned to live state after only a version warning and may fail during rendering.                                                                                                                    | Open newer-version data read-only or stop before hydration; never render it through an older domain model.                                                              |

## 13. Parity checklist

Status legend: `[x]` implemented/audited, `[ ]` not implemented, and `[~]` implemented in a narrower
form or intentionally changed from the prototype.

### Audit and architecture

- [x] Every prototype surface catalogued.
- [x] Every state entity and field catalogued.
- [x] Navigation and keyboard behavior catalogued.
- [x] Creation, editing, completion, deletion, recurrence, capacity, scoring, transfer, demo, and responsive behavior catalogued.
- [x] Prototype defects separated from required parity.
- [x] React feature/domain boundaries documented in `docs/architecture.md`.
- [x] Normalized Dexie schema and export-shape mapping documented in `docs/data-model.md`.

### Data and domain

- [x] Strict TypeScript domain types and exhaustive Zod schemas.
- [x] Stable IDs/timestamps/order/archive/status preserved.
- [x] Dexie tables, transactions, versions, and explicit migrations.
- [x] Fixtures: blank v5, demo v5, representative v3, representative v4, invalid, and broken references.
- [x] Full referential-integrity validation and explicit deletion policies.
- [x] No orphan task/project/milestone/dependency/exception/priority/next-action references.
- [x] Completion history normalized without losing export compatibility.

### Recurrence, capacity, and recommendations

- [x] Direct daily/weekly/monthly next-occurrence calculations without the 1,500-day limit.
- [x] Selected weekday, N-week, short-month, last-day, start/end, scheduled-basis, and completion-basis tests.
- [x] Schedule-block exception expansion and cleanup.
- [x] Capacity window, interval union, reserve, non-subtracting block, override, maximum, and planned-load tests.
- [x] Named scoring factors/default weights, eligibility, deterministic ties, max-three results, and explanations.
- [x] Recommendations never mutate planned dates.
- [x] Reminders never consume capacity or enter recommendations.

### UI workflows

- [x] Shared shell, design tokens, light/dark/system themes, visible focus, and reduced motion.
- [x] Addressable routes for Today, Week, Upcoming, Tasks, Areas, Area, Project, Schedule, Someday, Data, and Focus entry.
- [x] Transactional new-task/reminder editor drafts; typed quick capture previews parsed metadata before its explicit Add action.
- [~] Task create/edit/complete/reopen/delete/plan/focus flows; task/reminder conversion is not exposed.
- [~] Unsorted capture with metadata parsing, status filters, search, and core sort modes; every prototype filter combination is not exposed.
- [~] Area create/detail/delete-detach; edit/reorder/archive/restore controls are not exposed.
- [~] Project creation from Areas and task editing, tasks, milestones, ideas, and next action; project metadata editing is not yet exposed.
- [x] Week day Add supports Task, Reminder, and Schedule block with the selected date prefilled.
- [x] Week task drag and keyboard/touch Move perform the same date-only mutation.
- [x] Weekly priority task/milestone/text types, groups, advisory maxima, reorder, completion, next week, and cleanup.
- [x] Schedule one-time/recurring blocks, selected weekdays, locations, capacity flag, series editing/end/deletion, and occurrence skip/override/undo.
- [x] Capacity profile create/edit/reorder/delete and one-day overrides.
- [x] Upcoming labels planned work separately from hard deadlines.
- [x] Someday and Project idea shelf remain intentionally non-actionable.
- [x] Focus timer with reload persistence, minimum version, first action, lower-energy return, completion, reset, and return.
- [x] Calm empty, overload, energy mismatch, import, destructive-action, and toast copy.

### Persistence, transfer, PWA, and quality

- [x] Automatic local persistence after valid transactions.
- [x] Human-readable export and v3/v4/v5 import preview with complete validation errors.
- [x] Automatic backup before destructive replacement; restore, blank reset, and demo load.
- [x] Installable PWA shell and generated offline precache after initial load.
- [x] Desktop seven-day week and deliberate Pixel-sized horizontal week interaction.
- [x] Keyboard operation, dialog focus trap/restore, semantic labels, visible focus, contrast, and touch layouts tested.
- [x] Unit tests required by the brief pass.
- [~] Testing Library startup coverage plus store/Dexie integration coverage; not every prototype UI permutation has a component test.
- [x] Playwright desktop and mobile workflows pass.
- [x] Type-check, lint, format check, production build, and generated offline bundle pass.
- [x] Final parity review completed; remaining narrower interactions are listed here and in README.

## 14. Proposed implementation phases

These phases follow the requested order. Each ends with relevant tests, type-check/lint once tooling exists, a parity-checklist update, and a focused commit when the workspace is a Git repository.

1. **Prototype audit — complete.** Keep this document authoritative for observable behavior and intentional exceptions.
2. **Repository and tooling scaffold.** Vite/React/strict TypeScript, React Router, Zustand, Dexie, Zod, date-fns, CSS Modules/tokens, Vitest/RTL, Playwright, ESLint/Prettier, and base PWA configuration. Add scripts without building product screens prematurely.
3. **Schemas, database, migrations, and operations.** Domain entities, normalized Dexie schema, transaction boundary, repository adapters, complete Zod import/export schemas, v3/v4/v5 fixtures, deletion policies, stable-ID migration, and integrity tests. Write `docs/data-model.md` and `docs/architecture.md` here.
4. **Pure planning engines.** Direct recurrence arithmetic, occurrence expansion, capacity calculations, recommendation factors/weights/explanations, and comprehensive unit tests. No rendering dependencies.
5. **Application shell and design system.** Routes, navigation, quick-capture draft state, overlays/dialog foundations, global tokens, CSS Module patterns, desktop/mobile shells, keyboard shortcuts, focus management, theme, and accessible feedback.
6. **First vertical workflow.** Tasks from blank first launch through capture/draft/create/edit/persist/reload/complete/delete, plus Today planning and a narrow Focus path. Prove that Cancel/Escape/close/scrim create nothing.
7. **Remaining planning views.** Full Tasks filters/Unsorted; Week/day add/drag-move/priorities; Upcoming; Areas/Area/Project/milestones/ideas/next actions; Schedule/series/exceptions/profiles/overrides; Someday; full Focus; and demo-data launch.
8. **Data transfer and compatibility.** Human-readable export, file/paste import preview, complete errors, backup/restore, v3/v4 migration, reset, demo replacement, and round-trip integration tests.
9. **PWA, offline, responsive, and accessibility hardening.** Service worker/app manifest/icons, offline reload, focused-day or horizontal mobile Week, Pixel viewport audits, reduced motion, keyboard/focus/semantic/contrast review.
10. **Final verification and parity closure.** Run formatting, lint, type-check, all unit/integration/E2E tests, production build, desktop/mobile/offline smoke tests, fixture migration checks, and a checklist review. Document limitations in README and link every accepted difference to this audit.

## Phase 1 gate

- Audit document exists and covers all twelve requested categories: complete.
- Prototype was run and key workflows were exercised at desktop and mobile sizes: complete.
- Application code created: no, intentionally deferred until this audit and the phases are reviewed.
- Automated project checks: not applicable yet because the workspace contains only the prototype and has no package/tooling configuration.
- Focused Git commit: complete (`b0cdc6a`, `docs: audit Bandwidth v3 prototype`).

## Phase 2 gate

- React, strict TypeScript, Vite, and the production dependency set are installed with a lockfile: complete.
- ESLint, Prettier, Vitest/Testing Library, and Playwright are configured with separate unit/E2E collection boundaries: complete.
- A minimal CSS Modules application entry and global prototype-derived design tokens compile: complete.
- A generated-service-worker PWA baseline, manifest, and application mark build successfully: complete.
- `npm run format:check`, `npm run typecheck`, `npm run lint`, `npm run test`, and `npm run build`: passing.
- Product routes and domain behavior: intentionally deferred to subsequent phases.

## Phase 3 gate

- Version-5 domain entities, defaults, and distinct task/reminder discriminator: complete.
- Normalized Dexie schema for metadata, settings, areas, projects, milestones, ideas, work items,
  subtasks, dependencies, completions, schedule, capacity, priorities, and backups: complete.
- Lossless normalized-table ↔ human-readable-v5 serialization, including stable task ordering:
  complete.
- Explicit v3/v4/v5 import migration with source-ID preservation and unknown-version rejection:
  complete.
- Full-field Zod parsing plus cross-record reference validation: complete.
- Centralized task/project/area/milestone deletion and weekly-priority cleanup: complete.
- Required blank/demo/v3/v4/invalid/broken-reference fixtures: complete.
- Architecture and data-model documentation: complete.
- Unit/persistence tests: 14 passing; type-check, lint, formatting, and production build passing.

## Phase 4 gate

- Direct recurrence arithmetic for daily, selected-weekday weekly/N-week, numbered monthly, and
  last-day monthly rules: complete.
- Inclusive start/end boundaries, completion-based advancement, short-month clamping, and dates
  decades beyond the prototype scan limit: tested.
- Exception-aware schedule expansion and merged fixed-commitment interval capacity: complete.
- Profile/override/reserve/maximum/planned-load calculations with one consistent 15-minute unknown
  estimate fallback: complete.
- Deterministic recommendation eligibility, configurable named weights, energy/activation fit,
  deadline/plan/routine/next-action factors, and human explanations: complete.
- Domain test total: 31 passing; type-check, lint, and formatting passing.

## Phases 5–7 gate

- Responsive application shell, addressable routes, persistent quick capture, theme-aware design
  tokens, and global transactional task/reminder editor: complete.
- Today, Week, Upcoming, Tasks, Areas, Area detail, Project detail, Schedule, Someday, Focus, and
  Data/settings routes: complete.
- Task drafts write nothing until Save; Cancel, Escape, close, and scrim dismissal discard them:
  covered by persistence integration and Playwright tests.
- Area/project creation, milestones, project ideas, designated next actions, Unsorted capture,
  selected-weekday schedule blocks, weekly priorities, and day-prefilled Week additions: complete
  for the scope marked above.
- Week movement, complete weekly-priority controls, schedule exception/series management, capacity
  profiles, persistent Focus timing, parsed multi-type quick capture, and dialog focus management
  were completed in the final hardening pass.

## Phase 8 gate

- Human-readable version-5 file export and version-3/4/5 file import preview: complete.
- Full Zod and cross-reference errors are shown before replacement; invalid imports mutate nothing:
  complete.
- Pre-import, pre-reset, pre-demo, and pre-restore IndexedDB backups with visible restoration:
  complete.
- Stable source IDs and normalized-table round trips: covered by unit and integration tests.

## Phase 9 gate

- Generated manifest/service worker and production precache: complete.
- Desktop seven-column Week and Pixel-sized horizontal day panels: Playwright verified.
- System/light/dark appearance, reduced-motion handling, visible focus, semantic landmarks, and
  labelled core controls, focus trapping, and return-to-trigger behavior: complete.

## Phase 10 gate

- Strict type-check, ESLint, Prettier check, 44 Vitest/Testing Library tests, production build, and
  twelve passing Playwright workflows across desktop/Pixel (six project-inapplicable checks are
  intentionally skipped): passing at final verification.
- PWA build emits `manifest.webmanifest`, `sw.js`, and the Workbox runtime with the application shell
  precached.
- README documents installation, commands, storage, transfer/recovery, architecture, advanced
  workflows, and quick-capture syntax.
- Final implementation differences are marked in the parity checklist and do not alter the version-5
  storage contract.
