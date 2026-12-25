# UI1 contract

## How this document is kept

Invariants carry stable ids `C<n>`. **Ids are never reused or renumbered** —
withdrawing an invariant leaves a gap, because the id is what a slice, a test
name, or a review thread refers to. A reworded invariant is the same invariant.

The declarations this document once carried as scaffolds now live in the tree,
and are pointed at rather than restated (`AGENTS.md`, _Single ownership_). What
is written here is what a declaration cannot carry: when a value is meaningful,
what must never be normalised away, what a consumer may not assume, and what
each rule exists to prevent.

Every invariant closes with how it is held, and the four are not
interchangeable:

- _code_ — a check runs and refuses. Trustworthy without reading the tree.
- _structurally_ — no check runs; the arrangement of the modules leaves no
  other outcome. Trustworthy until someone rearranges them.
- _instruction only_ — nothing enforces it. A reader must verify it themselves.
- _decided, not yet in the tree_ — [`10-design.md`](10-design.md) specifies it
  and [`90-decisions.md`](90-decisions.md) records the choice, but no slice has
  landed it. **The tree currently does something else, and this document says
  which.** These are the statements a slice implements against, not statements
  about today's behaviour.

## Types

The exported type surface is declared in [`src/index.ts`](../src/index.ts) and
[`src/data.ts`](../src/data.ts); `src/index.ts` re-exports the latter, so the
package's `.` entry point is the single import site. What the declarations
cannot state:

**Route metadata** (`LandingPageMetadata` and its Open Graph, Twitter and icon
members, `src/index.ts`). `title` and `description` are required because every
generated document emits both unconditionally; every other field is emitted only
when declared. The package invents no defaults — an absent `openGraph` produces
no `og:` element rather than one derived from `title`, and this is the whole
reason the optional fields are optional rather than defaulted. Absence is the
meaningful state here, as it is for a route's import map below. Two fields
were withdrawn deliberately and must not return by accident: `hydrate` on an
entry route and `repositoryUrl` on metadata, both of which validated without
ever changing a generated page (`90-decisions.md`, 2026-08-15).

**Route forms** (`LandingPageEntryRoute`, `LandingPageBodyRoute`,
`LandingPageRoute`, `src/index.ts`). The union is discriminated structurally, by
which of `entry` and `body` is a string, not by a tag field — so a plain object
literal that never imported this package is classified exactly as one built by
`defineLandingPage`. The accepted cost of that choice is that "neither form" and
"both forms" are both representable, so they are rejected at validation
(**C3**) rather than being unrepresentable. `stylesheet` is meaningful only on
the body form; on the entry form it is an error rather than an ignored field
(**C4**). `importMap` is the mirror of it, meaningful only on the entry form and
an error on the body form (**C36**).

**Route import map** (`LandingPageImportMap`, declared in
[`src/index.ts`](../src/index.ts)). `LandingPageEntryRoute` carries one optional
field, `importMap?: LandingPageImportMap`, and `LandingPageDataRoute` has it by
derivation rather than by a second declaration. `LandingPageBodyRoute` does not
carry it.

The type is a claim about shape and about nothing else. The consumer owns every
specifier, URL and hash in the map; the package never resolves a specifier,
fetches a URL or checks a hash, so a map that validates may still fail in the
browser. What the declaration cannot state:

- A field or key whose value is `undefined` is absent. `null` is a value, and is
  refused.
- An absent `importMap` emits no element. An empty one, `{}`, is declared, and
  emits an element holding `{}`.
- Property order is data. It is the order of the validated value, where
  JavaScript lists integer-like keys first, and it reaches the emitted bytes
  (**C37**). Nothing between declaration and emission may sort, copy into a new
  order, or normalise the map.
- The map belongs to one route. It is never shared, merged or inherited between
  routes, and the package never derives or generates one.
- A map does not stop the bundler from bundling. An entry that itself imports a
  mapped module still ships its own copy, unless the site lists that specifier in
  `external`, below. That list is _decided, not yet in the tree_: today only a
  plugin leaves an import unbundled, and it is under **C23**.

**Shared specifiers** (`external`; _decided, not yet in the tree_, and to be
declared in `src/index.ts` and `src/data.ts`). `LandingPageConfig` and
`AdapterLandingPageData` each gain one optional field, `external?: readonly
string[]`: the module specifiers the bundler leaves for the browser to resolve
through the page's import map. No route form gains it, and neither does the
generic model, whose pages load no script. What the declaration cannot state:

- The list is the site's and applies to every route. It is one list because the
  site is one module graph, where a module two routes share is emitted once.
- An absent list and an empty one mean the same: nothing is left unbundled, and
  the output is what it would be without the field. `null` is refused.
- An entry is one exact specifier and never a prefix or a pattern. `react` does
  not cover `react/jsx-runtime`. Order carries no meaning, and a repeated entry
  means what one does.
- The list is never emitted. A page shows it only through the imports left in its
  scripts.
- It is not derived from any map, and a mapped specifier that is not listed is
  still bundled. A map may name a library for runtime-loaded modules alone.
- The package owns that the list is honoured (**C44**) and that a built page which
  needs a map has one (**C45**). What a mapped module contains stays the
  consumer's. One that lacks a name its importer uses, or that cannot run beside
  an unlisted part of the same library, fails in the browser only.
- `dev` reads the list once, when it starts, as it does `allow`, `plugins` and
  `publicDir`. An edit to it takes a restart, for a plain adapter too.

**Site configuration** (`LandingPageConfig`, `src/index.ts`). Exactly one exists
per invocation. It is never named, never addressed and never persisted, so it
has no identity and needs none — the consumer owns every value in it and the
package owns only whether the value is admissible. `plugins` is consumer code
and therefore exists only here, never on the JSON model (**C24**). `allow`
widens the dev server's filesystem sandbox and is the only thing that may
(**C20**). `styles` and `publicDir` are filesystem references resolved against
the repository root, not strings carried in a payload. Neither may leave that
root (**C33**, **C42**).

**Build-time data declaration** (`LandingPageDataSource`,
`LandingPageDataSources`, `LandingPageDataConfig`, `src/index.ts`). `validate`
is required, not optional: `T` is the consumer's claim about JSON the package
never authored, and an unchecked cast would make the type a lie the package
cannot support. Ownership is split down one line — the package owns resolution,
validation timing and failure reporting; `T`, `config` and the validator that
earns the type are the consumer's.

**The JSON site model** (`LandingPageData` and its two members, `src/data.ts`).
Covered as a persisted schema below.

**Types exported by a module but not by the package.** `GenericOptions`
([`src/generic.ts`](../src/generic.ts)) is the generic shell's resolved input.
It is exported — `src/cli.ts` imports it — but `src/index.ts` does not re-export
it, so it is not on the npm surface and a consumer reaches it only through CLI
flags.

