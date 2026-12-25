# UI slices

## How this document is kept

Slices are numbered `UI<n>` and criteria `UI<n>.<m>`. **Neither is ever reused or
renumbered**: removing a criterion leaves a gap, because the id is what an
issue's checkbox refers to and what `/track` matches drift on. A reworded
criterion is the same criterion.

A slice moves to `## Landed` once its work is merged and, where the slice ships
one, its package version is published; the published handoff is recorded on the
slice itself. **Landed slices are never rewritten.** A re-run of `/slices` only
appends to `## Outstanding`.

Publishing an npm version needs explicit authorization every time, so no slice
carries its release as an acceptance criterion.

## Landed

### UI1 — Reusable package, CLI, and GitHub delivery

**Status:** complete

Delivers the generic renderer, custom adapter seam, changelog generator,
protected merge, composite action, and reusable Pages workflow.

Published handoff: npm `subzerodev-platform-ui-landing-page@0.1.0` and source
commit `d2625b7be51585371d9f0b6c0b435c25e6ea4ade`; `v0.1.0` is a convenience
tag. Consumers pin the action by that commit SHA.

### UI2 — Custom-adapter static-head contract

**Status:** complete

Delivers the typed static-head metadata that an existing custom site needs to
retain its canonical URL, social metadata, icons, theme colour and no-script
fallback when it adopts the reusable adapter. The package emits only declared
optional elements and escapes every supplied value. The correction is released
as a new immutable `0.x` package version; consumers continue to pin exactly.

Published handoff: npm `subzerodev-platform-ui-landing-page@0.2.0` from
source commit `69ec6db0de0dce467e5414cfb8ed670f51b117d1`; consumers pin the
package version exactly.

### UI3 — Caller-supplied route body

**Status:** complete

Delivers a second custom-adapter route form. A body route supplies the document
body itself instead of receiving the fixed `<div id="root"></div>` and entry
script, and the emitted document then loads no script at all. Such a route may
also declare a stylesheet, which the adapter emits as a `<style>` element in the
head because `<style>` is not conforming inside `<body>`. Entry routes keep
their existing shell and their existing type, so this is additive: a `0.2.0`
consumer's configuration builds unchanged.

Published handoff: npm `subzerodev-platform-ui-landing-page@0.3.0` from
source commit `ab44435e3bc1af90509dd0364856a84aa7d932e8`; consumers pin the
package version exactly.

## Outstanding

### UI4 — JSON-backed landing data

**Status:** complete

Delivers a versioned JSON site model through `subzerodev-data-json`, preferred
when a public source map exists and falling back to the current TypeScript
adapter and README/changelog modes only when it does not. The root model resolves
at build time. Entry routes may expose a filtered public source map to consumer
code through escaped inert `#szd-json-sources`; generic and body routes remain
static. Validation rejects malformed models, invalid routes, undeclared source
ids, public headers, and runtime file sources.

**Dependency:** exact npm `subzerodev-data-json@0.2.0`, the first immutable
release exporting `readSourceMap` from `subzerodev-data-json/node`.

**Done when:** positive builds cover generic, entry, body, local-file,
build-time HTTP, and mixed build/runtime auxiliary sources; negative tests cover
every validator; declared JSON failure never falls back; and legacy adapter and
Markdown builds remain unchanged with no source map.

**Amended 2026-08-13:** "declared JSON failure never falls back" is now the
default rather than the whole rule. `--fallback-source-id` opts into replacing a
failed root model with another declared `at: build` source, and only when the
root is the single failure. See `90-decisions.md` § _A failed root model may
fall back to a declared source, opt-in and loudly_.

**Met 2026-08-13:** the `data.ts` rejection branches — version, kind, markdown
and metadata shape, icon `rel`, Open Graph numeric fields — now have negative
tests in `test/index.test.ts`, and `filteredMap`'s unknown-id and
runtime-file-source errors have them in `test/adapter.test.ts`, closing the last
gap against _Done when_.

Published handoff: npm `subzerodev-platform-ui-landing-page@0.4.1` from
source commit `3f1addd0b4c0bfa9dac4c0725a86d2e8e5d6edd1`; consumers pin the
package version exactly. `0.4.1` supersedes `0.4.0`, which was published from
this slice but reported only the first failing declared adapter source, so
correcting one malformed input revealed the next rather than all of them. Do not
pin `0.4.0`.

### UI5 — Every caller reaches the same document writer

**Status:** complete

Delivers: for a consumer whose site reaches the builder some way other than
`defineLandingPage` — a JSON adapter model, a plain configuration object, or a
site composed from build-time data — pages that are checked as thoroughly as
everyone else's. Today such a site can quietly build one page where it declared
two, can have a script it never wrote injected into a document whose whole
promise is that it loads nothing else, and cannot hand its own data to the pages
that asked for it.

Touches: `src/adapter.ts`, `src/cli.ts`, `test/adapter.test.ts`,
`test/json-source.test.ts`

Depends on: none

Acceptance:

- UI5.1 An adapter route whose `entry` is `src/x"><script>alert(1)</script>`
  produces a document whose module-script `src` attribute contains the escaped
  value and which holds exactly one `<script>` element.
- UI5.2 A default-exported plain object — not built by `defineLandingPage` —
  declaring two routes with path `/` ends the build with
  `Duplicate route path '/'` and writes no output, matching what
  `defineLandingPage` and a JSON model already do with the same input.
