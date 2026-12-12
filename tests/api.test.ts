import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

const testDb = path.resolve(process.cwd(), '.test-meeting-notes.sqlite');
process.env.DB_PATH = testDb;
process.env.NODE_ENV = 'test';

let app: any;
let db: any;

beforeAll(async () => {
  if (fs.existsSync(testDb)) fs.unlinkSync(testDb);
  const server = await import('../server/index.ts');
  app = server.app;
  db = (await import('../server/db.ts')).db;
});

describe('Meeting Notes Hub API', () => {
  it('creates and persists a meeting', async () => {
    const response = await request(app).post('/api/meetings')
      .set('X-User-Id', '1')
      .send({ title: 'Test Planning', meeting_date: '2026-12-20', attendees: [1, 2], notes: 'This is a sufficiently detailed fictional meeting note.' });
    expect(response.status).toBe(201);
    expect(response.body.title).toBe('Test Planning');

    const row = db.prepare('SELECT title FROM meetings WHERE id=?').get(response.body.id);
    expect(row.title).toBe('Test Planning');
  });

  it('rejects invalid meeting input', async () => {
    const response = await request(app).post('/api/meetings')
      .set('X-User-Id', '1')
      .send({ title: 'X', meeting_date: 'bad', attendees: [], notes: 'short' });
    expect(response.status).toBe(400);
    expect(response.body.fields.title).toBeTruthy();
    expect(response.body.fields.attendees).toBeTruthy();
  });

  it('enforces member meeting ownership', async () => {
    const created = await request(app).post('/api/meetings')
      .set('X-User-Id', '2')
      .send({ title: 'Member Meeting', meeting_date: '2026-12-21', attendees: [2, 3], notes: 'Fictional notes created by Karthik.' });
    expect(created.status).toBe(201);

    const forbidden = await request(app).delete(`/api/meetings/${created.body.id}`)
      .set('X-User-Id', '3');
    expect(forbidden.status).toBe(403);
  });

  it('rejects assigning an action item to a non-attendee', async () => {
    const meeting = await request(app).post('/api/meetings')
      .set('X-User-Id', '1')
      .send({ title: 'Assignment Check', meeting_date: '2026-12-22', attendees: [2, 3], notes: 'Notes for the assignment validation test.' });
    expect(meeting.status).toBe(201);

    const response = await request(app).post(`/api/meetings/${meeting.body.id}/action-items`)
      .set('X-User-Id', '1')
      .send({ title: 'Invalid assignment', description: '', assignee_id: 5, due_date: '2026-12-23', status: 'open' });
    expect(response.status).toBe(400);
    expect(response.body.fields.assignee_id).toBeTruthy();
  });

  it('enforces member status-only updates', async () => {
    const meeting = await request(app).post('/api/meetings')
      .set('X-User-Id', '1')
      .send({ title: 'Status Permission', meeting_date: '2026-12-24', attendees: [2, 3], notes: 'Notes for status permission validation.' });
    const item = await request(app).post(`/api/meetings/${meeting.body.id}/action-items`)
      .set('X-User-Id', '1')
      .send({ title: 'Assigned task', description: '', assignee_id: 2, due_date: '2026-12-25', status: 'open' });

    const forbidden = await request(app).put(`/api/action-items/${item.body.id}`)
      .set('X-User-Id', '3')
      .send({ status: 'done' });
    expect(forbidden.status).toBe(403);

    const allowed = await request(app).put(`/api/action-items/${item.body.id}`)
      .set('X-User-Id', '2')
      .send({ status: 'done' });
    expect(allowed.status).toBe(200);
  });

  it('survives a database reopen', async () => {
    const reopened = new Database(testDb);
    const count = reopened.prepare('SELECT COUNT(*) AS count FROM meetings').get() as { count: number };
    reopened.close();
    expect(count.count).toBeGreaterThan(0);
  });
});
