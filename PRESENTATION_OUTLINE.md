# Meeting Notes Hub - Presentation Outline

1. **Problem:** Teams lose meeting decisions and actions after calls.
2. **User journey:** Switch role, create meeting, add tasks, monitor dashboard.
3. **Architecture:** React UI, Express API, SQLite; one local prototype.
4. **Data model:** Users, meetings, and action items with foreign keys.
5. **Key features:** CRUD meetings, CRUD tasks, search, dashboard, empty states.
6. **Validation:** Matching client and server rules, inline field errors.
7. **Role access:** Header switcher, X-User-Id, server-enforced admin/member rules.
8. **Testing:** Vitest/Supertest for create, validation, roles, persistence, assignment.
9. **Demo walkthrough:** Create, assign, switch user, update status, refresh, delete.
10. **Future improvements:** Real authentication, audit log, notifications, Gemini summary.
