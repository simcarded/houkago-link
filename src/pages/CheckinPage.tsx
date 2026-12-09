import { useEffect, useState } from 'react';
import { CheckCircle2, QrCode } from 'lucide-react';
import type { UserSession } from '../types';
import { GlassCard } from '../components/LiquidUI';

interface CheckedReservation { id: string; spaceName: string; reserveDate: string; startTime: string; endTime: string; status: 'confirmed' | 'checked_in' | 'cancelled'; checkedInAt: string | null; checkedOutAt: string | null }

function formatTime(value: string | null) {
  if (!value) return '未記録';
  const date = new Date(value);
  return new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit', hour12: false }).format(date).replace(':', '時') + '分';
}

export function CheckinPage({ session, onCheckIn, onLoad }: {
  session: UserSession;
  onCheckIn: (ticket: string, action: 'entry' | 'exit') => Promise<CheckedReservation>;
  onLoad: (ticket: string) => Promise<CheckedReservation>;
}) {
  const ticket = new URLSearchParams(window.location.search).get('ticket') || '';
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [reservation, setReservation] = useState<CheckedReservation | null>(null);

  useEffect(() => {
    let active = true;
    if (!ticket || !session.authenticated) return;
    onLoad(ticket).then((value) => { if (active) setReservation(value); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : '予約情報を読み込めませんでした。'); });
    return () => { active = false; };
  }, [ticket, session.authenticated, onLoad]);

  const action = reservation?.status === 'confirmed' ? 'entry' : 'exit';
  const submit = async () => {
    setLoading(true); setError('');
    try { setReservation(await onCheckIn(ticket, action)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : '入退室を記録できませんでした。'); }
    finally { setLoading(false); }
  };

  return (
    <div className="mx-auto max-w-xl py-8">
      <GlassCard className="p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2 text-blue-800"><QrCode className="h-5 w-5" /><h1 className="text-lg font-bold">入退室管理 V2</h1></div>
        <p className="text-sm leading-relaxed text-slate-700">予約用QRを使ったデモ記録です。実際の施設の入室許可や見守りを示すものではありません。入場・退場の操作時刻を記録します。</p>
        {!ticket && <p role="alert" className="text-sm text-rose-700">予約QRコードから開いてください。</p>}
        {!session.authenticated && ticket && <div className="space-y-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          <p>予約したGoogleアカウントでログインしてから、もう一度QRコードを開いてください。</p>
          <a href="/api/auth/login" className="inline-block rounded-lg bg-blue-600 px-3 py-2 text-white">Googleでログイン</a>
        </div>}
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        {reservation && <div className="space-y-3 rounded-xl bg-white/80 p-4">
          <div><p className="font-semibold text-slate-900">{reservation.spaceName}</p><p className="text-xs text-slate-600">{reservation.reserveDate} {reservation.startTime}〜{reservation.endTime}</p></div>
          <div className="grid grid-cols-2 gap-2 text-sm"><div className="rounded-lg bg-blue-50 p-3"><div className="text-xs text-slate-600">入場時刻</div><div className="font-bold text-blue-900">{formatTime(reservation.checkedInAt)}</div></div><div className="rounded-lg bg-violet-50 p-3"><div className="text-xs text-slate-600">退場時刻</div><div className="font-bold text-violet-900">{formatTime(reservation.checkedOutAt)}</div></div></div>
          {reservation.checkedOutAt ? <div role="status" className="flex items-center gap-2 font-bold text-emerald-800"><CheckCircle2 className="h-5 w-5" />入退室を記録しました</div> : <button type="button" disabled={loading || reservation.status === 'cancelled'} onClick={submit} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{loading ? '記録中…' : action === 'entry' ? '入場時刻を記録' : '退場時刻を記録'}</button>}
        </div>}
      </GlassCard>
    </div>
  );
}
