import { notFound } from "next/navigation";

// Test-only (P0-14, D-032): a page that fails while rendering on the
// server, so the end-to-end tests can check the error page a visitor gets,
// in the frame of every page, with no details. `next.config.ts` makes
// `.e2e.ts` files routes only in builds for those tests, never on Vercel,
// so this code is never deployed. A `.ts` file because only those are
// built; it renders no markup.

export default function ServerErrorTestPage(): never {
  // A second guard in case this file ever reached a Vercel build.
  if (process.env.VERCEL) {
    notFound();
  }
  throw new Error("Test page error with a secret detail");
}
