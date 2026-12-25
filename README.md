# SubZeroDev.Platform.UI.LandingPage

A static landing-page toolkit for repositories that want a README-driven home
page, a changelog route, optional full CSS control, and an auditable GitHub
Pages deployment path.

## Quick start

```powershell
npm install --save-dev subzerodev-platform-ui-landing-page@0.5.0
subzerodev-platform-ui-landing-page build
```

The default inputs are `README.md`, `CHANGELOG.md`, optional `site/README.md`,
optional `site/theme.css`, and optional `site/public/`. The build writes
`site/dist/` with `/` and `/changelog/`.

## Commands

- `build` writes the built site to `site/dist/` (or `--out-dir`).
  It empties that folder first, but only if it is absent, empty, or carries the
  `.szd-output` marker this tool writes; any other folder, the repository root,
  and a link are refused with nothing deleted.
- `dev` resolves the site through the same precedence `build` uses, then
  branches on family: an adapter-family site — a custom `site/landing.config.ts`
  or a `site/sources.public.yml` root model declaring `kind: "adapter"` — is
  served through Vite's dev server, which transforms on request, whichever
  selected it; a generic-family site is built once at startup and served from
  that output, so a source edit needs a restart. A custom-adapter site composed
  by `defineLandingPageData` resolves its declared sources once at startup too —
  re-resolving per request would refetch every source on every navigation — so
  editing that configuration also needs a restart, and a source that cannot be
  resolved ends `dev` before it starts listening. Declared site-wide `styles`
  are linked and served here as well as in the build; `#szd-json-sources` is
  emitted here too wherever a prefetch has run, byte-identical to the build-time
  script for the same route. Both `dev` and `preview` answer a page address
  without its trailing slash with a `307` redirect to the slash form — a local
  convenience, not a promise about the deployed host.
- `preview` builds, then serves the real built output — the same tree `build`
  writes, fingerprinted asset names and all — on `--out-dir` (default
  `site/dist/`) and `--port` (default `4173`).
- `check` builds into a discarded temporary directory, to verify the build
  succeeds without writing `site/dist/`.
- `generate-changelog` derives changelog entries from first-parent Git history,
  newest first, inferring the repository from `origin` unless
  `--repository owner/name` names it. A subject ending in `(#<digits>)` becomes
  a pull-request link, and one matching `update changelog` is dropped so the
  command's own commits never accumulate in its output. `--check` compares
  against the existing file instead of writing it.
- `merge` copies a built site into a docs deployment tree without touching a
  protected path.

`--base-path` (default `/`) prefixes the generic shell's self-links and
stylesheet hrefs, for a site deployed under a project subpath. The composite
action and the reusable workflow carry it too, as the `base-path` input,
alongside `docs-url` and `canonical-url` for the site's documentation and
canonical addresses.

## JSON site data

> Requires `subzerodev-platform-ui-landing-page@0.4.1`, which the quick start
> above installs. Nothing in this section or the next exists in `0.3.0`. Use
> `0.4.1` rather than `0.4.0`: that release reported only the first failing
> declared source, so correcting a malformed input revealed the next one instead
> of all of them.

When `site/sources.public.yml` exists, the builder reads the `landing-page`
source through `subzerodev-data-json@0.2.0`. Pass `--source-map` and
`--source-id` to select another map or source. The selected root source must
use `at: build`; an unavailable or invalid declared source fails the build and
does not fall back to legacy inputs. Pass `--fallback-source-id` to name another
`at: build` source that replaces the root model when the root is the only source
that failed; the substitution is reported on stderr rather than made silently.

Its JSON payload is a versioned `LandingPageData` object. A `generic` model
carries home, optional supplemental, and changelog Markdown; an `adapter` model
carries the same route declarations as the TypeScript adapter. Entry routes can
declare `dataSourceIds`; their filtered public map is emitted as inert JSON in
`#szd-json-sources` for consumer code to parse and load. Generic and body
routes remain static and make no runtime data request.

See [JSON-backed site data](docs/docs/json-site-data.md) for a complete generic-site
example, an entry-route runtime-data example, and the validation rules.

## Routes composed from build-time data

Where a site composes its own markup from structured content, the adapter module
can declare the sources it needs and receive them validated and typed, instead of
serialising finished HTML into a JSON model:

```ts
import {
  defineLandingPage,
  defineLandingPageData,
} from "subzerodev-platform-ui-landing-page";

type Content = { projects: Project[] };

export default defineLandingPageData<Content>(
  { projects: { id: "projects", validate: validateProjects } },
  ({ projects }) =>
    defineLandingPage({
      routes: [
        {
          path: "/",
          body: renderProjects(projects),
          metadata: { title: "Projects", description: "What exists so far." },
        },
      ],
    }),
);
```

