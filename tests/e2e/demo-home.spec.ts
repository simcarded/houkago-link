import { expect, test } from '@playwright/test';
import { INITIAL_DEMO_SPACES } from '../../src/data/demoData';

test.use({ serviceWorkers: 'block' });

test('ホームにサンプル100件を表示し、選んだ地点を地図に表示する', async ({ page }) => {
  const samples = Array.from({ length: 100 }, (_, index) => ({
    ...INITIAL_DEMO_SPACES[index % INITIAL_DEMO_SPACES.length],
    id: `demo-aichi-${String(index + 1).padStart(3, '0')}`,
    name: `【サンプル】愛知県の地点 ${String(index + 1).padStart(3, '0')}`,
    regionName: index % 2 === 0 ? '尾張地域' : '三河地域',
    isDemo: true,
    isPublished: false,
  }));

  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/me') return route.fulfill({ json: { authenticated: false, user: null } });
    if (path === '/api/spaces') return route.fulfill({ json: { spaces: samples } });
    return route.fulfill({ status: 404, json: {} });
  });

  await page.goto('/');
  await expect(page.getByTestId('demo-locations-home')).toBeVisible();
  await expect(page.getByText('サンプル 100 件')).toBeVisible();
  await expect(page.getByTestId('demo-location-card')).toHaveCount(100);

  const selectedName = '【サンプル】愛知県の地点 100';
  await page.getByRole('button', { name: `${selectedName}の場所と詳細を表示` }).click();
  const mapSelection = page.getByTestId('selected-facility-route');
  await expect(mapSelection).toContainText(selectedName);
  await expect(mapSelection).toContainText('サンプル地点・予約や経路案内には使用できません');
  await expect(mapSelection.getByRole('link')).toHaveCount(0);
});
