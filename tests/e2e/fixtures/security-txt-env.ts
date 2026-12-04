// Settings the local test server is built and started with
// (playwright.config.ts), so the security.txt test reads a configured file.
// Reserved example names (RFC 2606), never a real address: the real contact
// and domain are owner decisions (P0-01, P0-02).
export const securityTxtTestEnv = {
  SECURITY_TXT_CONTACT: "mailto:security@example.com",
  NEXT_PUBLIC_SITE_URL: "https://example.com",
};
