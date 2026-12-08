import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';

import { scan } from './pages.ts';
import { signIn } from './sign-in.ts';
import { field, openDay, savedWhen, writingDay } from './writing-pages.ts';

const narrowWidth = 320;
const shortHeight = 480;
const addImageName = /^Add image/u;

const nonSquareControls = (elements: Array<Element>) =>
  elements
    .filter((element) => {
      const style = getComputedStyle(element);
      return [
        style.borderTopLeftRadius,
        style.borderTopRightRadius,
        style.borderBottomLeftRadius,
        style.borderBottomRightRadius,
      ].some((radius) => radius !== '0px');
    })
    .map((element) => element.outerHTML);

/** The writing tools of one part of the day, found by the part's name. */
const sectionTools = (page: playwright.Page, section: string) =>
  page.getByRole('region', { name: section, exact: true }).getByRole('toolbar');

/**
 * Scrolls to where the evening's writing ends, with the evening section below
 * it still on the page.
 */
const scrollToWritingEnd = (element: Element) =>
  window.scrollTo(
    0,
    element.getBoundingClientRect().bottom +
      window.scrollY -
      window.innerHeight,
  );

/** Where the evening's writing sits on the page, and how far it is scrolled. */
const writingGeometry = (evening: playwright.Locator) => () =>
  evening.evaluate((element) => ({
    top: element.getBoundingClientRect().top + window.scrollY,
    height: document.documentElement.scrollHeight,
    scrollY: window.scrollY,
  }));

/**
 * A tool's hint goes with Escape and returns on a new keyboard or pointer
 * visit, and a pointer brings it only where the screen can hover.
 */
const hintsComeAndGo = async (
  page: playwright.Page,
  evening: playwright.Locator,
  bold: playwright.Locator,
): Promise<void> => {
  await evening.fill('Keep writing.');
  const hint = page.getByRole('tooltip').filter({ hasText: 'Bold' });
  await page.keyboard.press('Alt+F10');
  await expect(hint).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(hint).not.toBeVisible();
  await expect(evening).toBeFocused();
  await page.keyboard.press('Alt+F10');
  await expect(bold).toBeFocused();
  await expect(hint).toBeVisible();
  await scan(page);
  await bold.hover();
  await page.keyboard.press('Escape');
  await expect(hint).not.toBeVisible();
  await page.mouse.move(0, 0);
  await expect(hint).not.toBeVisible();
  await bold.hover();
  const canHover = await page.evaluate(
    () => matchMedia('(hover: hover)').matches,
  );
  await expect(hint).toBeVisible({ visible: canHover });
  await page.mouse.move(0, 0);
};

/**
 * Opens the image dialog from the morning's own tools and closes it again,
 * with the page held where it was the whole time.
 */