**Types with no export at all.** `SiteStyle`
([`src/adapter.ts`](../src/adapter.ts)) pairs a stylesheet's bytes with the href
that will address them. It exists as an entity because of ordering: the pairing
is what lets every stylesheet be read and contained before anything is written
(**C16**), and what lets the dev server answer the emitted href from memory
instead of widening its filesystem sandbox (**C18**). `BuildFlags`
([`src/cli.ts`](../src/cli.ts)) is one parameter rather than three because a
parameter default fires on an explicit `undefined` too: suppressing a flag
positionally would silently restore it (**C28**).

**Entities with no type declaration anywhere.** The prefetched runtime map is
`SourceMap` from `subzerodev-data-json`, structurally identical to the public
map and semantically not the same thing — resolution replaces every build-time
entry with its resolved payload inline and passes runtime entries through
untouched. It cannot exist before resolution has run, and it is the map that
reaches a document (**C10**), because handing a consumer's loader a path in one
environment and an inline payload in another is a difference that consumer's
code would have to know about. The built output tree has no type at all and is
constrained by the persisted-schema section below.

## Persisted schemas

Nothing here is a database. The package reads three things it does not author —
the JSON site model, the public source map, and the consumer's Markdown — and
writes one thing it owns outright, the built output tree.

**The JSON site model.** `LandingPageData` — declared in
[`src/data.ts`](../src/data.ts), validated by `validateLandingPageData` in the
same file — is a document the package reads and never writes. It is strict and
versioned: `version: 1`, exactly one `kind` of `"generic"` or `"adapter"`, and
unknown fields are rejected rather than ignored (**C30**). Strictness is the
migration mechanism, not fussiness: the model may arrive over HTTP from a
publisher on its own release cadence, so a field this version does not know must
be an error rather than a silent drop — otherwise a consumer learns its model
outran its package by noticing a missing section on a live page.

_Migration story: none, deliberately._ There is one version and no reader for
any other; an unsupported `version` ends the build. This is a constraint rather
than an absence — a package that silently accepted a version it did not
understand would be the quiet staleness this design exists to refuse.

_A new optional field stays inside `version: 1`._ The route `importMap` is one,
and the site's `external` is another (_decided, not yet in the tree_: today it is
refused as an unknown field). Every existing model stays valid unchanged. A model that declares the field and reaches
a package released before it ends that build (**C30**), which is the strictness
above doing its job, so a publisher adds the field only after its consumers have
upgraded.

**The public source map.** Owned by `subzerodev-data-json`, not by this package,
which reads it through `readSourceMap` and parses no YAML and fetches no JSON
itself. Its identity is a path plus per-entry ids. Two constraints exist here
and not in the owning package, both because _public_ is a property of this map
and not of maps in general: no entry may declare headers, and no entry may be a
runtime file source (**C14**). _Migration story: none — the map's schema is that
package's._

**Built output.** The written tree is a persisted artifact with a layout
consumers address by URL, and the only thing this package writes that outlives
the process: `index.html` at the site root, one `<path>/index.html` per route
path, generic assets under `assets/` (`szd-base.css`, `theme.css`, copied
Markdown references under `assets/source/`), and site-wide stylesheets under
`assets/styles/`. Layout is identical across route forms because one writer
produces every custom-adapter document (**C27**,
[`src/adapter.ts`](../src/adapter.ts) `buildAdapterConfig`). _Migration story:
replace, not merge. `build` clears `outDir` before writing, so there is no
stale-file merge to reason about; the accepted cost is that a build failing
after the clear leaves `preview` nothing to serve (`90-decisions.md`,
2026-08-19)._

The tree also carries the **output marker**: a regular file named `.szd-output`
at the top level of `outDir`. It records that this tool made the folder, and its
presence is the whole of its meaning. The name is promised, because a renamed
marker would make every existing output folder unrecognised. The content is not:
nothing reads it, and nothing outside this package may rely on it. The name is
reserved, so a consumer's own file of that name in `outDir` counts as the marker.
It is not part of the site: no page links to it, and `merge` does not copy it.
_Migration story: none is automatic. A folder built before the marker existed
cannot be told from a folder of source files, so the first build into it is
refused until a person removes it (**C41**)._

**The emitted source-map element.** `<script type="application/json"
id="szd-json-sources">` is part of the public DOM contract: the id, the type,
and its position immediately before the route module script. It carries the
prefetched map — build-time entries hold their resolved payload, not the path or
URL the public map declared — which is why it exists only where a prefetch has
run (**C10**). A consumer entry that reads it must tolerate its absence, the
same tolerance a body or generic route already requires.

**The emitted import-map element.** One inline `<script type="importmap">` in the head of an entry
route that declares a map, and in no other document. Both the element and its text
are public contract. The text is promised byte for byte (**C37**), because a page
under a content security policy authorises an inline script by the hash of its
exact text, and a static page has no response to carry a nonce. A consumer
computes that hash from what it declared, applying both escapes; the package emits
no hash and no nonce, and detects nothing where a policy does not authorise the
map. Its position is promised only against module loading (**C38**): where it sits
among the metadata, icon and stylesheet elements may change in any release.
_Migration story: none is possible for a deployed hash, which is why changing the
serialization takes a major version (`90-decisions.md`, 2026-12-15)._

**The generic DOM and CSS surface.** Emitted by
[`src/baseCss.ts`](../src/baseCss.ts) and
[`src/generic.ts`](../src/generic.ts). The semver-governed names are **classes
and custom properties**: every owned class begins `szd-` and every owned custom
property begins `--szd-` (**C31**). Two things inside the same markup are
deliberately outside that rule and must not be read as covered by it: the bare
element selectors `baseCss` sets (`:root`, `*`, `body`, `a`, `a:focus-visible`),
which own no name to prefix; and the `id="content"` the skip link targets, which
is emitted DOM the prefix rule does not govern. _Migration story: none during
`0.x`, where consumers pin exact versions; a later `1.0.0` moves breaking DOM or
CSS changes to semver majors._

## Public surface

### npm package

Declared by [`package.json`](../package.json): one `.` export resolving to
`dist/index.js`, and one `bin`. The exported names are declared in
[`src/index.ts`](../src/index.ts). Constraints the declarations cannot express:

- `defineLandingPage` validates eagerly and returns its argument unchanged. It
  is a validation seam, not a builder — a caller that bypasses it reaches the
  same checks at the write path (**C2**), which is what makes bypassing it safe
  rather than a hole.
- `defineLandingPageData`'s `sources` parameter must not acquire an "optional
  validator" overload. That would defeat the reason `validate` is required at
  all, and the resulting `T` would be a cast rather than a check.
- `validateLandingPageData` accepts `unknown` and must keep accepting it. A
  narrower parameter type would let a caller's assertion stand in for the
  validation, which is the one thing this function exists to prevent.
