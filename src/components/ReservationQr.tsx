import { useEffect, useState } from 'react';

export function ReservationQr({ ticket, compact = false }: { ticket?: string; compact?: boolean }) {
  const [image, setImage] = useState('');
  useEffect(() => {
    let active = true;
    if (!ticket) { setImage(''); return; }
    const url = new URL('/checkin', window.location.origin);
    url.searchParams.set('ticket', ticket);
    import('qrcode').then(({ default: QRCode }) => QRCode.toDataURL(url.toString(), {
      width: compact ? 128 : 192,
      margin: 1,
      errorCorrectionLevel: 'M',
    }))
      .then((data) => { if (active) setImage(data); })
      .catch(() => { if (active) setImage(''); });
    return () => { active = false; };
  }, [ticket, compact]);

  if (!ticket) return <p className="text-[11px] text-slate-600">QRコードを表示できませんでした。マイページを再読み込みしてください。</p>;
  if (!image) return <p className="text-[11px] text-slate-600">QRコードを準備しています…</p>;
  return (
    <div className={`flex items-center gap-3 ${compact ? '' : 'flex-col sm:flex-row sm:items-center'}`}>
      <img src={image} alt="デモ予約のチェックイン用QRコード" className={`${compact ? 'h-24 w-24' : 'h-36 w-36'} rounded-lg border border-slate-200 bg-white p-1`} />
      <p className="text-[11px] leading-relaxed text-slate-700">スマートフォンのカメラで読み取ると、デモチェックイン画面を開けます。予約IDや氏名はQRに含めていません。</p>
    </div>
  );
}
