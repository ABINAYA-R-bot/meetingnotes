import express from 'express';
import path from 'node:path';
import { db } from './db.ts';
import { seedDatabase } from './seed.ts';

seedDatabase();

export const app = express();
app.use(express.json({ limit: '1mb' }));

type User = { id: number; name: string; email: string; role: 'admin' | 'member' };

function currentUser(req: express.Request): User | null {
  const id = Number(req.header('X-User-Id'));
  if (!id) return null;
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as User | undefined as User | null;
}

function requireUser(req: express.Request, res: express.Response): User | null {
  const user = currentUser(req);
  if (!user) {
    res.status(403).json({ error: 'A valid X-User-Id header is required.', fields: {} });
    return null;
  }
  return user;
}

function trim(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.valueOf()) && d.toISOString().slice(0, 10) === value;
}

function meetingValidation(body: any) {
  const fields: Record<string, string> = {};
  const title = trim(body?.title);
  const meeting_date = trim(body?.meeting_date);
  const notes = trim(body?.notes);
  const attendees = Array.isArray(body?.attendees) ? body.attendees : [];
  if (title.length < 3 || title.length > 120) fields.title = 'Title must be 3-120 characters.';
  if (!meeting_date) fields.meeting_date = 'Meeting date is required.';
  else if (!validDate(meeting_date)) fields.meeting_date = 'Enter a valid date.';
  if (!attendees.length) fields.attendees = 'Select at least one attendee.';
  else {
    const placeholders = attendees.map(() => '?').join(',');
    const valid = db.prepare(`SELECT COUNT(*) AS count FROM users WHERE id IN (${placeholders})`).get(...attendees) as { count: number };
    if (valid.count !== attendees.length) fields.attendees = 'Attendees must be existing users.';
  }
  if (notes.length < 10 || notes.length > 5000) fields.notes = 'Notes must be 10-5000 characters.';
  return { fields, value: { title, meeting_date, attendees: [...new Set(attendees.map(Number))].filter(Number.isInteger), notes } };
}

function actionValidation(body: any, meeting: any) {
  const fields: Record<string, string> = {};
  const title = trim(body?.title);
  const description = trim(body?.description);
  const assignee_id = Number(body?.assignee_id);
  const due_date = trim(body?.due_date);
  const status = trim(body?.status);
  if (title.length < 3 || title.length > 120) fields.title = 'Title must be 3-120 characters.';
  if (!assignee_id) fields.assignee_id = 'Assignee is required.';
  else {
    let attendees: number[] = [];
    try { attendees = JSON.parse(meeting.attendees); } catch { attendees = []; }
    if (!attendees.includes(assignee_id)) fields.assignee_id = 'Assignee must be an attendee of this meeting.';
  }
  if (!due_date) fields.due_date = 'Due date is required.';
  else if (!validDate(due_date)) fields.due_date = 'Enter a valid date.';
  else if (meeting.meeting_date && due_date < meeting.meeting_date) fields.due_date = 'Due date cannot be before the meeting date.';
  if (!['open', 'in_progress', 'done'].includes(status)) fields.status = 'Status must be open, in_progress, or done.';
  return { fields, value: { title, description, assignee_id, due_date, status } };
}

function meetingRow(row: any) {
  if (!row) return row;
  return { ...row, attendees: JSON.parse(row.attendees || '[]') };
}

function listActionItems(meetingId: number) {
  return db.prepare(`
    SELECT ai.*, u.name AS assignee_name
    FROM action_items ai LEFT JOIN users u ON u.id = ai.assignee_id
    WHERE ai.meeting_id = ? ORDER BY ai.due_date, ai.id
  `).all(meetingId);
}

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.get('/api/users', (_req, res) => {
  res.json(db.prepare('SELECT id, name, email, role FROM users ORDER BY id').all());
});

app.get('/api/meetings', (req, res) => {
  requireUser(req, res);
  if (!req.headers['x-user-id']) return;
  const search = trim(req.query.search);
  const rows = search
    ? db.prepare('SELECT * FROM meetings WHERE title LIKE ? ORDER BY meeting_date DESC, id DESC').all(`%${search}%`)
    : db.prepare('SELECT * FROM meetings ORDER BY meeting_date DESC, id DESC').all();
  res.json(rows.map(meetingRow));
});

app.post('/api/meetings', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const checked = meetingValidation(req.body);
  if (Object.keys(checked.fields).length) return res.status(400).json({ error: 'Please correct the highlighted fields.', fields: checked.fields });
  const v = checked.value;
  const result = db.prepare(
    'INSERT INTO meetings (title, meeting_date, attendees, notes, created_by) VALUES (?, ?, ?, ?, ?)',
  ).run(v.title, v.meeting_date, JSON.stringify(v.attendees), v.notes, user.id);
  res.status(201).json(meetingRow(db.prepare('SELECT * FROM meetings WHERE id = ?').get(result.lastInsertRowid) as any));
});

app.get('/api/meetings/:id', (req, res) => {
  if (!requireUser(req, res)) return;
  const row = db.prepare('SELECT * FROM meetings WHERE id = ?').get(req.params.id) as any;
  if (!row) return res.status(404).json({ error: 'Meeting not found.', fields: {} });
  const meeting = meetingRow(row);
  res.json({ ...meeting, action_items: listActionItems(meeting.id) });
});