Each source names an id declared in `site/sources.public.yml` and the validator
that gives it a type. The validator is required: `T` is a claim about JSON this
package never authored, so an unchecked cast would make the type a lie. A
payload that fails ends the build before composition runs. Every declared
source must resolve at build time; failures are reported together in declaration
order, so one correction cycle can address every malformed input.

When both a source map and an adapter module exist, an adapter declaring sources
takes precedence over the root `LandingPageData` model, because it is that data's
consumer. An adapter declaring none is unaffected and the root model is used, so
adding this changes no existing build.

## Custom adapter

Existing frontend sites can export `defineLandingPage(...)` from
`site/landing.config.ts`. Each route declares static metadata and exactly one of
`entry` and `body`. In addition to the required title and description, route
metadata can carry canonical, Open Graph, X/Twitter, icon, theme-colour and
`<noscript>` values; the adapter emits only the optional fields declared by that
route.

A route `path` starts and ends with `/`, and each segment between them matches
`[A-Za-z0-9._-]+` — so `/`, `/roadmap/` and `/docs/v1.2/` are paths, while
`/about`, `/../` and `/a//` are errors. Two routes may not declare one path.
Both rules apply identically to a `defineLandingPage` configuration and to a
`LandingPageData` model.

An `entry` route names a module, and its document is the toolkit shell —
`<div id="root"></div>` plus a module script. A `body` route supplies the document body itself; that
markup is emitted verbatim, no script is emitted, and the built page loads
nothing. A `body` route may also declare a `stylesheet`, which is emitted as a
`<style>` element in the head, since `<style>` is not valid in the body.

```ts
export default defineLandingPage({
  routes: [
    {
      path: "/",
      body: "<main><h1>Composed at build time</h1></main>",
      stylesheet: "main { font: 1rem/1.5 system-ui; }",
      metadata: { title: "Home", description: "A page that loads no script." },
    },
  ],
});
```

An `entry` route may declare an `importMap` (`imports`, `scopes`, `integrity`),
emitted as an inline `<script type="importmap">` ahead of every module script and
`modulepreload` link, in `build` and `dev` alike, as `JSON.stringify` text with
`<` written `\u003c` and `%` written `\u0025`. A site under a
Content-Security-Policy authorises it by the hash of that exact text; there is no
nonce on a static page. To share one copy of a mapped library between the page and the modules it loads at run time, list its name in the site's `external`; `build` and `dev` both honour the list, and `dev` reads it when it starts. A site with its own Vite
plugins gives up the text and order promises. A `body` route may not declare one.
See [the guide](docs/docs/guide.md).

A configuration may also declare `styles`, repository-relative CSS files that
belong to the site rather than to any one route. Each is linked in the head of
every custom-adapter document — entry and body routes alike — in declaration
order, ahead of a body route's own `stylesheet`, so a route's own CSS overrides
the site-wide rules and never the reverse. No route opts out and no route adds
one of its own.

A declared stylesheet, or a local Markdown asset in a generic build, that
resolves outside the repository root — including through a symbolic link — is
refused, ending the build and naming the declared path rather than publishing
the file.

```ts
export default defineLandingPage({
  styles: ["site/base.css", "site/type.css"],
  routes: [
    {
      path: "/",
      entry: "src/main.ts",
      metadata: { title: "Home", description: "Home page" },
    },
  ],
});
```

A configuration may also declare `plugins`, Vite plugins that reach both `build`
and `dev` from one declared list. Declaring no plugins changes nothing. Declaring
one does: it can rewrite emitted HTML and asset URLs, so the static-head,
route-path and output-layout guarantees above hold only for a site that declares
none — where one is declared, its output is on the consumer. The package's own
plugin keeps its position ahead of a consumer's; `configFile: false` holds
unconditionally, so a plugin may not reintroduce a consumer-owned Vite
configuration file; the production build's `outDir` stays exactly the one the
adapter was called with; and the dev server's `server.fs.allow` stays exactly
the site root plus the resolved `allow` entries, with `server.fs.strict`
always on — a plugin that tries to widen either, whether by declaring it or by
mutating the running server directly, ends the run naming what it tried to
add, rather than taking effect.

```ts
export default defineLandingPage({
  plugins: [react()],
  routes: [
    {
      path: "/",
      entry: "src/main.tsx",
      metadata: { title: "Home", description: "Home page" },
    },
  ],
});
```

## Development

```powershell
npm install
npm run check
```

## Compatibility

Generic-site DOM selectors and CSS custom properties beginning `szd-` are the
public styling contract. During `0.x`, consumers pin exact package versions and
workflow SHAs. A later `1.0.0` will use semantic-versioning major releases for
breaking CSS or DOM changes.
