import { execFile } from "node:child_process";
import { lstat, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

// A source map that exists but cannot be read is a failure, not an absent map
// (design/20-contract.md, **C12** and **C28**). The fixtures make the map
// unreadable by putting a folder where the file belongs: reading it fails with
// something other than "not found" on every platform, where a permission change
// would not hold on Windows or when the suite runs as root.

const cli = join(process.cwd(), "src", "cli.ts");
// See test/json-source.test.ts for why the loader is resolved here rather than
// passed as the bare specifier "tsx".
const tsxLoader = import.meta.resolve("tsx");

// Each case spawns the CLI through tsx, which is slower than the default allows.
vi.setConfig({ testTimeout: 90_000 });

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  );
});

/** A site root that builds in generic mode: a README and a changelog. */
async function site(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "szd-source-map-"));
  roots.push(root);
  await writeFile(join(root, "README.md"), "# Home\n\nHello.\n", "utf8");
  await writeFile(join(root, "CHANGELOG.md"), "# Changelog\n\n- one\n", "utf8");
  return root;
}

interface Outcome {
  code: number;
  stderr: string;
}

function build(root: string, args: string[] = []): Promise<Outcome> {
  return new Promise((resolvePromise) => {
    execFile(
      process.execPath,
      ["--import", tsxLoader, cli, "build", ...args],
      { cwd: root, timeout: 60_000 },
      (error, _stdout, stderr) =>
        resolvePromise({
          code: error ? ((error as { code?: number }).code ?? 1) : 0,
          stderr,
        }),
    );
  });
}

async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch {
    return false;
  }
}

describe("an unreadable source map (C12, C28)", () => {
  it("ends the build when the default source map exists but cannot be read", async () => {
    const root = await site();
    await mkdir(join(root, "site", "sources.public.yml"), { recursive: true });

    const result = await build(root);

    expect(result.code).toBe(1);
    expect(result.stderr).toContain("sources.public.yml");
    expect(result.stderr).toMatch(/EISDIR|EPERM|EACCES/);
    // Nothing was built from the README in its place.
    expect(await exists(join(root, "site", "dist", "index.html"))).toBe(false);
  });

  it("names the cause, not 'not found', when a named source map cannot be read", async () => {
    const root = await site();
    await mkdir(join(root, "maps", "named.yml"), { recursive: true });

    const result = await build(root, ["--source-map", "maps/named.yml"]);

    expect(result.code).toBe(1);
    expect(result.stderr).toContain("named.yml");
    expect(result.stderr).toMatch(/EISDIR|EPERM|EACCES/);
    expect(result.stderr).not.toContain("not found");
  });

  it("still reports a named source map that is absent as not found", async () => {
    const root = await site();

    const result = await build(root, ["--source-map", "maps/missing.yml"]);

    expect(result.code).toBe(1);
    expect(result.stderr).toContain("JSON source map not found");
  });

  it("still builds the README site when there is no default source map", async () => {
    const root = await site();

    const result = await build(root);

    expect(result.code).toBe(0);
    expect(await exists(join(root, "site", "dist", "index.html"))).toBe(true);
  });
});