- `LandingPageImportMap` is exported beside the route types, so that a consumer
  can annotate a map it composes outside a route literal. It adds no function:
  `defineLandingPage` and `validateLandingPageData` are the two ways in, and both
  reach the one check (**C36**).
- The `vite` dependency is declared at one exact version and not as a range
  (**C40**). A consumer that overrides it is outside **C37**, **C38** and
  **C44**, which rest on that version's behaviour.

### CLI

Commands and flags are declared by `parseArgs` in
[`src/cli.ts`](../src/cli.ts); the human-facing description is in
[`README.md`](../README.md) § _Commands_. Six commands: `build`, `dev`,
`preview`, `check`, `generate-changelog`, `merge`. What the declaration cannot
state:

**Input resolution is a precedence, and it is additive.** A public JSON source
map outranks a TypeScript adapter module, which outranks the legacy README and
changelog files. The one inversion: an adapter that declares its own build-time
sources outranks the root model, because such an adapter is that data's consumer
rather than a competing description of the site. An adapter declaring no sources
is not selected, so a consumer holding both a map and an ordinary adapter builds
exactly what it built before the seam existed. The ladder lives in one module
and one function; a second command growing its own is a structural regression
rather than a duplication of a few lines (**C28**).

**`--source-map`** defaults to `site/sources.public.yml` and **`--source-id`**
to `landing-page`. An explicitly named but missing map is an error; an absent
_default_ map is not, and legacy resolution continues. That asymmetry is the
whole reason `BuildFlags` tracks whether the flag was given rather than only its
value.

**`--fallback-source-id`** has no default, and must not acquire one. It opts
into replacing a failed root model, and only where the root is the single source
that failed (**C12**) — a failure elsewhere says nothing about whether the root
is trustworthy.

**`--base-path`** normalises to a leading and trailing `/`, defaulting to `/`.
It prefixes the generic shell's own self-links and stylesheet hrefs so a site
deployed under a project subpath addresses its own documents, and it does so on
both generic forms (**C29**); it does not reach the custom-adapter forms, whose
entry paths are `/`-relative to the site root Vite is given. It is a deployment
flag rather than a content one, which is why it is a flag and not a field on the
JSON model: the same model deployed at a domain root and under a project subpath
needs two different prefixes and is one document, so a value that belongs to the
deployment must not be carried by the document that describes the site.

**`dev` selects the site through the same ladder, then branches on family.** The
ladder decides _which_ site; the site's family decides which server — an
adapter-family site is served by the Vite dev server however it was selected, a
generic-family site is built and served statically. Before UI10 `dev` tested for
an adapter file first and never read the map when a plain adapter was present,
so a repository holding both served one site locally and shipped another
(`90-decisions.md`, 2026-08-19).

**`dev` and `preview` redirect a page URL that lacks its trailing slash.**
It goes to the form with the slash, on either server and for every site, whether
or not a route declares a map (**C39**). A relative address resolves against the
document's URL, so a page answered at both gives each relative address two
meanings. A client of either server that does not follow redirects sees a
response it did not see before.

**`--out-dir` names a folder the tool may replace, not any folder.** `build`,
`preview` and generic `dev` empty it before writing, and only where **C41** allows.
A refusal is an error, and no flag overrides it.

**`--public-dir` names a folder inside the repository.** One outside it is refused
under **C42**, as the same value is from a site model or an adapter, and no flag
overrides it.

**`preview` reads past `--adapter` and `--source-map`.** Every other input flag
it forwards, so `preview` and `build` given the same flags describe the same
site. Mode is resolved once, inside the `build` it runs, and never a second time
here: the command holds no precedence ladder of its own, so it cannot disagree
with `build` about which mode a site is in (**C28**).

**`merge`** copies a built site into a documentation deployment tree.
`--landing-dist`, `--docs-output` (default `artifacts/docs`) and
`--protected-path` (default `docs`) govern it. It refuses a landing build with
no `index.html`, a target with no protected subtree, and a landing build that
itself contains the protected path — but the guarantee it actually rests on is
the fingerprint (**C25**), not that refusal, because a path check can only
refuse a collision someone thought to look for. It leaves the landing build's
output marker behind, because a copied marker would let a later build empty the
documentation tree (**C41**).

**`generate-changelog`** derives entries from first-parent Git history, newest
first, inferring the repository from `origin` unless `--repository` names it.
Three behaviours the declaration cannot carry: an entry is emitted per
first-parent commit, and becomes a pull-request link only where the subject ends
in `(#<digits>)`; a subject matching `update changelog` is dropped, so the
command's own commits do not accumulate in its output; and `--check` compares
instead of writing, normalising CRLF before comparing so the check passes on a
Windows checkout.

### GitHub delivery

[`action.yml`](../action.yml) is a composite action and
[`.github/workflows/deploy-pages.yml`](../.github/workflows/deploy-pages.yml) is
a `workflow_call` workflow returning `page_url`; both declare their inputs, and
which inputs they may declare is **C34**. The workflow declares no trigger and no
concurrency: those stay the caller's, which is what makes one workflow serve
repositories with different deployment policies. Its `deploy` job's `permissions`
and its `github-pages` `environment` are **not** caller-provided and cannot
become so — `workflow_call` exposes only `inputs` and `secrets`, so a caller has
no mechanism to supply either, and `actions/deploy-pages` requires the
environment (`90-decisions.md`, 2026-08-19).

**The surface forwards a CLI flag only through a named input, one per
deployment-scoped flag** (**C34**). Deployment-scoped is the test § _CLI_ already
applies to `--base-path` in refusing it a field on the JSON model: the value is
decided by _where_ the site is published, not by what the site says. Three flags
meet it — `--base-path`, `--docs-url` and `--canonical-url` — and every other
flag is content, input resolution, or filesystem plumbing and stays off this
surface. There is no free-text argument input and must not be one: an enumerated
input can be governed by semver and refused when wrong, while a pass-through
string can only be interpolated into a shell step, where the caller's text
becomes the command.

An omitted input forwards no flag at all, rather than forwarding the CLI's own
default explicitly. The two are indistinguishable today and stop being so the
moment a default moves, and this surface must not become a second place a
default is written down (`AGENTS.md`, _Single ownership_).

`action.yml`'s `package-version` stays optional, and its default names `latest`
rather than a released version. A pinned default is a value with nothing to keep it
current: this one reached four minor releases out of date without anything
noticing, which is the argument for removing it rather than relocating it. The
cost is stated rather than hidden — two runs of the same caller workflow may
install different builds, so a deploy through this surface is current rather than
reproducible, and a caller who needs reproducibility passes the version
(`90-decisions.md`, 2026-08-20). `deploy-pages.yml`'s own `package-version` stays
required: it declares no default, so it has nothing to go stale, and requiring it
keeps the choice explicit at the boundary that publishes. The SHA that workflow
pins the action at is not free to lag behind an amendment to `action.yml`
(**C35**).

