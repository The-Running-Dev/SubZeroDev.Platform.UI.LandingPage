import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildAdapter, devAdapter } from "../src/adapter.js";
import { buildGeneric, buildGenericData } from "../src/generic.js";

// design/20-contract.md, C42: the public folder stays inside the repository.

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  );
});

async function temp(prefix: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  roots.push(dir);
  return dir;
}

/** A repository folder beside a folder outside it that holds a marker file. */
async function repo(): Promise<{ root: string; outside: string }> {
  const parent = await temp("szd-public-");
  const root = join(parent, "repo");
  const outside = join(parent, "outside");
  await mkdir(join(root, "site", "public"), { recursive: true });
  await mkdir(outside, { recursive: true });
  await writeFile(join(outside, "secret.txt"), "leaked", "utf8");
  await writeFile(join(root, "site", "public", "ok.txt"), "fine", "utf8");
  await writeFile(
    join(root, "README.md"),
    "# Example\n\nA concise example project.\n",
    "utf8",
  );
  await writeFile(join(root, "CHANGELOG.md"), "# Changelog\n\n- One\n", "utf8");
  return { root, outside };
}

function genericOptions(root: string, publicDir: string, outDir: string) {
  return {
    root,
    readme: "README.md",
    siteReadme: "site/README.md",
    changelog: "CHANGELOG.md",
    css: "site/theme.css",
    publicDir,
    outDir,
  };
}

function data(publicDir?: string) {
  return {
    version: 1 as const,
    kind: "generic" as const,
    home: { markdown: "# Example\n\nA concise example project.\n" },
    changelog: { markdown: "# Changelog\n\n- One\n" },
    ...(publicDir === undefined ? {} : { publicDir }),
  };
}

async function adapterSite(
  root: string,
  publicDir: string | undefined,
): Promise<void> {
  const declared =
    publicDir === undefined ? "" : `publicDir: ${JSON.stringify(publicDir)}, `;
  await writeFile(
    join(root, "site", "landing.config.ts"),
    `export default { ${declared}routes: [{ path: "/", body: "<p>page</p>", metadata: { title: "Home", description: "Home page" } }] };`,
    "utf8",
  );
}

describe("public folder containment (C42)", () => {
  it("refuses an outside public folder in generic build, naming the path and its target", async () => {
    const { root, outside } = await repo();
    const outDir = join(root, "dist");
    const error = await buildGeneric(
      genericOptions(root, "../outside", outDir),
    ).then(
      () => undefined,
      (e: Error) => e,
    );
    expect(error?.message).toContain("../outside");
    expect(error?.message).toContain("outside");
    expect(error?.cause).toBeInstanceOf(Error);
    await expect(readFile(join(outDir, "secret.txt"))).rejects.toThrow();
    await expect(readdir(outDir)).rejects.toThrow(); // nothing else written
    void outside;
  });

  it("builds a generic site whose public folder is inside, or missing", async () => {
    const { root } = await repo();
    const outDir = join(root, "dist");
    await buildGeneric(genericOptions(root, "site/public", outDir));
    expect(await readFile(join(outDir, "ok.txt"), "utf8")).toBe("fine");
    const second = join(root, "dist2");
    await buildGeneric(genericOptions(root, "site/none", second));
    expect(await readdir(second)).not.toContain("secret.txt");
  });

  it("does not error on a missing folder that points outside", async () => {
    const { root } = await repo();
    const outDir = join(root, "dist");
    await buildGeneric(genericOptions(root, "../absent", outDir));
    expect(await readdir(outDir)).toContain("index.html");
  });

  it("refuses an outside public folder from a JSON model, declared or default", async () => {
    const { root } = await repo();
    const outDir = join(root, "dist");
    await expect(
      buildGenericData(root, outDir, data("../outside")),
    ).rejects.toThrow("../outside");
    await expect(readdir(outDir)).rejects.toThrow();
    await buildGenericData(root, outDir, data("site/public"));
    expect(await readFile(join(outDir, "ok.txt"), "utf8")).toBe("fine");
  });

  it("refuses a default public folder that is a link leading outside", async () => {
    const { root, outside } = await repo();
    await rm(join(root, "site", "public"), { recursive: true });
    await symlink(outside, join(root, "site", "public"), "junction");
    await expect(
      buildGenericData(root, join(root, "dist"), data()),
    ).rejects.toThrow("site/public");
  });

  it("refuses an outside public folder in adapter build, and accepts an inside one", async () => {
    const { root } = await repo();
    await adapterSite(root, "../outside");
    const outDir = join(root, "site", "dist");
    await expect(
      buildAdapter(root, "site/landing.config.ts", outDir),
    ).rejects.toThrow("../outside");
    await expect(readdir(outDir)).rejects.toThrow();
    await adapterSite(root, "site/public");
    await buildAdapter(root, "site/landing.config.ts", outDir);
    expect(await readFile(join(outDir, "ok.txt"), "utf8")).toBe("fine");
  });

  it("refuses a default adapter public folder that is a link leading outside", async () => {
    const { root, outside } = await repo();
    await rm(join(root, "site", "public"), { recursive: true });
    await symlink(outside, join(root, "site", "public"), "junction");
    await adapterSite(root, undefined);
    await expect(
      buildAdapter(root, "site/landing.config.ts", join(root, "site", "dist")),
    ).rejects.toThrow("public");
    await expect(devAdapter(root, "site/landing.config.ts")).rejects.toThrow(
      "public",
    );
  });

  it("refuses an outside public folder under adapter dev, and starts with an inside one", async () => {
    const { root } = await repo();
    await adapterSite(root, "../outside");
    await expect(devAdapter(root, "site/landing.config.ts")).rejects.toThrow(
      "../outside",
    );
    await adapterSite(root, "site/public");
    const server = await devAdapter(root, "site/landing.config.ts");
    await server.close();
  });
});
