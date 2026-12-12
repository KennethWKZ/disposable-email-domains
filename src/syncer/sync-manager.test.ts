import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DisposableEmailSyncManager } from "./sync-manager";

describe("DisposableEmailSyncManager allowlist", () => {
  let outputPath: string;

  beforeEach(() => {
    outputPath = mkdtempSync(join(tmpdir(), "sync-manager-"));
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            ["mailinator.com", "gmail.com", "Outlook.com", "vip.qq.com", "guerrillamail.com"].join(
              "\n",
            ),
          ),
      ),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    rmSync(outputPath, { recursive: true, force: true });
  });

  it("removes allowlisted providers after every source is merged", async () => {
    const manager = new DisposableEmailSyncManager({ outputPath, enableBackup: false });

    const result = await manager.sync([
      { name: "a", type: "raw", url: "https://example.test/a.txt", blocklist_files: ["a.txt"] },
      { name: "b", type: "raw", url: "https://example.test/b.txt", blocklist_files: ["b.txt"] },
    ]);

    const written = readFileSync(join(outputPath, "domains.txt"), "utf-8").trim().split("\n");
    const json = JSON.parse(readFileSync(join(outputPath, "domains.json"), "utf-8"));
    const stats = JSON.parse(readFileSync(join(outputPath, "stats.json"), "utf-8"));

    expect(written).toEqual(["guerrillamail.com", "mailinator.com"]);
    expect(json.map((entry: { domain: string }) => entry.domain).sort()).toEqual(written);
    expect([...result.domains].sort()).toEqual(written);
    expect(stats.allowlistedDomains).toBe(3);
    expect(stats.uniqueDomains).toBe(2);
  });
});