### Cross-module surface

Not published to npm, but crossing a module boundary within the package, so a
change to one is a change to a contract another module depends on. The
dependency graph and each module's ownership are
[`10-design.md`](10-design.md) § _Module boundaries_; what is here is only the
constraint each surface carries beyond its signature.

| Module                                          | Surface                                                                                                       | The constraint that is not in the signature                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`src/route.ts`](../src/route.ts)               | `assertRoutePath`, `assertRoute`, `assertUniquePaths`, `isBodyRoute`                                          | Every caller that can reach the write path must call these; the write path calls them again regardless (**C1**–**C4**). `assertRoute` is also the one owner of the import-map check, on an unchanged signature: neither input surface holds a copy (**C36**). The check of the shared-specifier list sits beside `assertUniquePaths`, because it too is about the routes taken together, and has the same callers (**C43**; _decided, not yet in the tree_)                                                                                                  |
| [`src/adapter.ts`](../src/adapter.ts)           | `html`, `buildAdapterConfig`, `buildAdapter`, `devAdapter`, `hasAdapter`, `loadAdapterExport`, `isDataBacked` | `html` is exported for direct testing, not for consumers. `buildAdapterConfig` is the single document writer every custom-adapter route form and input mode reaches (**C27**). `html` serializes and places a declared import map for `build` and `dev` alike, reading it from the route, so its signature does not change (**C37**, **C38**). `buildAdapterConfig` and `devAdapter` each instruct the bundler from the one list (**C44**), and only the first has the finished graph to check routes against (**C45**); both _decided, not yet in the tree_ |
| [`src/generic.ts`](../src/generic.ts)           | `buildGeneric`, `buildGenericData`, `GenericOptions`                                                          | Two entry points, one `documentHtml` — the legacy and JSON generic forms may not drift on markup (**C27**). Each entry point still composes the `GenericOptions` it feeds in, and a deployment-scoped value must reach both or neither: that is the seam **C29** regressed through once, and nothing at the shared writer would catch it happening again                                                                                                                                                                                                     |
| [`src/staticServer.ts`](../src/staticServer.ts) | `createStaticServer`                                                                                          | One implementation serves `preview` and generic `dev`; a second copy is what would let them diverge on resolution, containment, content type or redirect (**C39**)                                                                                                                                                                                                                                                                                                                                                                                           |
| [`src/data.ts`](../src/data.ts)                 | `validateLandingPageData`, and the model types `src/index.ts` re-exports                                      | Rejects unknown fields; every rejection branch carries a negative test. It refuses an unknown route field before `assertRoute` runs, so a misspelt `importMap` is an unknown field and never a shape error                                                                                                                                                                                                                                                                                                                                                   |
| [`src/paths.ts`](../src/paths.ts)               | `assertWithin`, `assertWithinResolved`, `assertWithinOrThrow`                                                 | The single owner of containment; `src/generic.ts`, `src/adapter.ts` and `src/staticServer.ts` route every check through it (**C33**). `assertWithinResolved` takes an already-resolved parent, for a caller that would otherwise re-resolve one root per request or per iteration. `resolveFrom` and `isWithin` are exported but reach no other module, and `isWithin` is kept exported deliberately: it is the lexical comparison both assert functions are built on, it resolves no symlink, and it is never a containment check by itself                 |
| [`src/merge.ts`](../src/merge.ts)               | `mergeLanding`                                                                                                | Fingerprints before and after rather than trusting the copy (**C25**). Does not copy the output marker (**C41**)                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| [`src/git.ts`](../src/git.ts)                   | `git`, `inferRepository`, `repositoryFromRemote`                                                              | `git` collapses every failure into one message naming the remedy; callers that can proceed without history catch it                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| [`src/changelog.ts`](../src/changelog.ts)       | `generateChangelog`                                                                                           | Escapes `\`, `[` and `]` in subjects so a commit message cannot forge a Markdown link                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| [`src/baseCss.ts`](../src/baseCss.ts)           | `baseCss`                                                                                                     | The `szd-` prefixes here are the semver-governed surface (**C31**)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

## Error semantics

Every failure in this package is a thrown `Error` carrying a message written for
the person who declared the input, and — where a cause exists — the original as
`cause`. There is no enumerated error type and no error code; the only coded
errors handled here are `JsonError` from `subzerodev-data-json`, which
`prefetchWithFallback` and `withDataBackedConfig` discriminate on
`code === "build.failed"`. **This diverges from what an interface contract
should specify, and is recorded as a divergence rather than reconciled here.**

`main().catch` in [`src/cli.ts`](../src/cli.ts) prints `error.message` and sets
exit code 1. Nothing prints a stack trace, and nothing exits non-zero without a
message.

**Nothing raised by this package is retryable by the caller.** Every condition
below is a declaration or an environment that must change first; a retry of the
same command against the same inputs produces the same failure. The one apparent
exception is not one: a network source that failed transiently is retried by
re-running the build, but the package neither retries internally nor reports the
failure as transient, because it cannot tell the difference between a flaky host
and a wrong URL.

| Module            | Raised when                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Caller does                                                                                                                                |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `index.ts`        | A `LandingPageConfig` declares no routes; a `LandingPageDataConfig` declares no sources, or a source is missing a string `id` or a `validate` function                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Corrects the adapter module's declaration                                                                                                  |
| `route.ts`        | A route path is not a directory path, holds an invalid segment, declares neither or both route forms, misplaces `stylesheet`, carries `</style`, or duplicates a path. A body route declares `importMap`; the map, the value of one of its keys, or a scope inside it is not a plain object; the map holds a key other than `imports`, `scopes` and `integrity`; or a mapped value is not a string. The message names the route and the offending key. _Decided, not yet in the tree:_ `external` is not an array of strings, or holds an entry that is not a bare specifier, ends in `/`, or is named by no route's map (**C43**); the message names the entry | Corrects the route declaration, or the site's `external`                                                                                   |
| `data.ts`         | The model is not an object, `version` is not `1`, `kind` is neither member, a field is unknown, a value has the wrong type, or a body route declares `dataSourceIds`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Corrects the JSON model                                                                                                                    |
| `adapter.ts`      | The adapter has no usable default export; a data-backed adapter is loaded with no map; a route names an unknown or runtime-file source; a stylesheet is unreadable or escapes the root; a plugin redirects `outDir`, widens `fs.allow`, or disables `fs.strict`. the public folder, declared or default, exists and resolves outside the repository root (**C42**). _Decided, not yet in the tree:_ under `build`, a route's code reaches a specifier in `external` that its own map does not name (**C45**); the message names the route and the specifier                                                                                                     | Corrects the adapter, the map, or the plugin; adds the specifier to that route's import map; moves the public folder inside the repository |
| `cli.ts`          | A named source map is missing; a source id is undeclared; the root or fallback source is not `at: build`; a public entry declares headers or a runtime file source; the root payload fails validation; declared adapter sources fail. `outDir` is not one the tool may empty (**C41**). The message names the resolved folder and the reason, says that nothing was deleted, and gives the remedy: another `--out-dir`, or, for an unmarked folder only, removing it by hand. It never suggests removing the repository root or a folder that contains it                                                                                                       | Corrects the flag, the map, or the payload, or removes an old output folder by hand                                                        |
| `generic.ts`      | README or CHANGELOG is absent; the home Markdown has other than exactly one level-one heading; no prose paragraph yields a description; a local Markdown link is broken; a local asset is missing or escapes the root. the public folder, declared or default, exists and resolves outside the repository root (**C42**)                                                                                                                                                                                                                                                                                                                                        | Corrects the Markdown or passes `--title` / `--description`; moves the public folder inside the repository                                 |
| `git.ts`          | `git` is unavailable or the command fails                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Supplies a full checkout, or `--repository`; both generic entry points catch and continue                                                  |
| `changelog.ts`    | No repository can be inferred from `origin`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Passes `--repository owner/name`                                                                                                           |
| `merge.ts`        | The landing build has no `index.html`; the target has no protected subtree; the landing build contains the protected path; the protected subtree changed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Corrects the build or the deployment tree — a changed-subtree failure is a defect                                                          |
| `staticServer.ts` | Never for a request. A page without its trailing slash is a redirect and not an error (**C39**). A path outside `outDir`, an undecodable path, and a path naming no file are all a 404 with no body detail. A bind failure reaches the caller as an `'error'` event on the returned server, not a throw — `src/cli.ts` `serve` subscribes to it, because it fires after `main`'s promise has settled                                                                                                                                                                                                                                                            | Nothing; the response carries no filesystem detail by design                                                                               |
| `paths.ts`        | `assertWithin` and `assertWithinResolved` throw where the candidate resolves outside the parent, both sides resolved through `realpath` first. What a consumer reads is the wrapping message the calling module supplies through `assertWithinOrThrow`, with this one as `cause` (**C33**)                                                                                                                                                                                                                                                                                                                                                                      | Corrects the declared path                                                                                                                 |

## Invariants

Each is stated so it could become an assertion, names the module responsible,
and closes with how it is held, in the four senses defined at the top of this
document. Only the code-enforced ones may be trusted without checking.

### Document integrity

- **C1** A route path starts and ends with `/`, and every segment between them
  matches `[A-Za-z0-9._-]+` and is neither `.` nor `..`. _`src/route.ts`
  `assertRoutePath`; code._ The grammar excludes `%`, so no percent-escape
  survives to decode into a separator. The grammar is a filesystem question
  rather than a URL question because the document's output directory is derived
  from the path and from nothing else.
- **C2** No two routes in one site declare the same path. _`src/route.ts`
  `assertUniquePaths`, called from `defineLandingPage`, `validateLandingPageData`,
  `buildAdapterConfig` and `devAdapter`; code._ The third call site is what makes
  this hold for a plain object literal that never imported the package; the
  fourth is what makes `dev` reject the route set `build` would reject.
- **C3** A route declares exactly one of `entry` and `body`. _`src/route.ts`
  `assertRoute`; code._ Structural discrimination makes "neither" and "both"
  representable, so this is where they are refused.
- **C4** `stylesheet` is declared only on a body route and never contains
  `</style` in any case. _`src/route.ts` `assertRoute`; code._ Declared on an
  entry route it is rejected, never dropped — a dropped field is a consumer
  believing a page changed when it did not.
- **C7** Every value the package interpolates into a document it owns is
  HTML-escaped, and each exception is named and made safe elsewhere rather than
  left to a reader to notice. At the adapter writer the exceptions are a body
  route's `body` and its `stylesheet`, validated by **C4**; the source-map
  payload, escaped for the carrier that holds it by **C9**; and a declared import
  map, escaped for its carrier by **C37**. At the generic writer the single
  exception is rendered Markdown, sanitized by **C8**. There is no fifth at the
  adapter writer and no second at the generic one. _`src/adapter.ts` `html`,
  `src/generic.ts` `documentHtml`; code for every value the tree emits._
- **C8** Generic Markdown is sanitized, not escaped. _`src/generic.ts` `render`
  via `rehype-sanitize`; code._ Escaping it would defeat the one thing it is
  for.
- **C9** The emitted source-map payload escapes `<`, so no payload can terminate
  the script element that carries it. _`src/adapter.ts` `html`; code._
- **C27** There are exactly two document writers, one per site family, and a
  third is the regression. Every custom-adapter route form and input mode
  converges on `src/adapter.ts` `buildAdapterConfig`, so output layout,
  public-asset staging and static head cannot drift apart by route form; both
  generic forms converge on `src/generic.ts` `documentHtml`, so the legacy and
  JSON generic sites cannot drift on markup. _Structurally._ **C1**, **C2** and
  **C7** are enforced at the adapter writer rather than at each caller that
  reaches it. The two families are not merged because a generic document emits
  no script and reaches no bundler, so a shared writer would be a switch rather
  than a convergence.
- **C31** Every owned generic class begins `szd-` and every owned custom
  property begins `--szd-`. _`src/baseCss.ts`, `src/generic.ts`; instruction
  only, with a partial code check._
  [`test/css-contract.test.ts`](../test/css-contract.test.ts) asserts that
  `baseCss` contains each documented token and class, so it catches a **removal
  or rename** of a governed name. Nothing catches an **addition** of an
  unprefixed one, which is the direction the invariant is actually about.
  Element selectors and the `#content` skip-link target are outside this rule,
  as stated under _Persisted schemas_.
