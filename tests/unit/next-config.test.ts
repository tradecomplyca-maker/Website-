import { describe, expect, it } from "vitest";

import nextConfig from "../../next.config";

describe("next.config", () => {
  it("does not send an X-Powered-By header", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});
