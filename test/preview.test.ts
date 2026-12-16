import { spawn, type ChildProcess } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { request as httpRequest, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildAdapter } from "../src/adapter.js";
import { buildGeneric } from "../src/generic.js";
import { createStaticServer } from "../src/staticServer.js";
import { stop } from "./stop.js";

const cli = join(process.cwd(), "src", "cli.ts");
// See test/json-source.test.ts for why the loader is resolved here rather than
// passed as the bare specifier "tsx".
const tsxLoader = import.meta.resolve("tsx");

const roots: string[] = [];
const servers: Server[] = [];
const children: ChildProcess[] = [];

afterEach(async () => {
  await Promise.all(children.splice(0).map(stop));
  await Promise.all(
    servers
      .splice(0)
      .map(
        (server) =>
          new Promise<void>((resolveClose) =>
            server.close(() => resolveClose()),
          ),
      ),
  );
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  );
});

async function listen(outDir: string): Promise<string> {
  const server = createStaticServer(outDir);
  servers.push(server);
  await new Promise<void>((resolveListen) =>
    server.listen(0, "127.0.0.1", () => resolveListen()),
  );
  const { port } = server.address() as { port: number };
  return `http://127.0.0.1:${port}`;
}

/**
 * Issues a request by raw path, bypassing the WHATWG URL normalization a
 * string-based `fetch()` call would apply to a `..` segment or a `#` fragment
 * before the request ever leaves the client.
 */
function rawGet(
  base: string,
  path: string,
  method = "GET",
): Promise<{
  status: number;
  body: string;
  contentType: string | undefined;
  location: string | undefined;
}> {
  const { hostname, port } = new URL(base);
  return new Promise((resolvePromise, reject) => {
    const request = httpRequest(
      { hostname, port, path, method },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () =>
          resolvePromise({
            status: response.statusCode ?? 0,
            body: Buffer.concat(chunks).toString("utf8"),
            contentType: response.headers["content-type"],
            location: response.headers.location,
          }),
        );
      },
    );
    request.on("error", reject);
    request.end();
  });
}

async function fixtureRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "szd-preview-"));
  roots.push(root);
  return root;
}

/** A minimal built tree, laid out by hand rather than through a real build. */
async function plainOutDir(root: string): Promise<string> {
  const outDir = join(root, "dist");
  await mkdir(join(outDir, "roadmap"), { recursive: true });
  await mkdir(join(outDir, "assets"), { recursive: true });
  await writeFile(join(outDir, "index.html"), "<html>home</html>", "utf8");
  await writeFile(
    join(outDir, "roadmap", "index.html"),
    "<html>roadmap</html>",
    "utf8",
  );
  await writeFile(
    join(outDir, "assets", "app.js"),
    "console.log('js')",
    "utf8",
  );
  await writeFile(join(outDir, "weird.xyz"), "unmapped extension", "utf8");
  await writeFile(join(root, "secret.json"), '{"leak":true}', "utf8");
  return outDir;
}

