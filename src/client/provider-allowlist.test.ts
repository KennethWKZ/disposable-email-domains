import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DataLoader } from "./data-loader";
import { DisposableEmailChecker } from "./disposable-email-checker";
import { PROVIDER_ALLOWLIST, isAllowlisted, parseDomainList } from "./provider-allowlist";

const REQUIRED_PROVIDERS = [
  "gmail.com",
  "prodigy.net.mx",
  "bigpond.net",
  "ybb.ne.jp",
  "mailo.com",
  "ukr.net",
  "33mail.com",
  "time.net.my",
  "student.usm.my",
  "e.ntu.edu.sg",
  "brunet.bn",
  "xtra.co.nz",
  "ox.ac.uk",
  "yahoo.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "proton.me",
  "tuta.io",
  "163.com",
  "126.com",
  "icloud.com",
  "qq.com",
  // Microsoft country domains
  "hotmail.dk",
  "hotmail.co.in",
  "outlook.com.br",
  "outlook.ie",
  "live.co.kr",
  "windowslive.com",
  // Privacy relays
  "privaterelay.appleid.com",
  "duck.com",
  "simplelogin.com",
  "passmail.com",
  "mozmail.com",
  // Education
  "nus.edu.sg",
  "um.edu.my",
  "1utar.my",
  // National providers
  "hush.com",
  "o2.pl",
  "onet.pl",
  "mailfence.com",
  "seznam.cz",
];

// Lookalikes and throwaways the sources list that share a provider's first label or an academic suffix.
// Dead or company-only domains taken off the allowlist: never allowlisted, whether or not a source lists them.
const NOT_PROVIDERS = ["tm.net.my", "streamyx.com", "sify.com"];

const LOOKALIKES = [
  "live.cm",
  "mailo.icu",
  "outlook.tw",
  "outlook.sbs",
  "hotmail.work",
  "yahoo.io.vn",
  "temp-mail.edu.kg",
  "1mail.edu.pl",
];

const repoFile = (path: string) => join(__dirname, "..", "..", path);

describe("provider allowlist", () => {
  it("is the parsed configs/allowlist.txt", () => {
    const fromFile = parseDomainList(readFileSync(repoFile("configs/allowlist.txt"), "utf-8"));
    expect([...PROVIDER_ALLOWLIST].sort()).toEqual([...fromFile].sort());
  });

  it("holds only lowercase domains", () => {
    for (const domain of PROVIDER_ALLOWLIST) {
      expect(domain).toMatch(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/);
    }
  });

  it.each(REQUIRED_PROVIDERS)("allows %s", (domain) => {
    expect(isAllowlisted(domain)).toBe(true);
  });

  it.each(NOT_PROVIDERS)("does not allow %s", (domain) => {
    expect(isAllowlisted(domain)).toBe(false);
  });

  it.each(LOOKALIKES)("does not allow the lookalike %s", (domain) => {
    expect(isAllowlisted(domain)).toBe(false);
  });

  it("matches a listed domain and its subdomains only", () => {
    expect(isAllowlisted("Gmail.com")).toBe(true);
    expect(isAllowlisted("vip.qq.com")).toBe(true);
    expect(isAllowlisted("mailinator.com")).toBe(false);
    expect(isAllowlisted("notgmail.com")).toBe(false);
    expect(isAllowlisted("gmail.com.evil.example")).toBe(false);
  });
});

describe("published data/domains.txt", () => {
  const published = readFileSync(repoFile("data/domains.txt"), "utf-8")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  it("contains no allowlisted provider or subdomain of one", () => {
    expect(published.filter((domain) => isAllowlisted(domain))).toEqual([]);
  });

  it("still contains known disposable domains", () => {
    expect(published).toContain("mailinator.com");
    expect(published).toContain("guerrillamail.com");
    expect(published).toEqual(expect.arrayContaining(LOOKALIKES));
  });
});

describe("client with a stale domains file", () => {
  let dir: string;
  let dataPath: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "provider-allowlist-"));
    dataPath = join(dir, "domains.txt");
    writeFileSync(dataPath, ["mailinator.com", ...REQUIRED_PROVIDERS, "vip.163.com"].join("\n"));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("drops allowlisted providers while loading", async () => {
    const domains = await new DataLoader().loadDisposableDomains(dataPath, "http://unused", false);
    expect([...domains]).toEqual(["mailinator.com"]);
  });

  it.each(["hash", "trie", "bloom", "hybrid"] as const)(
    "never flags an allowlisted provider (%s index, no trusted domains)",
    async (indexingStrategy) => {
      const checker = new DisposableEmailChecker({
        localDataPath: dataPath,
        allowlistPath: join(dir, "missing-allowlist.txt"),
        blacklistPath: join(dir, "missing-blacklist.txt"),
        trustedDomains: [],
        indexingStrategy,
        enableCaching: false,
      });

      for (const domain of [...REQUIRED_PROVIDERS, "vip.163.com", "mail.yahoo.com"]) {
        const result = await checker.checkEmail(`someone@${domain}`);
        expect(result.isDisposable, domain).toBe(false);
        expect(result.isAllowed, domain).toBe(true);
      }

      const disposable = await checker.checkEmail("someone@mailinator.com");
      expect(disposable.isDisposable).toBe(true);
    },
  );

  it.each(["hash", "trie", "bloom", "hybrid"] as const)(
    "flags every subdomain of a listed root (%s index)",
    async (indexingStrategy) => {
      const checker = new DisposableEmailChecker({
        localDataPath: dataPath,
        allowlistPath: join(dir, "missing-allowlist.txt"),
        blacklistPath: join(dir, "missing-blacklist.txt"),
        trustedDomains: [],
        indexingStrategy,
        enableCaching: false,
      });

      for (const domain of ["x.mailinator.com", "a.192.0.2.1.mailinator.com"]) {
        const result = await checker.checkEmail(`someone@${domain}`);
        expect(result.isDisposable, domain).toBe(true);
      }
      for (const domain of ["notmailinator.com", "mailinator.com.example"]) {
        const result = await checker.checkEmail(`someone@${domain}`);
        expect(result.isDisposable, domain).toBe(false);
      }
    },
  );
});
