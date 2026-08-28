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
  page.once('dialog', (dialog) => dialog.accept());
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
  await expect(page.getByText('Reminder created.')).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss message' }).click();
  await expect(page.getByText('Reminder created.')).toHaveCount(0);
});

test('opts a task into a dated WhatsApp notification', async ({ page }) => {
  let scheduled: Record<string, unknown> | null = null;
  await page.route('**/api/notifications/schedule', async (route) => {
    scheduled = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({ status: 201, contentType: 'application/json', body: '{}' });
  });
  await launchBlank(page);
  await page.getByRole('banner').getByRole('button', { name: '+ New task' }).click();
  await expect(page.getByLabel('Send a WhatsApp notification')).not.toBeChecked();
  await page.getByLabel('Title').fill('Bring the documents');
  await page.getByLabel('Send a WhatsApp notification').check();
  await page.getByLabel('Notification date and time').fill('2026-08-29T08:30');
  await expect(page.getByLabel('Make this recurring')).not.toBeChecked();
  await page.getByLabel('Make this recurring').check();
  await expect(page.getByLabel('Recurrence frequency')).toBeVisible();
  await page.getByRole('button', { name: 'Save' }).click();

  await expect
    .poll(() => scheduled)
    .toMatchObject({
      title: 'Bring the documents',
      kind: 'task',
    });
  await page.getByRole('link', { name: 'Tasks', exact: true }).click();
  await expect(page.getByText('Bring the documents')).toBeVisible();
});

test('stores Tuesday and Thursday as one recurring schedule block', async ({ page }) => {
  await launchBlank(page);
  if (test.info().project.name === 'pixel') {
    await page.getByRole('link', { name: 'More' }).click();
  }
  await page.getByRole('link', { name: 'Schedule' }).click();
  await page.getByLabel('Commitment').fill('Evening class');
  await page.getByLabel('Make this a recurring series').check();
  await expect(page.getByRole('button', { name: 'Schedule on Tuesday' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('button', { name: 'Schedule on Thursday' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByLabel('Ends', { exact: true }).fill('08:00');
  await page.getByRole('button', { name: 'Add block' }).click();
  await expect(page.getByRole('alert')).toContainText('end time later than the start time');
  await page.getByLabel('Ends', { exact: true }).fill('11:15');
  await page.getByRole('button', { name: 'Add block' }).click();
  await expect(page.getByText('Evening class')).toBeVisible();
  await expect(page.getByText(/Every week on Tue, Thu/)).toBeVisible();
});

test('quick capture switches types and parses useful metadata', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Covered once at desktop size');
  await launchBlank(page);
  const capture = page.getByRole('textbox', { name: 'Quick capture' });
  await capture.fill('Email Alex @today ~30m !');
  await expect(page.getByText('Estimate: 30 min')).toBeVisible();
  await expect(page.getByText('Priority: high')).toBeVisible();
  await page.getByRole('banner').getByRole('button', { name: 'Add' }).click();
  await page.getByLabel('Quick capture type').selectOption('reminder');
  await capture.fill('Put bins out @tomorrow');
  await page.getByRole('banner').getByRole('button', { name: 'Add' }).click();
  await page.getByLabel('Quick capture type').selectOption('block');
  await capture.fill('Gym @today 18:00-19:00');
  await expect(page.getByText('Time: 18:00–19:00')).toBeVisible();
  await page.getByRole('banner').getByRole('button', { name: 'Add' }).click();
  await page.getByRole('link', { name: 'Tasks', exact: true }).click();
  await expect(page.getByText('Email Alex')).toBeVisible();
  await page.getByRole('link', { name: 'Schedule' }).click();
  await expect(page.getByText('Gym')).toBeVisible();
});

test('edits schedule series, exceptions, and capacity profiles', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Covered once at desktop size');
  await launchBlank(page);
  await page.getByRole('link', { name: 'Schedule' }).click();
  await page.getByLabel('Commitment').fill('Morning class');
  await page.getByLabel('Make this a recurring series').check();
  await page.getByRole('button', { name: 'Add block' }).click();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Commitment').fill('Advanced class');
  await page.getByLabel('Series ends optional').fill('2027-05-01');
  await page.getByRole('button', { name: 'Save series' }).click();
  await expect(page.getByText('Advanced class')).toBeVisible();
  await page.getByText('Manage an occurrence').click();
  await page.getByRole('button', { name: 'Skip once' }).click();
  await expect(page.getByText(/: skip$/)).toBeVisible();
  await page.getByLabel('New capacity profile name').fill('Quiet weekend');
  await page.getByRole('button', { name: 'Create profile' }).click();
  await expect
    .poll(() =>
      page
        .locator('input')
        .evaluateAll((inputs) =>
          inputs.some((input) => (input as unknown as { value: string }).value === 'Quiet weekend'),
        ),
    )
    .toBe(true);
});

test('moves week items and manages grouped priorities', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Covered once at desktop size');
  await launchBlank(page);
  await page.getByRole('textbox', { name: 'Quick capture' }).fill('Plan the move @today');
  await page.getByRole('banner').getByRole('button', { name: 'Add' }).click();
  await page.getByRole('link', { name: 'This Week' }).click();
  const move = page.getByLabel('Move Plan the move');
  const original = await move.inputValue();
  await move.selectOption({ index: 2 });
  await expect(move).not.toHaveValue(original);
  await page.getByText('Manage groups').click();
  await page.getByLabel('New priority group').fill('Must do');
  await page.getByLabel('Group advisory maximum').fill('1');
  await page.getByRole('button', { name: 'Create' }).click();
  await page.getByLabel('Priority type').selectOption('task');
  await page.getByLabel('Priority selection').selectOption({ label: 'Plan the move' });
  await page.getByLabel('Priority group', { exact: true }).selectOption({ label: 'Must do' });
  await page.getByRole('button', { name: 'Add', exact: true }).last().click();
  await expect(page.getByRole('button', { name: 'Complete priority Plan the move' })).toBeVisible();
  await page.getByRole('button', { name: 'Copy Plan the move to next week' }).click();
  await page.getByRole('button', { name: 'Next week', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Plan the move', exact: true })).toBeVisible();
});

test('task dialog traps focus and returns it to its trigger', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Covered once at desktop size');
  await launchBlank(page);
  const trigger = page.getByRole('banner').getByRole('button', { name: '+ New task' });
  await trigger.click();
  await expect(page.getByLabel('Title')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByLabel('Send a WhatsApp notification')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('button', { name: 'Close without saving' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('button', { name: 'Save' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

test('focus timer survives a reload', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Covered once at desktop size');
  await launchBlank(page);
  await page.getByRole('textbox', { name: 'Quick capture' }).fill('Write outline');
  await page.getByRole('banner').getByRole('button', { name: 'Add' }).click();
  await page.getByRole('link', { name: 'Tasks', exact: true }).click();
  await page.getByRole('link', { name: 'Focus' }).click();
  await page.getByRole('button', { name: 'Start timer' }).click();
  await expect(page.getByLabel('Focus elapsed time')).not.toHaveText('00:00', { timeout: 3000 });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Pause timer' })).toBeVisible();
  await expect(page.getByLabel('Focus elapsed time')).not.toHaveText('00:00');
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