describe("static server: resolution and containment", () => {
  it("serves '/' and a route with a trailing slash, sends one without it to the slash form, and 404s a path naming no file (UI9.1, UI14.9)", async () => {
    const root = await fixtureRoot();
    const outDir = await plainOutDir(root);
    const base = await listen(outDir);

    expect((await rawGet(base, "/")).body).toBe("<html>home</html>");
    const bare = await rawGet(base, "/roadmap");
    expect(bare.status).toBe(307);
    expect(bare.location).toBe("/roadmap/");
    expect(bare.body).toBe("");
    // A client that follows the redirect receives the page (UI14.9).
    const followed = await fetch(`${base}/roadmap`);
    expect(followed.url).toBe(`${base}/roadmap/`);
    expect(await followed.text()).toBe("<html>roadmap</html>");
    expect((await rawGet(base, "/roadmap/")).body).toBe("<html>roadmap</html>");
    expect((await rawGet(base, "/nope")).status).toBe(404);
  });

  it("treats a request target beginning with '//' as a path, not an authority — the server answers rather than dying (UI9.1)", async () => {
    const root = await fixtureRoot();
    const outDir = await plainOutDir(root);
    const base = await listen(outDir);

    // '//' has no parseable host, so resolving it against a base throws; the
    // first segment of '//assets/app.js' would be eaten as one. Either way the
    // process must survive and the path must reach the filesystem intact.
    expect((await rawGet(base, "//")).body).toBe("<html>home</html>");
    expect((await rawGet(base, "//?v=1")).body).toBe("<html>home</html>");
    const asset = await rawGet(base, "//assets/app.js");
    expect(asset.status).toBe(200);
    expect(asset.body).toBe("console.log('js')");
  });

  it("derives Content-Type from the extension, and still carries a header for an unmapped one (UI9.2)", async () => {
    const root = await fixtureRoot();
    const outDir = await plainOutDir(root);
    const base = await listen(outDir);

    expect((await rawGet(base, "/")).contentType).toContain("text/html");
    expect((await rawGet(base, "/assets/app.js")).contentType).toContain(
      "javascript",
    );
    const unmapped = await rawGet(base, "/weird.xyz");
    expect(unmapped.status).toBe(200);
    expect(unmapped.contentType).toBeTruthy();
  });

  it("keeps a literal or percent-encoded '..' outside outDir, 404ing without leaking a filesystem path (UI9.3)", async () => {
    const root = await fixtureRoot();
    const outDir = await plainOutDir(root);
    const base = await listen(outDir);

    const literal = await rawGet(base, "/../secret.json");
    expect(literal.status).toBe(404);
    expect(literal.body).not.toContain(root);
    expect(literal.body).not.toContain("leak");

    const encoded = await rawGet(base, "/%2e%2e/secret.json");
    expect(encoded.status).toBe(404);
    expect(encoded.body).not.toContain(root);
    expect(encoded.body).not.toContain("leak");
  });

  it("404s a request for a file inside outDir that is a symbolic link to a file outside it, leaking no filesystem path (UI11.4)", async () => {
    const root = await fixtureRoot();
    const outDir = await plainOutDir(root);
    await symlink(
      join(root, "secret.json"),
      join(outDir, "linked-secret.json"),
    );
    const base = await listen(outDir);

    const response = await rawGet(base, "/linked-secret.json");
    expect(response.status).toBe(404);
    expect(response.body).not.toContain(root);
    expect(response.body).not.toContain("leak");
  });

  it("does not throw or answer 500 for a request naming a path that does not exist (UI11.5)", async () => {
    const root = await fixtureRoot();
    const outDir = await plainOutDir(root);
    const base = await listen(outDir);

    const response = await rawGet(base, "/does/not/exist.html");
    expect(response.status).toBe(404);
  });

  it("serves a file reached through a symbolic link that stays inside outDir (UI11.6)", async () => {
    const root = await fixtureRoot();
    const outDir = await plainOutDir(root);
    await symlink(join(outDir, "assets", "app.js"), join(outDir, "linked.js"));
    const base = await listen(outDir);

    const response = await rawGet(base, "/linked.js");
    expect(response.status).toBe(200);
    expect(response.body).toBe("console.log('js')");
  });

  it("resolves '/index.html?v=1' and '/#top' to the home document — the query and fragment never reach the filename (UI9.4)", async () => {
    const root = await fixtureRoot();
    const outDir = await plainOutDir(root);
    const base = await listen(outDir);

    expect((await rawGet(base, "/index.html?v=1")).body).toBe(
      "<html>home</html>",
    );
    expect((await rawGet(base, "/#top")).body).toBe("<html>home</html>");
  });
});

describe("static server: trailing-slash redirect (UI14)", () => {
  async function alphaOutDir(root: string): Promise<string> {
    const outDir = await plainOutDir(root);
    await mkdir(join(outDir, "alpha"), { recursive: true });
    await writeFile(
      join(outDir, "alpha", "index.html"),
      "<html>alpha</html>",
      "utf8",
    );
    return outDir;
  }

  it("answers 307 to the slash form without the page, and 200 for '/alpha/' and '/' (UI14.1)", async () => {
    const root = await fixtureRoot();
    const base = await listen(await alphaOutDir(root));

    for (const method of ["GET", "HEAD"]) {
      const bare = await rawGet(base, "/alpha", method);
      expect(bare.status).toBe(307);
      expect(bare.location).toBe("/alpha/");
      expect(bare.body).toBe("");
    }
    const slash = await rawGet(base, "/alpha/");
    expect(slash.status).toBe(200);
    expect(slash.body).toBe("<html>alpha</html>");
    expect((await rawGet(base, "/")).body).toBe("<html>home</html>");
  });

  it("carries the query unchanged (UI14.3)", async () => {
    const root = await fixtureRoot();
    const base = await listen(await alphaOutDir(root));

    expect((await rawGet(base, "/alpha?x=1&y=%2F")).location).toBe(
      "/alpha/?x=1&y=%2F",
    );
    expect((await rawGet(base, "/alpha?")).location).toBe("/alpha/?");
  });

  async function expectNoRedirect(
    base: string,
    root: string,
    paths: string[],
  ): Promise<void> {
    for (const path of paths) {
      const answer = await rawGet(base, path);
      expect(answer.status, path).toBe(404);
      expect(answer.location, path).toBeUndefined();
      expect(answer.body, path).not.toContain(root);
    }
  }

  it("does not redirect to an empty folder, outside the folder served, or to a name that does not exist (UI14.4)", async () => {
    const root = await fixtureRoot();
    const outDir = await alphaOutDir(root);
    await mkdir(join(outDir, "empty"), { recursive: true });
    await mkdir(join(root, "outside"), { recursive: true });
    await writeFile(
      join(root, "outside", "index.html"),
      "<html>outside</html>",
      "utf8",
    );
    const base = await listen(outDir);

    await expectNoRedirect(base, root, [
      "/empty",
      "/../outside",
      "/%2e%2e/outside",
      "/nope",
    ]);
  });

  // Needs a symbolic link, which this Windows host refuses to create without
  // elevation; it runs on Linux CI.
  it("does not redirect through a symbolic link leading outside the folder served (UI14.4)", async () => {
    const root = await fixtureRoot();
    const outDir = await alphaOutDir(root);
    await mkdir(join(outDir, "leaky"), { recursive: true });
    await symlink(
      join(root, "secret.json"),
      join(outDir, "leaky", "index.html"),
    );
    await mkdir(join(root, "outside"), { recursive: true });
    await writeFile(
      join(root, "outside", "index.html"),
      "<html>outside</html>",
      "utf8",
    );
    await symlink(join(root, "outside"), join(outDir, "linked"), "dir");
    const base = await listen(outDir);

    await expectNoRedirect(base, root, ["/leaky", "/linked"]);
  });

  it("serves a file as before, including one whose name has no extension (UI14.5)", async () => {
    const root = await fixtureRoot();
    const outDir = await alphaOutDir(root);
    await writeFile(join(outDir, "LICENSE"), "plain text", "utf8");
    const base = await listen(outDir);

    const asset = await rawGet(base, "/assets/app.js");
    expect(asset.status).toBe(200);
    expect(asset.body).toBe("console.log('js')");
    const bare = await rawGet(base, "/LICENSE");
    expect(bare.status).toBe(200);
    expect(bare.body).toBe("plain text");
  });

  it("never answers with a Location naming another host (UI14.7)", async () => {
    const root = await fixtureRoot();
    const outDir = await alphaOutDir(root);
    // A folder named like a host, so that `//example.com/alpha` reaches a page
    // too when the target is read as a path.
    await mkdir(join(outDir, "example.com", "alpha"), { recursive: true });
    await writeFile(
      join(outDir, "example.com", "alpha", "index.html"),
      "<html>host-named</html>",
      "utf8",
    );
    const base = await listen(outDir);

    let reached = 0;
    for (const target of [
      "//alpha",
      "/\\alpha",
      "//example.com/alpha",
      "/\\example.com/alpha",
    ]) {
      const answer = await rawGet(base, target);
      if (answer.status !== 307) continue;
      reached += 1;
      const resolved = new URL(answer.location ?? "", base);
      expect(resolved.origin, target).toBe(new URL(base).origin);
    }
    // `//alpha` is read as a path on every platform, so it must redirect: a
    // server appending a slash to the target it was sent would answer
    // `//alpha/`, which a browser reads as the host `alpha`.
    expect(reached).toBeGreaterThanOrEqual(2);
    expect((await rawGet(base, "//alpha")).location).toBe("/alpha/");
    expect((await rawGet(base, "//example.com/alpha")).location).toBe(
      "/example.com/alpha/",
    );
  });
});

describe("static server: real built trees", () => {
  it("serves a custom-adapter build's routes with a Content-Type its module script executes under (UI9.1, UI9.2)", async () => {
    const root = await fixtureRoot();
    const site = join(root, "site");
    await mkdir(join(site, "src"), { recursive: true });
    await writeFile(
      join(site, "landing.config.ts"),
      `export default { routes: [ { path: "/", entry: "src/main.ts", metadata: { title: "Home", description: "Home page" } }, { path: "/roadmap/", body: "<main>Roadmap</main>", metadata: { title: "Roadmap", description: "Roadmap page" } } ] };`,
      "utf8",
    );
    await writeFile(
      join(site, "src", "main.ts"),
      "document.querySelector('#root')!.textContent = 'home';",
      "utf8",
    );
    const outDir = join(site, "dist");
    await buildAdapter(root, "site/landing.config.ts", outDir);
    const base = await listen(outDir);

    const homeResponse = await rawGet(base, "/");
    expect(homeResponse.contentType).toContain("text/html");
    expect(homeResponse.body).toContain("<title>Home</title>");
    const scriptMatch = homeResponse.body.match(
      /<script type="module"[^>]* src="([^"]+)">/,
    );
    if (!scriptMatch) throw new Error("home document has no module script");
    const scriptResponse = await rawGet(base, scriptMatch[1]);
    expect(scriptResponse.status).toBe(200);
    expect(scriptResponse.contentType).toContain("javascript");

    // Without the slash it is the redirect, and a client following it gets the
    // page (UI14.9).
    expect((await rawGet(base, "/roadmap")).location).toBe("/roadmap/");
    expect(await (await fetch(`${base}/roadmap`)).text()).toContain(
      "<title>Roadmap</title>",
    );
    expect((await rawGet(base, "/roadmap/")).body).toContain(
      "<title>Roadmap</title>",
    );
  });

  it("serves a generic-mode build by the same rules — resolution, containment and Content-Type (UI9.6)", async () => {
    const root = await fixtureRoot();
    await mkdir(join(root, "site"), { recursive: true });
    await writeFile(join(root, "README.md"), "# Example\n\nBody.\n", "utf8");
    await writeFile(
      join(root, "CHANGELOG.md"),
      "# Changelog\n\n- one\n",
      "utf8",
    );
    const outDir = join(root, "site", "dist");
    await buildGeneric({
      root,
      readme: "README.md",
      siteReadme: "site/README.md",
      changelog: "CHANGELOG.md",
      css: "site/theme.css",
      publicDir: "site/public",
      outDir,
    });
    const base = await listen(outDir);

    expect((await rawGet(base, "/")).contentType).toContain("text/html");
    expect((await rawGet(base, "/changelog")).location).toBe("/changelog/");
    expect(await (await fetch(`${base}/changelog`)).text()).toContain(
      "Changelog",
    );
    expect((await rawGet(base, "/changelog/")).body).toContain("Changelog");
    expect((await rawGet(base, "/assets/szd-base.css")).contentType).toContain(
      "text/css",
    );
    expect((await rawGet(base, "/../README.md")).status).toBe(404);
  });
});

/** Spawns the CLI so `command` and any `args` stay alive until `kill()`d, resolving once the listening URL is logged. */
async function spawnServer(
  root: string,
  command: string,
  args: string[] = [],
): Promise<{ base: string; kill: () => void }> {
  const child = spawn(
    process.execPath,
    ["--import", tsxLoader, cli, command, ...args],
    { cwd: root },
  );
  children.push(child);
  let output = "";
  const base = await new Promise<string>((resolvePromise, reject) => {
    child.stdout?.on("data", (chunk: Buffer) => {
      output += chunk.toString("utf8");
      const match = output.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match) resolvePromise(match[0]);
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      output += chunk.toString("utf8");
    });
    child.on("exit", (code) =>
      reject(
        new Error(`'${command}' exited (${code}) before listening: ${output}`),
      ),
    );
    child.on("error", reject);
  });
  return { base, kill: () => child.kill() };
}

describe("preview command", () => {
  it("builds first, then serves --out-dir on --port, ignoring an --adapter and a --source-map that would each change what is built (UI9.5, UI9.8)", async () => {
    const root = await fixtureRoot();
    await mkdir(join(root, "site"), { recursive: true });
    await writeFile(
      join(root, "README.md"),
      "# Example\n\nOriginal body.\n",
      "utf8",
    );
    await writeFile(
      join(root, "CHANGELOG.md"),
      "# Changelog\n\n- one\n",
      "utf8",
    );
    // Both flags name something that exists, or fails, only if read: an adapter
    // module that builds and emits a body nothing else emits, and a source map
    // path that is absent — which `build` rejects when `--source-map` is given.
    // A `preview` honouring either would serve the adapter body or not start at
    // all, so this fails if the suppression in `build`'s arguments is dropped.
    await writeFile(
      join(root, "site", "other.config.ts"),
      `export default { routes: [ { path: "/", body: "<main>adapter body</main>", metadata: { title: "Other", description: "Other page" } } ] };`,
      "utf8",
    );
    const outDir = join(root, "custom-out");

    const first = await spawnServer(root, "preview", [
      "--out-dir",
      "custom-out",
      "--port",
      "0",
      "--adapter",
      "site/other.config.ts",
      "--source-map",
      "site/absent.sources.yml",
    ]);
    expect(first.base).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    const served = await rawGet(first.base, "/");
    expect(served.body).toContain("Original body");
    expect(served.body).not.toContain("adapter body");
    first.kill();
    await readFile(join(outDir, "index.html"), "utf8");

    // outDir missing beforehand, and a source edit since the last build: preview
    // rebuilds rather than serving what is (or isn't) already on disk (UI9.8).
    await rm(outDir, { recursive: true, force: true });
    await writeFile(
      join(root, "README.md"),
      "# Example\n\nEdited body.\n",
      "utf8",
    );
    const second = await spawnServer(root, "preview", [
      "--out-dir",
      "custom-out",
      "--port",
      "0",
    ]);
    expect((await rawGet(second.base, "/")).body).toContain("Edited body");
    second.kill();
  }, 20_000);
});

describe("generic dev", () => {
  it("serves through the shared static server: no-trailing-slash redirects to a page that resolves, a query no longer 404s, and every 200 carries a Content-Type (UI9.7, UI14.9)", async () => {
    const root = await fixtureRoot();
    await mkdir(join(root, "site"), { recursive: true });
    await writeFile(join(root, "README.md"), "# Example\n\nBody.\n", "utf8");
    await writeFile(
      join(root, "CHANGELOG.md"),
      "# Changelog\n\n- one\n",
      "utf8",
    );

    const dev = await spawnServer(root, "dev", ["--port", "0"]);
    const withoutSlash = await rawGet(dev.base, "/changelog");
    expect(withoutSlash.status).toBe(307);
    expect(withoutSlash.location).toBe("/changelog/");
    const followed = await fetch(`${dev.base}/changelog`);
    expect(followed.status).toBe(200);
    expect(followed.headers.get("content-type")).toContain("text/html");
    expect(await followed.text()).toContain("Changelog");

    const withQuery = await rawGet(dev.base, "/index.html?v=1");
    expect(withQuery.status).toBe(200);
    expect(withQuery.contentType).toContain("text/html");
    dev.kill();
  }, 20_000);
});
