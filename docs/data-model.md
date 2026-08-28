# Bandwidth data model

## Versioning

- Human-readable export schema: version 5.
- IndexedDB schema: Dexie version 2. Version 2 adds disabled-by-default notification metadata to
  existing task/reminder rows without changing indexes.
- Export migrations and IndexedDB upgrades are separate mechanisms and must never share an implicit
  version number.

## Normalized tables

| Table               | Primary/indexed relationships                        | Notes                                                                                             |
| ------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `metadata`          | singleton `metadata`                                 | Export version, timestamps, initialization/demo provenance.                                       |
| `settings`          | singleton `settings`                                 | Theme, current energy, week start, last view, recommendation weights.                             |
| `areas`             | `id`; position/archive/name indexes                  | Continuing areas of life.                                                                         |
| `projects`          | `id`; `areaId`; status/position/target               | Milestones and ideas are separate.                                                                |
| `milestones`        | `id`; `projectId`; project+position                  | Owned by exactly one project.                                                                     |
| `ideas`             | `id`; `projectId`; created time                      | Non-actionable until promoted.                                                                    |
| `tasks`             | `id`; kind/area/project/status/unsorted/date indexes | Tasks and reminders share storage but retain a `kind` discriminator and separate UI/schema rules. |
| `subtasks`          | `id`; `taskId`; task+position                        | Ordered task-owned steps.                                                                         |
| `dependencies`      | relation ID; task and dependency indexes             | Explicit task-to-task edge.                                                                       |
| `completions`       | `id`; `taskId`; completed time                       | Recurrence history; one row per completion.                                                       |
| `blocks`            | `id`; area/date/start indexes                        | One-time or recurring fixed commitment.                                                           |
| `blockExceptions`   | `id`; block/date indexes                             | Skip or one-occurrence override; no generated block copies.                                       |
| `capacityProfiles`  | `id`; position                                       | First ordered weekday match wins.                                                                 |
| `capacityOverrides` | `id`; unique date                                    | Nullable fields inherit the matched profile.                                                      |
| `priorityGroups`    | `id`; position                                       | Advisory weekly balance group.                                                                    |
| `weeklyPriorities`  | `id`; week+position and target indexes               | References one task, one milestone/project pair, or text.                                         |
| `backups`           | `id`; taken time                                     | Recoverable export snapshots before destructive replacement.                                      |

Each task/reminder also carries `whatsappNotification: { enabled, scheduledFor }`. The default is
disabled with no date. The field is retained in v5 JSON exports and defaults safely when older v5,
v4, or v3 data does not contain it. Delivery attempts are operational state in the ignored
localhost queue, not planner entities or IndexedDB rows.

## Relationship invariants

- Assigned project area must exist.
- Assigned task area/project must exist; when a task has a project, its `areaId` equals the project's
  `areaId` (including both being null).
- A project next action exists and belongs to that project.
- Milestones and ideas have an existing owning project.
- Subtasks, dependencies, and completions have an existing task. A task cannot depend on itself.
- Blocks with an area reference an existing area. Exceptions reference an existing block.
- Weekly priority groups and targets exist. Milestone priority project/milestone ownership matches.
- IDs are unique within every table/owned collection.

Deletion operations state whether children are detached, moved, or deleted. All dependent edges,
next-action pointers, and weekly-priority references are cleaned in the same transaction.

## Export mapping

The v5 JSON format keeps prototype-compatible nesting:

- Project rows receive ordered `milestones` and `ideas` arrays.
- Task/reminder rows receive ordered `subtasks`, `dependsOn` IDs, and completion timestamp arrays.
- Singleton metadata/settings lose their internal singleton IDs.
- Normalized ownership IDs are omitted from nested child objects.

Serialization and normalization are lossless for supported v5 fields. Existing IDs, timestamps,
positions, statuses, and archive state survive a round trip.

## Task and reminder distinction

The durable row retains prototype-compatible fields for round-trip import. Domain/UI rules interpret
the discriminator:

- Tasks may use estimates, projects, effort, dependencies, help-to-start fields, and capacity.
- Reminders use title/date/time/recurrence/area/notes/status and consume no capacity.
- Tasks and reminders may independently opt into one dated WhatsApp notification. Enabling one
  never changes the planned work date, actual deadline, reminder date, or recurrence rule.
- Converting to a reminder explicitly clears task-only relationships and effort fields.

## Recurrence representation

Rules store frequency, interval, weekdays, monthly mode/day, and optional inclusive start/end dates.
The next due state is derived. User `plannedDate` remains a work-planning decision and is not reused
as hidden recurrence cursor state in the React implementation.
