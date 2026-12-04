import { describe, expect, it } from "vitest";

import {
  expansionFor,
  PSEUDO_LOCALE,
  pseudoLocalize,
  pseudoLocalizeMessages,
  pseudoLocalizeText,
} from "@/lib/pseudo-locale";

// Strings of the kinds the interface has: buttons, labels, sentences and a
// paragraph of help text.
const SAMPLES = [
  "OK",
  "Buy now",
  "Sign in",
  "Search listings",
  "Submit for review",
  "Refunds are possible within 14 days when an item is broken.",
  "Every listing is scanned for malware, leaked secrets and risky permissions before buyers can see it. Findings are explained in plain words, with the steps a seller can take to fix each one, and a new scan runs on every version.",
];

/** The text between the brackets, without the arguments and tags kept as they were. */
const inner = (message: string) => message.slice(1, -1);

describe("pseudoLocalizeText", () => {
  it("makes text 35% longer, rounded up, plus two brackets", () => {
    for (const sample of SAMPLES) {
      const result = pseudoLocalizeText(sample);
      const growth = inner(result).length / sample.length;

      expect(result.startsWith("[") && result.endsWith("]"), sample).toBe(true);
      expect(inner(result).length, sample).toBe(
        sample.length + Math.ceil((sample.length * 35) / 100),
      );
      expect(growth, sample).toBeGreaterThanOrEqual(1.35);
      expect(growth, sample).toBeLessThan(1.35 + 1 / sample.length);
    }
  });

  it("stays near 35% longer for long strings, brackets included", () => {
    for (const sample of SAMPLES.filter((text) => text.length >= 40)) {
      const ratio = pseudoLocalizeText(sample).length / sample.length;

      expect(ratio, sample).toBeGreaterThanOrEqual(1.35);
      expect(ratio, sample).toBeLessThanOrEqual(1.4);
    }
  });

  it("grows by the expansion for every length", () => {
    for (let length = 1; length <= 400; length++) {
      const sample = "a".repeat(length);
      const expected = Math.ceil((length * 35) / 100);

      expect(expansionFor(sample)).toBe(expected);
      expect(pseudoLocalizeText(sample).length).toBe(length + expected + 2);
    }
  });

  it("accents letters so untranslated text stands out", () => {
    expect(pseudoLocalizeText("Buy now")).toBe("[Bûý ñöw on]");
    expect(pseudoLocalizeText("ACDEINOUY")).toMatch(/^\[ÅÇÐÉÎÑÖÛÝ/);
    // Only the filler words after the translated text stay plain.
    expect(pseudoLocalizeText("Search listings").slice(1, 16)).not.toMatch(
      /[ACDEINOUYacdeinouy]/,
    );
  });

  it("only uses characters from the Latin-1 font subset", () => {
    for (const sample of SAMPLES) {
      for (const character of pseudoLocalizeText(sample)) {
        expect(character.codePointAt(0) ?? 0, character).toBeLessThanOrEqual(
          0xff,
        );
      }
    }
  });

  it("pads with words that never end in a space, which would collapse", () => {
    expect(pseudoLocalizeText("Submit for review")).toBe(
      "[Sûbmît för révîéw one t]",
    );
    // 5 characters of padding would be " one ": the space is skipped.
    expect(pseudoLocalizeText("Download now")).toBe("[Ðöwñlöåð ñöw onet]");
    // 1 character joins the last word.
    expect(pseudoLocalizeText("OK")).toBe("[ÖKo]");
  });

  it("keeps surrounding whitespace outside the brackets", () => {
    expect(pseudoLocalizeText("  Sell \n")).toBe("  [Séll o] \n");
    expect(pseudoLocalizeText(" \n\t")).toBe(" \n\t");
    expect(pseudoLocalizeText("")).toBe("");
  });

  it("is idempotent", () => {
    for (const sample of [...SAMPLES, "123", "[TV]", " $0 ", "Go", "Two"]) {
      const once = pseudoLocalizeText(sample);

      expect(pseudoLocalizeText(once), sample).toBe(once);
    }
  });

  it("pseudo-localizes short words that end in an o", () => {
    // Without brackets, nothing is already pseudo-localized.
    expect(pseudoLocalizeText("Go")).toBe("[Göo]");
    expect(pseudoLocalizeText("Pro")).toBe("[Prö o]");
    expect(pseudoLocalizeText("Two")).toBe("[Twö o]");
  });

  it("still pseudo-localizes source text that only looks bracketed", () => {
    expect(pseudoLocalizeText("[Beta]")).toBe("[[Bétå] on]");
    expect(pseudoLocalizeText("Pick one")).toBe("[Pîçk öñé on]");
  });
});

describe("pseudoLocalize (ICU messages)", () => {
  it("keeps simple and formatted arguments exactly", () => {
    expect(pseudoLocalize("Hello {name}")).toBe("[Héllö {name} on]");
    expect(pseudoLocalize("Total: {amount, number, ::currency/USD}")).toBe(
      "[Tötål: {amount, number, ::currency/USD} on]",
    );
    expect(pseudoLocalize("Updated {date, date, medium}")).toBe(
      "[Ûpðåtéð {date, date, medium} on]",
    );
  });

  it("pseudo-localizes each plural option on its own and keeps #", () => {
    const message =
      "{count, plural, =0 {No reviews} one {# review} other {# reviews}}";

    expect(pseudoLocalize(message)).toBe(
      "[{count, plural, =0 {Ñö révîéws one} one {# révîéw on} other {# révîéws on}}]",
    );
  });

  it("keeps offsets, selectordinal, select and nesting", () => {
    expect(
      pseudoLocalize(
        "{n, selectordinal, one {#st} two {#nd} few {#rd} other {#th}} place",
      ),
    ).toBe(
      "[{n, selectordinal, one {#sto} two {#ñðo} few {#rðo} other {#tho}} plåçé on]",
    );
    expect(
      pseudoLocalize(
        "{guests, plural, offset:1 =0 {Nobody} other {{host, select, team {Your team} other {{host}}} and # others}}",
      ),
    ).toBe(
      "[{guests, plural, offset:1 =0 {Ñöböðý on} other {{host, select, team {Ýöûr téåm one} other {{host}}} åñð # öthérs onet}}]",
    );
  });

  it("keeps rich-text tags and pseudo-localizes the text inside them", () => {
    expect(
      pseudoLocalize("Read the <link>refund policy</link> first.<br/>"),
    ).toBe("[Réåð thé <link>réfûñð pölîçý</link> fîrst.<br/> one two th]");
  });

  it("keeps apostrophes and quoted literal text", () => {
    expect(pseudoLocalize("Don''t miss it")).toBe("[Ðöñ''t mîss ît onet]");
    expect(pseudoLocalize("Use '{braces}' and it's fine")).toBe(
      "[Ûsé '{braces}' åñð ît's fîñé one tw]",
    );
  });

  it("keeps the arguments, tags and # of every message", () => {
    const syntax = (message: string) =>
      message.match(
        /\{[^{}\s,]+[,}]|<\/?\w+\/?>|#|plural|select\w*|offset:\d|=\d|\b(?:one|two|few|other)\s*\{/g,
      );
    const messages = [
      "Hello {name}",
      "{count, plural, =0 {No reviews} one {# review} other {# reviews}}",
      "Read the <link>refund policy</link> first.",
      "{seller} replied {when, date, short}",
    ];
    for (const message of messages) {
      expect(syntax(pseudoLocalize(message)), message).toEqual(syntax(message));
    }
  });

  it("pseudo-localizes short words that end in an o", () => {
    // "Go" looks like a vowel-free word plus one letter of filler; only a
    // bracketed message can already be pseudo-localized.
    expect(pseudoLocalize("Go")).toBe("[Göo]");
    expect(pseudoLocalize("Pro")).toBe("[Prö o]");
    expect(pseudoLocalize("Two")).toBe("[Twö o]");
    expect(pseudoLocalize("Who")).toBe("[Whö o]");
    expect(pseudoLocalize("{count, plural, one {Go} other {To}}")).toBe(
      "[{count, plural, one {Göo} other {Töo}}]",
    );
  });

  it("is idempotent", () => {
    const messages = [
      ...SAMPLES,
      "Go",
      "Pro",
      "{count, plural, one {Go} other {To}}",
      "Hello {name}",
      "{count, plural, =0 {No reviews} one {# review} other {# reviews}}",
      "Read the <link>refund policy</link> first.",
      "{name}",
    ];
    for (const message of messages) {
      const once = pseudoLocalize(message);

      expect(pseudoLocalize(once), message).toBe(once);
    }
  });

  it("leaves an empty message empty", () => {
    expect(pseudoLocalize("")).toBe("");
  });

  it("rejects messages that aren't valid ICU syntax", () => {
    for (const invalid of [
      "Hello {name",
      "Hello }",
      "{}",
      "{count, plural, one {# item}}",
      "{count, plural, one # item other {# items}}",
      "Read <link",
    ]) {
      expect(() => pseudoLocalize(invalid), invalid).toThrow(
        /Invalid ICU message/,
      );
    }
  });
});

describe("pseudoLocalizeMessages", () => {
  it("pseudo-localizes every message and keeps the keys and nesting", () => {
    expect(
      pseudoLocalizeMessages({
        cart: { title: "Cart", count: "{count, plural, other {# items}}" },
        buy: "Buy now",
      }),
    ).toEqual({
      cart: {
        title: "[Çårt o]",
        count: "[{count, plural, other {# îtéms on}}]",
      },
      buy: "[Bûý ñöw on]",
    });
  });

  it("is registered as en-XA", () => {
    expect(PSEUDO_LOCALE).toBe("en-XA");
  });
});
