import type {
  LandingPageBodyRoute,
  LandingPageEntryRoute,
  LandingPageRoute,
} from "./index.js";

type RouteFields = Partial<LandingPageEntryRoute & LandingPageBodyRoute>;

/** A `<style>` element ends at this string, so CSS carrying it escapes the head. */
const styleEnd = /<\/style/i;

/**
 * A route path becomes a filesystem path under the generated entry directory,
 * so a segment that a path resolver treats as a traversal, or that carries a
 * separator in any encoding, would write the document outside that directory.
 * The allowed segment excludes `%`, so no percent-escape survives to decode.
 */
const segment = /^[A-Za-z0-9._-]+$/;

/** Rejects a route path that does not name exactly one directory per segment. */
export function assertRoutePath(path: unknown): void {
  if (typeof path !== "string" || !path.startsWith("/") || !path.endsWith("/"))
    throw new Error(
      `Route path '${String(path)}' must start and end with '/'.`,
    );
  if (path === "/") return;
  for (const part of path.slice(1, -1).split("/"))
    if (!segment.test(part) || part === "." || part === "..")
      throw new Error(`Route path '${path}' has an invalid segment '${part}'.`);
}

export function isBodyRoute(
  route: LandingPageRoute,
): route is LandingPageBodyRoute {
  return typeof (route as RouteFields).body === "string";
}

/** Rejects a route set in which two routes would generate one output document. */
export function assertUniquePaths(routes: readonly LandingPageRoute[]): void {
  const seen = new Set<string>();
  for (const route of routes) {
    if (seen.has(route.path))
      throw new Error(`Duplicate route path '${route.path}'.`);
    seen.add(route.path);
  }
}

const importMapKeys = ["imports", "scopes", "integrity"];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function assertStringMap(path: string, label: string, value: unknown): void {
  if (!isPlainObject(value))
    throw new Error(`Route '${path}' ${label} must be a plain object.`);
  for (const [key, entry] of Object.entries(value))
    if (entry !== undefined && typeof entry !== "string")
      throw new Error(
        `Route '${path}' ${label}[${JSON.stringify(key)}] must be a string.`,
      );
}

/**
 * Rejects an import map that is not the shape a browser reads (C36). A key whose
 * value is `undefined` is absent; `null` is not. Content is never checked.
 */
function assertImportMap(path: string, map: unknown): void {
  if (!isPlainObject(map))
    throw new Error(`Route '${path}' importMap must be a plain object.`);
  for (const key of Object.keys(map))
    if (!importMapKeys.includes(key))
      throw new Error(
        `Route '${path}' importMap has an unknown key ${JSON.stringify(key)}; allowed keys are imports, scopes and integrity.`,
      );
  if (map.imports !== undefined)
    assertStringMap(path, "importMap.imports", map.imports);
  if (map.integrity !== undefined)
    assertStringMap(path, "importMap.integrity", map.integrity);
  if (map.scopes !== undefined) {
    if (!isPlainObject(map.scopes))
      throw new Error(
        `Route '${path}' importMap.scopes must be a plain object.`,
      );
    for (const [scope, entries] of Object.entries(map.scopes))
      if (entries !== undefined)
        assertStringMap(
          path,
          `importMap.scopes[${JSON.stringify(scope)}]`,
          entries,
        );
  }
}

/** Rejects a route that declares neither route form, both, or a misplaced field. */
export function assertRoute(route: LandingPageRoute): void {
  const fields = route as RouteFields;
  assertRoutePath(fields.path);
  const entry = typeof fields.entry === "string";
  const body = typeof fields.body === "string";
  if (entry === body)
    throw new Error(
      `Route '${fields.path}' must declare exactly one of 'entry' and 'body'.`,
    );
  if (entry) {
    if (fields.stylesheet !== undefined)
      throw new Error(
        `Route '${fields.path}' declares 'stylesheet' with 'entry'; a stylesheet belongs to a body route.`,
      );
    if (fields.importMap !== undefined)
      assertImportMap(fields.path as string, fields.importMap);
    return;
  }
  if (fields.importMap !== undefined)
    throw new Error(
      `Route '${fields.path}' declares 'importMap' with 'body'; an import map belongs to an entry route.`,
    );
  if (fields.stylesheet === undefined) return;
  if (styleEnd.test(fields.stylesheet))
    throw new Error(
      `Route '${fields.path}' declares a stylesheet containing '</style'.`,
    );
}

/**
 * Whether a map names a specifier the way a browser matches it: a key of
 * `imports`, or of any one scope, equals it or ends in `/` and is its start.
 */
export function namesSpecifier(
  route: LandingPageRoute,
  specifier: string,
): boolean {
  if (isBodyRoute(route) || route.importMap === undefined) return false;
  const { imports, scopes } = route.importMap;
  return [imports, ...Object.values(scopes ?? {})].some((entries) =>
    Object.entries(entries ?? {}).some(
      ([key, value]) =>
        value !== undefined &&
        (key === specifier || (key.endsWith("/") && specifier.startsWith(key))),
    ),
  );
}

/** Not a path and not a URL by itself, which is what a browser calls bare. */
function isBareSpecifier(specifier: string): boolean {
  return (
    specifier !== "" &&
    !/^(\.{0,2}\/)/.test(specifier) &&
    !URL.canParse(specifier)
  );
}

/**
 * Rejects a site's shared-specifier list that is not an array of bare
 * specifiers each named by some route's import map (**C43**).
 */
export function assertExternal(
  external: unknown,
  routes: readonly LandingPageRoute[],
): void {
  if (external === undefined) return;
  if (!Array.isArray(external))
    throw new Error("'external' must be an array of strings.");
  // Indexed, so that a hole in the array is seen as the non-string it reads as.
  for (let index = 0; index < external.length; index++) {
    const entry: unknown = external[index];
    if (typeof entry !== "string")
      throw new Error(`'external' entry ${index} must be a string.`);
    const name = JSON.stringify(entry);
    if (!isBareSpecifier(entry) || entry.endsWith("/"))
      throw new Error(
        `'external' entry ${name} must be a bare module specifier that does not end in '/'.`,
      );
    if (!routes.some((route) => namesSpecifier(route, entry)))
      throw new Error(
        `'external' entry ${name} is named by no route's import map.`,
      );
  }
}
