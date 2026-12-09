import { expect, test } from '@playwright/test';
import { INITIAL_DEMO_SPACES } from '../../src/data/demoData';

test.use({ serviceWorkers: 'block' });

test('デモ地点から予約しQRでデモチェックインできる', async ({ page }) => {
  const space = { ...INITIAL_DEMO_SPACES[0], id: 'demo-booking', isDemo: true, isPublished: true };
  let entryTime: string | null = null;
  let exitTime: string | null = null;
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/api/auth/me') return route.fulfill({ json: { authenticated: true, user: { sub: 'test', displayName: 'Test', isAdmin: false } } });
    if (path === '/api/spaces') return route.fulfill({ json: { spaces: [space] } });
    if (path === '/api/favorites') return route.fulfill({ json: { favoriteIds: [] } });
    if (path === '/api/reservations' && request.method() === 'GET') return route.fulfill({ json: { reservations: [] } });
    if (path === '/api/availability') return route.fulfill({ json: { availableSeats: 4 } });
    if (path === '/api/reservations' && request.method() === 'POST') return route.fulfill({ status: 201, json: { ok: true, id: 'res-demo', checkInToken: 'opaque-demo-ticket' } });
    if (path === '/api/checkin' && request.method() === 'GET') return route.fulfill({ json: { reservation: { id: 'res-demo', spaceName: space.name, reserveDate: '2099-01-01', startTime: '16:30', endTime: '18:30', status: entryTime ? 'checked_in' : 'confirmed', checkedInAt: entryTime, checkedOutAt: exitTime } } });
    if (path === '/api/checkin' && request.method() === 'POST') {
      const action = (request.postDataJSON() as { action: string }).action;
      if (action === 'entry') entryTime = '2026-12-09T07:10:00.000Z'; else exitTime = '2026-12-09T08:10:00.000Z';
      return route.fulfill({ json: { ok: true, reservation: { id: 'res-demo', spaceName: space.name, reserveDate: '2099-01-01', startTime: '16:30', endTime: '18:30', status: entryTime ? 'checked_in' : 'confirmed', checkedInAt: entryTime, checkedOutAt: exitTime } } });
    }
    return route.fulfill({ status: 404, json: {} });
  });

  await page.goto('/');
  await page.getByRole('button', { name: `${space.name}の場所と詳細を表示` }).click();
  await expect(page.getByText(/この施設そのものを撮影した写真ではありません/)).toBeVisible();
  await expect(page.getByText(/架空情報です/)).toBeVisible();
  const originInput = page.getByPlaceholder('住所・駅名などを入力');
  await originInput.fill('名古屋駅');
  const directionsHref = await page.getByRole('link', { name: 'Googleマップで経路' }).getAttribute('href');
  expect(new URL(directionsHref!).searchParams.get('origin')).toBe('名古屋駅');
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ latitude: 35, longitude: 136 });
  await page.getByRole('button', { name: '現在地を使う' }).click();
  await expect(originInput).toHaveValue('35.000000, 136.000000');
  await page.getByRole('button', { name: 'デモ予約の内容を確認' }).click();
  await expect(page.getByText(/選択日時の空席: 4席/)).toBeVisible();
  await page.getByRole('button', { name: 'この内容で確定' }).click();
  await expect(page.getByText('デモ予約を登録しました')).toBeVisible();
  await expect(page.getByRole('img', { name: '入退室管理V2 デモ予約用QRコード' })).toBeVisible();

  await page.goto('/checkin?ticket=opaque-demo-ticket');
  await page.getByRole('button', { name: '入場時刻を記録' }).click();
  await expect(page.getByText('退場時刻を記録')).toBeVisible();
  await page.getByRole('button', { name: '退場時刻を記録' }).click();
  await expect(page.getByText('入退室を記録しました')).toBeVisible();
  expect(entryTime).toBeTruthy();
  expect(exitTime).toBeTruthy();
});

test('デモ予約をマイページから取り消せる', async ({ page }) => {
  const space = { ...INITIAL_DEMO_SPACES[0], isDemo: true };
  let cancelled = false;
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/api/auth/me') return route.fulfill({ json: { authenticated: true, user: { sub: 'test', displayName: 'Test', isAdmin: false } } });
    if (path === '/api/spaces') return route.fulfill({ json: { spaces: [space] } });
    if (path === '/api/favorites') return route.fulfill({ json: { favoriteIds: [] } });
    if (path === '/api/reservations' && request.method() === 'GET') return route.fulfill({ json: { reservations: [{ id: 'res-cancel', spaceId: space.id, spaceName: space.name, reserveDate: '2099-01-01', startTime: '16:00', endTime: '17:00', seatsCount: 1, status: 'confirmed', isDemo: true, checkInToken: 'owner-ticket' }] } });
    if (path === '/api/reservations/res-cancel') { cancelled = true; return route.fulfill({ json: { ok: true } }); }
    return route.fulfill({ status: 404, json: {} });
  });

  await page.goto('/mypage');
  await expect(page.getByRole('heading', { name: 'マイページ' })).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole('img', { name: '入退室管理V2 デモ予約用QRコード' })).toBeVisible({ timeout: 20000 });
  await page.getByRole('button', { name: '取消' }).click();
  await expect(page.getByText(/予約履歴/)).toBeVisible();
  expect(cancelled).toBe(true);
});
