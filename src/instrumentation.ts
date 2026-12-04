import type { Instrumentation } from "next";

import { reportRequestError, startMonitoring } from "@/server/monitoring";

// Server error monitoring (P0-09a, D-025). Next.js calls `register` once when
// a server process starts, in the Node.js and the edge runtime, and
// `onRequestError` for every error it catches while rendering a page or
// running a route handler, server action or the proxy.

export async function register(): Promise<void> {
  await startMonitoring();
}

export const onRequestError: Instrumentation.onRequestError = async (
  ...args
) => {
  await reportRequestError(...args);
};