- UI5.3 A `defineLandingPageData` site whose entry route declares
  `dataSourceIds: ["x"]`, with `x` declared `at: runtime` in the public map,
  builds and emits `<script type="application/json" id="szd-json-sources">`
  carrying `x` alone — instead of failing with a message claiming no source map
  exists.
- UI5.4 A generic build and a body route emit no `szd-json-sources` script, as
  before.

Out of scope: validating `entry` against a path grammar — the 2026-08-15
decision rejected that narrowing explicitly, and escaping closes the document
hole on its own. No contract text changes; all three behaviours are already
specified.

### UI6 — Withdraw the two fields that only ever get validated

**Status:** complete

Delivers: for anyone reading the type definitions to work out what a route can
do, two fields stop existing that never changed a generated page — a flag that
claimed to make an entry route hydrate, and a repository URL on route metadata
that no document has ever emitted. Both are validated today, which is what makes
them worse than absent: a consumer sets one, gets no error, and believes the page
changed.

Touches: `src/index.ts`, `src/data.ts`, `README.md`, `test/index.test.ts`

Depends on: none

Acceptance:

- UI6.1 `LandingPageEntryRoute` no longer declares `hydrate`, and a JSON model
  route declaring `hydrate: true` is rejected as an unknown field.
- UI6.2 `LandingPageMetadata` no longer declares `repositoryUrl`, and a JSON
  model route whose metadata declares `repositoryUrl` is rejected as an unknown
  field.
- UI6.3 `README.md` no longer states that `hydrate` is available for a
  server-rendered mount.
- UI6.4 A generic build still emits the repository nav link from
  `GenericLandingPageData.repositoryUrl`, HTML-escaped, unchanged.

Out of scope: `GenericLandingPageData.repositoryUrl` and the generic shell's
`repositoryUrl` option, which share a name with the withdrawn field but are read
and emitted. Do not touch them.

### UI7 — Site-wide stylesheets

**Status:** complete

Delivers: for a consumer whose CSS belongs to the site rather than to any one
page — a font stack, a colour reset, a print sheet — one place to declare those
files so every page links them. Today the same rules have to be threaded through
each route's entry module, or pasted into every body route's own stylesheet, and
a page composed entirely at build time has no way to get them at all.

Touches: `src/index.ts`, `src/data.ts`, `src/adapter.ts`, `README.md`,
`docs/docs/json-site-data.md`, `test/adapter.test.ts`, `test/index.test.ts`

Depends on: none. Ordered after UI5 only because both edit the head builder, and
UI5 is the smaller change.

Acceptance:

- UI7.1 A configuration declaring `styles: ["site/base.css", "site/type.css"]`
  builds a site in which every custom-adapter document, entry route and body
  route alike, contains a `<link rel="stylesheet">` for each — `base.css` before
  `type.css` — and each emitted `href` resolves to a file present in the output.
- UI7.2 On a body route that also declares `stylesheet`, both site-wide links
  appear before the `<style>` element in the head.
- UI7.3 A `kind: "adapter"` JSON model declaring the same `styles` array
  produces the same links; a model whose `styles` holds a non-string is rejected
  naming the field.
- UI7.4 A declared path that cannot be read ends the build with a message naming
  that path, and no output directory is written.
- UI7.5 A configuration with no `styles`, and one with `styles: []`, emit no
  `<link rel="stylesheet">` and no default — a `0.3.0` configuration's generated
  documents are byte-identical to what it produced before.
- UI7.6 A generic build's head is unchanged: `szd-base.css` and `theme.css`, no
  site-wide link.

Out of scope: extending `styles` to the generic shell, whose CSS is the theme
file that form already owns; accepting inline CSS strings rather than paths; and
a per-route stylesheet link on an entry route, which the 2026-08-05 decision
rejected because an entry route's CSS already travels through its module graph.

### UI8 — A site brings its own build steps

**Status:** complete

Delivers: for a consumer whose landing site is a React application, a
development server where editing a component updates the page in place instead
of reloading the whole thing — and, past that one case, the ability to bring any
build step the site needs to a build the package otherwise configures entirely.
Today adopting the package means giving those up: the site has no way to declare
them, so a consumer either loses them or keeps the duplicated configuration file
that adopting the package was meant to delete.

Touches: `src/index.ts`, `src/adapter.ts`, `src/data.ts`, `README.md`,
`test/adapter.test.ts`, `test/index.test.ts`

Depends on: none

Ordered first of the two because it carries the design's least certain bet: that
a consumer plugin can be given real configuration authority while the dev
server's filesystem sandbox stays package-owned, with a refusal a consumer can
act on rather than a silent re-narrowing.

Acceptance:

- UI8.1 An adapter configuration declaring a plugin whose `transform` replaces a
  marker string in an entry module produces built output containing the
  replacement, not the marker — the declared plugin ran during `build`.
- UI8.2 The same configuration's dev server serves that entry module with the
  same replacement applied — one declared list reaches both calls.
- UI8.3 A configuration declaring no plugins, and one declaring `plugins: []`,
  produce generated documents byte-identical to what the same configuration
  produced before, with unchanged `/`-relative entry paths, `publicDir` staging
  and site-wide stylesheet links.
- UI8.4 With a consumer plugin declaring its own `configureServer` middleware,
  the adapter's route middleware still answers `/` and a declared route path —
  the package's plugin keeps its position ahead of it, and two declared consumer
  plugins appear after the package's own in declaration order.
