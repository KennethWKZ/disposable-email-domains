import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isAllowlisted } from "../client/provider-allowlist";
import { DisposableEmailSyncManager, OWN_BLOCKLIST } from "./sync-manager";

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
    const manager = new DisposableEmailSyncManager({
      outputPath,
      enableBackup: false,
      blocklist: new Set(),
    });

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

  it("adds the own blocklist that no source lists, and the allowlist still wins", async () => {
    const manager = new DisposableEmailSyncManager({
      outputPath,
      enableBackup: false,
      blocklist: new Set(["sslip.io", "gmail.com"]),
    });

    const result = await manager.sync([
      { name: "a", type: "raw", url: "https://example.test/a.txt", blocklist_files: ["a.txt"] },
    ]);

    const written = readFileSync(join(outputPath, "domains.txt"), "utf-8").trim().split("\n");
    expect(written).toEqual(["guerrillamail.com", "mailinator.com", "sslip.io"]);
    expect([...result.domains].sort()).toEqual(written);
  });
});

describe("configs/blocklist.txt", () => {
  it("lists the wildcard DNS roots", () => {
    for (const domain of ["sslip.io", "nip.io", "traefik.me", "duckdns.org", "dedyn.io"]) {
      expect(OWN_BLOCKLIST.has(domain)).toBe(true);
    }
  });

  it("holds only valid domains that the allowlist does not cover", () => {
    const valid = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;
    for (const domain of OWN_BLOCKLIST) {
      expect(domain).toMatch(valid);
      expect(isAllowlisted(domain)).toBe(false);
    }
  });
});
