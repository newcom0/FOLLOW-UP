// The "200" rules of public/_redirects, read the way Cloudflare Pages reads them: the first rule that matches wins, and
// the rules come BEFORE the files, so a rule also hides a file that exists at that very address. Used by the local
// server (serve-static.mjs) and its test (tests/unit/address-rules.test.ts).

/** The rules of a _redirects file. ":name" is one part of the address; "*" is the rest (":splat" in the target). */
export function readRules(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => line.split(/\s+/))
    .filter(([, , status]) => status === "200")
    .map(([from, to]) => {
      const pattern = from
        .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
        .replace(/:([a-z]+)/gi, "(?<$1>[^/]+)")
        .replace("*", "(?<splat>.*)");
      return { re: new RegExp(`^${pattern}/?$`), to };
    });
}

/** The address whose file is served for `path`: by the first rule that matches, else its own. */
export function servedAddress(rules, path) {
  for (const { re, to } of rules) {
    const found = re.exec(path);
    if (found) return to.replace(/:([a-z]+)/gi, (_, name) => found.groups?.[name] ?? "");
  }
  return path;
}
