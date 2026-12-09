import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { onRequestPost as createReservation } from '../../functions/api/reservations';
import { onRequestGet as getCheckIn, onRequestPost as checkIn } from '../../functions/api/checkin';
import { signToken } from '../../functions/_lib/auth';

describe('demo reservations and QR check-in', () => {
  it('allows a demo booking and validates a signed, one-use check-in ticket', async () => {
    const db = new DatabaseSync(':memory:');
    db.exec(readFileSync('migrations/0001_init.sql', 'utf8'));
    db.exec(readFileSync('migrations/0003_session_version.sql', 'utf8'));
    db.exec(readFileSync('migrations/0005_reservation_entry_exit.sql', 'utf8'));
    db.exec("INSERT INTO users (sub,display_name) VALUES ('learner','Learner')");
    db.exec(`INSERT INTO spaces (id,name,provider_type,provider_name,region_id,region_name,address,lat,lng,open_time,close_time,total_seats,is_demo,is_published)
      VALUES ('demo-space','Demo space','community','Demo','aichi','Aichi','fictional',35.1,136.9,'15:00','21:00',4,1,0)`);

    const adapter = { prepare: (sql: string) => ({ bind: (...args: unknown[]) => ({
      first: async () => db.prepare(sql).get(...args as never[]) ?? null,
      run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args as never[]).changes) } }),
    }) }) };
    const secret = 'demo-checkin-test-secret-with-enough-entropy';
    const cookie = await signToken({ sub: 'learner', displayName: 'Learner', role: 'user', exp: Date.now() + 60_000 }, secret);
    const request = (url: string, body: object, method = 'POST') => new Request(url, {
      method, headers: { Origin: 'https://example.test', Cookie: `houkago_session=${cookie}`, 'Content-Type': 'application/json' },
      ...(method === 'GET' ? {} : { body: JSON.stringify(body) }),
    });

    const booking = await createReservation({
      request: request('https://example.test/api/reservations', { spaceId: 'demo-space', reserveDate: '2099-01-01', startTime: '16:00', endTime: '17:00', seatsCount: 2 }),
      env: { DB: adapter, SESSION_SECRET: secret },
    } as never);
    expect(booking.status).toBe(201);
    const created = await booking.json() as { id: string; checkInToken: string };
    expect(created.checkInToken).toBeTruthy();

    const result = await checkIn({ request: request('https://example.test/api/checkin', { ticket: created.checkInToken, action: 'entry' }), env: { DB: adapter, SESSION_SECRET: secret } } as never);
    expect(result.status).toBe(200);
    expect(db.prepare("SELECT status, checked_in_at, checked_out_at FROM reservations WHERE id = ?").get(created.id)).toMatchObject({ status: 'checked_in', checked_in_at: expect.any(String), checked_out_at: null });

    const status = await getCheckIn({ request: request(`https://example.test/api/checkin?ticket=${created.checkInToken}`, {}, 'GET'), env: { DB: adapter, SESSION_SECRET: secret } } as never);
    expect(status.status).toBe(200);
    expect((await status.json() as { reservation: { checkedInAt: string; checkedOutAt: null } }).reservation.checkedInAt).toBeTruthy();

    const exited = await checkIn({ request: request('https://example.test/api/checkin', { ticket: created.checkInToken, action: 'exit' }), env: { DB: adapter, SESSION_SECRET: secret } } as never);
    expect(exited.status).toBe(200);
    expect(db.prepare("SELECT status, checked_in_at, checked_out_at FROM reservations WHERE id = ?").get(created.id)).toMatchObject({ status: 'checked_in', checked_in_at: expect.any(String), checked_out_at: expect.any(String) });
    const replay = await checkIn({ request: request('https://example.test/api/checkin', { ticket: created.checkInToken, action: 'exit' }), env: { DB: adapter, SESSION_SECRET: secret } } as never);
    expect(replay.status).toBe(409);
    db.close();
  });
});