- UI8.5 A consumer plugin whose `config` hook returns
  `server: { fs: { allow: ["/etc"] } }` ends the dev run with a message naming
  `/etc`, and no server begins listening.
- UI8.6 With no plugin widening it, the started dev server's resolved
  `server.fs.allow` is exactly the site root plus each resolved `allow` entry,
  and nothing else.
- UI8.7 A `kind: "adapter"` JSON model declaring `plugins` is rejected as an
  unknown field, and the message names `plugins`.
- UI8.8 A site whose root holds a `vite.config.ts` that throws when it is
  evaluated still builds and still starts its dev server while declaring plugins
  — `configFile: false` holds unconditionally.
- UI8.9 `README.md` states that a declared plugin reaches both `build` and `dev`,
  and that the static-head, route-path and output-layout guarantees hold only for
  a site that declares none.

Out of scope: a plugin field on `AdapterLandingPageData` or any other JSON model
surface, which the 2026-08-19 decision rejected as remote code selection rather
than deferred; separate `buildPlugins`/`devPlugins` lists, rejected in the same
entry; accepting a consumer `configFile`; and generic mode, which has no consumer
entry module for a plugin to transform.

### UI9 — Look at the built site before shipping it

**Status:** complete

Delivers: for anyone about to trust the package with a site they already have, a
way to open the finished pages in a browser and check them — the real built
output, with its generated pages, fingerprinted asset names and copied public
files, rather than the development server's approximation of them. Today only
sites using the package's own built-in page style can be served that way; a site
with its own layout has to reinstall the very build tooling that adopting the
package removed.

Touches: `src/cli.ts`, a new module holding the shared static server,
`README.md`, `test/` (a new test module for the server, alongside the existing
CLI coverage)

Depends on: none. Ordered after UI8 only because UI8 carries the riskier bet;
neither slice touches the other's files.

Acceptance:

- UI9.1 `preview` on a custom-adapter site serves the built tree: `GET /` returns
  the home route's document, and `GET /roadmap` and `GET /roadmap/` both return
  the `roadmap` route's document.
- UI9.2 A 200 response carries a `Content-Type` derived from the file's
  extension: `.js` a JavaScript media type a browser executes as a module, `.css`
  `text/css`, `.html` `text/html`, and an extension the mapping does not name
  still carries a header rather than none. The built adapter site's home document
  loads and executes its module script when served this way.
- UI9.3 `GET /../package.json` and `GET /%2e%2e/package.json` each answer 404,
  and neither response body contains a filesystem path.
- UI9.4 `GET /index.html?v=1` and `GET /#top` return the home document — neither
  the query nor the fragment reaches the filename.
- UI9.5 `preview --out-dir <dir> --port <n>` serves `<dir>` on `<n>`. Passing
  `--adapter` or `--source-map` changes nothing about what is served, because
  `preview` honours neither flag — including where the flag names something
  that would otherwise change the build, or fail it. Mode is still resolved,
  once, by the `build` `preview` runs.
- UI9.6 `preview` on a generic-mode site serves its built tree by the same rules,
  and the two modes differ only in what `build` wrote.
- UI9.7 Generic `dev` serves through that same implementation, so on that path
  `/roadmap` without a trailing slash now resolves, `?v=1` no longer 404s, and
  every 200 carries a `Content-Type` — and generic `dev` and the adapter dev
  server now agree about a route URL without a trailing slash.
- UI9.8 `preview` builds before serving: with `outDir` deleted beforehand it
  still serves, and with a source edit made after the last build the served
  document carries the edit.
- UI9.9 `README.md` documents `preview` alongside `dev`, `build`, `check` and
  `merge`, and states that it builds first.

Out of scope: resolving input mode in `preview`, and any `--no-build` or
absent-`outDir` path — the 2026-08-19 decisions rejected both. A second server
implementation for adapter mode. Changing the adapter dev server, whose own
route middleware is unaffected; only generic `dev`'s static serving moves.

### UI10 — The site you develop against is the site that ships

**Status:** complete

Delivers: for a consumer who keeps a published site model and a local adapter
file side by side, a development server that shows the site the deploy will
actually publish. Today the two commands disagree without saying so — the deploy
uses the published model and the development server ignores it entirely, so
every page checked locally belongs to a site nobody is going to see. Pages that
ask for their own data also get it locally now, and a data source that cannot be
reached stops the server starting instead of letting someone develop against a
page with its content missing.

Touches: `src/cli.ts`, `src/adapter.ts`, `README.md`, `test/json-source.test.ts`,
`test/adapter.test.ts`

Depends on: none

Ordered first of the two because it carries the least certain bet in the
rewritten design: that a site selected by the source map can still be served by
the Vite dev server, rather than being sent to build-and-serve like every other
map-selected site. The 2026-08-19 decision rejected the uniform fix by name for
exactly that reason, so the slice that proves the branch is the one to run first.

Acceptance:

- UI10.1 In a repository holding both a public source map whose root model
  declares `kind: "adapter"` and an adapter module declaring no build-time
  sources, `dev` serves the routes the model declares, not the routes the adapter
  module declares — the same site `build` writes from the same two files.
- UI10.2 That site is served by the Vite dev server and not by the static server:
  a request for an entry module the model names returns JavaScript Vite
  transformed, not the module's source bytes.
- UI10.3 In the same repository, a root model declaring `kind: "generic"` is
  built and served statically, and a request for a declared route path without a
  trailing slash resolves — the family decides the server, not the ladder rung.
