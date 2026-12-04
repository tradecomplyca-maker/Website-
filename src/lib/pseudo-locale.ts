// Pseudo-localization (P0-18, D-026): every message turned into accented,
// bracketed text that is about 35% longer than the English, so layouts are
// tested against long translations before any exist. "Buy now" becomes
// "[Bûý ñöw on]": the brackets show where text is cut off, the accents test
// that marks above and below letters aren't clipped, and English text that
// stays plain was never translated (hard-coded).
//
// P0-13 registers it as the `en-XA` locale, with messages made from
// `en.json` by pseudoLocalizeMessages(), in test and preview builds only
// (src/i18n/locales.ts, D-031): never served to real users, listed in the
// language picker, the sitemap or hreflang links. Pages are tested at
// /en-XA/...; tests/e2e/support/pseudo-locale.ts still applies it to the
// text of the dev-only /dev/ui gallery, which has no locale.

/** The locale code for pseudo-localized messages (Android and Chrome use it too). */
export const PSEUDO_LOCALE = "en-XA";

/** Each piece of text grows by this share of its length, rounded up. */
export const PSEUDO_EXPANSION_PERCENT = 35;

// Accented forms from Latin-1 only, so the self-hosted Inter Latin subset
// (src/styles/fonts.ts) draws them and the extra length is measured in the
// real font. Each letter in PLAIN becomes the letter at the same place in
// ACCENTED.
const PLAIN = "ACDEINOUYacdeinouy";
const ACCENTED = "ÅÇÐÉÎÑÖÛÝåçðéîñöûý";

// Padding is words, not one long run, so lines still break between words
// as a real translation's would.
const FILLER = " one two three four five six seven eight nine ten";

function accent(text: string): string {
  return Array.from(text, (character) => {
    const index = PLAIN.indexOf(character);
    return index === -1 ? character : ACCENTED.charAt(index);
  }).join("");
}

function hasUnaccentedLetter(text: string): boolean {
  return Array.from(text).some((character) => PLAIN.includes(character));
}

/** How many characters a piece of text grows by; integer math, rounded up. */
export function expansionFor(text: string): number {
  if (!/\S/.test(text)) return 0;
  return Math.floor((text.length * PSEUDO_EXPANSION_PERCENT + 99) / 100);
}

/**
 * `length` characters of filler words. It never ends in a space, which a
 * browser would collapse at the end of a line: the space is skipped and the
 * next letter taken instead ("on" for 1 is "o", for 5 " onet").
 */
function padding(length: number): string {
  const words = FILLER.repeat(Math.ceil(length / FILLER.length) + 2);
  const cut = words.slice(0, length);
  return cut.endsWith(" ") ? cut.slice(0, -1) + words.charAt(length) : cut;
}

/**
 * True when the text inside a pair of brackets is already pseudo-localized:
 * no letter left to accent before a filler suffix of exactly the length the
 * rest calls for. Only asked of bracketed text, the mark every result
 * carries, because short English words such as "Go" or "Two" look the same
 * (a letter it doesn't accent, then an "o"). Makes every function here
 * idempotent, so running it twice doesn't grow the text again.
 */
function isPseudoText(text: string): boolean {
  for (let length = 0; length <= text.length; length++) {
    const base = text.slice(0, text.length - length);
    if (
      expansionFor(base) === length &&
      text.endsWith(padding(length)) &&
      !hasUnaccentedLetter(base)
    ) {
      return true;
    }
  }
  return false;
}

// ---- ICU messages ---------------------------------------------------------

/** Text is translated; verbatim parts (arguments, tags, `#`, quoted text) are kept as they are. */
type Part =
  | { readonly type: "text"; readonly value: string }
  | { readonly type: "verbatim"; readonly value: string }
  | {
      readonly type: "choice";
      readonly head: string;
      readonly branches: readonly {
        readonly prefix: string;
        readonly parts: readonly Part[];
      }[];
      readonly tail: string;
    };

const CHOICE_TYPES = new Set(["plural", "selectordinal", "select"]);

/**
 * A parser for the ICU message syntax next-intl uses: `{name}`,
 * `{n, number}`, `{n, plural, one {# item} other {# items}}`, `select`,
 * `selectordinal`, rich-text tags such as `<b>…</b>` and `<br/>`, and
 * apostrophe quoting (`''` is an apostrophe; `'{'` is a literal brace).
 */
class MessageParser {
  private index = 0;

  constructor(private readonly source: string) {}

  parse(): Part[] {
    const parts = this.message(false, false);
    if (this.index < this.source.length) throw this.error("unmatched }");
    return parts;
  }

