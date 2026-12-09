import type { Env } from '../_lib/types';
import { assertSameOrigin, getSession, jsonResponse } from '../_lib/auth';
import { validReservation } from '../_lib/reservation';
import { createCheckInToken } from '../_lib/checkin';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB) return jsonResponse({ error: 'DB未接続' }, 503);
  const session = await getSession(request, env);
  if (!session) return jsonResponse({ error: 'ログインが必要です' }, 401);

  const url = new URL(request.url);
  const allForAdmin = url.searchParams.get('scope') === 'admin' && session.role === 'admin';

  const sql = allForAdmin
    ? `SELECT r.*, s.name AS space_name, s.is_demo AS is_demo FROM reservations r JOIN spaces s ON s.id = r.space_id WHERE EXISTS (SELECT 1 FROM users WHERE sub = ? AND session_version IS ?) ORDER BY r.reserve_date DESC, r.start_time DESC LIMIT 100`
    : `SELECT r.*, s.name AS space_name, s.is_demo AS is_demo FROM reservations r JOIN spaces s ON s.id = r.space_id WHERE r.user_sub = ? AND EXISTS (SELECT 1 FROM users WHERE sub = ? AND session_version IS ?) ORDER BY r.reserve_date DESC, r.start_time DESC LIMIT 50`;

  const stmt = allForAdmin ? env.DB.prepare(sql).bind(session.sub, session.sessionVersion ?? null) : env.DB.prepare(sql).bind(session.sub, session.sub, session.sessionVersion ?? null);
  const { results } = await stmt.all<Record<string, unknown>>();

  return jsonResponse({
    reservations: await Promise.all((results || []).map(async (r) => ({
      id: r.id,
      spaceId: r.space_id,
      spaceName: r.space_name,
      reserveDate: r.reserve_date,
      startTime: r.start_time,
      endTime: r.end_time,
      seatsCount: r.seats_count,
      status: r.status,
      isDemo: Boolean(r.is_demo),
      createdAt: r.created_at,
      checkedInAt: r.checked_in_at ?? null,
      checkedOutAt: r.checked_out_at ?? null,
      ...(!allForAdmin && Boolean(Number(r.is_demo)) && r.status !== 'cancelled' && env.SESSION_SECRET
        ? { checkInToken: await createCheckInToken(String(r.id), String(r.reserve_date), String(r.end_time), env.SESSION_SECRET) }
        : {}),
    }))),
  });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!assertSameOrigin(request)) return jsonResponse({ error: 'Forbidden' }, 403);
  if (!env.DB) return jsonResponse({ error: 'DB未接続' }, 503);

  const session = await getSession(request, env);
  if (!session) return jsonResponse({ error: '予約保存にはGoogleログインが必要です' }, 401);

  const body = (await request.json()) as Record<string, unknown>;
  const spaceId = String(body.spaceId || '');
  const reserveDate = String(body.reserveDate || '');
  const startTime = String(body.startTime || '');
  const endTime = String(body.endTime || '');
  const seatsCount = Number(body.seatsCount ?? 1);

  if (!spaceId || !validReservation(reserveDate, startTime, endTime, seatsCount)) {
    return jsonResponse({ error: '予約日時の入力値が不正です' }, 400);
  }

  const id = `res-${crypto.randomUUID().slice(0, 10)}`;

  // 同一ユーザーの重複予約防止 + D1原子的定員チェック
  const result = await env.DB.prepare(
    `INSERT INTO reservations (id, space_id, user_sub, reserve_date, start_time, end_time, seats_count, status)
     SELECT ?, ?, ?, ?, ?, ?, ?, 'confirmed'
     WHERE EXISTS (SELECT 1 FROM spaces WHERE id = ? AND (is_published = 1 OR is_demo = 1) AND open_time <= ? AND close_time >= ?)
       AND EXISTS (SELECT 1 FROM users WHERE sub = ? AND session_version IS ?)
       AND NOT EXISTS (
         SELECT 1 FROM reservations
         WHERE user_sub = ? AND reserve_date = ? AND status IN ('confirmed', 'checked_in')
           AND NOT (end_time <= ? OR start_time >= ?)
       )
       AND NOT EXISTS (
         SELECT 1 FROM (
           SELECT ? AS point
           UNION SELECT start_time FROM reservations
           WHERE space_id = ? AND reserve_date = ? AND status IN ('confirmed', 'checked_in')
             AND start_time > ? AND start_time < ?
         ) points
         WHERE COALESCE((SELECT SUM(seats_count) FROM reservations
           WHERE space_id = ? AND reserve_date = ? AND status IN ('confirmed', 'checked_in')
             AND start_time <= points.point AND end_time > points.point), 0) + ?
           > (SELECT total_seats FROM spaces WHERE id = ?)
       )`,
  )
    .bind(
      id,
      spaceId,
      session.sub,
      reserveDate,
      startTime,
      endTime,
      seatsCount,
      spaceId,
      startTime,
      endTime,
      session.sub,
      session.sessionVersion ?? null,
      session.sub,
      reserveDate,
      startTime,
      endTime,
      startTime,
      spaceId,
      reserveDate,
      startTime,
      endTime,
      spaceId,
      reserveDate,
      seatsCount,
      spaceId,
    )
    .run();

  if (result.meta.changes !== 1) {
    return jsonResponse(
      { error: '空席不足、または同時間帯に既存の予約があります（二重予約防止）' },
      409,
    );
  }

  const space = await env.DB.prepare('SELECT is_demo FROM spaces WHERE id = ?').bind(spaceId).first<{ is_demo: number }>();
  const checkInToken = Number(space?.is_demo) === 1 && env.SESSION_SECRET
    ? await createCheckInToken(id, reserveDate, endTime, env.SESSION_SECRET)
    : undefined;
  return jsonResponse({ ok: true, id, ...(checkInToken ? { checkInToken } : {}) }, 201);
};
