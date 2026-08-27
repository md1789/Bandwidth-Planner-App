import { expect, test, type Page } from '@playwright/test';

async function launchBlank(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Start with a blank planner' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
}

test('creates a task but never persists a canceled draft', async ({ page }) => {
  await launchBlank(page);
  await page.getByRole('banner').getByRole('button', { name: '+ New task' }).click();
  await page.getByLabel('Title').fill('Do not save this');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('link', { name: 'Tasks', exact: true }).click();
  await expect(page.getByText('Do not save this')).toHaveCount(0);

  await page.getByRole('main').getByRole('button', { name: '+ New task', exact: true }).click();
  await page.getByLabel('Title').fill('Review the week');
  await page.getByLabel('Planned work date').fill('2026-08-27');
  await page.getByLabel('Estimate').selectOption('30');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Review the week')).toBeVisible();
});

test('adds dated items from the week and keeps reminders lightweight', async ({ page }) => {
  await launchBlank(page);
  await page.getByRole('link', { name: /Week/ }).click();
  await page
    .getByRole('button', { name: /Add reminder on/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: 'What should you remember?' })).toBeVisible();
  await expect(page.getByLabel('Estimate')).toHaveCount(0);
  await page.getByLabel('Title').fill('Put bins out');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Put bins out')).toBeVisible();
});

test('stores Tuesday and Thursday as one recurring schedule block', async ({ page }) => {
  await launchBlank(page);
  if (test.info().project.name === 'pixel') {
    await page.getByRole('link', { name: 'More' }).click();
  }
  await page.getByRole('link', { name: 'Schedule' }).click();
  await page.getByLabel('Commitment').fill('Evening class');
  await page.getByLabel('Weekly on selected weekdays').check();
  await expect(page.getByRole('button', { name: 'Schedule on Tuesday' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('button', { name: 'Schedule on Thursday' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Add block' }).click();
  await expect(page.getByText('Evening class')).toBeVisible();
  await expect(page.getByText(/Every week on Tue, Thu/)).toBeVisible();
});

test('the mobile week uses focused horizontal day panels', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'pixel', 'Mobile layout assertion');
  await launchBlank(page);
  await page.getByRole('link', { name: 'Week', exact: true }).click();
  const day = page
    .locator('section')
    .filter({ has: page.getByRole('button', { name: /Add task on/ }) })
    .first();
  const box = await day.boundingBox();
  expect(box?.width).toBeGreaterThan(250);
  expect(box?.width).toBeLessThan(390);
});
