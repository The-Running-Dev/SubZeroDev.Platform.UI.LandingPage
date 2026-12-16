import { describe, expect, it } from "vitest";
import { defineLandingPage, validateLandingPageData } from "../src/index.js";

const metadata = { title: "Home", description: "Home page" };

describe("defineLandingPage", () => {
  it("accepts an entry route and a body route", () => {
    const config = defineLandingPage({
      routes: [
        { path: "/", entry: "src/main.ts", metadata },
        {
          path: "/composed/",
          body: "<main>Composed</main>",
          stylesheet: "main { color: rebeccapurple; }",
          metadata,
        },
      ],
    });
    expect(config.routes).toHaveLength(2);
  });

  it("rejects a configuration without routes", () => {
    expect(() => defineLandingPage({ routes: [] })).toThrow(
      "at least one route",
    );
  });

  it("rejects a route that declares neither an entry nor a body", () => {
    expect(() =>
      defineLandingPage({
        routes: [{ path: "/", metadata } as never],
      }),
    ).toThrow("exactly one of 'entry' and 'body'");
  });

  it("rejects a route that declares both an entry and a body", () => {
    expect(() =>
      defineLandingPage({
        routes: [
          { path: "/", entry: "src/main.ts", body: "<p>both</p>", metadata },
        ],
      }),
    ).toThrow("exactly one of 'entry' and 'body'");
  });

  it("rejects a stylesheet that would close the style element", () => {
    expect(() =>
      defineLandingPage({
        routes: [
          {
            path: "/",
            body: "<p>page</p>",
            stylesheet: "a {}</STYLE>",
            metadata,
          },
        ],
      }),
    ).toThrow("containing '</style'");
  });

  it("rejects a stylesheet declared on an entry route", () => {
    expect(() =>
      defineLandingPage({
        routes: [
          { path: "/", entry: "src/main.ts", stylesheet: "a {}" } as never,
        ],
      }),
    ).toThrow("belongs to a body route");
  });

  it("accepts nested and dotted route path segments", () => {
    expect(
      defineLandingPage({
        routes: [
          { path: "/", entry: "src/main.ts", metadata },
          { path: "/docs/v1.2/", entry: "src/docs.ts", metadata },
          { path: "/.well-known/", entry: "src/known.ts", metadata },
        ],
      }).routes,
    ).toHaveLength(3);
  });

  it("rejects a route path that would traverse out of the entry directory", () => {
    for (const path of ["/../", "/a/../../", "/./", "/a%2f..%2f/", "/a//"])
      expect(() =>
        defineLandingPage({
          routes: [{ path: path as "/", entry: "src/main.ts", metadata }],
        }),
      ).toThrow("invalid segment");
  });

  it("rejects a route path that is not a directory path", () => {
    expect(() =>
      defineLandingPage({
        routes: [{ path: "/about" as "/", entry: "src/main.ts", metadata }],
      }),
    ).toThrow("must start and end with '/'");
  });

  it("rejects two routes that would generate one document", () => {
    expect(() =>
      defineLandingPage({
        routes: [
          { path: "/legal/", body: "<main>a</main>", metadata },
          { path: "/legal/", body: "<main>b</main>", metadata },
        ],
      }),
    ).toThrow("Duplicate route path '/legal/'");
  });
});