- **C36** An import map is declared only on an entry route, and only in the shape
  of one: a plain object whose keys are among `imports`, `scopes` and
  `integrity`, where `imports` and `integrity` map strings to strings and `scopes`
  maps strings to such maps. Anything else is refused before any document is
  written, never dropped or repaired. _`src/route.ts` `assertRoute`, reached by
  both input surfaces and again by the write path; code._ A browser
  ignores a malformed map without failing, so a misspelt key would otherwise reach
  production unseen. A plain object is one whose prototype is `Object.prototype`
  or `null`: an array, a `Map` or a class instance does not serialize to what it
  appears to declare. Content is not checked, because only the browser on that page
  can resolve it.
- **C37** The text of an emitted import map is exactly the output of
  `JSON.stringify` on the declared value with no spacing argument, with every `<`
  replaced by the six characters `\u003c` and every `%` by the six characters
  `\u0025`. Nothing else changes, and no whitespace stands between that text and
  the element's tags. It is the same text in the built page and in the `dev`
  response, and it parses back to the declared value. _`src/adapter.ts` `html`,
  the one generator both commands use; code._ The first escape keeps a value from ending the script element, as in
  **C9**. The second keeps Vite from replacing a `%NAME%` token with a value that
  differs between the two commands. This text is semver-governed and changing it
  takes a major version. The bundler must leave it untouched, so it is asserted
  over built output and over a `dev` response, not over the writer alone.
- **C38** A declared import map precedes every module script and every module
  preload in the document, in the built page and in the `dev` response, the
  bundler's own development client included. _Two owners: `src/adapter.ts` `html`
  emits the map ahead of anything the package emits as a module, and Vite moves it
  ahead of what Vite injects; held by tests over each output._ A
  map that arrives after module loading has begun is rejected or comes too late.
  The second owner is a dependency, so nothing in this package refuses a wrong
  order at run time: the holding is a test over each of the two outputs, run
  against the one version **C40** names.

### Shared specifiers

- **C43** A site's `external`, where declared, is an array of strings, and each is a
  bare module specifier that at least one route's import map names. Anything else is
  refused before any document is written, never dropped. _Bare_ is the browser's
  sense: not empty, not beginning `/`, `./` or `../`, and not a URL by itself, so
  `node:fs` is refused. An entry ending in `/` is refused as well. A map _names_ a specifier where a key of
  its `imports`, or of any one of its `scopes`, either equals it or ends in `/` and
  is the start of it, which is how a browser matches a key. A key whose value is
  `undefined` is absent and names nothing. _`src/route.ts`, reached by every caller
  **C2** lists; decided, not yet in the tree. Today the JSON surface refuses
  `external` as an unknown field, and the TypeScript surface ignores it, so a
  declared list is silently dropped._ A misspelt entry matches no import, so
  without this the page would ship the second copy the list exists to remove. An
  entry ending in `/` would do the same, because it reads as a prefix and the list
  has none. A body route has no map, so a site of body routes alone can list
  nothing. No address is resolved, here or in **C45**.
- **C44** In `build` and in `dev`, the browser resolves every import of a listed
  specifier in a page's code through that page's import map, and the bundler
  supplies no copy of it. This holds whoever wrote the import, a bundled dependency
  included, and for each form it takes: a static import or re-export, an `import()`
  of a literal, and a CommonJS dependency's `require`, which becomes an import. A
  specifier matches by its exact text, never by the file it would have resolved to.
  _`src/adapter.ts` `buildAdapterConfig` and `devAdapter`, each through Vite;
  decided, not yet in the tree. Today both commands give the page a copy of its
  own._ A page and the modules it loads at run time otherwise hold two copies of one
  library, and a library that keeps state fails. What is promised is the mapped
  module's exports, not one namespace object: in `dev` a module the package serves
  stands between the two, and its address is not public. A mapped module with no
  default export loads through it as it does from a build. The list in force is the
  one declared when the command started: Vite keeps the dependencies it bundled for
  `dev` between runs, and what it kept under another list must not be served. The
  bundler does the work, so the holding is a test over each command's output in a
  browser, run against the version **C40** names. Two cases are outside this. A
  worker has no import map: a build gives it a copy of its own, and in `dev` its
  import fails. A specifier computed at run time is left to the browser whether or
  not it is listed.
- **C45** A build ends where an entry route's code reaches a listed specifier that
  the route's own import map does not name, in the sense **C43** gives. Another
  route's map does not count. A route _reaches_ a specifier where a script the
  build would emit for it imports that specifier, following static and dynamic
  imports from the route's entry. An import inside a worker is not reached, and
  neither is one the build removed. A route that reaches none needs no map.
  The check comes before any page or script is written, and leaves `outDir`
  holding its marker and the copied public files, site-wide stylesheets among them.
  _`src/adapter.ts` `buildAdapterConfig`; decided, not yet in the tree, which leaves
  no import to check._ This is what makes a list for the whole site safe: the page
  it would break is refused rather than published blank. **It does not hold in
  `dev`**, which has no finished graph. There the page fails when it loads, with the
  browser's own error. Two things pass on purpose. A key under a scope that does
  not cover the importing script still names the specifier, because which scripts a
  scope covers depends on where the site is served. And a listed specifier that no
  route reaches is neither an error nor a warning: JSX compiles to
  `react/jsx-dev-runtime` in `dev` and to `react/jsx-runtime` in a build, so a React
  site lists both and each command reaches one.

### Filesystem containment

- **C5** No entry document is written outside the generated entry directory.
  _`src/adapter.ts` `buildAdapterConfig`; code._ Redundant with **C1** by
  construction, and kept so a future path form that escapes the grammar refuses
  to write rather than writing somewhere unexpected.
- **C6** No request served by the static server resolves outside `outDir`. A
  path that would is a 404, identical to a path naming no file, and neither
  carries filesystem detail. _`src/staticServer.ts` `resolveWithinRoot`; code._
  The pathname is cut from the request target at the first `?` or `#` and
  percent-decoded exactly once.
- **C16** A declared site-wide stylesheet that cannot be read, or that resolves
  outside the repository root, ends the build with no output written. _Every
  stylesheet is read by `src/adapter.ts` `readStyles` before anything is
  written; code._ A site that builds and serves unstyled is the silent failure
  the declared-source rules exist to prevent.
- **C25** The `merge` command changes no file under the protected path. The
  subtree is fingerprinted per file with SHA-256 before and after the copy and
  any difference ends the command. _`src/merge.ts`; code._ Fingerprinting rather
  than trusting the landing build not to contain a colliding path: a path check
  refuses only the collisions someone predicted, a digest refuses all of them.
  The guarantee is **detection, not rollback** — a failure leaves a partially
  merged tree.
- **C33** Every check that a declared path stays inside its root routes through
  [`src/paths.ts`](../src/paths.ts) `assertWithin` or `assertWithinResolved`,
  which between them resolve both sides through `realpath` before comparing —
  the second takes an already-resolved parent so a caller in a loop or a
  per-request path resolves the root once rather than on every call, and is the
  same check either way. _`src/generic.ts` `copyReferences`, `src/adapter.ts`
  `readStyles`, `src/staticServer.ts` `resolveTarget`; code._
  Resolving symlinks on both sides is what makes the check agree across all
  three call sites — a symlinked stylesheet, asset, or served path pointing
  outside the root is refused everywhere, not just on the one path that
  happened to compare against a resolved boundary. The public folder joins them
  under **C42**, through `assertPublicDirWithin`.
