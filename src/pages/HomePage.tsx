import { lazy, Suspense, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarCheck,
  Heart,
  MapPin,
  Search,
  Sparkles,
} from 'lucide-react';
import type { Facility, Reservation } from '../types';
import type { AppRoute } from '../components/Navbar';
import { AnimatedNumber, GlassCard, SpaceIllustration } from '../components/LiquidUI';

const FacilityMap = lazy(() => import('../components/FacilityMap').then((module) => ({ default: module.FacilityMap })));

interface HomePageProps {
  spaces: Facility[];
  demoSpaces: Facility[];
  favoriteIds: string[];
  reservations: Reservation[];
  onQuickSearch: (query: string) => void;
  onNavigate: (route: AppRoute) => void;
  onSelectSpace: (space: Facility) => void;
}

export function HomePage({
  spaces,
  demoSpaces,
  favoriteIds,
  reservations,
  onQuickSearch,
  onNavigate,
  onSelectSpace,
}: HomePageProps) {
  const [query, setQuery] = useState('');
  const [selectedDemoId, setSelectedDemoId] = useState<string | null>(null);
  const demoMapRef = useRef<HTMLDivElement | null>(null);

  const availableSpaces = spaces.filter((s) => s.availableSeats > 0);
  const favoriteSpaces = spaces.filter((s) => favoriteIds.includes(s.id));
  const activeReservations = reservations.filter((r) => r.status === 'confirmed');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onQuickSearch(query);
  };

  const selectDemoLocation = (space: Facility) => {
    setSelectedDemoId(space.id);
    demoMapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-6">
      <GlassCard className="p-5 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] font-medium text-blue-700 mb-2">
              学習スペースを探して予約
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              放課後の学習スペースを探す
            </h1>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/explore')}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 transition shadow-sm"
          >
            <MapPin className="h-4 w-4" />
            マップから探す
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="施設名・地域名・希望条件（例：栄 無料 Wi-Fi）"
              className="w-full rounded-2xl border border-slate-200/90 bg-white/90 pl-10 pr-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            type="submit"
            className="rounded-2xl bg-slate-900 px-5 py-3 text-sm font-medium text-white hover:bg-slate-800 transition"
          >
            検索する
          </button>
        </form>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="liquid-glass-subtle rounded-2xl p-3.5">
            <div className="text-xs text-slate-500">空席のある施設</div>
            <div className="text-2xl font-bold text-blue-700 mt-1">
              <AnimatedNumber value={availableSpaces.length} suffix="件" />
            </div>
          </div>
          <div className="liquid-glass-subtle rounded-2xl p-3.5">
            <div className="text-xs text-slate-500">利用可能な空席合計</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">
              <AnimatedNumber
                value={availableSpaces.reduce((acc, s) => acc + s.availableSeats, 0)}
                suffix="席"
              />
            </div>
          </div>
          <div className="liquid-glass-subtle rounded-2xl p-3.5">
            <div className="text-xs text-slate-500 flex items-center gap-1">
              <Heart className="h-3.5 w-3.5 text-rose-500" /> お気に入り
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-1">
              <AnimatedNumber value={favoriteSpaces.length} suffix="件" />
            </div>
          </div>
          <div className="liquid-glass-subtle rounded-2xl p-3.5">
            <div className="text-xs text-slate-500 flex items-center gap-1">
              <CalendarCheck className="h-3.5 w-3.5 text-emerald-600" /> 予約状況
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-1">
              <AnimatedNumber value={activeReservations.length} suffix="件" />
            </div>
          </div>
        </div>
      </GlassCard>

      <div className="grid grid-cols-1 gap-4">
        <GlassCard interactive onClick={() => onNavigate('/explore')} className="p-5 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-indigo-700">条件から検索</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">希望に合うスペースを探す</div>
            <div className="text-xs text-slate-600 mt-1">「静かでWi-Fiがある無料施設」等の条件を入力</div>
          </div>
          <Sparkles className="h-7 w-7 text-indigo-600 shrink-0" />
        </GlassCard>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">空席のある学習スペース</h2>
          <button
            type="button"
            onClick={() => onNavigate('/explore')}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
          >
            すべて見る <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {availableSpaces.length === 0 && <p className="text-sm text-slate-600">現在、表示できる空席のある施設はありません。</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {availableSpaces.slice(0, 6).map((space) => (
            <GlassCard
              key={space.id}
              interactive
              onClick={() => onSelectSpace(space)}
              className="p-4 space-y-3"
            >
              <SpaceIllustration hue={space.themeHue} providerType={space.providerType} label={space.name} imageUrl={space.imageUrl} imageCredit={space.imageCredit} imageSourceUrl={space.imageSourceUrl} imageLicenseUrl={space.imageLicenseUrl} />
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span>{space.regionName}</span>
                  <span className="font-bold text-blue-700">
                    {space.feeYen === 0 ? '無料' : `${space.feeYen}円`}
                  </span>
                </div>
                <h3 className="font-bold text-slate-900 mt-0.5 line-clamp-1">{space.name}</h3>
                <p className="text-xs text-slate-600 mt-1">
                  空席 {space.availableSeats}/{space.totalSeats}席 ・ {space.openTime}〜{space.closeTime}
                </p>
              </div>
            </GlassCard>
          ))}
        </div>
      </section>

      <section className="space-y-3" data-testid="demo-locations-home">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900">愛知県全域のサンプル地点</h2>
            <p className="mt-1 text-xs text-slate-600">ホームに表示している地点は、画面表示用に作成した架空データです。</p>
          </div>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">サンプル {demoSpaces.length} 件</span>
        </div>
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-950">
          施設・住所・空席は実在情報ではありません。訪問、予約、経路検索には使えません。地点を選ぶと、下の地図で位置を表示します。
        </p>
        <div ref={demoMapRef} className="scroll-mt-4">
          <Suspense fallback={<div className="h-[360px] lg:h-[460px] rounded-3xl bg-slate-100 animate-pulse" aria-label="地図を読み込んでいます" />}>
            <FacilityMap
              spaces={demoSpaces}
              selectedId={selectedDemoId}
              onSelect={(space) => { setSelectedDemoId(space.id); onSelectSpace(space); }}
              heightClass="h-[360px] lg:h-[460px]"
            />
          </Suspense>
        </div>
        {demoSpaces.length === 0 ? (
          <GlassCard className="p-5 text-sm text-slate-600">現在、表示できるサンプル地点はありません。</GlassCard>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
            {demoSpaces.map((space, index) => (
              <button
                key={space.id}
                type="button"
                data-testid="demo-location-card"
                aria-label={`${space.name}の場所と詳細を表示`}
                aria-pressed={selectedDemoId === space.id}
                onClick={() => { selectDemoLocation(space); onSelectSpace(space); }}
                className={`rounded-xl border px-3 py-2 text-left transition ${selectedDemoId === space.id ? 'border-amber-500 bg-amber-50 ring-1 ring-amber-300' : 'border-slate-200 bg-white/80 hover:border-amber-300 hover:bg-amber-50/60'}`}
              >
                <span className="block text-[10px] font-semibold text-amber-800">サンプル地点 {String(index + 1).padStart(3, '0')} ・ {space.regionName}</span>
                <span className="mt-0.5 block text-xs font-semibold text-slate-800">{space.name}</span>
                <span className="mt-1 block text-[10px] text-slate-500">地図上の位置を表示</span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
