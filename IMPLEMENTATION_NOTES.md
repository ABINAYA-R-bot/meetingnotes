# Implementation Notes

## Approach

The existing React/Vite/Express/TypeScript project was retained. The old MeetCatchUp input, export, and transcript screens were replaced by a meeting and action-item workflow. Express exposes the REST API and SQLite provides persistent storage.

## Tools

- React 19 and Vite
- Express
- better-sqlite3
- TypeScript
- Vitest and Supertest

## Data and validation

SQLite tables store users, meetings, and action items. Attendee IDs are stored as JSON in meetings and parsed by the API. All mutations trim strings and use parameterized SQL.

Client and server enforce title, date, attendee, notes, assignee, due-date, and status rules. Invalid requests return 400 JSON errors; unknown records return 404; role violations return 403.

## Role design

There is no real authentication. `X-User-Id` selects the active fictional user. The server resolves that user and applies every role rule. The UI separately hides actions that the role cannot perform.

## Assumptions and limitations

- SQLite is local to the workstation and is not intended for concurrent multi-server deployment.
- No real authentication is intended for this prototype.
- Seed dates are fictional and fixed; overdue highlighting uses the current computer date.
- The optional Gemini bonus is omitted because core requirements are complete and no key is required.
- SQLite WAL and database files are ignored by Git.
