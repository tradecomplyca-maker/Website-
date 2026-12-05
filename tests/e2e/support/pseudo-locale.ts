import type { Page } from "@playwright/test";

import {
  PSEUDO_LOCALE,
  pseudoLocalizeText,
} from "../../../src/lib/pseudo-locale";

/**
 * The address of a page in the `en-XA` pseudo-locale, which test and
 * preview builds serve (P0-13, D-031): `/` is `/en-XA`, `/sell` is
 * `/en-XA/sell`. Page tests visit these, so every message, attribute and
 * title comes from next-intl already 35% longer.
 */
export function pseudoLocalePath(path: string): string {
  return path === "/" ? `/${PSEUDO_LOCALE}` : `/${PSEUDO_LOCALE}${path}`;
}

/**
 * Text on a pseudo-locale page that didn't come from the messages: what is
 * left of the page's text, its title and its `aria-label`, `alt`, `title`
 * and `placeholder` attributes once every bracketed, pseudo-localized
 * message is taken out, where a letter is still left. Text marked
 * `translate="no"` (code, names) is skipped. An empty list means every
 * string on the page went through the messages.
 */
export async function untranslatedText(page: Page): Promise<string[]> {
  const texts = await page.evaluate(() => {
    const skip = 'script, style, template, noscript, [translate="no"]';
    const pageText: string[] = [];
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node instanceof Text && !node.parentElement?.closest(skip)) {
        pageText.push(node.data);
      }
    }
    const attributes = [
      ...document.querySelectorAll(
        "[aria-label], [alt], [title], [placeholder]",
      ),
    ]
      .filter((element) => !element.closest(skip))
      .flatMap((element) =>
        ["aria-label", "alt", "title", "placeholder"].map(
          (name) => element.getAttribute(name) ?? "",
        ),
      );
    // A message with rich text spans several text nodes, so the page's text
    // is checked as one string, in document order.
    return [pageText.join(" "), document.title, ...attributes];
  });
  return texts
    .map((text) => {
      // Messages hold no brackets of their own, so taking out the innermost
      // pairs until none is left removes every message.
      let rest = text;
      for (let before = ""; before !== rest;) {
        before = rest;
        rest = rest.replace(/\[[^[\]]*\]/g, " ");
      }
      return rest.trim();
    })
    .filter((rest) => /\p{L}/u.test(rest));
}

/**
 * Turns the text of the rendered page into the pseudo-locale, about 35%
 * longer (src/lib/pseudo-locale.ts), so the layout check can run against
 * long translations. Text marked `translate="no"`, code inside <script> and
 * <style>, and form values stay as they are.
 *
 * Only for the dev-only /dev/ui gallery and the layout harness's injected
 * fixtures, which have no locale: pages are tested at their `en-XA` address
 * (pseudoLocalePath), which also lengthens attributes and messages that
 * aren't on screen yet. Returns how many pieces of text changed.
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