  private error(problem: string): Error {
    return new Error(
      `Invalid ICU message (${problem} at ${this.index}): ${JSON.stringify(this.source)}`,
    );
  }

  private peek(offset = 0): string {
    return this.source.charAt(this.index + offset);
  }

  private message(nested: boolean, inPlural: boolean): Part[] {
    const parts: Part[] = [];
    let text = "";
    const flush = () => {
      if (text) parts.push({ type: "text", value: text });
      text = "";
    };
    while (this.index < this.source.length) {
      const character = this.peek();
      if (character === "}") {
        if (nested) break;
        throw this.error("unmatched }");
      }
      if (character === "{") {
        flush();
        parts.push(this.argument(inPlural));
      } else if (character === "#" && inPlural) {
        flush();
        parts.push({ type: "verbatim", value: "#" });
        this.index++;
      } else if (
        character === "<" &&
        /^<\/?[A-Za-z]/.test(this.source.slice(this.index, this.index + 3))
      ) {
        flush();
        parts.push({ type: "verbatim", value: this.tag() });
      } else if (character === "'") {
        const quoted = this.quote(inPlural);
        if (quoted.literal) {
          flush();
          parts.push({ type: "verbatim", value: quoted.value });
        } else {
          text += quoted.value;
        }
      } else {
        text += character;
        this.index++;
      }
    }
    flush();
    return parts;
  }

  private tag(): string {
    const match = /^<\/?[A-Za-z][\w-]*\s*\/?>/.exec(
      this.source.slice(this.index),
    );
    if (match === null) throw this.error("unclosed tag");
    this.index += match[0].length;
    return match[0];
  }

  /** An apostrophe: an escaped one (`''`), quoted literal text, or itself. */
  private quote(inPlural: boolean): { literal: boolean; value: string } {
    const next = this.peek(1);
    if (next === "'") {
      this.index += 2;
      return { literal: false, value: "''" };
    }
    if ("{}<>".includes(next) || (inPlural && next === "#")) {
      const start = this.index;
      this.index++;
      while (this.index < this.source.length) {
        if (this.peek() === "'") {
          if (this.peek(1) === "'") {
            this.index += 2;
            continue;
          }
          this.index++;
          return { literal: true, value: this.source.slice(start, this.index) };
        }
        this.index++;
      }
      return { literal: true, value: this.source.slice(start) };
    }
    this.index++;
    return { literal: false, value: "'" };
  }

  private readUntil(stops: string): string {
    const start = this.index;
    while (this.index < this.source.length && !stops.includes(this.peek())) {
      this.index++;
    }
    if (this.index >= this.source.length) throw this.error("unclosed {");
    return this.source.slice(start, this.index);
  }

  private skipSpace(): void {
    while (/\s/.test(this.peek())) this.index++;
  }

