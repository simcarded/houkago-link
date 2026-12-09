import { assertSameOrigin, getSession, jsonResponse } from '../_lib/auth';
import { verifyCheckInToken } from '../_lib/checkin';
import type { Env } from '../_lib/types';

type ReservationRecord = {
  id: string; space_name: string; reserve_date: string; start_time: string; end_time: string;
  status: string; checked_in_at: string | null; checked_out_at: string | null;
};

async function getReservation(ticket: string, request: Request, env: Env) {
  if (!env.DB || !env.SESSION_SECRET) return { response: jsonResponse({ error: '入退室記録を利用できません' }, 503) };
  const session = await getSession(request, env);
  if (!session) return { response: jsonResponse({ error: '予約したアカウントでログインしてください' }, 401) };
  const verified = await verifyCheckInToken(ticket, env.SESSION_SECRET);
  if (!verified) return { response: jsonResponse({ error: 'このQRコードは無効です' }, 400) };
  const reservation = await env.DB.prepare(`SELECT r.id, s.name AS space_name, r.reserve_date, r.start_time, r.end_time,
      r.status, r.checked_in_at, r.checked_out_at
    FROM reservations r JOIN spaces s ON s.id = r.space_id
    WHERE r.id = ? AND r.user_sub = ? AND r.status != 'cancelled' AND s.is_demo = 1
      AND EXISTS (SELECT 1 FROM users WHERE sub = ? AND session_version IS ?)`)
    .bind(verified.id, session.sub, session.sub, session.sessionVersion ?? null).first<ReservationRecord>();
  if (!reservation) return { response: jsonResponse({ error: '予約が見つからないか、取消済みです' }, 404) };
  if (Date.parse(`${reservation.reserve_date}T${reservation.end_time}:00+09:00`) !== verified.expiresAt) {
    return { response: jsonResponse({ error: '予約内容が変更されています。マイページからQRコードを再表示してください。' }, 409) };
  }
  return { reservation, session };
}

function reservationResponse(r: ReservationRecord) {
  return { id: r.id, spaceName: r.space_name, reserveDate: r.reserve_date, startTime: r.start_time,
    endTime: r.end_time, status: r.status, checkedInAt: r.checked_in_at, checkedOutAt: r.checked_out_at };
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const ticket = new URL(request.url).searchParams.get('ticket') || '';
  const result = await getReservation(ticket, request, env);
  if (result.response) return result.response;
  return jsonResponse({ reservation: reservationResponse(result.reservation) });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!assertSameOrigin(request)) return jsonResponse({ error: 'Forbidden' }, 403);
  const body = await request.json() as { ticket?: unknown; action?: unknown };
  const ticket = typeof body.ticket === 'string' ? body.ticket : '';
  const action = body.action === 'exit' ? 'exit' : body.action === 'entry' || body.action === undefined ? 'entry' : null;
  if (!action) return jsonResponse({ error: '操作を確認できません' }, 400);
  const result = await getReservation(ticket, request, env);
  if (result.response) return result.response;
  const r = result.reservation;
  if (Date.now() > (await verifyCheckInToken(ticket, env.SESSION_SECRET!))!.expiresAt)
    return jsonResponse({ error: 'この予約の利用時間は終了しています' }, 410);
  if (action === 'entry') {
    if (r.status !== 'confirmed' || r.checked_in_at) return jsonResponse({ error: '入場はすでに記録されています' }, 409);
    const now = new Date().toISOString();
    const updated = await env.DB!.prepare(`UPDATE reservations SET status = 'checked_in', checked_in_at = ?
      WHERE id = ? AND user_sub = ? AND status = 'confirmed' AND checked_in_at IS NULL
      AND EXISTS (SELECT 1 FROM spaces WHERE id = reservations.space_id AND is_demo = 1)
      AND EXISTS (SELECT 1 FROM users WHERE sub = ? AND session_version IS ?)`)
      .bind(now, r.id, result.session.sub, result.session.sub, result.session.sessionVersion ?? null).run();
    if (updated.meta.changes !== 1) return jsonResponse({ error: '入場を記録できませんでした。予約状態を確認してください。' }, 409);
    return jsonResponse({ ok: true, action, reservation: { ...reservationResponse(r), status: 'checked_in', checkedInAt: now } });
  }
  if (r.status !== 'checked_in' || !r.checked_in_at) return jsonResponse({ error: '先に入場を記録してください' }, 409);
  if (r.checked_out_at) return jsonResponse({ error: '退場はすでに記録されています' }, 409);
  const now = new Date().toISOString();
  const { session } = result;
  const updated = await env.DB!.prepare(`UPDATE reservations SET checked_out_at = ?
    WHERE id = ? AND user_sub = ? AND status = 'checked_in' AND checked_in_at IS NOT NULL AND checked_out_at IS NULL
    AND EXISTS (SELECT 1 FROM spaces WHERE id = reservations.space_id AND is_demo = 1)
    AND EXISTS (SELECT 1 FROM users WHERE sub = ? AND session_version IS ?)`)
    .bind(now, r.id, session.sub, session.sub, session.sessionVersion ?? null).run();
  if (updated.meta.changes !== 1) return jsonResponse({ error: '退場を記録できませんでした。予約状態を確認してください。' }, 409);
  return jsonResponse({ ok: true, action, reservation: { ...reservationResponse(r), checkedOutAt: now } });
};