const addImageToMorningInPlace = async (
  page: playwright.Page,
  geometry: ReturnType<typeof writingGeometry>,
): Promise<void> => {
  await field(page, 'Morning scripture notes').focus();
  const morningGeometry = await geometry();
  await sectionTools(page, 'Morning scripture')
    .getByRole('button', { name: 'Add image', exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Add image', exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('form')).toHaveAttribute(
    'aria-label',
    'Add image to Morning scripture notes',
  );
  await expect.poll(geometry).toEqual(morningGeometry);
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect.poll(geometry).toEqual(morningGeometry);
};

/**
 * Only a short window scrolls all the writing out of view, and past it the
 * tools no longer cover closing the day below it.
 */
const toolsScrollAwayAfterWriting = async (
  page: playwright.Page,
  evening: playwright.Locator,
  toolbar: playwright.Locator,
): Promise<void> => {
  await page.setViewportSize({ width: narrowWidth, height: shortHeight });
  await evening.scrollIntoViewIfNeeded();
  await expect(toolbar).toBeInViewport();
  await page
    .getByRole('button', { name: 'Close the day' })
    .evaluate((button) => button.scrollIntoView({ block: 'start' }));
  await expect(toolbar).not.toBeInViewport();
};

test('the writing tools give hints, fit a narrow screen, keep the selection, work by keyboard, and scroll away after the writing', async ({
  page,
}, testInfo) => {
  const date = writingDay(testInfo, 9);
  await signIn(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDay(page, date);
  const evening = field(page, 'Evening journal');
  const morningTools = sectionTools(page, 'Morning scripture');
  const toolbar = sectionTools(page, 'Evening');
  const bold = toolbar.getByRole('button', { name: 'Bold', exact: true });

  await hintsComeAndGo(page, evening, bold);

  // The smallest phone screen still in use, where the evening's writing runs
  // past the bottom and the tools have to hold their place over a scroll.
  await page.setViewportSize({ width: narrowWidth, height: 568 });
  await page.evaluate(() => window.scrollTo(0, 0));
  // Each part of the day carries its own tools, over its own writing, and
  // they belong to their part's one editor from the start, so they are never
  // disabled while there is something to write in.
  await expect(page.getByRole('button', { name: addImageName })).toHaveCount(2);
  await expect(morningTools).toHaveAccessibleName(
    'Formatting Morning scripture notes',
  );
  await expect(toolbar).toHaveAccessibleName('Formatting Evening journal');
  await expect(bold).toBeEnabled();
  await scan(page);

  const geometry = writingGeometry(evening);
  await addImageToMorningInPlace(page, geometry);
  const dialog = page.getByRole('dialog', { name: 'Add image', exact: true });

  const originalTop = (await geometry()).top;
  await evening.fill('Keep these words.');
  await expect.poll(async () => (await geometry()).top).toBe(originalTop);
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Alt+F10');
  await expect(bold).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(evening.locator('strong')).toHaveText('Keep these words.');
  await expect(bold).toBeFocused();
  await expect(bold).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(
    toolbar.getByRole('button', { name: 'Italic', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Space');
  await expect(evening.locator('em')).toHaveText('Keep these words.');
  await scan(page);
  await page.keyboard.press('End');
  const addImage = toolbar.getByRole('button', {
    name: 'Add image',
    exact: true,
  });
  await expect(addImage).toBeFocused();
  await page.keyboard.press('Home');
  await expect(bold).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(evening).toBeFocused();
  await expect(
    page
      .getByRole('region', { name: 'Evening', exact: true })
      .locator('[data-formatting-toolbar]'),
  ).toHaveCSS('position', 'sticky');
  const toolbarBox = await toolbar.boundingBox();
  expect(toolbarBox?.x).toBeGreaterThanOrEqual(0);
  expect((toolbarBox?.x ?? 0) + (toolbarBox?.width ?? 0)).toBeLessThanOrEqual(
    narrowWidth,
  );
  await expect(toolbar).toHaveJSProperty(
    'scrollWidth',
    await toolbar.evaluate((element) => element.clientWidth),
  );

  // At the end of the writing the dialog opens where the writer is.
  await page.keyboard.press('ArrowRight');
  await evening.evaluate(scrollToWritingEnd);
  const bottomGeometry = await geometry();
  expect(bottomGeometry.scrollY).toBeGreaterThan(0);
  await addImage.click();
  await expect(dialog.getByLabel('Image file')).toBeFocused();
  await expect(dialog.getByRole('form')).toHaveAttribute(
    'aria-label',
    'Add image to Evening journal',
  );
  await expect.poll(geometry).toEqual(bottomGeometry);
  await scan(page);
  expect(
    await page
      .locator('button, input, [role=tooltip]')
      .evaluateAll(nonSquareControls),
  ).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(evening).toBeFocused();
  await expect(evening).toHaveText('Keep these words.');
  await expect.poll(geometry).toEqual(bottomGeometry);

  await toolsScrollAwayAfterWriting(page, evening, toolbar);
});

const enlargeImageName = /^Enlarge image/u;
const italicMorning = /[*_]Morning thought[*_]/u;
const key = '12345678-1234-4234-8234-123456789abc.png';
const imageUrl = `/api/journal-images/${key}`;
const imageBase64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
const image = {
  name: 'lake.png',
  mimeType: 'image/png',
  buffer: Buffer.from(imageBase64, 'base64'),
};

/** Pastes two image files into an editor, as a copy from a photo app would. */
const pasteTwoImages = (editor: playwright.Locator) =>
  editor.evaluate((element, base64) => {
    const clipboard = new DataTransfer();
    for (const name of ['pasted.png', 'second.png']) {
      clipboard.items.add(
        new File(
          [
            Uint8Array.from(atob(base64), (character) =>
              character.charCodeAt(0),
            ),
          ],
          name,
          { type: 'image/png' },
        ),
      );
    }
    element.dispatchEvent(
      new ClipboardEvent('paste', {
        clipboardData: clipboard,
        bubbles: true,
        cancelable: true,
      }),
    );
  }, imageBase64);

/** Two pasted images upload one after the other, while the writer reads on. */
const pasteTwoImagesInTurn = async (
  evening: playwright.Locator,
  uploads: Array<playwright.Route>,
): Promise<void> => {
  await evening.focus();
  await evening.locator('p').last().click();
  await pasteTwoImages(evening);
  await expect.poll(() => uploads.length).toBe(2);
  await evening.locator('strong').click({ clickCount: 3 });
  await uploads[1]?.fulfill({ json: { src: imageUrl } });
  await expect.poll(() => uploads.length).toBe(3);
  await evening.locator('strong').click({ clickCount: 3 });
  await uploads[2]?.fulfill({ json: { src: imageUrl } });
  await expect(
    evening.getByRole('button', { name: enlargeImageName }),
  ).toHaveCount(3);
};

/**
 * The viewer opens on its close control and Escape closes it, back to the
 * image. Opened from the keyboard, the control shows its tip, and Escape
 * still closes the viewer, not only the tip.
 */
const enlargeAndClose = async (
  page: playwright.Page,
  enlarge: playwright.Locator,
): Promise<void> => {
  await enlarge.click();
  const viewer = page.getByRole('dialog', { name: 'Evening at the lake' });
  await expect(viewer).toBeVisible();
  await expect(
    viewer.getByRole('button', { name: 'Close image' }),
  ).toBeFocused();
  await scan(page);
  await page.keyboard.press('Escape');
  await expect(viewer).not.toBeVisible();
  await expect(enlarge).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(
    viewer.getByRole('tooltip').filter({ hasText: 'Close image' }),
  ).toBeVisible();
  await scan(page);
  await page.keyboard.press('Escape');
  await expect(viewer).not.toBeVisible();
  await expect(enlarge).toBeFocused();
};

test('an image that fails to upload keeps the writing and the form, and uploaded and pasted images show, enlarge and stay', async ({
  page,
}, testInfo) => {
  const date = writingDay(testInfo, 10);
  await signIn(page);
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await openDay(page, date);
  const evening = field(page, 'Evening journal');
  await evening.fill('A quiet evening.');
  await evening.focus();
  await page.keyboard.press('ControlOrMeta+a');
  const toolbar = page.getByRole('toolbar', {
    name: 'Formatting Evening journal',
  });
  await toolbar.getByRole('button', { name: 'Bold', exact: true }).click();
  await expect(evening.locator('strong')).toHaveText('A quiet evening.');
  await page.keyboard.press('ArrowRight');
  await toolbar.getByRole('button', { name: 'Add image', exact: true }).click();
  const form = page.getByRole('form', { name: 'Add image to Evening journal' });
  await form.getByLabel('Image file').setInputFiles(image);
  await form
    .getByLabel('Image description (optional)')
    .fill('Evening at the lake');
  await scan(page);

  // The suite runs without image storage, so the real upload fails.
  const insert = form.getByRole('button', { name: 'Insert image' });
  await insert.click();
  await expect(form.getByRole('status')).toContainText(
    'The image could not be uploaded.',
  );
  await expect(evening).toHaveText('A quiet evening.');
  await expect(evening).toHaveAttribute('contenteditable', 'true');
  await expect(insert).toBeEnabled();
  await scan(page);

  // From here the routes stand in for the image store (R2), which the suite
  // has no access to: an upload waits until the test answers it, and every
  // image reads back as the same small picture.
  const uploads: Array<playwright.Route> = [];
  await page.route('**/api/journal-images/', (route) => {
    uploads.push(route);
  });
  await page.route(`**${imageUrl}`, (route) =>
    route.fulfill({ contentType: 'image/png', body: image.buffer }),
  );
  await insert.click();
  await expect.poll(() => uploads.length).toBe(1);
  // The writing waits for the image instead of moving under it.
  await expect(evening).toHaveAttribute('contenteditable', 'false');
  await expect(
    page.getByRole('dialog', { name: 'Add image', exact: true }),
  ).toBeVisible();
  await uploads[0]?.fulfill({ json: { src: imageUrl } });
  const enlarge = page.getByRole('button', {
    name: 'Enlarge image: Evening at the lake',
  });
  await expect(enlarge).toBeVisible();
  await expect(evening.locator('strong')).toHaveText('A quiet evening.');

  await page.emulateMedia({ colorScheme: 'dark' });
  await enlargeAndClose(page, enlarge);

  await pasteTwoImagesInTurn(evening, uploads);
  await expect(page.getByText('Autosave on', { exact: true })).toBeVisible();
  await scan(page);

  // The tools format the editor they belong to.
  const morning = field(page, 'Morning scripture notes');
  await morning.fill('Morning thought');
  await morning.focus();
  await page.keyboard.press('ControlOrMeta+a');
  const italicSaved = savedWhen(page, (body) => italicMorning.test(body));
  await page
    .getByRole('toolbar', { name: 'Formatting Morning scripture notes' })
    .getByRole('button', { name: 'Italic', exact: true })
    .click();
  await expect(morning.locator('em')).toHaveText('Morning thought');
  await expect(evening.locator('strong')).toHaveText('A quiet evening.');
  await page.keyboard.press('Tab');
  expect((await italicSaved).ok()).toBe(true);
  await expect(page.getByText('Autosave on', { exact: true })).toBeVisible();

  // The images and the formatting are kept with the day.
  await page.reload();
  await expect(
    evening.getByRole('button', { name: enlargeImageName }),
  ).toHaveCount(3);
  await expect(evening.locator('strong')).toHaveText('A quiet evening.');
  await expect(morning.locator('em')).toHaveText('Morning thought');
});
