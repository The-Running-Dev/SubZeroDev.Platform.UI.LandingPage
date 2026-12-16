import { realpathSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { join, resolve, sep } from "node:path";
import { assertWithinResolved } from "./paths.js";

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};
const DEFAULT_CONTENT_TYPE = "application/octet-stream";

function contentTypeFor(path: string): string {
  const dot = path.lastIndexOf(".");
  const slash = path.lastIndexOf(sep);
  if (dot <= slash) return DEFAULT_CONTENT_TYPE;
  return CONTENT_TYPES[path.slice(dot).toLowerCase()] ?? DEFAULT_CONTENT_TYPE;
}

/**
 * Resolves a request pathname to a candidate path under `root`, or `undefined`
 * when it decodes to something lexically outside it. Percent-decoded once
 * before resolution, so a `..` segment — literal or percent-escaped — can
 * never escape `root` lexically; containment against a symlinked candidate is
 * decided separately by `resolveTarget`, through `assertWithinResolved`.
 */
function resolveWithinRoot(root: string, pathname: string): string | undefined {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return undefined;
  }
  const target = resolve(root, `.${decoded}`);
  const boundary = root.endsWith(sep) ? root : root + sep;
  if (target !== root && !target.startsWith(boundary)) return undefined;
  return target;
}

/**
 * Resolves a request pathname to a path inside `root`, or `undefined` when the
 * candidate — after any directory-index rewrite — cannot be read (it does not
 * exist) or resolves outside `root` through a symlink. `realRoot` is `root`
 * already resolved through `realpath` once for the server's lifetime, so this
 * doesn't re-resolve it on every request. `assertWithinResolved` decides
 * symlink containment for every case; nothing here compares paths itself
 * (**C33**).
 */
async function resolveTarget(
  root: string,
  realRoot: string,
  pathname: string,
): Promise<{ target: string; rewritten: boolean } | undefined> {
  const candidate = resolveWithinRoot(root, pathname);
  if (!candidate) return undefined;
  let target = candidate;
  let rewritten = false;
  if (pathname.endsWith("/")) {
    target = join(candidate, "index.html");
  } else {
    const stats = await stat(candidate).catch(() => undefined);
    if (stats?.isDirectory()) {
      target = join(candidate, "index.html");
      rewritten = true;
    }
  }
  try {
    await assertWithinResolved(realRoot, target, "Requested path");
  } catch {
    return undefined;
  }
  return { target, rewritten };
}

/**
 * The address a page asked for without its trailing slash is sent to: the
 * pathname with one added, then the query (and fragment, which a client never
 * sends) exactly as it arrived. A leading run of `/` and `\` is collapsed to a
 * single `/` first, because a `Location` beginning `//` or `/\` is read by a
 * browser as a host, not a path — appending a slash to the target it was sent
 * would turn `//alpha` into a redirect to the host `alpha` (**C39**). Shared
 * with the adapter dev server so the two cannot disagree about it.
 */
export function slashLocation(pathname: string, rest: string): string {
  const path = pathname.replace(/^[/\\]+/, "/");
  return (path.endsWith("/") ? path : `${path}/`) + rest;
}

/**
 * The query and fragment of a request target as sent, including their first
 * `?` or `#`; empty when it has neither. Cut at the same character
 * `pathnameOf` cuts at, so the two partition the target.
 */
export function queryOf(requestTarget: string | undefined): string {
  const target = requestTarget ?? "";
  const end = target.search(/[?#]/);
  return end === -1 ? "" : target.slice(end);
}

/**
 * Cuts a request target down to its pathname. The target is a path, not a URL:
 * resolving it against a base would read a leading `//` as an authority, which
 * both swallows the first segment and throws `ERR_INVALID_URL` when what
 * follows is not a host — `GET //` would end the process rather than answer.
 * Cutting at the first `?` or `#` is what keeps a query or a fragment off the
 * filesystem, and leaves percent-encoding for `resolveWithinRoot` to decode
 * exactly once.
 */
function pathnameOf(requestTarget: string | undefined): string {
  const target = requestTarget ?? "/";
  const end = target.search(/[?#]/);
  const pathname = end === -1 ? target : target.slice(0, end);
  return pathname.startsWith("/") ? pathname : `/${pathname}`;
}

/**
 * Serves an already-built site directory over `node:http`. `preview` and
 * generic `dev` share this implementation (design/20-contract.md, "Serving
 * built output") so the two can never diverge on resolution, containment, or
 * content type — the built tree is the artifact that ships.
 */
export function createStaticServer(outDir: string): Server {
  const root = resolve(outDir);
  const realRoot = realpathSync(root);
  return createServer((request, response) => {
    void (async () => {
      const pathname = pathnameOf(request.url);
      const resolved = await resolveTarget(root, realRoot, pathname);
      const target = resolved?.target;
      const data = target
        ? await readFile(target).catch(() => undefined)
        : undefined;
      if (!data || !resolved) {
        response.writeHead(404);
        response.end("Not found");
        return;
      }
      // Decided only now, after containment and a successful read, so the slash
      // form is promised only where it would return a document (**C39**).
      // Temporary, because a browser remembers a permanent redirect and would
      // apply it to the next site served on this port.
      if (resolved.rewritten) {
        response.writeHead(307, {
          Location: slashLocation(pathname, queryOf(request.url)),
        });
        response.end();
        return;
      }
      response.writeHead(200, {
        "Content-Type": contentTypeFor(resolved.target),
      });
      response.end(data);
    })();
  });
}
