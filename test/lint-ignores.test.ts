import { readFile } from "node:fs/promises";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

// ESLint's flat config never reads .gitignore, so every generated directory has
// to be named in both places. This derives one probe per .gitignore directory
// pattern, so an entry added there and not in eslint.config.js fails here.
async function probes(): Promise<string[]> {
  const gitignore = await readFile(".gitignore", "utf8");
  return gitignore
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.endsWith("/") && !line.startsWith("#"))
    .map((line) => {
      const directory = line.replaceAll("*", "x").replace(/^\/|\/$/g, "");
      // A pattern with no inner slash matches at any depth.
      const anchored = line.startsWith("/") || directory.includes("/");
      return `${anchored ? "" : "nested/deeper/"}${directory}/bundle.js`;
    });
}

describe("lint ignores", () => {
  const eslint = new ESLint();

  it("skips every generated directory .gitignore names", async () => {
    const paths = await probes();
    expect(paths).toContain("nested/deeper/dist/bundle.js");

    const linted = [];
    for (const path of paths) {
      if (!(await eslint.isPathIgnored(path))) linted.push(path);
    }
    expect(linted).toEqual([]);
  });

  it("still lints the sources", async () => {
    expect(await eslint.isPathIgnored("src/index.ts")).toBe(false);
    expect(await eslint.isPathIgnored("test/index.test.ts")).toBe(false);
  });
});
