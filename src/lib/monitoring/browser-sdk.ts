// The browser's lazily loaded monitoring chunk (P0-09a, D-025): the two
// functions of the Sentry SDK that src/instrumentation-client.ts uses,
// imported by name so the bundler leaves the rest out, and the release.

import { parseRelease } from "./config";

export { captureException, init } from "@sentry/nextjs";

/**
 * The release the build wrote into the code (next.config.ts), read here and
 * not in src/instrumentation-client.ts. The commit changes with every deploy;
 * in the chunk every page loads, it would change that chunk's content hash
 * and file name, so returning visitors would download it again after each
 * deploy even when no browser code changed.
 */
export const release = parseRelease(process.env.MONITORING_RELEASE);