describe("LandingPageData", () => {
  it("accepts the versioned generic model", () => {
    expect(
      validateLandingPageData({
        version: 1,
        kind: "generic",
        home: { markdown: "# Home\n\nDescription." },
        changelog: { markdown: "# Changelog\n\n- First" },
        themeCss: "body { color: rebeccapurple; }",
      }),
    ).toMatchObject({ kind: "generic", version: 1 });
  });

  it("rejects unknown fields and runtime data on a body route", () => {
    expect(() =>
      validateLandingPageData({
        version: 1,
        kind: "generic",
        home: { markdown: "# Home\n\nDescription." },
        changelog: { markdown: "# Changelog\n\n- First" },
        unexpected: true,
      }),
    ).toThrow("unknown field");
    expect(() =>
      validateLandingPageData({
        version: 1,
        kind: "adapter",
        routes: [
          {
            path: "/",
            body: "<main>Home</main>",
            dataSourceIds: ["runtime"],
            metadata,
          },
        ],
      }),
    ).toThrow("body route");
  });

  it("rejects a model route path that would traverse out of the entry directory", () => {
    expect(() =>
      validateLandingPageData({
        version: 1,
        kind: "adapter",
        routes: [{ path: "/../", body: "<h1>escaped</h1>", metadata }],
      }),
    ).toThrow("invalid segment");
  });

  it("accepts an adapter model declaring site-wide styles (UI7.3)", () => {
    expect(
      validateLandingPageData({
        version: 1,
        kind: "adapter",
        styles: ["site/base.css", "site/type.css"],
        routes: [{ path: "/", body: "<main>Home</main>", metadata }],
      }),
    ).toMatchObject({ styles: ["site/base.css", "site/type.css"] });
  });

  it("rejects a model that declares one route path twice", () => {
    expect(() =>
      validateLandingPageData({
        version: 1,
        kind: "adapter",
        routes: [
          { path: "/", body: "<main>a</main>", metadata },
          { path: "/", body: "<main>b</main>", metadata },
        ],
      }),
    ).toThrow("Duplicate route path '/'");
  });

  it.each([
    [
      "a route declaring hydrate",
      {
        version: 1,
        kind: "adapter",
        routes: [
          {
            path: "/",
            entry: "src/main.ts",
            metadata,
            hydrate: true,
          },
        ],
      },
      "unknown field 'hydrate'",
    ],
    [
      "route metadata declaring repositoryUrl",
      {
        version: 1,
        kind: "adapter",
        routes: [
          {
            path: "/",
            body: "<main>Home</main>",
            metadata: { ...metadata, repositoryUrl: "https://example.test/" },
          },
        ],
      },
      "unknown field 'repositoryUrl'",
    ],
    [
      "an adapter declaring plugins (UI8.7)",
      {
        version: 1,
        kind: "adapter",
        plugins: [{ name: "x" }],
        routes: [{ path: "/", body: "<main>Home</main>", metadata }],
      },
      "unknown field 'plugins'",
    ],
    [
      "an unsupported version",
      {
        version: 2,
        kind: "generic",
        home: { markdown: "# Home" },
        changelog: { markdown: "# Changes" },
      },
      "version must be 1",
    ],
    [
      "an unknown kind",
      {
        version: 1,
        kind: "unknown",
        home: { markdown: "# Home" },
        changelog: { markdown: "# Changes" },
      },
      "kind must be 'generic' or 'adapter'",
    ],
    [
      "malformed markdown",
      {
        version: 1,
        kind: "generic",
        home: { markdown: 1 },
        changelog: { markdown: "# Changes" },
      },
      "generic.home.markdown must be a string",
    ],
    [
      "malformed metadata",
      {
        version: 1,
        kind: "adapter",
        routes: [
          { path: "/", body: "<main>Home</main>", metadata: { title: "Home" } },
        ],
      },
      "requires string title and description",
    ],
    [
      "an invalid icon relation",
      {
        version: 1,
        kind: "adapter",
        routes: [
          {
            path: "/",
            body: "<main>Home</main>",
            metadata: {
              ...metadata,
              icons: [{ rel: "shortcut", href: "/favicon.ico" }],
            },
          },
        ],
      },
      "icons[0].rel is invalid",
    ],
    [
      "an adapter's styles holding a non-string",
      {
        version: 1,
        kind: "adapter",
        styles: ["site/base.css", 1],
        routes: [{ path: "/", body: "<main>Home</main>", metadata }],
      },
      "adapter.styles must be an array of strings",
    ],
    [
      "a non-numeric Open Graph dimension",
      {
        version: 1,
        kind: "adapter",
        routes: [
          {
            path: "/",
            body: "<main>Home</main>",
            metadata: {
              ...metadata,
              openGraph: {
                title: "Home",
                description: "Home page",
                type: "website",
                url: "https://example.test/",
                imageWidth: "wide",
              },
            },
          },
        ],
      },
      "openGraph.imageWidth must be a number",
    ],
  ])("rejects %s", (_label, value, message) => {
    expect(() => validateLandingPageData(value)).toThrow(message);
  });
});

