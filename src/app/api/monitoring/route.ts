import { getMonitoringConfig } from "@/server/monitoring";
import { handleTunnelRequest } from "@/server/monitoring/tunnel";

// The browser's error reports, forwarded to Sentry (P0-09a, D-025). Only
// POST: Next.js answers other methods with 405. The proxy still adds the
// security headers.
export async function POST(request: Request): Promise<Response> {
  return handleTunnelRequest(request, getMonitoringConfig());
}
