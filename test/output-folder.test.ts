import { execFile } from "node:child_process";
import {
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mergeLanding } from "../src/merge.js";

// The output-folder rule (C41, design/20-contract.md): the tool empties --out-dir
// only where it is absent, empty, or carries the marker. Every fixture here is a
// throwaway folder, because the failure these tests guard against is deleting
// the files a build is made from.

const cli = join(process.cwd(), "src", "cli.ts");
// See test/json-source.test.ts for why the loader is resolved here rather than
// passed as the bare specifier "tsx".
const tsxLoader = import.meta.resolve("tsx");
const MARKER = ".szd-output";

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
  const root = await mkdtemp(join(tmpdir(), "szd-output-folder-"));
  roots.push(root);
  await writeFile(join(root, "README.md"), "# Home\n\nHello.\n", "utf8");
  await writeFile(join(root, "CHANGELOG.md"), "# Changelog\n\n- one\n", "utf8");
  return root;
}

interface Outcome {
  code: number;
  stdout: string;
  stderr: string;
}

function run(root: string, args: string[], timeout = 60_000): Promise<Outcome> {
  return new Promise((resolvePromise) => {
    execFile(
      process.execPath,
      ["--import", tsxLoader, cli, ...args],
      { cwd: root, timeout },
      (error, stdout, stderr) =>
        resolvePromise({
          code: error ? ((error as { code?: number }).code ?? 1) : 0,
          stdout,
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

/** A folder of source files, the way a mistyped --out-dir finds one. */
async function sourceFolder(root: string, name = "src"): Promise<string> {
  const folder = join(root, name);
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, "work.ts"), "export const work = 1;\n", "utf8");
  return folder;
}

describe("the output-folder rule (C41)", () => {
  it("refuses a folder holding source files, deletes nothing, and says so (#97)", async () => {
    const root = await site();
    const folder = await sourceFolder(root);

    const outcome = await run(root, ["build", "--out-dir", "src"]);

    expect(outcome.code).not.toBe(0);
    expect(await readFile(join(folder, "work.ts"), "utf8")).toBe(
      "export const work = 1;\n",
    );
    expect(await exists(join(folder, MARKER))).toBe(false);
    expect(outcome.stderr).toContain(folder);
    expect(outcome.stderr).toContain("Nothing was deleted");
  });

  it("refuses the repository root and a folder that contains it, even when marked", async () => {
    const root = await site();
    await writeFile(join(root, MARKER), "", "utf8");
    await mkdir(join(root, "inner"), { recursive: true });
    await writeFile(join(root, "inner", MARKER), "", "utf8");

    const self = await run(root, ["build", "--out-dir", "."]);
    expect(self.code).not.toBe(0);
    expect(await exists(join(root, "README.md"))).toBe(true);

    const inner = join(root, "inner");
    const parent = await run(inner, ["build", "--out-dir", ".."]);
    expect(parent.code).not.toBe(0);
    expect(await exists(join(root, "README.md"))).toBe(true);
    expect(parent.stderr).not.toMatch(
      /remov\w+ (it|the folder|the repository)/i,
    );
  });

  it("refuses a plain file named by --out-dir and leaves it", async () => {
    const root = await site();
    await writeFile(join(root, "notes.txt"), "keep me", "utf8");

    const outcome = await run(root, ["build", "--out-dir", "notes.txt"]);

    expect(outcome.code).not.toBe(0);
    expect(await readFile(join(root, "notes.txt"), "utf8")).toBe("keep me");
  });

  it("refuses an --out-dir that is a link, and leaves its target alone", async () => {
    const root = await site();
    const target = await sourceFolder(root, "real");
    await writeFile(join(target, MARKER), "", "utf8");
    await symlink(target, join(root, "dist"), "junction");

    const outcome = await run(root, ["build", "--out-dir", "dist"]);

    expect(outcome.code).not.toBe(0);
    expect(await readFile(join(target, "work.ts"), "utf8")).toBe(
      "export const work = 1;\n",
    );
  });

  it("builds into an absent folder and marks it", async () => {
    const root = await site();

    const outcome = await run(root, ["build", "--out-dir", "out"]);

    expect(outcome.code).toBe(0);
    expect(await exists(join(root, "out", MARKER))).toBe(true);
    expect(await exists(join(root, "out", "index.html"))).toBe(true);
  });

  it("builds into an existing empty folder and marks it", async () => {
    const root = await site();
    await mkdir(join(root, "out"));

    const outcome = await run(root, ["build", "--out-dir", "out"]);

    expect(outcome.code).toBe(0);
    expect(await exists(join(root, "out", MARKER))).toBe(true);
  });

  it("rebuilding into the previous output folder replaces it, stale files included (#97)", async () => {
    const root = await site();
    expect((await run(root, ["build", "--out-dir", "out"])).code).toBe(0);
    await writeFile(join(root, "out", "stale.html"), "stale", "utf8");
    await mkdir(join(root, "out", "old"), { recursive: true });
    await writeFile(join(root, "out", "old", "page.html"), "stale", "utf8");

    const outcome = await run(root, ["build", "--out-dir", "out"]);

    expect(outcome.code).toBe(0);
    expect(await exists(join(root, "out", "stale.html"))).toBe(false);
    expect(await exists(join(root, "out", "old"))).toBe(false);
    expect(await exists(join(root, "out", MARKER))).toBe(true);
    expect(await exists(join(root, "out", "index.html"))).toBe(true);
  });

  it("accepts a folder whose only content is the marker, and a consumer's own file of that name", async () => {
    const root = await site();
    await mkdir(join(root, "out"));
    await writeFile(join(root, "out", MARKER), "anything", "utf8");
    await writeFile(join(root, "out", "extra.txt"), "removed", "utf8");

    const outcome = await run(root, ["build", "--out-dir", "out"]);

    expect(outcome.code).toBe(0);
    expect(await exists(join(root, "out", "extra.txt"))).toBe(false);
  });

  it("leaves a folder the next run may replace when a build stops partway", async () => {
    const root = await site();
    expect((await run(root, ["build", "--out-dir", "out"])).code).toBe(0);
    await rm(join(root, "CHANGELOG.md"));

    const failed = await run(root, ["build", "--out-dir", "out"]);

    expect(failed.code).not.toBe(0);
    expect(await exists(join(root, "out", MARKER))).toBe(true);
    await writeFile(join(root, "CHANGELOG.md"), "# Changelog\n", "utf8");
    expect((await run(root, ["build", "--out-dir", "out"])).code).toBe(0);
  });

  it("applies to preview and to generic dev as it does to build", async () => {
    const root = await site();
    const folder = await sourceFolder(root);

    // Both serve until killed, so a run that is not refused ends at the timeout.
    const preview = await run(root, ["preview", "--out-dir", "src"], 20_000);
    const dev = await run(root, ["dev", "--out-dir", "src"], 20_000);

    expect(preview.code).not.toBe(0);
    expect(dev.code).not.toBe(0);
    expect(await readFile(join(folder, "work.ts"), "utf8")).toBe(
      "export const work = 1;\n",
    );
  });

  it("does not stop check, which builds into a folder of its own", async () => {
    const root = await site();
    await sourceFolder(root);

    const outcome = await run(root, ["check", "--out-dir", "src"]);

    expect(outcome.code).toBe(0);
    expect(await exists(join(root, "src", "work.ts"))).toBe(true);
  });

  it("leaves the marker out of a merge, so a merged tree is not an output folder", async () => {
    const root = await site();
    expect((await run(root, ["build", "--out-dir", "out"])).code).toBe(0);
    const docs = join(root, "docs-output");
    await mkdir(join(docs, "docs"), { recursive: true });
    await writeFile(join(docs, "docs", "page.html"), "safe", "utf8");

    await mergeLanding(join(root, "out"), docs);

    expect(await exists(join(docs, "index.html"))).toBe(true);
    expect(await exists(join(docs, MARKER))).toBe(false);
    expect(await readdir(docs)).not.toContain(MARKER);
  });
});
