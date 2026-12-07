import { assertSameOrigin, getSession, jsonResponse } from '../_lib/auth';
import { verifyCheckInToken } from '../_lib/checkin';
import type { Env } from '../_lib/types';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!assertSameOrigin(request)) return jsonResponse({ error: 'Forbidden' }, 403);
  if (!env.DB || !env.SESSION_SECRET) return jsonResponse({ error: 'チェックインを利用できません' }, 503);
  const session = await getSession(request, env);
  if (!session) return jsonResponse({ error: 'ログインしてからQRを読み取ってください' }, 401);

  const body = await request.json() as { ticket?: unknown };
  const ticket = typeof body.ticket === 'string' ? body.ticket : '';
  const verified = await verifyCheckInToken(ticket, env.SESSION_SECRET);
  if (!verified) return jsonResponse({ error: 'このQRコードは無効です' }, 400);
  if (Date.now() > verified.expiresAt) return jsonResponse({ error: 'この予約の利用時間は終了しています' }, 410);

  const reservation = await env.DB.prepare(`SELECT r.id, s.name AS space_name, r.reserve_date, r.start_time, r.end_time
    FROM reservations r JOIN spaces s ON s.id = r.space_id
    WHERE r.id = ? AND r.user_sub = ? AND r.status = 'confirmed' AND s.is_demo = 1
      AND EXISTS (SELECT 1 FROM users WHERE sub = ? AND session_version IS ?)`)
    .bind(verified.id, session.sub, session.sub, session.sessionVersion ?? null)
    .first<{ id: string; space_name: string; reserve_date: string; start_time: string; end_time: string }>();
  if (!reservation) return jsonResponse({ error: '予約が見つからないか、取消済み・利用済みです' }, 409);
  if (Date.parse(`${reservation.reserve_date}T${reservation.end_time}:00+09:00`) !== verified.expiresAt) {
    return jsonResponse({ error: '予約内容が変更されています。マイページから新しいQRコードを表示してください。' }, 409);
  }

  const updated = await env.DB.prepare(`UPDATE reservations SET status = 'checked_in'
    WHERE id = ? AND user_sub = ? AND status = 'confirmed'
      AND EXISTS (SELECT 1 FROM spaces WHERE id = reservations.space_id AND is_demo = 1)
      AND EXISTS (SELECT 1 FROM users WHERE sub = ? AND session_version IS ?)`)
    .bind(verified.id, session.sub, session.sub, session.sessionVersion ?? null)
    .run();
  if (updated.meta.changes !== 1) return jsonResponse({ error: 'このQRコードはすでに利用されています' }, 409);
  return jsonResponse({ ok: true, reservation: {
    id: reservation.id,
    spaceName: reservation.space_name,
    reserveDate: reservation.reserve_date,
    startTime: reservation.start_time,
    endTime: reservation.end_time,
  } });
};
