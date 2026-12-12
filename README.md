# Meeting Notes Hub

A standalone React + Express prototype for storing meeting notes and assigning action items. It uses fictional users and SQLite persistence.

## Setup

```bash
npm install
npm run seed
npm run dev
```

Open `http://localhost:3000`. Use the header user switcher to act as a fictional admin or member.

## Scripts

- `npm run dev` - Express API plus Vite middleware in development
- `npm run build` - Build the frontend
- `npm start` - Serve the production build
- `npm run seed` - Create or refresh fictional seed data (idempotent)
- `npm test` - Run Supertest API tests
- `npm run typecheck` - Run TypeScript checks

## Structure

```text
client/    React UI source (src/)
server/    Express API, SQLite database, and seed script
tests/     Automated API tests
shared/    Existing project utilities retained where relevant
```

The old MeetCatchUp upload, capture, and export surfaces are not included.

## REST API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/users` | List fictional users |
| GET/POST | `/api/meetings` | Search/list or create meetings |
| GET/PUT/DELETE | `/api/meetings/:id` | Read, edit, or delete a meeting |
| GET/POST | `/api/meetings/:id/action-items` | List or add action items |
| PUT/DELETE | `/api/action-items/:id` | Edit or delete an action item |
| GET | `/api/action-items?assignee=me&status=open` | Dashboard/action-item query |

Requests must include `X-User-Id`. JSON validation errors use HTTP 400 and return `{ "error": "...", "fields": { ... } }`. Forbidden operations use HTTP 403.

## Roles

- **Admin:** create, edit, and delete any meeting or action item.
- **Member:** create meetings and action items; edit/delete only meetings they created; edit status only for items assigned to them; delete only items assigned to them.

## Demo

1. Start as Asha (admin).
2. Create a meeting, select attendees, and add notes.
3. Add an action item assigned to an attendee.
4. Switch to a member user.
5. Confirm users can update status only for their own assigned items.
6. Refresh: seed and newly created records remain in SQLite.

Gemini credentials are not required. There is no real authentication or real personal data.
