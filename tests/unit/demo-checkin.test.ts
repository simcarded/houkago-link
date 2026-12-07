import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { onRequestPost as createReservation } from '../../functions/api/reservations';
import { onRequestPost as checkIn } from '../../functions/api/checkin';
import { signToken } from '../../functions/_lib/auth';

describe('demo reservations and QR check-in', () => {
  it('allows a demo booking and validates a signed, one-use check-in ticket', async () => {
    const db = new DatabaseSync(':memory:');
    db.exec(readFileSync('migrations/0001_init.sql', 'utf8'));
    db.exec(readFileSync('migrations/0003_session_version.sql', 'utf8'));
    db.exec("INSERT INTO users (sub,display_name) VALUES ('learner','Learner')");
    db.exec(`INSERT INTO spaces (id,name,provider_type,provider_name,region_id,region_name,address,lat,lng,open_time,close_time,total_seats,is_demo,is_published)
      VALUES ('demo-space','Demo space','community','Demo','aichi','Aichi','fictional',35.1,136.9,'15:00','21:00',4,1,0)`);

    const adapter = { prepare: (sql: string) => ({ bind: (...args: unknown[]) => ({
      first: async () => db.prepare(sql).get(...args as never[]) ?? null,
      run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args as never[]).changes) } }),
    }) }) };
    const secret = 'demo-checkin-test-secret-with-enough-entropy';
    const cookie = await signToken({ sub: 'learner', displayName: 'Learner', role: 'user', exp: Date.now() + 60_000 }, secret);
    const request = (url: string, body: object) => new Request(url, {
      method: 'POST', headers: { Origin: 'https://example.test', Cookie: `houkago_session=${cookie}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const booking = await createReservation({
      request: request('https://example.test/api/reservations', { spaceId: 'demo-space', reserveDate: '2099-01-01', startTime: '16:00', endTime: '17:00', seatsCount: 2 }),
      env: { DB: adapter, SESSION_SECRET: secret },
    } as never);
    expect(booking.status).toBe(201);
    const created = await booking.json() as { id: string; checkInToken: string };
    expect(created.checkInToken).toBeTruthy();

    const result = await checkIn({ request: request('https://example.test/api/checkin', { ticket: created.checkInToken }), env: { DB: adapter, SESSION_SECRET: secret } } as never);
    expect(result.status).toBe(200);
    expect(db.prepare("SELECT status FROM reservations WHERE id = ?").get(created.id)).toEqual({ status: 'checked_in' });

    const replay = await checkIn({ request: request('https://example.test/api/checkin', { ticket: created.checkInToken }), env: { DB: adapter, SESSION_SECRET: secret } } as never);
    expect(replay.status).toBe(409);
    db.close();
  });
});
