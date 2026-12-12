import { db } from './db.ts';

export function seedDatabase() {
  const insertUser = db.prepare(
    'INSERT OR IGNORE INTO users (id, name, email, role) VALUES (?, ?, ?, ?)',
  );

  const users = [
    [1, 'Asha Rao', 'asha@example.test', 'admin'],
    [2, 'Karthik Iyer', 'karthik@example.test', 'member'],
    [3, 'Meera Nair', 'meera@example.test', 'member'],
    [4, 'Arjun Das', 'arjun@example.test', 'member'],
    [5, 'Priya Menon', 'priya@example.test', 'member'],
  ];
  const seed = db.transaction(() => {
    for (const u of users) insertUser.run(...u);

    const count = db.prepare('SELECT COUNT(*) AS count FROM meetings').get() as { count: number };
    if (count.count > 0) return;

    const meetingInsert = db.prepare(
      'INSERT INTO meetings (title, meeting_date, attendees, notes, created_by) VALUES (?, ?, ?, ?, ?)',
    );
    const itemInsert = db.prepare(
      'INSERT INTO action_items (meeting_id, title, description, assignee_id, due_date, status) VALUES (?, ?, ?, ?, ?, ?)',
    );

    const meetings = [
      ['Sprint Planning', '2026-12-09', [1, 2, 3], 'Prioritized the release backlog and agreed on the next sprint scope.', 1],
      ['Design Review', '2026-12-08', [1, 3, 5], 'Reviewed the prototype, navigation, and accessibility improvements.', 1],
      ['Customer Feedback', '2026-12-07', [2, 4, 5], 'Discussed fictional customer themes and follow-up experiments.', 2],
      ['Operations Sync', '2026-12-05', [1, 2, 4], 'Reviewed launch readiness and support handoffs.', 1],
      ['Marketing Retro', '2026-12-03', [3, 4, 5], 'Captured wins and areas to improve for the next campaign.', 3],
      ['Budget Check-in', '2026-12-01', [1, 2, 5], 'Confirmed quarterly planning assumptions and owner check-ins.', 1],
    ];
    const ids: number[] = [];
    for (const m of meetings) {
      const info = meetingInsert.run(m[0], m[1], JSON.stringify(m[2]), m[3], m[4]);
      ids.push(Number(info.lastInsertRowid));
    }

    const items = [
      [ids[0], 'Publish sprint board', 'Move approved stories into the sprint board.', 2, '2026-12-14', 'open'],
      [ids[0], 'Prepare demo script', 'Draft a short scenario for the end-of-sprint demo.', 3, '2026-12-15', 'in_progress'],
      [ids[1], 'Update prototype states', 'Apply the approved empty and loading states.', 5, '2026-12-12', 'open'],
      [ids[1], 'Run accessibility pass', 'Check keyboard navigation and contrast.', 3, '2026-12-13', 'done'],
      [ids[2], 'Summarize feedback themes', 'Create a fictional themes document.', 4, '2026-12-10', 'in_progress'],
      [ids[2], 'Schedule follow-up call', 'Coordinate a 30-minute research session.', 2, '2026-12-11', 'open'],
      [ids[3], 'Confirm launch checklist', 'Complete readiness owners and handoff notes.', 2, '2026-12-08', 'done'],
      [ids[3], 'Draft support FAQ', 'Add answers for the top anticipated questions.', 4, '2026-12-16', 'open'],
      [ids[4], 'Share retro summary', 'Send the agreed improvements to the team.', 3, '2026-12-09', 'done'],
      [ids[4], 'Set next campaign owners', 'Assign an owner to each improvement.', 5, '2026-12-17', 'open'],
      [ids[5], 'Update planning sheet', 'Record fictional forecast assumptions.', 5, '2026-12-18', 'in_progress'],
    ];
    for (const i of items) itemInsert.run(...i);
  });
  seed();
}
