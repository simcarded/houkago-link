import { useState } from 'react';
import { CheckCircle2, QrCode } from 'lucide-react';
import type { UserSession } from '../types';
import { GlassCard } from '../components/LiquidUI';

interface CheckedReservation { id: string; spaceName: string; reserveDate: string; startTime: string; endTime: string }

export function CheckinPage({ session, onCheckIn }: {
  session: UserSession;
  onCheckIn: (ticket: string) => Promise<CheckedReservation>;
}) {
  const ticket = new URLSearchParams(window.location.search).get('ticket') || '';
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [completed, setCompleted] = useState<CheckedReservation | null>(null);

  return (
    <div className="mx-auto max-w-xl py-8">
      <GlassCard className="p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2 text-blue-800"><QrCode className="h-5 w-5" /><h1 className="text-lg font-bold">デモ予約のチェックイン</h1></div>
        <p className="text-sm leading-relaxed text-slate-700">この操作はアプリ内のデモ記録です。実際の施設への入室や利用許可を示すものではありません。</p>
        {!ticket && <p role="alert" className="text-sm text-rose-700">予約QRコードから開いてください。</p>}
        {!session.authenticated && ticket && <div className="space-y-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          <p>予約したGoogleアカウントでログインしてから、もう一度QRコードを読み取ってください。</p>
          <a href="/api/auth/login" className="inline-block rounded-lg bg-blue-600 px-3 py-2 text-white">Googleでログイン</a>
        </div>}
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        {completed ? <div role="status" className="rounded-xl bg-emerald-50 p-4 text-emerald-900 space-y-1">
          <div className="flex items-center gap-2 font-bold"><CheckCircle2 className="h-5 w-5" />チェックインを記録しました</div>
          <p className="text-sm">{completed.spaceName}</p>
          <p className="text-xs">{completed.reserveDate} {completed.startTime}〜{completed.endTime}</p>
        </div> : session.authenticated && ticket && <button type="button" disabled={loading} onClick={async () => {
          setLoading(true); setError('');
          try { setCompleted(await onCheckIn(ticket)); }
          catch (reason) { setError(reason instanceof Error ? reason.message : 'チェックインできませんでした。'); }
          finally { setLoading(false); }
        }} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
          {loading ? '確認中…' : 'デモチェックインを記録'}
        </button>}
      </GlassCard>
    </div>
  );
}