- **C41** The tool empties `outDir` only where that path is absent, is an empty
  folder, or is a folder carrying the output marker (_Persisted schemas_, **Built
  output**). Anything else, a plain file included, is refused before anything is
  removed or written. Two cases are refused whatever they hold: the repository
  root or a folder that contains it, compared with links resolved on both sides;
  and an `outDir` that is itself a symbolic link or a Windows junction, dangling or
  not. The marker is written before any other output, and is never missing from a
  folder that still holds earlier output, so a build or a clear that stops partway
  leaves a folder the next run may replace. One check covers every path that
  empties `outDir`: `build`, the `build` that `check` and `preview` run, and
  generic `dev`. Adapter-family `dev` writes nothing there and is not checked.
  _`src/cli.ts` `whyNotReplaceable`, `emptyOutputFolder`._ A mistyped
  flag must not cost a consumer the files the site is built from. The marker says
  who made the folder, not what is in it now: a file a person adds to a marked
  folder is removed with the rest. It is not output in the sense of **C16**, whose
  refusal may leave a folder holding the marker alone.
- **C42** The public folder is inside the repository root, or the command ends with
  an error. One rule covers every origin: a site model, read from a file or
  fetched; `--public-dir`; an adapter's own `publicDir`; and the default taken when
  none is declared, `site/public` for a generic site and `public` beside the
  adapter or source map for an adapter one. It covers both families, and every
  command that builds or serves one: `build`, `check`, `preview` and `dev`. The
  root is the folder the command runs in, the comparison is
  **C33**'s, and so a link inside the repository that leads out of it is refused.
  The root itself is inside. `allow` (**C20**) does not widen this. The check comes
  before the folder is copied, staged or served, and before the build writes any
  other output; what **C41** does to `outDir` comes earlier still, so a refused
  build leaves a folder holding the marker alone. The error names the path as
  declared and the folder it resolves to, and carries the containment failure as
  its `cause`. A folder that does not exist is not an error, wherever its path
  points: nothing is copied, as today. A link whose target is missing counts as a
  folder that does not exist. _`src/generic.ts` `buildGeneric` and `buildGenericData`,
  `src/adapter.ts` `resolvePublicDir`; code, through `src/paths.ts`
  `assertPublicDirWithin`._ A site model can come from a server the
  consumer does not control, and a path in one must not choose which of the build
  machine's files are published. **The boundary is the repository, not the
  folder's content.** Any folder inside the root may be named, the root included.
  A link inside the public folder is not followed and checked. Adapter `dev` checks
  once, at startup. A consumer's own plugin that points Vite at another public
  folder is consumer code (**C23**).

### Input resolution and failure

- **C12** A declared source that cannot be read or validated ends the run — the
  build, or `dev`'s startup — with nothing served. The single recovery is
  `--fallback-source-id`, which replaces the root model only where the root is
  the one source that failed. _`src/cli.ts` `prefetchWithFallback`,
  `withDataBackedConfig`, `resolveJsonSite`; code on every path `build` and
  `dev` reach, since UI10 gave `dev` the same ladder
  (`90-decisions.md`, 2026-08-19)._ Silence is the failure mode being avoided:
  nobody watches a static site the way a maintainer watches an app, and starting
  degraded would make `dev` the only path in this package that continues past a
  failed declared source — the page developed against would not be the page that
  ships.
- **C13** A substitution is announced on stderr, naming the failed source, its
  reason and the fallback used. It is never silent. _`src/cli.ts`; code._
- **C14** No public source-map entry declares headers, and none is a runtime
  file source. _`src/cli.ts` `validatePublicSources`; code._ Both constraints
  belong to this package rather than to the map's owner, because _public_ is a
  property of this map and not of maps in general.
- **C15** Every source a data-backed adapter declares exists in the map and
  declares `at: build`; each resolves through its own validator; failures are
  collected and reported in declaration order, each naming the adapter key and
  source id; any failure ends the build before `config` runs. _`src/cli.ts`
  `withDataBackedConfig`; code._ Declaration order rather than failure class,
  because grouping would order the list by something the consumer never wrote.
  Consumer composition code never sees a partially resolved set.
- **C28** Mode is resolved exactly once per invocation, by the single ladder in
  `src/cli.ts` `resolveMode`. `build` and `dev` each call it rather than holding
  a resolution of their own; `check` and `preview` reach it by running that
  `build`, and `preview` passes `BuildFlags` omitting the two mode flags rather
  than re-resolving. _`src/cli.ts`; structurally — `resolveMode` is the only
  call site of `hasAdapter` and `hasSourceMap` in the file
  (`90-decisions.md`, 2026-08-19)._ A second ladder is a structural regression,
  not a duplicated few lines: it is what lets two commands disagree about which
  site a repository describes.
- **C30** A JSON site model is `version: 1` with exactly one `kind`, and unknown
  fields are rejected. _`src/data.ts`; code._

### Runtime data

- **C10** `#szd-json-sources` is emitted on an entry route that declared
  `dataSourceIds`, wherever a prefetch has produced a runtime map — built output
  on every input mode, and `dev` where it has prefetched. Generic routes and body
  routes emit none. _`src/adapter.ts` `filteredMap`, `src/cli.ts`
  `resolveDataBackedConfig`, `src/adapter.ts` `devAdapter`'s `runtimeMap`; code
  on both paths (`90-decisions.md`, 2026-08-19)._ The map emitted is always the prefetched
  one, whose build entries are inline values and therefore depend on no scratch
  directory — so a consumer entry finds the same element with the same shape
  locally and in production. A map that had not been prefetched would send that
  consumer's loader down a path production never takes.
- **C11** The package emits runtime source declarations inertly and never loads
  one. The consumer's entry owns parsing the element and constructing any
  loader. _Whole package; enforced by absence — no runtime fetch exists._

### Consumer build steps

- **C17** Site-wide stylesheet links are emitted on every custom-adapter route,
  entry and body alike, in declaration order, and precede a body route's own
  `stylesheet`, which the head places last. _`src/adapter.ts` `html`; code._ A
  route's own CSS overrides site-wide rules and never the reverse. No route opts
  out and no route adds one of its own. This ordering is a public promise, not
  an internal sequence.
- **C18** The dev server links and answers every declared site-wide stylesheet,
  from the bytes `readStyles` already read and contained — so a stylesheet
  declared outside the site root reaches the browser without widening
  `server.fs.allow`. _`src/adapter.ts` `devAdapter` middleware; code._
- **C19** `configFile: false` is unconditional. A consumer plugin may not
  reintroduce a Vite configuration file, which is the duplication the adapter
  exists to remove. _`src/adapter.ts`; code._
- **C20** `server.fs.allow` is exactly the site root plus the resolved `allow`
  entries, and `server.fs.strict` stays on. Both are checked over the merged
  configuration and again against the resolved server, because the resolved
  configuration is never frozen. _`src/adapter.ts` `fsAllowGuardPlugin`; code._
  Widening the list and disabling the flag that gives it force are one attempt
  wearing two faces.