  private argument(inPlural: boolean): Part {
    const start = this.index;
    this.index++; // {
    if (!/^\s*[^\s{}#<>',]+\s*$/.test(this.readUntil(",}"))) {
      throw this.error("missing argument name");
    }
    if (this.peek() === "}") {
      this.index++;
      return { type: "verbatim", value: this.source.slice(start, this.index) };
    }
    this.index++; // ,
    const type = this.readUntil(",}").trim();
    if (!CHOICE_TYPES.has(type)) {
      // A formatted argument such as {n, number} or {d, date, short}: kept
      // whole, styles included.
      this.skipStyle();
      return { type: "verbatim", value: this.source.slice(start, this.index) };
    }
    if (this.peek() !== ",") throw this.error(`${type} needs options`);
    this.index++; // ,
    this.skipSpace();
    const offset = /^offset:\s*\d+/.exec(this.source.slice(this.index));
    if (offset) this.index += offset[0].length;
    const head = this.source.slice(start, this.index);

    // Each option: its selector, such as `one` or `=0`, then its message in
    // braces. A select inside a plural keeps the plural's `#`.
    const branches: { prefix: string; parts: Part[] }[] = [];
    const selectors: string[] = [];
    const branchesArePlural = type === "select" ? inPlural : true;
    let tailStart = this.index;
    for (;;) {
      tailStart = this.index;
      this.skipSpace();
      if (this.peek() === "}") break;
      const selector = this.readUntil("{} \t\n\r");
      this.skipSpace();
      if (!selector || this.peek() !== "{") {
        throw this.error(`no message for option ${JSON.stringify(selector)}`);
      }
      this.index++; // {
      const prefix = this.source.slice(tailStart, this.index);
      const parts = this.message(true, branchesArePlural);
      if (this.peek() !== "}") throw this.error("unclosed {");
      this.index++; // }
      selectors.push(selector);
      branches.push({ prefix, parts });
    }
    if (!selectors.includes("other")) {
      throw this.error(`${type} needs an "other" option`);
    }
    this.index++; // }
    return {
      type: "choice",
      head,
      branches,
      tail: this.source.slice(tailStart, this.index),
    };
  }

  /** Moves past a formatted argument's style to its closing brace. */
  private skipStyle(): void {
    let depth = 1;
    while (this.index < this.source.length) {
      const character = this.peek();
      if (character === "'") {
        this.quote(false);
        continue;
      }
      if (character === "{") depth++;
      if (character === "}") depth--;
      this.index++;
      if (depth === 0) return;
    }
    throw this.error("unclosed {");
  }
}

function textOf(parts: readonly Part[]): string {
  return parts.map((part) => (part.type === "text" ? part.value : "")).join("");
}

/**
 * One level of a message, the top or one option of a plural or select: its
 * text accented and padded at the end. Each option grows on its own,
 * because only one of them shows at a time. Inside a message that is
 * already pseudo-localized (`translated`), a level that already is stays as
 * it is.
 */
function renderLevel(parts: readonly Part[], translated: boolean): string {
  const text = textOf(parts);
  const done = translated && isPseudoText(text);
  const rendered = parts
    .map((part) => {
      if (part.type === "text") return done ? part.value : accent(part.value);
      if (part.type === "verbatim") return part.value;
      const branches = part.branches
        .map(
          (branch) =>
            `${branch.prefix}${renderLevel(branch.parts, translated)}}`,
        )
        .join("");
      return `${part.head}${branches}${part.tail}`;
    })
    .join("");
  return done ? rendered : rendered + padding(expansionFor(text));
}

/** The message without its outer brackets, if they are there. */
function unwrap(parts: readonly Part[]): Part[] | null {
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (first?.type !== "text" || last?.type !== "text") return null;
  if (!first.value.startsWith("[") || !last.value.endsWith("]")) return null;
  if (parts.length === 1) {
    return first.value.length < 2
      ? null
      : [{ type: "text", value: first.value.slice(1, -1) }];
  }
  return [
    { type: "text", value: first.value.slice(1) },
    ...parts.slice(1, -1),
    { type: "text", value: last.value.slice(0, -1) },
  ];
}

/**
 * Pseudo-localizes one ICU message: accents its letters, makes each piece
 * of text about 35% longer, and brackets it. Arguments, plural and select
 * keywords, `#`, tags and quoted text are kept exactly, so the result is a
 * valid message with the same arguments. Already pseudo-localized messages
 * come back unchanged. Throws on a message that isn't valid ICU syntax, as
 * next-intl would.
 */
export function pseudoLocalize(message: string): string {
  const parts = new MessageParser(message).parse();
  if (parts.length === 0) return message;
  // Only a bracketed message can be one this function already made.
  const unwrapped = unwrap(parts);
  if (unwrapped !== null && isPseudoText(textOf(unwrapped))) {
    return `[${renderLevel(unwrapped, true)}]`;
  }
  return `[${renderLevel(parts, false)}]`;
}

/**
 * Pseudo-localizes plain text, such as the text of a rendered page, where
 * braces and apostrophes are just characters. Surrounding whitespace stays
 * outside the brackets so words don't run together.
 */
export function pseudoLocalizeText(text: string): string {
  const match = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
  const [, leading = "", core = "", trailing = ""] = match ?? [];
  if (!core) return text;
  if (
    core.length >= 2 &&
    core.startsWith("[") &&
    core.endsWith("]") &&
    isPseudoText(core.slice(1, -1))
  ) {
    return text;
  }
  return `${leading}[${accent(core)}${padding(expansionFor(core))}]${trailing}`;
}

/** A messages file: message strings, nested by namespace (as `en.json`). */
export interface Messages {
  readonly [key: string]: string | Messages;
}

/**
 * Pseudo-localizes every message in a messages object, keeping its keys, so
 * the result has the same shape as the input (`typeof en.json` stays typed).
 */
export function pseudoLocalizeMessages<T extends Messages>(messages: T): T {
  // Object.fromEntries can't carry T's keys through, but every key is kept
  // and every string stays a string, nested objects included.
  return Object.fromEntries(
    Object.entries(messages).map(([key, value]) => [
      key,
      typeof value === "string"
        ? pseudoLocalize(value)
        : pseudoLocalizeMessages(value),
    ]),
  ) as T;
}