describe("route import map shape (UI13)", () => {
  const entryRoute = (importMap: unknown) => ({
    path: "/page/",
    entry: "src/main.ts",
    importMap,
    metadata,
  });
  const fromModule = (importMap: unknown): void => {
    defineLandingPage({
      routes: [entryRoute(importMap) as never],
    });
  };
  const fromJson = (importMap: unknown): void => {
    validateLandingPageData({
      version: 1,
      kind: "adapter",
      routes: [JSON.parse(JSON.stringify(entryRoute(importMap)))],
    });
  };

  // Each pair is a map and the text its refusal must carry (UI13.8).
  const refused: [string, unknown, string][] = [
    ["null", null, "importMap"],
    ["a string", "imports", "importMap"],
    ["an array", [], "importMap"],
    ["an unknown key", { import: {} }, '"import"'],
    ["null imports", { imports: null }, "importMap.imports"],
    ["array imports", { imports: [] }, "importMap.imports"],
    ["null scopes", { scopes: null }, "importMap.scopes"],
    ["array scopes", { scopes: [] }, "importMap.scopes"],
    ["null integrity", { integrity: null }, "importMap.integrity"],
    ["array integrity", { integrity: [] }, "importMap.integrity"],
    ["a non-string import", { imports: { a: 1 } }, 'importMap.imports["a"]'],
    ["a null import", { imports: { a: null } }, 'importMap.imports["a"]'],
    [
      "a non-string integrity",
      { integrity: { a: {} } },
      'importMap.integrity["a"]',
    ],
    ["a scope that is a string", { scopes: { "/s/": "x" } }, '"/s/"'],
    [
      "a scope holding a non-string",
      { scopes: { "/s/": { a: 2 } } },
      'importMap.scopes["/s/"]["a"]',
    ],
  ];

  it.each(refused)(
    "refuses %s, naming the route and the key, from a module and from JSON (UI13.8)",
    (_label, map, key) => {
      for (const declare of [fromModule, fromJson])
        expect(() => declare(map)).toThrow(
          expect.objectContaining({
            message: expect.stringContaining("/page/"),
          }),
        );
      for (const declare of [fromModule, fromJson])
        expect(() => declare(map)).toThrow(key);
    },
  );

  it("refuses a Map and a class instance wherever a plain object belongs, from a module (UI13.8)", () => {
    class Holder {
      a = "x";
    }
    for (const bad of [new Map(), new Holder()]) {
      expect(() => fromModule(bad)).toThrow("importMap");
      expect(() => fromModule({ imports: bad })).toThrow("importMap.imports");
      expect(() => fromModule({ integrity: bad })).toThrow(
        "importMap.integrity",
      );
      expect(() => fromModule({ scopes: bad })).toThrow("importMap.scopes");
      expect(() => fromModule({ scopes: { "/s/": bad } })).toThrow('"/s/"');
    }
  });

  it("accepts an object whose prototype is null, and the valid shapes (UI13.8)", () => {
    const bare = Object.create(null) as Record<string, string>;
    bare.a = "https://cdn.example/a.js";
    expect(() => fromModule({ imports: bare })).not.toThrow();
    expect(() =>
      fromModule(Object.assign(Object.create(null), { imports: bare })),
    ).not.toThrow();
    expect(() => fromModule({})).not.toThrow();
    expect(() =>
      fromModule({
        imports: { a: "x" },
        scopes: { "/s/": { a: "y" } },
        integrity: { x: "sha384-z" },
      }),
    ).not.toThrow();
    expect(() => fromJson({ imports: { a: "x" } })).not.toThrow();
  });

  it("treats undefined as absent, at the field and at a key (UI13.6)", () => {
    expect(() => fromModule(undefined)).not.toThrow();
    expect(() =>
      fromModule({
        imports: undefined,
        scopes: { "/s/": undefined },
        integrity: { a: undefined },
      }),
    ).not.toThrow();
  });

  it("refuses a body route declaring importMap on both surfaces, and leaves importmap an unknown field (UI13.9)", () => {
    const body = { path: "/b/", body: "<main>b</main>", metadata };
    expect(() =>
      defineLandingPage({
        routes: [{ ...body, importMap: { imports: {} } } as never],
      }),
    ).toThrow("'/b/'");
    expect(() =>
      validateLandingPageData({
        version: 1,
        kind: "adapter",
        routes: [{ ...body, importMap: { imports: {} } }],
      }),
    ).toThrow("'/b/'");
    expect(() =>
      validateLandingPageData({
        version: 1,
        kind: "adapter",
        routes: [{ path: "/", entry: "src/main.ts", importmap: {}, metadata }],
      }),
    ).toThrow("unknown field 'importmap'");
  });

  it("keeps the model at version 1 when a route declares a map (UI13.7)", () => {
    expect(
      validateLandingPageData({
        version: 1,
        kind: "adapter",
        routes: [
          {
            path: "/",
            entry: "src/main.ts",
            importMap: { imports: { a: "x" } },
            metadata,
          },
        ],
      }),
    ).toMatchObject({ version: 1 });
  });
});
