import { connection } from "next/server";

import {
  buildSecurityTxt,
  readSecurityTxtConfig,
} from "@/server/security/security-txt";

// One day in browsers and shared caches; Expires stays at least 29 days
// ahead, so a cached copy is never stale.
const CACHE_CONTROL = "public, max-age=86400";

export async function GET(): Promise<Response> {
  // Build the file per request: one built at build time would keep its
  // Expires date until the next deploy.
  await connection();

  const config = readSecurityTxtConfig({
    // Read per request.
    contact: process.env.SECURITY_TXT_CONTACT,
    // Next.js writes NEXT_PUBLIC_ values into the code at build time, server
    // code included, so Canonical (and whether the file exists) comes from
    // the value set when the app was built; changing it needs a redeploy.
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
  });
  if (config === null) {
    return new Response(null, { status: 404 });
  }

  return new Response(buildSecurityTxt(config, new Date()), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": CACHE_CONTROL,
    },
  });
}
