/**
 * Measures of a page's frame and of the comfort of reading in it, and a wait
 * for hydration on pages whose controls look the same before it.
 */

import type * as playwright from '@playwright/test';
import { expect } from '@playwright/test';

const pageFrameMaximumRem = 80;
const readingMeasureCharacters = 65;
const geometryTolerance = 1;
const focusOutlineMinimum = 2;

/** Waits until React has hydrated the element, so it acts as it will. */
export const untilHydrated = (locator: playwright.Locator): Promise<void> =>
  locator.evaluate(
    (element) =>
      new Promise<void>((resolve) => {
        const hydrated = () =>
          Object.keys(element).some((key) => key.startsWith('__reactFiber'));
        const check = () =>
          hydrated() ? resolve() : requestAnimationFrame(check);
        check();
      }),
  );

const rectangleOf = (locator: playwright.Locator) =>
  locator.evaluate((element) => {
    const rectangle = element.getBoundingClientRect();
    return {
      left: rectangle.left,
      right: rectangle.right,
      width: rectangle.width,
    };
  });

/** The page's frame: as wide as the screen up to 80rem, and centred. */
export const expectPageFrameGeometry = async (
  frame: playwright.Locator,
): Promise<void> => {
  const geometry = await frame.evaluate((element, maximumRem) => {
    const rectangle = element.getBoundingClientRect();
    const rootSize = Number.parseFloat(
      getComputedStyle(document.documentElement).fontSize,
    );
    return {
      expectedWidth: Math.min(globalThis.innerWidth, maximumRem * rootSize),
      left: rectangle.left,
      right: globalThis.innerWidth - rectangle.right,
      width: rectangle.width,
    };
  }, pageFrameMaximumRem);
  expect(geometry.width).toBeCloseTo(geometry.expectedWidth, 0);
  expect(Math.abs(geometry.left - geometry.right)).toBeLessThanOrEqual(
    geometryTolerance,
  );
};

/** A band that runs from one edge of the screen to the other. */
export const expectViewportBandGeometry = async (
  band: playwright.Locator,
): Promise<void> => {
  const geometry = await band.evaluate((element) => {
    const rectangle = element.getBoundingClientRect();
    return {
      left: rectangle.left,
      right: globalThis.innerWidth - rectangle.right,
    };
  });
  expect(Math.abs(geometry.left)).toBeLessThanOrEqual(geometryTolerance);
  expect(Math.abs(geometry.right)).toBeLessThanOrEqual(geometryTolerance);
};

/** Text held to a measure of 65 characters of its own face, on screen. */
export const expectReadingMeasureGeometry = async (
  page: playwright.Page,
  measure: playwright.Locator,
): Promise<void> => {
  await page.evaluate(() => document.fonts.ready);
  const geometry = await measure.evaluate((element, characters) => {
    const style = getComputedStyle(element);
    const probe = document.createElement('span');
    probe.style.cssText = [
      'position:fixed',
      'visibility:hidden',
      `font-family:${style.fontFamily}`,
      `font-size:${style.fontSize}`,
      `font-stretch:${style.fontStretch}`,
      `font-style:${style.fontStyle}`,
      `font-weight:${style.fontWeight}`,
      `width:${characters}ch`,
    ].join(';');
    document.body.append(probe);
    const expectedMaxWidth = probe.getBoundingClientRect().width;
    probe.remove();
    const rectangle = element.getBoundingClientRect();
    return {
      expectedMaxWidth,
      left: rectangle.left,
      maxWidth: Number.parseFloat(style.maxWidth),
      right: rectangle.right,
      viewportWidth: globalThis.innerWidth,
      width: rectangle.width,
    };
  }, readingMeasureCharacters);
  expect(geometry.maxWidth).toBeCloseTo(geometry.expectedMaxWidth, 0);
  expect(geometry.width).toBeLessThanOrEqual(
    geometry.expectedMaxWidth + geometryTolerance,
  );
  expect(geometry.left).toBeGreaterThanOrEqual(-geometryTolerance);
  expect(geometry.right).toBeLessThanOrEqual(
    geometry.viewportWidth + geometryTolerance,
  );
};

/** A child that keeps within its parent's sides. */
export const expectContainedGeometry = async (
  child: playwright.Locator,
  parent: playwright.Locator,
): Promise<void> => {
  const [childRectangle, parentRectangle] = await Promise.all([
    rectangleOf(child),
    rectangleOf(parent),
  ]);
  expect(childRectangle.left).toBeGreaterThanOrEqual(
    parentRectangle.left - geometryTolerance,
  );
  expect(childRectangle.right).toBeLessThanOrEqual(
    parentRectangle.right + geometryTolerance,
  );
  expect(childRectangle.width).toBeLessThanOrEqual(
    parentRectangle.width + geometryTolerance,
  );
};

/** A control reached with the keyboard shows an outline of at least 2px. */
export const expectKeyboardFocus = async (
  page: playwright.Page,
  control: playwright.Locator,
): Promise<void> => {
  await control.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(control).toBeFocused();
  const focus = await control.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      style: style.outlineStyle,
      width: Number.parseFloat(style.outlineWidth),
    };
  });
  expect(focus.style).not.toBe('none');
  expect(focus.width).toBeGreaterThanOrEqual(focusOutlineMinimum);
};

/** Whether the page scrolls sideways. */
export const scrollsSideways = (page: playwright.Page): Promise<boolean> =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );
