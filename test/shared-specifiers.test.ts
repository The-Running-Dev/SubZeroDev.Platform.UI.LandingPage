import { execFile, spawn, type ChildProcess } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, extname, join, relative } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { chromium, type Browser } from "playwright-core";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { buildAdapterConfig, devAdapter } from "../src/adapter.js";
import { defineLandingPage, type LandingPageConfig } from "../src/index.js";
import { validateLandingPageData } from "../src/data.js";
import { stop } from "./stop.js";

// Shared specifiers (C43–C45, design/20-contract.md). The browser criteria run
// in the machine's own Chrome, because only a browser resolves an import map;
// SZD_TEST_BROWSER names another Chromium-based one where there is none. A
// missing browser fails these tests and never skips them.

vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const cli = join(process.cwd(), "src", "cli.ts");
const tsxLoader = import.meta.resolve("tsx");
const roots: string[] = [];
const servers: Server[] = [];

afterEach(async () => {
  for (const server of servers.splice(0)) server.close();
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  );
});

async function fixture(files: Record<string, string>): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "szd-shared-"));
  roots.push(root);
  for (const [path, content] of Object.entries(files)) {
    const target = join(root, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content, "utf8");
  }
  return root;
}

function pkg(name: string, files: Record<string, string>) {
  const manifest =
    files["package.json"] ??
    `{"name":"${name}","type":"module","exports":{".":"./index.js","./*":"./*"}}`;
  return Object.fromEntries(
    Object.entries({ ...files, "package.json": manifest }).map(
      ([file, content]) => [`node_modules/${name}/${file}`, content],
    ),
  );
}

/** What the bundler would copy in, and what the map sends the browser to. */
const packages = {
  ...pkg("lib", {
    "index.js": `export const thing = { from: "FIXTURE_PACKAGE_CODE" };`,
    "sub.js": `export const sub = "FIXTURE_SUB_CODE";`,
  }),
  ...pkg("@scope/lib", {
    "index.js": `export const scoped = "FIXTURE_SCOPED_CODE";`,
    "sub.js": `export const scopedSub = "FIXTURE_SCOPED_SUB_CODE";`,
  }),
  ...pkg("esm-dep", {
    "index.js": `import { thing } from "lib"; export const viaEsm = () => thing;`,
  }),
  ...pkg("cjs-dep", {
    "package.json": `{"name":"cjs-dep","main":"index.cjs"}`,
    "index.cjs": `const lib = require("lib"); exports.viaCjs = () => lib.thing;`,
  }),
};

const mapped = {
  "public/mapped.js": `export const thing = { from: "mapped" };`,
  "public/mapped-scoped.js": `export const scoped = "mapped-scoped";`,
  "public/gadget.js": `export { thing } from "lib";`,
};

const importMap = {
  imports: { lib: "/mapped.js", "@scope/lib": "/mapped-scoped.js" },
};

const metadata = { title: "Fixture", description: "Fixture" };

function site(
  extra: Partial<LandingPageConfig> = {},
  entry = "src/main.ts",
): LandingPageConfig {
  return { routes: [{ path: "/", entry, metadata, importMap }], ...extra };
}

async function build(root: string, config: LandingPageConfig, out = "dist") {
  const outDir = join(root, out);
  await buildAdapterConfig(root, root, config, outDir);
  return outDir;
}

async function tree(dir: string): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const item of await readdir(dir, {
    recursive: true,
    withFileTypes: true,
  }))
    if (item.isFile()) {
      const path = join(item.parentPath, item.name);
      result[relative(dir, path)] = await readFile(path, "utf8");
    }
  return result;
}

let browser: Browser;
beforeAll(async () => {
  const executablePath = process.env.SZD_TEST_BROWSER;
  browser = await chromium.launch(
    executablePath ? { executablePath } : { channel: "chrome" },
  );
});
afterAll(async () => {
  await browser?.close();
});

