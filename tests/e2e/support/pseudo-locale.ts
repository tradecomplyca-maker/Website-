import type { Page } from "@playwright/test";

import { pseudoLocalizeText } from "../../../src/lib/pseudo-locale";

/**
 * Turns the text of the rendered page into the pseudo-locale, about 35%
 * longer (src/lib/pseudo-locale.ts), so the layout check can run against
 * long translations before any exist. Text marked `translate="no"`, code
 * inside <script> and <style>, and form values stay as they are.
 *
 * A stand-in until P0-13: once next-intl serves the `en-XA` locale, page
 * tests visit the pseudo-localized pages instead, which also lengthens
 * attributes and messages that aren't on screen yet. Returns how many
 * pieces of text changed.
 */
export async function applyPseudoLocale(page: Page): Promise<number> {
  const nodes = await page.evaluateHandle(() => {
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    const found: Text[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (
        node instanceof Text &&
        /\S/.test(node.data) &&
        !node.parentElement?.closest(
          'script, style, template, noscript, textarea, [translate="no"]',
        )
      ) {
        found.push(node);
      }
    }
    return found;
  });
  const placeholders = await page.evaluateHandle(() => [
    ...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
      'input[placeholder]:not([translate="no"]), textarea[placeholder]:not([translate="no"])',
    ),
  ]);

  const texts = await nodes.evaluate((list) => list.map((node) => node.data));
  await nodes.evaluate(
    (list, values) =>
      list.forEach((node, index) => {
        node.data = values[index] ?? node.data;
      }),
    texts.map(pseudoLocalizeText),
  );
  const hints = await placeholders.evaluate((list) =>
    list.map((field) => field.placeholder),
  );
  await placeholders.evaluate(
    (list, values) =>
      list.forEach((field, index) => {
        field.placeholder = values[index] ?? field.placeholder;
      }),
    hints.map(pseudoLocalizeText),
  );

  await nodes.dispose();
  await placeholders.dispose();
  return texts.length + hints.length;
}
