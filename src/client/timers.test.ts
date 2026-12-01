import { spawnSync } from "node:child_process";
import * as path from "node:path";
import { describe, expect, it } from "vitest";

const CLIENT = path.resolve(import.meta.dirname, "index.ts");

describe("cache cleanup timers", () => {
  it("let a script that builds the client exit on its own", () => {
    const script = [
      `const { DisposableEmailChecker, DnsResolver, SmtpValidator } = await import(${JSON.stringify(CLIENT)});`,
      "new DisposableEmailChecker();",
      "new DnsResolver();",
      "new SmtpValidator();",
      "console.log('built');",
    ].join("\n");
    const run = spawnSync("bun", ["-e", script], {
      encoding: "utf8",
      timeout: 15_000,
      killSignal: "SIGKILL",
    });
    expect(run.signal, `still running after 15s:\n${run.stderr}`).toBeNull();
    expect(run.status, run.stderr).toBe(0);
    expect(run.stdout).toContain("built");
  });
});