app.put('/api/meetings/:id', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const row = db.prepare('SELECT * FROM meetings WHERE id = ?').get(req.params.id) as any;
  if (!row) return res.status(404).json({ error: 'Meeting not found.', fields: {} });
  if (user.role !== 'admin' && row.created_by !== user.id)
    return res.status(403).json({ error: 'Members can edit only their own meetings.', fields: {} });
  const checked = meetingValidation(req.body);
  if (Object.keys(checked.fields).length) return res.status(400).json({ error: 'Please correct the highlighted fields.', fields: checked.fields });
  const v = checked.value;
  db.prepare(
    'UPDATE meetings SET title=?, meeting_date=?, attendees=?, notes=?, updated_at=CURRENT_TIMESTAMP WHERE id=?',
  ).run(v.title, v.meeting_date, JSON.stringify(v.attendees), v.notes, req.params.id);
  res.json(meetingRow(db.prepare('SELECT * FROM meetings WHERE id = ?').get(req.params.id) as any));
});

app.delete('/api/meetings/:id', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const row = db.prepare('SELECT * FROM meetings WHERE id = ?').get(req.params.id) as any;
  if (!row) return res.status(404).json({ error: 'Meeting not found.', fields: {} });
  if (user.role !== 'admin' && row.created_by !== user.id)
    return res.status(403).json({ error: 'Members cannot delete meetings they did not create.', fields: {} });
  db.prepare('DELETE FROM meetings WHERE id=?').run(req.params.id);
  res.status(204).send();
});

app.get('/api/meetings/:id/action-items', (req, res) => {
  if (!requireUser(req, res)) return;
  const meeting = db.prepare('SELECT * FROM meetings WHERE id=?').get(req.params.id) as any;
  if (!meeting) return res.status(404).json({ error: 'Meeting not found.', fields: {} });
  res.json(listActionItems(meeting.id));
});

app.post('/api/meetings/:id/action-items', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const meeting = db.prepare('SELECT * FROM meetings WHERE id=?').get(req.params.id) as any;
  if (!meeting) return res.status(404).json({ error: 'Meeting not found.', fields: {} });
  const checked = actionValidation(req.body, meeting);
  if (Object.keys(checked.fields).length) return res.status(400).json({ error: 'Please correct the highlighted fields.', fields: checked.fields });
  const v = checked.value;
  const result = db.prepare(
    'INSERT INTO action_items (meeting_id, title, description, assignee_id, due_date, status) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(meeting.id, v.title, v.description, v.assignee_id, v.due_date, v.status);
  res.status(201).json(db.prepare(`
    SELECT ai.*, u.name AS assignee_name FROM action_items ai
    LEFT JOIN users u ON u.id=ai.assignee_id WHERE ai.id=?
  `).get(result.lastInsertRowid) as any);
});

app.put('/api/action-items/:id', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const item = db.prepare('SELECT * FROM action_items WHERE id=?').get(req.params.id) as any;
  if (!item) return res.status(404).json({ error: 'Action item not found.', fields: {} });
  const meeting = db.prepare('SELECT * FROM meetings WHERE id=?').get(item.meeting_id) as any;
  if (user.role !== 'admin') {
    if (item.assignee_id !== user.id)
      return res.status(403).json({ error: 'Members can update only action items assigned to them.', fields: {} });
    if (Object.keys(req.body).some(k => k !== 'status'))
      return res.status(403).json({ error: 'Members may edit only the status of their assigned action items.', fields: {} });
  }
  const checked = actionValidation({ ...item, ...req.body }, meeting);
  if (user.role === 'member') {
    if (!['open', 'in_progress', 'done'].includes(trim(req.body?.status)))
      return res.status(400).json({ error: 'Invalid status.', fields: { status: 'Status must be open, in_progress, or done.' } });
  }
  if (Object.keys(checked.fields).length) return res.status(400).json({ error: 'Please correct the highlighted fields.', fields: checked.fields });
  const v = checked.value;
  db.prepare(`
    UPDATE action_items SET title=?, description=?, assignee_id=?, due_date=?, status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?
  `).run(v.title, v.description, v.assignee_id, v.due_date, v.status, req.params.id);
  res.json(db.prepare(`
    SELECT ai.*, u.name AS assignee_name FROM action_items ai
    LEFT JOIN users u ON u.id=ai.assignee_id WHERE ai.id=?
  `).get(req.params.id) as any);
});

app.delete('/api/action-items/:id', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const item = db.prepare('SELECT * FROM action_items WHERE id=?').get(req.params.id) as any;
  if (!item) return res.status(404).json({ error: 'Action item not found.', fields: {} });
  if (user.role !== 'admin' && item.assignee_id !== user.id)
    return res.status(403).json({ error: 'Members cannot delete action items assigned to others.', fields: {} });
  db.prepare('DELETE FROM action_items WHERE id=?').run(req.params.id);
  res.status(204).send();
});

app.get('/api/action-items', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const status = trim(req.query.status);
  if (status && !['open', 'in_progress', 'done'].includes(status))
    return res.status(400).json({ error: 'Invalid status.', fields: { status: 'Status must be open, in_progress, or done.' } });
  const assignee = trim(req.query.assignee);
  const params: any[] = [];
  let where = '';
  if (assignee === 'me') { where += ' WHERE ai.assignee_id = ?'; params.push(user.id); }
  if (status) { where += where ? ' AND ai.status = ?' : ' WHERE ai.status = ?'; params.push(status); }
  res.json(db.prepare(`
    SELECT ai.*, u.name AS assignee_name, m.title AS meeting_title, m.meeting_date
    FROM action_items ai
    JOIN users u ON u.id=ai.assignee_id
    JOIN meetings m ON m.id=ai.meeting_id
    ${where} ORDER BY ai.due_date, ai.id
  `).all(...params));
});

const port = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production' || process.argv.includes('--production');

if (process.env.NODE_ENV !== 'test') {
  if (!isProd) {
    const vite = await import('vite');
    const viteServer = await vite.createServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(viteServer.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
  }
  app.listen(port, '0.0.0.0', () => console.log(`Meeting Notes Hub listening on http://localhost:${port}`));
}