- UI10.4 An adapter module declaring build-time sources still outranks the root
  model under `dev`, as it already does under `build`.
- UI10.5 A repository with an adapter module and no source map is unchanged: the
  Vite dev server starts and the adapter module is re-read per request, so an
  edit to it takes effect without a restart.
- UI10.6 A repository with neither an adapter module nor a source map is
  unchanged: the generic site is built and served statically.
- UI10.7 Under `dev` on a data-backed adapter, an entry route declaring
  `dataSourceIds` emits `<script type="application/json" id="szd-json-sources">`
  carrying the prefetched map — each build-time entry holding its resolved
  payload inline, not the path or URL the public map declared — byte-identical to
  what `build` emits for the same route. A body route and a generic route emit
  none.
- UI10.8 A declared source that cannot be fetched, or whose payload fails its
  validator, ends `dev` before the server listens: the message names the source
  and its reason, and nothing binds the port.
- UI10.9 `--source-map` naming a file that does not exist ends `dev` with the
  same message `build` raises for the same flag; an absent _default_ map is not
  an error and resolution continues down the ladder.
- UI10.10 `dev` selects mode by calling the same function `build` does:
  `hasAdapter` and `hasSourceMap` are each reached from exactly one call site in
  `src/cli.ts`, and `dev` holds no source-map or adapter test of its own.

Out of scope: hot-reloading a data-backed adapter's configuration — re-resolving
per request was rejected on 2026-08-19 because it refetches every declared source
on every navigation, and the restart is the retained cost. Sending a map-selected
adapter-family site to build-and-serve, which is the uniform fix the same day's
decision rejected by name. `--base-path` on generic `dev`, which is a separate
filed defect. Any new exported name: `devAdapter` may gain what it needs to hold a
resolved configuration and a prefetched map, and no new module surface appears.

### UI11 — One containment check, and it follows symbolic links

**Status:** complete

Delivers: for anyone whose stylesheets, images or served files are reached
through a symbolic link, a build that refuses to read outside the repository the
same way on every path. Today three separate checks disagree about what
"outside" even means, and none of them follows a link — so a link pointing out of
the tree is read and copied into the published site on two of the three paths,
and refused on the third.

Touches: `src/paths.ts`, `src/generic.ts`, `src/adapter.ts`,
`src/staticServer.ts`, `README.md`, `test/generic.test.ts`,
`test/adapter.test.ts`, `test/preview.test.ts`

Depends on: none. Ordered after UI10 only because UI10 carries the riskier bet;
the two touch different functions of `src/adapter.ts` and no other file in
common.

Acceptance:

- UI11.1 A site-wide stylesheet path that resolves, through a symbolic link, to a
  file outside the repository root ends the build naming that declared path, and
  no output directory is written. It builds today.
- UI11.2 A site-wide stylesheet path naming a file that does not exist still ends
  the build with the unreadable-stylesheet message, naming the declared path —
  containment is checked in an order that does not turn a missing file into a
  resolution failure with a different message.
- UI11.3 A local Markdown asset that resolves, through a symbolic link, to a file
  outside the repository root ends the generic build naming that asset. It is
  copied under `assets/source/` today.
- UI11.4 A request for a file inside the served tree that is a symbolic link to a
  file outside it answers 404, and the response body carries no filesystem path.
  It is served today.
- UI11.5 A request naming a path that does not exist still answers 404 — it does
  not throw, does not answer 500, and does not end the server.
- UI11.6 A stylesheet, a Markdown asset, and a served file each reached through a
  symbolic link that stays inside the root are all still accepted.
- UI11.7 `src/generic.ts`, `src/adapter.ts` and `src/staticServer.ts` each import
  `assertWithin` from `src/paths.ts`, and none of the three retains a containment
  comparison of its own.
- UI11.8 Every refusal the three checks already make is still made: an absolute
  stylesheet path, a stylesheet path relative to exactly `..`, an asset path
  beginning `../`, and a request for `/../package.json` or `/%2e%2e/package.json`
  each fail or 404 as they do today.
- UI11.9 `README.md` states that a declared stylesheet or asset resolving outside
  the repository root through a symbolic link is refused, so a consumer relying on
  one reads why the build stopped.

Out of scope: `src/merge.ts`, whose guarantee is the per-file fingerprint and not
a path check (**C25**) — routing it through `paths` would suggest the path check
is what protects the subtree, which is the belief that invariant exists to
correct. Changing what `assertWithin` does: the contract specifies `realpath` on
both sides before comparing, so the call sites order around it rather than
relaxing it. Removing `isWithin` or `resolveFrom`. Extending containment to any
path the three modules do not check today.

### UI12 — Tell the published deploy where the site will live

**Status:** complete

Delivers: for a consumer who deploys through the published GitHub Action or the
reusable Pages workflow, a way to say where the site is going to live — the
project subpath it will sit under, the address of its documentation, and its
canonical address — so a site published under a repository subpath arrives with
working styles and navigation instead of quietly serving broken ones. Today
reaching any of those means abandoning the published surface and driving the
command-line tool directly, which is what this project itself had to do.

Touches: `action.yml`, `.github/workflows/deploy-pages.yml`,
`test/delivery.test.ts` (new), `README.md`, `docs/docs/guide.md`,
`design/20-contract.md`

Depends on: none

Acceptance:

- UI12.1 `action.yml` declares an optional input for each of `base-path`,
  `docs-url` and `canonical-url`, none of the three carrying a default, and
  declares no input whose value is passed to the CLI as a free-text argument
  string (**C34**).
- UI12.2 Each of the three reaches the CLI only when the caller sets it: with all
  three unset the composite step runs a command carrying none of `--base-path`,
  `--docs-url` or `--canonical-url`; with `base-path` set to `/Repo/` and the
  other two unset it runs a command carrying `--base-path /Repo/` and neither of
  the others. An omitted input forwards no flag at all rather than forwarding the
  CLI's own default explicitly.
- UI12.3 No caller-supplied input value is interpolated into the composite step's
  `run:` text. Every input the step consumes — `command`, `package-version` and
  `docs-output` included — reaches it through the step's `env:` and is referenced
  as a quoted shell variable, so an input whose value is `; touch pwned` is
  passed to the CLI as a single argument and starts no second command.
- UI12.4 `action.yml`'s `package-version` is optional and defaults to `latest`,
  and `deploy-pages.yml`'s own `package-version` remains required with no
  default.
- UI12.5 `.github/workflows/deploy-pages.yml` declares optional string inputs
  `base-path`, `docs-url` and `canonical-url` and passes each to the action step
  that runs `build`. Its `merge` step receives none of the three: `merge` copies
  an already-built tree, so no deployment prefix applies to it.
- UI12.6 Every input `deploy-pages.yml` passes to the composite action is
  declared by the `action.yml` at the SHA the workflow pins, checked by reading
  that commit's `action.yml` rather than the working tree's (**C35**).
- UI12.7 A caller's existing workflow that sets only `command` and
  `package-version` invokes the CLI with the same arguments, in the same order,
  as it does before this slice — adopting the new action needs no change to it.
- UI12.8 `README.md` and `docs/docs/guide.md` no longer state that the composite
  action and the reusable workflow cannot carry `--base-path`, and instead name
  the three inputs that carry it.
- UI12.9 `README.md` and `docs/docs/guide.md` no longer state that `--base-path`
  reaches only the legacy README/CHANGELOG generic form. Both generic forms are
  prefixed today (**C29**), so that sentence — and the guide's paragraph calling
  it a trap — describes a gap that has already closed.

The pin takes two commits on the branch, in order: one adding the inputs to
`action.yml`, then one repointing `deploy-pages.yml` at that first commit, which
cannot name a SHA that does not yet exist. The pull request is merged with a
merge commit rather than squashed, so the pinned commit stays reachable from the
default branch; a squash would orphan it and break the pin the moment the branch
is deleted.

Out of scope: routing this repository's own `.github/workflows/pages.yml` back
through the composite action. It installs the package globally and calls the CLI
directly for a stated reason (`90-decisions.md`, 2026-08-19, on the `npm exec`
resolution collision), and putting it back on the surface is a separate decision
with its own risk. Adding an input for any content-scoped, input-resolution or
filesystem flag — **C34** names exactly three, and a fourth is a contract
amendment. Adding a YAML parser to check these criteria: `js-yaml` is present
transitively but undeclared, so depending on it is green locally and absent from
a clean install — if the criteria cannot be checked without a parser, stop and
ask rather than adding one. Publishing an npm version or bumping
`package.json`. Changing `--base-path`'s normalisation, or which forms it
reaches.

### UI13 — A page can name where its modules come from

**Status:** complete

Delivers: for a developer whose page loads a library from a content delivery
network, a way to say so in the site's own declaration. The page that asks for it
arrives in production, and in local development, with the browser's lookup table
for module names already in place before any script runs. A mistake in how that
table is written stops the build with the page and the mistake named, where today
the table is thrown away without a word and the page breaks in the visitor's
browser.

Touches: `src/index.ts`, `src/route.ts`, `src/data.ts`, `src/adapter.ts`,
`package.json`, `package-lock.json`, `README.md`, `docs/docs/guide.md`,
`docs/docs/json-site-data.md`, `design/20-contract.md`, `test/index.test.ts`,
`test/adapter.test.ts`, `test/json-source.test.ts`, `test/delivery.test.ts`

Depends on: none

Ordered first because it carries the one bet this design makes on somebody
else's code: that Vite moves a declared map ahead of every script it injects and
leaves the map's text alone, in a build and in `dev`. UI13.2 to UI13.4 prove it.
If one of them cannot be met at the Vite version this repository has locked, stop
and report it: the remedy is a design question, not a workaround.

Acceptance:

- UI13.1 An entry route declaring
  `importMap: { imports: { three: "https://cdn.example/three.js" } }` builds to a
  document whose head holds exactly one
  `<script type="importmap">{"imports":{"three":"https://cdn.example/three.js"}}</script>`,
  with no whitespace between the text and either tag. In the same build, a second
  entry route that declares no map, and a body route, hold no
  `type="importmap"` element.
- UI13.2 For a map holding the key `pkg-%MODE%`, a value containing
  `</script><!--`, an integer-like key declared after a named one, and all three
  of `imports`, `scopes` and `integrity`, the element's text equals
  `JSON.stringify` of the declared value with every `<` written as `\u003c` and
  every `%` as `\u0025`, and parsing that text gives back the declared value.
  Asserted over the document `build` writes and over the body `dev` answers with,
  and the two texts are equal byte for byte (**C37**).
- UI13.3 In a built site whose two entry routes share an imported module, so that
  the bundler emits a `<link rel="modulepreload">`, the declared map stands
  before every `<script type="module">` and every module preload in the document
  (**C38**). The test fails if the fixture's document holds no module preload.
- UI13.4 In the `dev` response for that route, the declared map stands before
  every `<script type="module">`, the one loading `/@vite/client` included
  (**C38**). The test fails if the response does not load `/@vite/client`.
- UI13.5 An entry route declaring a map together with a canonical URL, social
  metadata, icons and a stylesheet still emits each of those elements, with the
  text it has when the map is removed from the declaration.
- UI13.6 `importMap: {}` emits the element holding `{}`. A route whose
  `importMap` is absent, and one where it is `undefined`, build to the same
  document as each other, holding no such element. A field or a key inside a map
  whose value is `undefined` is left out of the text and is not an error.
- UI13.7 A JSON adapter model whose entry route declares a map builds to a
  document whose element is byte-identical to the one the same map produces from a
  TypeScript adapter module, and the model stays at `version: 1`.
- UI13.8 Each of these is refused, from a TypeScript adapter module and, where
  JSON can express it, from a JSON model: a map that is `null`, a string or an
  array; a key other than `imports`, `scopes` and `integrity`, such as `import`;
  `imports`, `scopes` or `integrity` that is `null` or an array; a value in
  `imports` or `integrity` that is not a string; and a scope that is not a map of
  strings. From a TypeScript adapter module, a `Map` and a class instance are
  refused in each of those places, and an object whose prototype is `null` is
  accepted (**C36**). Each message names the route's path and the offending key,
  or `importMap` where the map itself is at fault.
- UI13.9 A body route declaring `importMap` is refused, naming the route, on both
  input surfaces. A JSON route spelling the field `importmap` is still refused as
  an unknown field.
- UI13.10 Where the second of two routes declares a malformed map, `build` exits
  non-zero and writes no document for either, and `dev` refuses to start.
- UI13.11 The shape is decided in `src/route.ts` `assertRoute` alone: `src/data.ts`
  only admits the field, and `src/adapter.ts` holds no check of its own.
- UI13.12 `package.json` declares `vite` at one exact version, equal to the
  version `package-lock.json` resolves, with no range operator. A test reads both
  files and fails if the manifest goes back to a range (**C40**).
- UI13.13 The package exports the type `LandingPageImportMap` as the contract
  declares it, and the entry route is the only route form that gains the field.
  In the same commit the contract's scaffold for it becomes a pointer to
  `src/index.ts`, and every mark in `design/20-contract.md` saying that the import
  map or the exact Vite version is not yet in the tree is removed. The marks on
  **C39** stay.
- UI13.14 `docs/docs/guide.md` shows an entry route that declares a map, and
  `docs/docs/json-site-data.md` shows the same in JSON. The guide also states how
  a site under a content security policy authorizes the element, that the bundler
  still bundles its own copy of a mapped package the entry imports by name, and
  that a site bringing its own Vite plugins gives up the promises on text and
  order (**C23**).

Out of scope: marking a mapped package as external so the bundler leaves it out,
which is #93 and needs its own contract. Checking that a specifier, an address or
an integrity value is right, or fetching one. Emitting a policy hash or a nonce.
Building a map from what the entry imports, sharing one between routes, or
sorting its keys. A general way to add elements to the head. The trailing-slash
redirect, which is UI14 even though a relative address in a map is what exposes
the need for it. Moving to a newer Vite than the one already locked. Publishing an
npm version or bumping this package's own.

### UI14 — A page has one address on the local servers

**Status:** complete

Delivers: for a developer checking a site on their own machine, the same address
for a page that a visitor will use. Leaving the final slash off now takes the
browser to the page's real address instead of showing the page at a second one,
where every relative link, image and script on it points somewhere else. What
works locally is then what works once the site is live.

Touches: `src/staticServer.ts`, `src/adapter.ts`, `README.md`,
`docs/docs/guide.md`, `design/20-contract.md`, `test/preview.test.ts`,
`test/adapter.test.ts`, `test/json-source.test.ts`

Depends on: none

Acceptance:

- UI14.1 Under `preview`, for a built site holding `alpha/index.html`, a request
  for `/alpha` is answered `307` with `Location: /alpha/`, and the response does
  not carry the page. `/alpha/` and `/` are answered `200` with their documents, as
  they are today (**C39**).
- UI14.2 Under `dev` on an adapter site declaring the route `/alpha/`, a request
  for `/alpha` gets the same answer, with `GET` and with `HEAD`, and `/alpha/` is
  answered `200`. Generic `dev` answers as `preview` does.
- UI14.3 The query is carried unchanged on both servers: `/alpha?x=1&y=%2F` is
  redirected to `/alpha/?x=1&y=%2F`.
- UI14.4 On the static server there is no redirect where the form with the slash
  would return no document. Each of these is a 404: a directory holding no
  `index.html`; a directory whose `index.html` is a symbolic link leading outside
  the served folder; a directory that is itself such a link; `/../outside` and
  its percent-encoded form; and a name that does not exist (**C6**).
- UI14.5 A file is served as before: `/assets/app.js` is answered `200` with its
  bytes, and so is a file whose name has no extension.
- UI14.6 Under adapter `dev`, a path that is not a declared route is passed on to
  Vite exactly as today, with or without its trailing slash.
