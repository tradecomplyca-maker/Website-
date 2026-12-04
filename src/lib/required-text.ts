/**
 * Returns `text`, or throws if it is empty or only white space.
 *
 * UI components take every visible and accessible string as a prop (the
 * translations come from next-intl, P0-13). Where a string is the only name
 * a screen reader gets, such as an icon button's label, an empty one would
 * leave the control unnamed, so the component fails loudly instead, in
 * development and in the tests, before the page ships.
 */
export function requireText(text: string, description: string): string {
  if (text.trim() === "") {
    throw new Error(
      `${description} is empty. It is what screen readers announce, so pass the translated text.`,
    );
  }
  return text;
}
