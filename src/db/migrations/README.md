# IndexedDB migrations

Dexie schema versions are declared in `src/db/database.ts`. Version 1 is the first normalized
release. Import-file schema migrations are deliberately separate and live in
`src/domain/migrations/import.ts`; an export schema version and an IndexedDB schema version solve
different problems.

Future Dexie upgrades must add a new `version(n).stores(...).upgrade(...)` declaration and a test
that opens a database created at the previous version.
