import { expect, test } from '@playwright/test';

test('loads Bandwidth', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Bandwidth' })).toBeVisible();
});