- UI14.7 No answer sends a browser to another host. For each of the request
  targets `//alpha`, `/\alpha`, `//example.com/alpha` and `/\example.com/alpha`,
  sent unaltered over a socket to each server, either the answer is not a redirect
  or its `Location`, resolved by `new URL(location, <the server's origin>)`, has
  the server's own origin. The run includes a served folder and a declared route
  for which at least one of these targets does reach a page, so that the test
  fails against a server that only appends a slash to the target it was sent.
- UI14.8 Under adapter `dev`, the redirect is decided before any document is
  generated: with a consumer plugin that counts its `transformIndexHtml` calls, a
  request for `/alpha` leaves the count where it was and a request for `/alpha/`
  raises it by one.
- UI14.9 A client that follows redirects and asks for `/alpha` receives the page.
  The tests for UI9.1, UI9.7 and UI10.3, which say the form without the slash
  resolves, hold in that sense and are updated to assert the redirect.
- UI14.10 `README.md` or `docs/docs/guide.md` states that both local servers
  redirect a page address without its trailing slash, and that the redirect is a
  local convenience and not a promise about the host the site is deployed to. Every
  mark in `design/20-contract.md` saying that **C39** is not yet in the tree is
  removed.

Out of scope: a permanent redirect, which a browser would remember and apply to
the next site served on the same port. Redirecting the other way, from
`/alpha/index.html` to `/alpha/`. Changing what Vite answers for a path that is
not a declared route. Imitating any particular host's redirect rules, or checking
what a deployed host does. Refusing a relative address in an import map. Rewriting
UI9's or UI10's criteria. Publishing an npm version.

### UI15 — A page and its gadgets share one library

**Status:** not started

Delivers: for a developer whose page loads gadgets and also uses the same library
they do, a way to say that the library is shared. The published page and its
gadgets then run one copy of it, where today the page carries a second copy and a
gadget that relies on shared state breaks. If a page needs the shared library but
never says where it comes from, the build stops and names the page and the
library, so no visitor meets a blank page. Until UI16, the local development
server still gives the page a copy of its own.

Touches: `src/index.ts`, `src/data.ts`, `src/route.ts`, `src/adapter.ts`,
`package.json`, `package-lock.json`, `README.md`, `docs/docs/guide.md`,
`docs/docs/json-site-data.md`, `design/20-contract.md`, `test/index.test.ts`,
`test/adapter.test.ts`, `test/json-source.test.ts`, and a new test file for the
criteria that run in a browser

Depends on: none

Ordered first because UI16 needs the declaration it adds. The list and the route
check land together: a list without the check can publish a page that loads
nothing.

UI15.1, UI15.2, UI15.4 and UI15.11 run in a browser, obtained as
`90-decisions.md`, 2026-12-25, _The shared-specifier tests drive the machine's own
Chrome_, says. With no browser found they fail; they are never skipped. In the
criteria, `lib` is a package in the fixture that exports an object, the route's
map sends `lib` to another file exporting a different object, and the gadget is a
module that imports `lib` and is loaded at run time from an address the bundler
does not see.

Acceptance:

- UI15.1 With `external: ["lib"]`, the object the built page imports from `lib` is
  the same object the gadget imports (`===`). With the list removed and nothing
  else changed, the two are different objects.
- UI15.2 With `external: ["lib"]`, the built page gets that same object through
  each of: a static import, a re-export, an `import("lib")`, a bundled ES module
  dependency that imports `lib`, and a bundled CommonJS dependency that calls
  `require("lib")`. The page raises no error, and no script the page loads contains
  the fixture package's own code (**C44**).
- UI15.3 An entry covers its exact text only. With `external: ["lib"]`, an import
  of `lib/sub` is bundled, and so is an import that reaches the package's file by a
  relative path. The same holds for a scoped name: `@scope/lib` does not cover
  `@scope/lib/sub`.
- UI15.4 With `external: ["lib"]`, a worker that imports `lib` runs in the built
  page on a copy of its own.
- UI15.5 A site that declares no list, one that declares `external: undefined` and
  one that declares `external: []` build to the same files with the same bytes.
  `["a", "b", "a"]` builds to the same files as `["b", "a"]`.
- UI15.6 A JSON adapter model declaring the list builds to the same files as a
  TypeScript adapter module declaring the same site, and stays at `version: 1`.
  `external` on a generic model, and on a route of an adapter model, is refused as
  an unknown field.
- UI15.7 Each of these is refused, from a TypeScript adapter module and from a JSON
  model: a list that is `null`, a string or an object; an entry that is not a
  string; and the entries `""`, `/lib.js`, `./lib.js`, `../lib.js`,
  `https://cdn.example/lib.js`, `node:fs` and `lib/`. The message names the entry,
  or `external` where the list itself is at fault (**C43**).
- UI15.8 An entry that no route's map names is refused, naming the entry. For
  `lib/sub`, each of these names it: the key `lib/sub` in `imports`, the key `lib/`
  in `imports`, and either key inside one of `scopes`. None of these does: the key
  `lib`, a key whose value is `undefined`, and a key of `integrity`. One route's map
  is enough for the site. A site of body routes alone is refused with any entry
  (**C43**).
- UI15.9 Each refusal in UI15.7 and UI15.8 ends `build` non-zero with `outDir`
  holding its marker alone, and stops `dev` from starting. The check is one
  function in `src/route.ts`, called wherever `assertUniquePaths` is;
  `src/data.ts` only admits the field, and `src/adapter.ts` holds no copy of it.