/** Loads the built page and returns what it published, with its own errors. */
async function load(outDir: string, path = "/") {
  const server = createServer(async (request, response) => {
    const name = new URL(request.url ?? "/", "http://localhost").pathname;
    try {
      const file = join(
        outDir,
        name.endsWith("/") ? `${name}index.html` : name,
      );
      const content = await readFile(file);
      response.setHeader(
        "Content-Type",
        extname(file) === ".html" ? "text/html" : "text/javascript",
      );
      response.end(content);
    } catch {
      response.statusCode = 404;
      response.end();
    }
  });
  servers.push(server);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const page = await browser.newPage();
  const errors: string[] = [];
  const scripts: Promise<string>[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("response", (response) => {
    if (new URL(response.url()).pathname.startsWith("/assets/"))
      scripts.push(response.text());
  });
  const { port } = server.address() as AddressInfo;
  await page.goto(`http://127.0.0.1:${port}${path}`);
  await page.waitForFunction("window.result !== undefined", undefined, {
    timeout: 15_000,
  });
  const result = (await page.evaluate("window.result")) as Record<
    string,
    unknown
  >;
  const loaded = await Promise.all(scripts);
  await page.close();
  return { result, errors, scripts: loaded };
}

/** A favicon request would otherwise report a 404 as a console error. */
const noIcon = { "public/favicon.ico": "" };

const gadgetPage = `
import { thing } from "lib";
const url = location.origin + "/gadget.js";
const gadget = await import(/* @vite-ignore */ url);
(window as any).result = { same: gadget.thing === thing };
`;

describe("shared specifiers in a built page", () => {
  it("UI15.1 gives the page and its gadget one object, and two without the list", async () => {
    const root = await fixture({
      ...packages,
      ...mapped,
      ...noIcon,
      "src/main.ts": gadgetPage,
    });
    const shared = await load(await build(root, site({ external: ["lib"] })));
    expect(shared).toMatchObject({ result: { same: true }, errors: [] });
    const separate = await load(await build(root, site(), "dist-none"));
    expect(separate).toMatchObject({ result: { same: false }, errors: [] });
  });

  it("UI15.2 honours every import form, a dependency's included", async () => {
    const root = await fixture({
      ...packages,
      ...mapped,
      ...noIcon,
      "src/reexport.ts": `export { thing as again } from "lib";`,
      "src/main.ts": `
import { thing } from "lib";
import { again } from "./reexport.js";
import { viaEsm } from "esm-dep";
import { viaCjs } from "cjs-dep";
const lazy = await import("lib");
const url = location.origin + "/gadget.js";
const gadget = await import(/* @vite-ignore */ url);
(window as any).result = Object.fromEntries(
  Object.entries({ static: thing, again, lazy: lazy.thing, esm: viaEsm(), cjs: viaCjs() })
    .map(([name, value]) => [name, value === gadget.thing]),
);
`,
    });
    const page = await load(await build(root, site({ external: ["lib"] })));
    expect(page.errors).toEqual([]);
    expect(page.result).toEqual({
      static: true,
      again: true,
      lazy: true,
      esm: true,
      cjs: true,
    });
    expect(page.scripts.length).toBeGreaterThan(0);
    expect(page.scripts.join("\n")).not.toContain("FIXTURE_PACKAGE_CODE");
  });

  it("UI15.3 covers an entry's exact text only", async () => {
    const root = await fixture({
      ...packages,
      ...mapped,
      ...noIcon,
      "src/main.ts": `
import { sub } from "lib/sub";
import { thing } from "../node_modules/lib/index.js";
import { scopedSub } from "@scope/lib/sub";
import { scoped } from "@scope/lib";
(window as any).result = { sub, relative: thing.from, scopedSub, scoped };
`,
    });
    const page = await load(
      await build(root, site({ external: ["lib", "@scope/lib"] })),
    );
    expect(page.errors).toEqual([]);
    expect(page.result).toEqual({
      sub: "FIXTURE_SUB_CODE",
      relative: "FIXTURE_PACKAGE_CODE",
      scopedSub: "FIXTURE_SCOPED_SUB_CODE",
      scoped: "mapped-scoped",
    });
  });

  it("UI15.4 gives a worker a copy of its own", async () => {
    const root = await fixture({
      ...packages,
      ...mapped,
      ...noIcon,
      "src/worker.ts": `import { thing } from "lib"; postMessage(thing.from);`,
      "src/main.ts": `
import { thing } from "lib";
const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
worker.onmessage = (event) => { (window as any).result = { page: thing.from, worker: event.data }; };
`,
    });
    const page = await load(await build(root, site({ external: ["lib"] })));
    expect(page.errors).toEqual([]);
    expect(page.result).toEqual({
      page: "mapped",
      worker: "FIXTURE_PACKAGE_CODE",
    });
  });

  it("UI15.5 builds the same bytes for no list, undefined and empty", async () => {
    const root = await fixture({
      ...packages,
      ...mapped,
      "src/main.ts": `import { thing } from "lib"; console.log(thing);`,
    });
    const none = await tree(await build(root, site()));
    expect(
      await tree(await build(root, site({ external: undefined }), "a")),
    ).toEqual(none);
    expect(await tree(await build(root, site({ external: [] }), "b"))).toEqual(
      none,
    );
    const two = { imports: { a: "/mapped.js", b: "/mapped.js" } };
    const listed = (external: string[]): LandingPageConfig => ({
      routes: [{ path: "/", entry: "src/main.ts", metadata, importMap: two }],
      external,
    });
    expect(await tree(await build(root, listed(["a", "b", "a"]), "c"))).toEqual(
      await tree(await build(root, listed(["b", "a"]), "d")),
    );
  });

  it("UI15.6 builds a JSON model to the same files as a TypeScript module", async () => {
    const root = await fixture({
      ...packages,
      ...mapped,
      "src/main.ts": `import { thing } from "lib"; console.log(thing);`,
    });
    const data = validateLandingPageData(
      JSON.parse(
        JSON.stringify({
          version: 1,
          kind: "adapter",
          ...site({ external: ["lib"] }),
        }),
      ),
    );
    if (data.kind !== "adapter") throw new Error("expected an adapter model");
    expect(data.external).toEqual(["lib"]);
    const fromJson = await tree(await build(root, data, "json"));
    expect(await tree(await build(root, site({ external: ["lib"] })))).toEqual(
      fromJson,
    );
  });
});

describe("shared specifiers a build refuses", () => {
  const bad: [string, unknown, string][] = [
    ["null", null, "'external'"],
    ["a string", "lib", "'external'"],
    ["an object", { lib: true }, "'external'"],
    ["a number entry", [1], "entry 0"],
    ["an empty entry", [""], '""'],
    ...[
      "/lib.js",
      "./lib.js",
      "../lib.js",
      "https://cdn.example/lib.js",
      "node:fs",
      "lib/",
    ].map((entry): [string, unknown, string] => [
      entry,
      [entry],
      JSON.stringify(entry),
    ]),
  ];
  // Every bad entry is mapped, so that only its form can refuse it.
  const everything = {
    imports: Object.fromEntries(
      [
        "",
        "/lib.js",
        "./lib.js",
        "../lib.js",
        "https://cdn.example/lib.js",
        "node:fs",
        "lib/",
      ].map((key) => [key, "/mapped.js"]),
    ),
  };

  it.each(bad)(
    "UI15.7 refuses %s from both surfaces",
    async (_label, external, names) => {
      const config = {
        routes: [
          {
            path: "/" as const,
            entry: "src/main.ts",
            metadata,
            importMap: everything,
          },
        ],
        external: external as string[],
      };
      expect(() => defineLandingPage(config)).toThrow(names);
      expect(() =>
        validateLandingPageData({ version: 1, kind: "adapter", ...config }),
      ).toThrow(names);
      const root = await fixture({});
      await expect(build(root, config)).rejects.toThrow(names);
      await writeFile(
        join(root, "landing.config.mjs"),
        `export default ${JSON.stringify(config)};`,
      );
      await expect(devAdapter(root, "landing.config.mjs")).rejects.toThrow(
        names,
      );
    },
  );

  const naming = (map: object) => () =>
    defineLandingPage({
      routes: [{ path: "/", entry: "src/main.ts", metadata, importMap: map }],
      external: ["lib/sub"],
    });

  it("UI15.8 counts a map as naming an entry as a browser would", () => {
    for (const map of [
      { imports: { "lib/sub": "/a.js" } },
      { imports: { "lib/": "/a/" } },
      { scopes: { "/x/": { "lib/sub": "/a.js" } } },
      { scopes: { "/x/": { "lib/": "/a/" } } },
    ])
      expect(naming(map)).not.toThrow();
    for (const map of [
      { imports: { lib: "/a.js" } },
      { imports: { "lib/sub": undefined as unknown as string } },
      { integrity: { "lib/sub": "sha384-x" } },
    ])
      expect(naming(map)).toThrow('"lib/sub"');
  });

  it("UI15.8 accepts one route's map for the site, and nothing for body routes", () => {
    expect(() =>
      defineLandingPage({
        routes: [
          { path: "/", entry: "src/main.ts", metadata },
          { path: "/two/", entry: "src/main.ts", metadata, importMap },
        ],
        external: ["lib"],
      }),
    ).not.toThrow();
    expect(() =>
      defineLandingPage({
        routes: [{ path: "/", body: "x", metadata }],
        external: ["lib"],
      }),
    ).toThrow('"lib"');
  });

  it("UI15.6 refuses the list on a generic model and on a route", () => {
    const md = { markdown: "x.md" };
    expect(() =>
      validateLandingPageData({
        version: 1,
        kind: "generic",
        home: md,
        changelog: md,
        external: [],
      }),
    ).toThrow("unknown field 'external'");
    expect(() =>
      validateLandingPageData({
        version: 1,
        kind: "adapter",
        routes: [{ path: "/", entry: "a.ts", metadata, external: [] }],
      }),
    ).toThrow("unknown field 'external'");
  });

  it("UI15.9 ends the build command with the marker alone", async () => {
    const root = await fixture({
      "site/src/main.ts": "",
      "site/landing.config.ts": `export default ${JSON.stringify(site({ external: ["absent"] }))};`,
    });
    const outcome = await new Promise<{ code: unknown; stderr: string }>(
      (done) =>
        execFile(
          process.execPath,
          [
            "--import",
            tsxLoader,
            cli,
            "build",
            "--adapter",
            "site/landing.config.ts",
            "--out-dir",
            "out",
          ],
          { cwd: root, timeout: 60_000 },
          (error, _stdout, stderr) => done({ code: error?.code ?? 0, stderr }),
        ),
    );
    expect(outcome.code).not.toBe(0);
    expect(outcome.stderr).toContain('"absent"');
    expect(await readdir(join(root, "out"))).toEqual([".szd-output"]);
  });

  const uses = `import { thing } from "lib"; console.log(thing);`;
  const reaching: [string, Record<string, string>, string][] = [
    ["its own import", { "src/two.ts": uses }, "src/two.ts"],
    [
      "a module it shares with /",
      {
        "src/shared.ts": `import { thing } from "lib"; export const shared = () => thing;`,
        "src/main.ts": `import { shared } from "./shared.js"; console.log(shared());`,
        "src/two.ts": `import { shared } from "./shared.js"; console.log("two", shared());`,
      },
      "src/two.ts",
    ],
    [
      "an import()",
      { "src/two.ts": `void import("lib").then(console.log);` },
      "src/two.ts",
    ],
    [
      "a bundled dependency",
      {
        "src/two.ts": `import { viaCjs } from "cjs-dep"; console.log(viaCjs());`,
      },
      "src/two.ts",
    ],
    ["the same entry as /", {}, "src/main.ts"],
  ];

  describe.each(reaching)(
    "UI15.10 reaching the specifier by %s",
    (_label, files, entry) => {
      it.each([
        ["no map", undefined],
        ["a map without it", { imports: { other: "/a.js" } }],
      ])("ends the build, with %s on /two/", async (_map, map) => {
        const root = await fixture({
          ...packages,
          ...mapped,
          "public/kept.txt": "kept",
          "site.css": "body{}",
          "src/main.ts": uses,
          ...files,
        });
        const outDir = join(root, "dist");
        await mkdir(outDir);
        await writeFile(join(outDir, ".szd-output"), "");
        await expect(
          build(root, {
            routes: [
              { path: "/", entry: "src/main.ts", metadata, importMap },
              { path: "/two/", entry, metadata, importMap: map },
            ],
            styles: ["site.css"],
            external: ["lib"],
          }),
        ).rejects.toThrow(/Route '\/two\/' imports 'lib'/);
        expect(Object.keys(await tree(outDir)).sort()).toEqual([
          ".szd-output",
          "assets/styles/site.css",
          "gadget.js",
          "kept.txt",
          "mapped-scoped.js",
          "mapped.js",
        ]);
      });
    },
  );

  const done = `(window as any).result = {};`;
  it.each([
    ["no map and no import", done, undefined],
    [
      "only a development import",
      `if (import.meta.env.DEV) await import("lib"); ${done}`,
      undefined,
    ],
    [
      "only a worker's import",
      `new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }).onmessage = () => { ${done} };`,
      undefined,
    ],
    [
      "a prefix key",
      `import { sub } from "lib/sub"; (window as any).result = { sub };`,
      { imports: { "lib/": "/lib/" } },
    ],
  ])("UI15.11 builds and loads a route with %s", async (_label, main, map) => {
    // The test runner sets NODE_ENV to "test", under which Vite would leave
    // the development branch in the build.
    vi.stubEnv("NODE_ENV", "production");
    const root = await fixture({
      ...packages,
      ...mapped,
      ...noIcon,
      "public/lib/sub": `export const sub = "mapped-sub";`,
      "src/worker.ts": `import { thing } from "lib"; postMessage(thing.from);`,
      "src/main.ts": uses,
      "src/two.ts": main,
    });
    const outDir = await build(root, {
      routes: [
        {
          path: "/",
          entry: "src/main.ts",
          metadata,
          importMap: { imports: { lib: "/mapped.js", "lib/sub": "/lib/sub" } },
        },
        { path: "/two/", entry: "src/two.ts", metadata, importMap: map },
      ],
      external: ["lib", "lib/sub"],
    });
    vi.unstubAllEnvs();
    expect((await load(outDir, "/two/")).errors).toEqual([]);
  });

  it("UI15.11 builds where only a scope that does not cover the page names it, or nothing reaches it", async () => {
    const root = await fixture({ ...packages, ...mapped, "src/main.ts": uses });
    const warn = vi.spyOn(console, "warn");
    await build(root, {
      routes: [
        {
          path: "/",
          entry: "src/main.ts",
          metadata,
          importMap: {
            imports: { unused: "/mapped.js" },
            scopes: { "/elsewhere/": { lib: "/mapped.js" } },
          },
        },
      ],
      external: ["lib", "unused"],
    });
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("UI15.6 honours a JSON model's list through the build command", async () => {
    const model = (map: object) =>
      JSON.stringify({
        version: 1,
        kind: "adapter",
        external: ["lib"],
        routes: [
          { path: "/", entry: "src/main.ts", metadata, importMap },
          { path: "/two/", entry: "src/main.ts", metadata, importMap: map },
        ],
      });
    const root = await fixture({
      ...packages,
      "site/src/main.ts": uses,
      "site/sources.public.yml":
        "version: 1\nroot: model\nsources:\n  landing-page:\n    at: build\n    path: site/model.json\n    cache: manual\n",
      "site/model.json": model(importMap),
    });
    const run = () =>
      new Promise<{ code: unknown; stderr: string }>((done) =>
        execFile(
          process.execPath,
          [
            "--import",
            tsxLoader,
            cli,
            "build",
            "--source-map",
            "site/sources.public.yml",
            "--out-dir",
            "out",
          ],
          { cwd: root, timeout: 60_000 },
          (error, _stdout, stderr) => done({ code: error?.code ?? 0, stderr }),
        ),
      );
    expect(await run()).toMatchObject({ code: 0 });
    const built = Object.values(await tree(join(root, "out"))).join("\n");
    expect(built).not.toContain("FIXTURE_PACKAGE_CODE");
    await writeFile(join(root, "site/model.json"), model({ imports: {} }));
    const refused = await run();
    expect(refused.code).not.toBe(0);
    expect(refused.stderr).toContain("Route '/two/' imports 'lib'");
  });

  it("UI15.10 still checks a site reached through a symbolic link", async () => {
    const root = await fixture({ ...packages, "real/src/main.ts": uses });
    await symlink(join(root, "real"), join(root, "linked"), "junction");
    await expect(
      buildAdapterConfig(
        root,
        join(root, "linked"),
        {
          routes: [
            { path: "/", entry: "src/main.ts", metadata, importMap },
            { path: "/two/", entry: "src/main.ts", metadata },
          ],
          external: ["lib"],
        },
        join(root, "out"),
      ),
    ).rejects.toThrow(/Route '\/two\/' imports 'lib'/);
  });
});

/** What `dev` needs beside the packages: a manifest, so its cache is Vite's usual one. */
const devFiles = {
  ...noIcon,
  "package.json": `{"type":"module"}`,
};

const running: { close: () => Promise<unknown> }[] = [];

async function startDev(root: string) {
  const server = await devAdapter(root, "landing.config.mjs");
  running.push(server);
  return {
    base: server.resolvedUrls!.local[0].replace(/\/$/, ""),
    close: () => server.close(),
  };
}

const writeConfig = (root: string, config: LandingPageConfig) =>
  writeFile(
    join(root, "landing.config.mjs"),
    `export default ${JSON.stringify(config)};`,
  );

/** Loads a page `dev` serves. */
async function visit(base: string, path = "/", wait = true) {
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const response = await page.goto(`${base}${path}`);
  let result: Record<string, unknown> = {};
  if (wait) {
    await page.waitForFunction("window.result !== undefined", undefined, {
      timeout: 45_000,
    });
    result = (await page.evaluate("window.result")) as Record<string, unknown>;
  } else {
    await vi.waitFor(() => expect(errors).not.toEqual([]), { timeout: 45_000 });
  }
  await page.close();
  return { status: response?.status(), result, errors };
}

async function devLoad(root: string, config: LandingPageConfig) {
  await writeConfig(root, config);
  const server = await startDev(root);
  const page = await visit(server.base);
  await server.close();
  return page;
}

describe("shared specifiers under dev", () => {
  afterEach(async () => {
    await Promise.all(running.splice(0).map((server) => server.close()));
  });

  it.each(["lib", "@scope/lib/sub"])(
    "UI16.1 gives the page and its gadget one %s through every import form",
    async (specifier) => {
      const from = JSON.stringify(specifier);
      const root = await fixture({
        ...packages,
        ...devFiles,
        ...pkg("esm-dep", {
          "index.js": `import { thing } from ${from}; export const viaEsm = () => thing;`,
        }),
        ...pkg("cjs-dep", {
          "package.json": `{"name":"cjs-dep","main":"index.cjs"}`,
          "index.cjs": `const lib = require(${from}); exports.viaCjs = () => lib.thing;`,
        }),
        // The bundled copy exports the same name, so a page that got it loads.
        "node_modules/lib/index.js": `export const thing = { from: "FIXTURE_PACKAGE_CODE" };`,
        "node_modules/@scope/lib/sub": `export const thing = { from: "FIXTURE_PACKAGE_CODE" };`,
        "node_modules/@scope/lib/sub.js": `export const thing = { from: "FIXTURE_PACKAGE_CODE" };`,
        "public/mapped.js": `export const thing = { from: "mapped" };`,
        "public/gadget.js": `export { thing } from ${from};`,
        "src/reexport.ts": `export { thing as again } from ${from};`,
        "src/main.ts": `
import { thing } from ${from};
import { again } from "./reexport.js";
import { viaEsm } from "esm-dep";
import { viaCjs } from "cjs-dep";
const lazy = await import(${from});
const url = location.origin + "/gadget.js";
const gadget = await import(/* @vite-ignore */ url);
(window as any).result = Object.fromEntries(
  Object.entries({ static: thing, again, lazy: lazy.thing, esm: viaEsm(), cjs: viaCjs() })
    .map(([name, value]) => [name, value === gadget.thing]),
);
`,
      });
      const config: LandingPageConfig = {
        routes: [
          {
            path: "/",
            entry: "src/main.ts",
            metadata,
            importMap: { imports: { [specifier]: "/mapped.js" } },
          },
        ],
      };
      const all = (value: boolean) => ({
        static: value,
        again: value,
        lazy: value,
        esm: value,
        cjs: value,
      });
      const shared = await devLoad(root, { ...config, external: [specifier] });
      expect(shared.errors).toEqual([]);
      expect(shared.result).toEqual(all(true));
      const separate = await devLoad(root, config);
      expect(separate.errors).toEqual([]);
      expect(separate.result).toEqual(all(false));
    },
  );

  it.each([
    ["no default export", "", "undefined"],
    ["a default export", `export default "the default";`, "the default"],
  ])(
    "UI16.2 loads a mapped module with %s",
    async (_label, extra, expected) => {
      const root = await fixture({
        ...packages,
        ...devFiles,
        "public/mapped.js": `export const thing = { from: "mapped" }; ${extra}`,
        "src/main.ts": extra
          ? `import fallback, { thing } from "lib"; (window as any).result = { named: thing.from, fallback };`
          : `import * as all from "lib"; (window as any).result = { named: all.thing.from, fallback: String(all.default) };`,
      });
      const page = await devLoad(root, site({ external: ["lib"] }));
      expect(page.errors).toEqual([]);
      expect(page.result).toEqual({ named: "mapped", fallback: expected });
    },
  );

  it("UI16.3 loads an unlisted CommonJS subpath", async () => {
    const root = await fixture({
      ...packages,
      ...mapped,
      ...devFiles,
      "node_modules/lib/package.json": `{"name":"lib","type":"module","exports":{".":"./index.js","./sub":"./sub.cjs"}}`,
      "node_modules/lib/sub.cjs": `exports.sub = "FIXTURE_CJS_SUB_CODE";`,
      "src/main.ts": `import { sub } from "lib/sub"; (window as any).result = { sub };`,
    });
    const page = await devLoad(root, site({ external: ["lib"] }));
    expect(page.errors).toEqual([]);
    expect(page.result).toEqual({ sub: "FIXTURE_CJS_SUB_CODE" });
  });

  it("UI16.4 serves nothing the bundler kept under another list", async () => {
    const root = await fixture({
      ...packages,
      ...mapped,
      ...devFiles,
      "src/main.ts": `import { viaCjs } from "cjs-dep"; (window as any).result = { from: viaCjs().from };`,
    });
    const own = { from: "FIXTURE_PACKAGE_CODE" };
    expect((await devLoad(root, site())).result).toEqual(own);
    // The run without a list kept a bundled copy of the dependency.
    const kept = await tree(join(root, "node_modules", ".vite"));
    expect(Object.keys(kept).some((file) => file.includes("cjs-dep"))).toBe(
      true,
    );
    expect((await devLoad(root, site({ external: ["lib"] }))).result).toEqual({
      from: "mapped",
    });
    expect((await devLoad(root, site())).result).toEqual(own);
    // And from one list to another, where only the entries differ.
    const other = site({ external: ["@scope/lib"] });
    expect((await devLoad(root, other)).result).toEqual(own);
    expect(
      (await devLoad(root, site({ external: ["@scope/lib", "lib"] }))).result,
    ).toEqual({ from: "mapped" });
  });

  it("UI16.5 reads the list once, when dev starts", async () => {
    const root = await fixture({
      ...packages,
      ...mapped,
      ...devFiles,
      "src/main.ts": gadgetPage,
    });
    for (const [before, after, same] of [
      [["lib"], [], true],
      [[], ["lib"], false],
    ] as const) {
      await writeConfig(root, site({ external: [...before] }));
      const server = await startDev(root);
      expect((await visit(server.base)).result).toEqual({ same });
      await writeConfig(root, site({ external: [...after] }));
      expect((await visit(server.base)).result).toEqual({ same });
      await server.close();
    }
  });

  const children: ChildProcess[] = [];
  afterEach(async () => {
    await Promise.all(children.splice(0).map(stop));
  });

  /** Starts the `dev` command and resolves the address it prints. */
  async function devCommand(root: string): Promise<string> {
    const child = spawn(process.execPath, ["--import", tsxLoader, cli, "dev"], {
      cwd: root,
    });
    children.push(child);
    let output = "";
    return new Promise((done, reject) => {
      const scan = (chunk: Buffer): void => {
        output += chunk.toString("utf8");
        const match = stripVTControlCharacters(output).match(
          /http:\/\/(?:localhost|127\.0\.0\.1):\d+/,
        );
        if (match) done(match[0]);
      };
      child.stdout.on("data", scan);
      child.stderr.on("data", scan);
      child.on("exit", (code) =>
        reject(new Error(`'dev' exited (${code}): ${output}`)),
      );
    });
  }

  const sourceMap = (path: string) =>
    `version: 1\nroot: model\nsources:\n  landing-page:\n    at: build\n    path: ${path}\n    cache: manual\n`;

  it.each([
    [
      "a data-backed adapter",
      {
        "site/sources.public.yml": sourceMap("site/content.json"),
        "site/content.json": "{}",
        "site/landing.config.ts": `export default {
  sources: { "landing-page": { id: "landing-page", validate: (raw: unknown) => ({ ok: true as const, value: raw }) } },
  config: () => (${JSON.stringify(site({ external: ["lib"] }))}),
};`,
      },
    ],
    [
      "a JSON adapter model",
      {
        "site/sources.public.yml": sourceMap("site/model.json"),
        "site/model.json": JSON.stringify({
          version: 1,
          kind: "adapter",
          ...site({ external: ["lib"] }),
        }),
      },
    ],
  ])("UI16.6 honours the list of %s", async (_label, files) => {
    const root = await fixture({
      ...packages,
      ...Object.fromEntries(
        Object.entries({ ...mapped, ...noIcon }).map(([path, content]) => [
          `site/${path}`,
          content,
        ]),
      ),
      "package.json": `{"type":"module"}`,
      "site/src/main.ts": gadgetPage,
      ...files,
    });
    const page = await visit(await devCommand(root));
    expect(page.errors).toEqual([]);
    expect(page.result).toEqual({ same: true });
  });

  it("UI16.7 serves a route that lacks a map, and only the browser refuses it", async () => {
    const root = await fixture({
      ...packages,
      ...mapped,
      ...devFiles,
      "src/main.ts": gadgetPage,
      "src/two.ts": `import { thing } from "lib"; (window as any).result = { thing };`,
    });
    await writeConfig(root, {
      routes: [
        { path: "/", entry: "src/main.ts", metadata, importMap },
        { path: "/two/", entry: "src/two.ts", metadata },
      ],
      external: ["lib"],
    });
    const { base } = await startDev(root);
    const broken = await visit(base, "/two/", false);
    expect(broken.status).toBe(200);
    expect(broken.errors.join("\n")).toMatch(/"lib"/);
    expect(await visit(base)).toMatchObject({
      result: { same: true },
      errors: [],
    });
  });

  it("UI16.8 answers the same with no list and an empty one", async () => {
    const root = await fixture({
      ...packages,
      ...mapped,
      ...devFiles,
      "src/main.ts": `import { thing } from "lib"; console.log(thing);`,
    });
    const responses = async (config: LandingPageConfig) => {
      await writeConfig(root, config);
      const server = await startDev(root);
      const texts = [];
      for (const path of ["/", "/src/main.ts"]) {
        const response = await fetch(`${server.base}${path}`);
        expect(response.status).toBe(200);
        const text = await response.text();
        // Asked for as a browser would: until then the bundler holds the
        // dependency open, and its server does not close.
        for (const [, dependency] of text.matchAll(/ from "([^"]+)"/g))
          expect((await fetch(`${server.base}${dependency}`)).status).toBe(200);
        texts.push(text.replace(/\?v=\w+/g, ""));
      }
      await server.close();
      return texts;
    };
    const none = await responses(site());
    expect(none[1]).toContain("lib");
    expect(await responses(site({ external: [] }))).toEqual(none);
  });
});
