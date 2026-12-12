import allowlistText from "../../configs/allowlist.txt" with { type: "text" };

/**
 * Parse a domain list file: one domain per line, `#` comments and blank lines ignored.
 */
export function parseDomainList(text: string): Set<string> {
  const domains = new Set<string>();
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim().toLowerCase();
    if (line && !line.startsWith("#")) {
      domains.add(line);
    }
  }
  return domains;
}

/**
 * Real email providers that are never disposable (configs/allowlist.txt, inlined at build time).
 */
export const PROVIDER_ALLOWLIST: ReadonlySet<string> = parseDomainList(allowlistText);

/**
 * True when the domain, or any parent domain of it, is in the allowlist.
 */
export function isAllowlisted(
  domain: string,
  allowlist: ReadonlySet<string> = PROVIDER_ALLOWLIST,
): boolean {
  let candidate = domain.trim().toLowerCase();
  while (candidate) {
    if (allowlist.has(candidate)) {
      return true;
    }
    const dotIndex = candidate.indexOf(".");
    if (dotIndex === -1) {
      return false;
    }
    candidate = candidate.slice(dotIndex + 1);
  }
  return false;
}