- **C21** `build.outDir` stays exactly the directory the adapter was called
  with. _`src/adapter.ts` `buildOutDirGuardPlugin`; code._ The step that lifts
  generated entry documents into place trusts `outDir` unconditionally.
- **C22** The package's route middleware registers ahead of Vite's built-in
  middlewares; consumer plugins follow the package's own, in declaration order.
  _`src/adapter.ts` `devAdapter`; code._ Neither a route path nor a stylesheet
  href names a file on disk, so anything registered later would 404 first.
- **C23** Where a site declares plugins, the static-head, route-path and
  output-layout guarantees no longer hold: a plugin can rewrite emitted HTML and
  asset URLs, and its output is the consumer's. The import map's bytes and its
  placement (**C37**, **C38**) are forfeited with the head that carries them. So
  is **C44**, which is not yet in the tree: a plugin may resolve or rewrite a listed
  specifier first.
  _**Instruction only** — nothing detects it._ Plugins reach both `build` and
  `dev` as one list, so declaring them affects the shipped artifact and not only
  the dev experience.
- **C24** `AdapterLandingPageData` carries no `plugins` field. _`src/data.ts`
  `keys`; code._ A plugin is code and the JSON model is data the package may
  fetch over HTTP; a fetched document must never name something the builder then
  executes. The asymmetry with `styles` is deliberate — it breaks the parity that
  governs every other capability, and that is the point.

### Delivery

- **C26** Every 200 from the static server carries a `Content-Type` derived from
  the file extension, and an unmapped extension still carries one.
  _`src/staticServer.ts`; code._ Not cosmetic: a module script served without a
  JavaScript type does not execute, so the built site would fail in the one
  command written to inspect it.
- **C29** Generic self-links and stylesheet hrefs are prefixed with the
  normalised `--base-path`, which defaults to `/` — on both generic forms.
  _`src/generic.ts` `normalizeBasePath` and `documentHtml`, reached from
  `buildGeneric` and `buildGenericData` alike, each handed the flag by
  `src/cli.ts` on its `build` and its `dev` path; structurally._ Breaking under
  a project subpath is a property of the deployment and not of the input form
  that produced the site, so the two forms cannot correctly differ here.
  **This is the weakest structural holding in the document and is stated as
  such**: nothing refuses anything. The prefix is applied wherever a base path
  arrives, and the arrangement that makes it arrive is a parameter threaded
  through each entry point separately. **C27**'s convergence does not cover it
  — sharing `documentHtml` fixes the markup and leaves each entry point free to
  compute a different value to feed it, which is exactly the gap the JSON form
  shipped through for a release (`90-decisions.md`, 2026-08-19). The check that
  exists is a test per form in
  [`test/generic.test.ts`](../test/generic.test.ts), one asserting the prefix on
  each entry point and one asserting the root-absolute default; a third entry
  point would add no failing test by existing.
- **C32** `preview` builds before serving, and serves the `outDir` that build
  produced. There is no `--no-build` escape and no absent-`outDir` error.
  _`src/cli.ts`; structurally._ The accepted cost is that a build failing after
  `outDir` is cleared leaves nothing to serve — currency was chosen over the
  guarantee that an existing build cannot be destroyed
  (`90-decisions.md`, 2026-08-19). That cost covers an earlier build and nothing
  else: what `outDir` may name is **C41**'s.
- **C34** The GitHub delivery surface forwards a CLI flag only through a named
  input, one per deployment-scoped flag — `--base-path`, `--docs-url` and
  `--canonical-url` — and forwards no content-scoped flag, no input-resolution
  flag, and no free-text argument string. An input the caller omits forwards no
  flag. _[`action.yml`](../action.yml),
  [`.github/workflows/deploy-pages.yml`](../.github/workflows/deploy-pages.yml)._
  Enumerated rather than passed through
  because an input that can be listed can be governed by semver and refused when
  wrong, while an argument string can only be interpolated into a shell step.
  Closing this is what makes **C29** reachable through the published surface at
  all; the prefixing it names already holds everywhere the flag arrives.
- **C35** Every input `deploy-pages.yml` passes to the composite action is
  declared by [`action.yml`](../action.yml) at the SHA the workflow pins it at.
  _[`.github/workflows/deploy-pages.yml`](../.github/workflows/deploy-pages.yml)._
  A pin that predates an input the workflow passes cannot honour it.
  Whether the runner refuses the step or merely warns and drops the input decides
  only whether that failure is loud or silent, and the silent branch is the one
  this contract cannot accept: the site deploys with the flag absent, which is
  **C29**'s failure re-entering through the pin rather than through the surface,
  and indistinguishable from it at the deployed URL.
- **C39** The local servers never answer a page at its URL without the trailing
  slash. Such a request gets a `307` to the form with it, carrying the query
  unchanged. Three conditions bound it. It is issued only where the
  slash form would return a document: on the static server, a directory whose
  `index.html` is readable and contained; on the adapter dev server, a declared
  route. It is decided after containment, so **C6** stands unchanged and a path
  outside `outDir` is still a 404. And its `Location`, resolved as a browser
  resolves it, stays on the origin that was asked: a request target beginning `//`
  or `/\` must not become a `Location` that names a host. In `dev` it is decided
  before any document is generated. _`src/staticServer.ts` and `src/adapter.ts`
  `devAdapter`._ The redirect is temporary because a
  browser may remember a permanent one and apply it to the next site served on the
  same local port. What Vite answers for a path that is not a declared route is
  Vite's.
- **C40** `package.json` declares `vite` at one exact version, the one the
  release's tests ran against. _[`package.json`](../package.json); held by a test
  that reads it and the lock._ A published package carries no
  lockfile, so under a range a consumer can install a Vite that **C37** and **C38**
  were never asserted against. Nothing at run time refuses an edit back to
  a range; a test over the manifest and the lock does. The cost is accepted: a Vite
  fix, a security fix included, reaches consumers only through a release of this
  package.

### Not invariants, and deliberately so

Two hazards are known, unguarded, and stated here so a reader does not assume a
protection that is absent. Neither carries an id, because an id implies
something to check.

- **Nothing serialises two invocations against the same output directory** — no
  lock, no detection. A build racing a build, or a build racing the
  server reading what it wrote, interleaves destructively. Accepted because the
  commands are run by a person or by one CI job, not scheduled. **C41**'s marker
  does not change this: it says who made the folder, not who is using it, and its
  check and the removal that follows are two steps.
- **Generic `dev` and `preview` share a default port** (`4173`), so running both
  is the ordinary collision. It surfaces asynchronously, after the command's
  promise has settled, which is why the bind failure is subscribed to rather
  than awaited.

## Unresolved

None.