- UI15.10 In a site whose route `/` maps `lib` and whose route `/two/` does not,
  the build ends naming `/two/` and `lib` where `/two/` reaches `lib` in each of
  these ways: its own import, a module it shares with `/`, an `import("lib")`, a
  bundled dependency, and the same `entry` as `/`. It ends the same way where
  `/two/` declares a map that lacks `lib`. `outDir` then holds its marker and the
  copied public files, declared stylesheets included, and no document or script of
  the site (**C45**).
- UI15.11 Each of these builds: a route with no map that never imports `lib`; one
  whose only `import("lib")` stands behind `if (import.meta.env.DEV)`; one whose
  only import of `lib` is inside a worker; one that reaches `lib/sub` and maps
  `lib/`; and one whose only key for `lib` is under a scope that does not cover its
  scripts. The first three load with no error. A listed entry that no route reaches
  builds with no message about it.
- UI15.12 The field is declared as the contract gives it, on `LandingPageConfig`
  and `AdapterLandingPageData` and on no route type. In `design/20-contract.md` the
  _not yet in the tree_ marks on the declaration, **C43** and **C45** are removed,
  and those on **C44** are narrowed to `dev`.
- UI15.13 `docs/docs/guide.md` shows a site that lists a shared library and maps
  it, and `docs/docs/json-site-data.md` shows the same in JSON. The guide states
  that an entry is one exact name, so a site lists every name its code imports from
  a library; that a worker gets its own copy; that a site with its own Vite plugins
  gives up the promise (**C23**); and that `dev` does not honour the list yet. The
  guide and `README.md` no longer say that a mapped package is always bundled.

Out of scope: honouring the list in `dev`, which is UI16. A list on a route, a
prefix or a pattern, and a list worked out from the maps, all rejected on
2026-12-25. Requiring a map on a route that does not reach a listed name. Warning
about an entry that nothing reaches. Checking that a mapped address exists or that
the module there has the names the page uses. Making a worker share the library.
Adding React or another real library to this package's dependencies: the fixture
packages are a few lines each. Publishing an npm version or bumping this package's
own.

### UI16 — The shared library is shared while developing too

**Status:** not started

Delivers: for the same developer, a local development server that behaves like the
published page. The page and its gadgets share one copy of the library while the
developer works, so a gadget that works locally works once shipped, and one that
fails locally fails for a real reason. Adding or removing a shared library takes
effect the next time the server starts, with nothing to clear by hand.

Touches: `src/adapter.ts`, `README.md`, `docs/docs/guide.md`,
`docs/docs/json-site-data.md`, `design/10-design.md`, `design/20-contract.md`,
`test/adapter.test.ts`, `test/json-source.test.ts`, and the browser test file UI15
adds

Depends on: UI15

UI16.1 to UI16.7 run in a browser on UI15's terms and with its fixture.

Acceptance:

- UI16.1 Under `dev` with `external: ["lib"]`, the page and the gadget hold the
  same object, and the page gets it through each of the five forms UI15.2 names,
  with no error. With the list removed and nothing else changed, the page and the
  gadget hold different objects. Both also hold for a listed `@scope/lib/sub`
  (**C44**).
- UI16.2 A mapped module with no default export loads under `dev`, and the page
  reads its named exports. Where the mapped module has a default export, the page's
  default import receives it.
- UI16.3 With `external: ["lib"]`, an unlisted `lib/sub` that is a CommonJS file
  loads under `dev`, and the page reads its export.
- UI16.4 `dev` is run once with no list, so that Vite keeps a bundled copy of the
  CommonJS dependency, and is stopped. After `lib` is added to the list and `dev`
  is started again, with no file under `node_modules` touched in between, that
  dependency gets the mapped object. After `lib` is removed again and `dev` is
  started a third time, it gets its own copy. The test fails if the first run kept
  nothing.
- UI16.5 Editing the list in a plain adapter while `dev` runs changes nothing until
  the next start: a page loaded after the edit still gets the object it got before.
- UI16.6 The list is honoured under `dev` for a data-backed adapter and for a JSON
  adapter model, as it is for a plain adapter module.
- UI16.7 `dev` starts for a site one of whose routes reaches `lib` and does not map
  it. That route's document is answered `200`, and the page fails in the browser
  with an error that names `lib`. The site's other routes load with no error
  (**C45**).
- UI16.8 The `dev` responses for a route's document and for its entry module are the
  same with `external` absent and with `[]`, once the `?v=` hashes Vite adds to
  dependency addresses are removed.
- UI16.9 No _not yet in the tree_ mark for the shared specifiers is left in
  `design/20-contract.md`, **C23**'s included, and `design/10-design.md` § _Open
  questions_ no longer says that no code carries them.
- UI16.10 The guide states that `dev` honours the list and reads it at start, so an
  edit takes a restart; that a route missing its map is reported by the build and,
  under `dev`, only by the browser; that a worker importing a listed name fails
  under `dev`; and, for React, that a site lists the whole family it uses,
  `react/jsx-runtime` and `react/jsx-dev-runtime` included, and that `dev` needs a
  development build of the last. No file under `docs/` and no line of `README.md`
  still says that `dev` ignores the list, or points to #93 as open.

Out of scope: checking routes against the list under `dev`, which has no finished
graph to check. Restarting the server when the list changes. Making a worker work
under `dev`. Giving the page and the gadget one namespace object: the promise is
the mapped module's exports. Making the address `dev` serves for a listed name
part of the public contract. Clearing Vite's cache for a site whose list did not
change. Moving to another Vite version. Publishing an npm version.
