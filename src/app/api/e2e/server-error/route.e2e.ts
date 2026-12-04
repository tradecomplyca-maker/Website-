// Test-only (P0-09a, D-025): a route handler that fails on purpose, so the
// end-to-end tests can check that server errors reach Sentry tagged and
// scrubbed. `next.config.ts` makes `.e2e.ts` files routes only in builds for
// those tests, never on Vercel, so this code is never deployed.

export function GET(request: Request): Response {
  // A second guard in case this file ever reached a Vercel build.
  if (process.env.VERCEL) {
    return new Response(null, { status: 404 });
  }
  // Request data in an error message, as careless code might write it: the
  // scrubber must remove it before the report leaves the server.
  const email = new URL(request.url).searchParams.get("email") ?? "";
  throw new Error(`Test server error for ${email}`);
}
