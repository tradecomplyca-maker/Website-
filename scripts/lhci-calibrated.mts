// Runs Lighthouse CI (lighthouserc.yml) with the CPU slowdown calibrated to
// this machine (D-036). Lighthouse's default 4x turns a high-end desktop
// (benchmarkIndex 1500 to 2000) into a mid-tier phone; on a faster or slower
// host the same 4x emulates a different phone, so the budgets would depend on
// which machine CI hands out. One short calibration run reads this machine's
// benchmarkIndex, and the measured runs use the multiplier that brings it to
// the phone the 4x default aims at. Node runs this file as TypeScript.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

// Lighthouse's default 4x applied to the middle of the high-end desktop
// range (1750 / 4): its mid-tier phone, inside that class's 125 to 800.
export const TARGET_BENCHMARK_INDEX = 437.5;
// Lighthouse's throttling guide gives 2x to 10x from a desktop to a mid-tier
// phone; the bounds are a little wider so an unusually fast or slow runner
// still lands near the target.
export const MIN_MULTIPLIER = 1;
export const MAX_MULTIPLIER = 12;
const OUTPUT_DIR = ".lighthouseci";

// The multiplier, rounded to hundredths, that slows a machine with this
// benchmarkIndex down to the target phone.
export function slowdownFor(benchmarkIndex: number): number {
  if (!Number.isFinite(benchmarkIndex) || benchmarkIndex <= 0) {
    throw new RangeError("benchmarkIndex must be a positive number");
  }
  const multiplier = benchmarkIndex / TARGET_BENCHMARK_INDEX;
  const bounded = Math.min(
    MAX_MULTIPLIER,
    Math.max(MIN_MULTIPLIER, multiplier),
  );
  return Math.round(bounded * 100) / 100;
}

function lhci(args: string[], env: Record<string, string> = {}): void {
  const result = spawnSync("npx", ["--no-install", "lhci", ...args], {
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function measuredBenchmarkIndex(): number {
  const report = readdirSync(OUTPUT_DIR).find(
    (name) => name.startsWith("lhr-") && name.endsWith(".json"),
  );
  if (report === undefined) {
    throw new Error("The calibration run wrote no report.");
  }
  const parsed: unknown = JSON.parse(
    readFileSync(path.join(OUTPUT_DIR, report), "utf8"),
  );
  const environment =
    typeof parsed === "object" && parsed !== null && "environment" in parsed
      ? parsed.environment
      : undefined;
  const benchmarkIndex =
    typeof environment === "object" &&
    environment !== null &&
    "benchmarkIndex" in environment
      ? environment.benchmarkIndex
      : undefined;
  if (typeof benchmarkIndex !== "number") {
    throw new Error("The calibration run reported no benchmarkIndex.");
  }
  return benchmarkIndex;
}

function main(): void {
  rmSync(OUTPUT_DIR, { recursive: true, force: true });
  lhci(["collect", "--numberOfRuns=1"]);
  const benchmarkIndex = measuredBenchmarkIndex();
  const multiplier = slowdownFor(benchmarkIndex);
  rmSync(OUTPUT_DIR, { recursive: true, force: true });
  console.log(
    `Calibration: benchmarkIndex ${Math.round(benchmarkIndex)}, cpuSlowdownMultiplier ${multiplier}`,
  );
  // lhci merges LHCI_* variables into lighthouserc.yml's settings; a flag
  // such as --collect.settings.throttling.cpuSlowdownMultiplier is ignored.
  lhci(["autorun"], {
    LHCI_COLLECT__SETTINGS__THROTTLING__CPU_SLOWDOWN_MULTIPLIER:
      String(multiplier),
  });
}

// Runs only as a script; the unit test imports slowdownFor.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main();
}
