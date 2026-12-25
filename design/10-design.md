# UI1 design

This document carries what the tree cannot: what each entity is _for_, which
direction the dependencies run and why, what happens when something outside the
process fails, and which alternatives were rejected. Shapes — declarations,
field lists, paths, counts — live in the tree and are pointed at rather than
copied (`AGENTS.md`, _Single ownership_). Invariants and error semantics live in
[`20-contract.md`](20-contract.md) and are cited by id rather than restated.

## Data model

Nothing here is a database. The package's persisted state is three things it
does not author — the JSON site model, the public source map, and the
consumer's Markdown — and one thing it writes and owns outright, the built
output tree. Everything between them is per-invocation memory.

**Site configuration** ([`src/index.ts`](../src/index.ts)). The whole
description of one site, whichever input form produced it. It has no identity:
exactly one exists per invocation, it is never named, never addressed and never
persisted. The consumer owns every value in it; the package owns only whether
the value is admissible. Its lifecycle is the invocation — constructed during
resolution, consumed by its family's document writer, discarded.

**Route.** The addressable unit, and the only entity with a real identity: its
`path`. The path is identity in two senses that must not come apart — it is the
uniqueness key (**C2**) and it is the output location, since the document's
directory is derived from it and from nothing else. That derivation is why the
path grammar is a filesystem question rather than a URL question (**C1**). It is
also the only URL the document is served at: the local servers redirect the form
without the trailing slash rather than answering it, because a document reachable
at two URLs resolves its relative addresses two ways. The
two route forms are discriminated structurally rather than by a tag field, so a
plain object literal that never imported this package classifies identically;
the cost of that choice is that "neither form" and "both forms" are
representable and must be rejected at validation (**C3**) rather than being
unrepresentable.

**Route metadata.** Purely declarative, and an entity where _absence_ is
the meaningful state: no field is derived, defaulted or inferred, so an absent
declaration emits no element rather than a guessed one. A field the package
would populate from another field is a field that silently changes a
consumer's social card, which is why the optional fields are optional rather
than defaulted.

**Route import map.** An entry route's optional declaration of how the browser
resolves bare module specifiers on that page, admitted on the TypeScript
configuration and the JSON site model alike, and on no other route form. It has
no identity of its own: it belongs to one route and is never shared, merged or
inherited between routes, so two routes that want the same map each declare it.
The consumer owns every specifier, URL and hash in it; the package owns only
whether it has the shape of an import map — the three keys the platform defines
(`imports`, `scopes`, `integrity`), each holding strings, `scopes` one level
deeper, and nothing else — and where in the document it lands. It is neither
derived from the bundle nor generated from what the entry imports, which is what
keeps its content out of the package's public surface: the package promises to
carry the map, never that the map is right. Its lifecycle is the route's:
validated with the route, serialized once into that route's head, and held by
nothing afterwards. The serialization is itself a promise rather than an
implementation detail, because a page served under a content security policy
can only authorize an inline map by hashing its exact bytes, and a static site
has no per-response nonce to offer instead. Two characters are escaped in it, each
as a six-character JSON escape: `<` as `\u003c`, so no value can end the script
element, and `%` as `\u0025`, so the bundler finds no `%NAME%` token to replace.
Both parse back to the declared value, so the escapes change the bytes and never
the map (`90-decisions.md`, 2026-12-15).

**Shared specifiers.** A site's optional list of bare module specifiers that the
bundler leaves as written, so that the browser resolves them through the page's
import map and the page's own code gets the instance its runtime-loaded modules
get. It is declared once for the site, on the TypeScript configuration and the
JSON site model alike, and has no identity beyond that. It is a site's and not a
route's because the site is one module graph: a module two routes share is emitted
once in a build and served at one URL in `dev`, so it cannot import a library by
name for one route and carry a private copy for the other. An entry names one
specifier exactly as code imports it, so `react` does not cover
`react/jsx-runtime`. The consumer owns which specifiers are listed; the package
owns that the list is honoured the same way in `build` and `dev`, that every
import of a listed specifier is left bare whoever wrote it, a bundled dependency
included, and that a page which needs one has a map that names it. An absent list
changes nothing: a mapped specifier that is not listed is still bundled
(`90-decisions.md`, 2026-12-25).

**JSON site model** ([`src/data.ts`](../src/data.ts)). Persisted, versioned,
authored elsewhere, read and never written. Its identity is the source id it
resolves under in the public map. Its lifecycle is shorter than it looks: it is
fetched, validated, projected into a site configuration, and dropped — nothing
downstream holds it. Strictness is not fussiness but the migration mechanism:
because the model may arrive over HTTP from a publisher on its own release
cadence, a field this version does not know must be an error rather than a
silent drop, or a consumer learns its model outran its package by noticing a
missing section on a live page.

**Public source map.** Persisted, and owned by `subzerodev-data-json` rather
than by this package, which reads it through that dependency and parses nothing
itself. Identity is a path plus per-entry ids. Two constraints exist here and
not in the owning package, both because _public_ is a property of this map and
not of maps in general (**C14**).

**Prefetched runtime map.** Derived, in-memory, and the entity whose derivation
explains most of the runtime-data design: resolution replaces every build-time
entry with its resolved payload inline and passes runtime entries through
untouched. Being derived by resolution is why it cannot exist before resolution
has run, and why what reaches a document is this map rather than the public one
(**C10**) — the public map names a path or URL, and handing a consumer's loader
that shape in one environment and inline payloads in another is a difference
the consumer's code would have to know about.

**Build-time data declaration** ([`src/index.ts`](../src/index.ts)). The
consumer's claim about JSON this package never authored. Ownership is split
deliberately down one line: the package owns resolution, validation timing and
failure reporting; the consumer owns the type and the validator that earns it.
The validator is required because the alternative is a cast, and a cast makes
the type a promise the package cannot keep.

**Generic site inputs** ([`src/generic.ts`](../src/generic.ts)). Markdown
documents plus optional overrides — the only mode where the package derives
copy rather than receiving it. Title and description are derived from the home
document when not declared, which is the entire reason the single top-level
heading and the first prose paragraph are requirements rather than conveniences:
a derivation with no input is a blank page, and the failure has to land at build
time. The repository is derived from the git remote and the changelog from
first-parent history; both are derived from state outside the working tree, and
both therefore have a defined behaviour when that state is absent (below).

**Site style** ([`src/adapter.ts`](../src/adapter.ts)). A stylesheet's bytes
paired with the href that will address them, the href derived from the path.
In-memory, and it exists as an entity at all because of ordering: pairing the
bytes with the href is what lets every stylesheet be read and contained before
anything is written (**C16**), and what lets the dev server answer the emitted
href from memory instead of widening its filesystem sandbox (**C18**).

**Built output tree.** The persisted artifact, addressed by URL, and the only
thing this package writes that outlives the process. Its lifecycle is
replace-not-merge: the output directory is cleared before a build writes, so
there is never a stale-file merge to reason about, and the accepted cost is that
a build failing after the clear leaves nothing of its predecessor (**C32**). The
tree carries a marker file that records that this tool made it. Clearing is
allowed only where the folder is absent, empty, or marked, so a mistyped path is
refused instead of emptied (**C41**).

**Protected-subtree fingerprint** ([`src/merge.ts`](../src/merge.ts)). Derived
per file by digest, in-memory, and alive only for the span of one merge. It
exists to be compared against itself, which is the point: a path check can only
refuse a collision someone thought to look for, and a digest refuses every
collision including the ones nobody predicted.

## Module boundaries

Dependencies run one way, from a base of modules that depend on nothing in the
package toward a single composition module that depends on every one of them
that composes something. Each module's exposed surface, and the constraint each
surface carries beyond its signature, is [`20-contract.md`](20-contract.md) § _Cross-module surface_; what
follows is ownership and direction only.

| Module                                          | Owns                                                                             | Depends on (in-package)                                                                |
| ----------------------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| [`src/baseCss.ts`](../src/baseCss.ts)           | The semver-governed generic style surface (**C31**)                              | nothing                                                                                |
| [`src/git.ts`](../src/git.ts)                   | The subprocess boundary, and collapsing every failure of it into one message     | nothing                                                                                |
| [`src/staticServer.ts`](../src/staticServer.ts) | Serving a built tree: resolution, containment, content type                      | `paths`                                                                                |
| [`src/merge.ts`](../src/merge.ts)               | The documentation-tree guard                                                     | nothing                                                                                |
| [`src/paths.ts`](../src/paths.ts)               | Filesystem containment, symlinks resolved before comparing                       | nothing                                                                                |
| [`src/route.ts`](../src/route.ts)               | The route grammar, the form discrimination, uniqueness, and the import-map shape | type-only on `index`                                                                   |
| [`src/index.ts`](../src/index.ts)               | The public type surface and the eager validation seam                            | `route`, re-exports `data`                                                             |
| [`src/data.ts`](../src/data.ts)                 | The persisted schema and its strictness                                          | `route`, types from `index`                                                            |
| [`src/changelog.ts`](../src/changelog.ts)       | Deriving entries from history, and escaping what a commit message can carry      | `git`                                                                                  |
| [`src/generic.ts`](../src/generic.ts)           | The generic shell: rendering, sanitization, derived copy                         | `baseCss`, `git`, `data`, `paths`                                                      |
| [`src/adapter.ts`](../src/adapter.ts)           | The single document writer, both Vite invocations, the guards over them          | `route`, `paths`, types from `index`                                                   |
| [`src/cli.ts`](../src/cli.ts)                   | Flags, the precedence ladder, and every decision about which mode a site is in   | `adapter`, `generic`, `data`, `changelog`, `merge`, `staticServer`, types from `index` |

The graph is acyclic at runtime. It has two apparent cycles, both the same
shape — `index` imports `route` for values while `route` imports `index` for
types, and `index` re-exports `data` for values while `data` imports `index` for
types. Both are erased at compilation and so are not cycles in anything that
executes. Each is acceptable only while the arrow stays type-only in that
direction; the moment `route` or `data` needed a _value_ from `index`, the shared
declarations would have to move below all three rather than the import being
permitted.

Three boundaries carry the load and are worth naming as boundaries rather than
as modules:

**`cli` is the only module that knows what mode a site is in.** Every other
module is handed a resolved input and does not ask where it came from. This is
what makes the precedence a single ladder rather than a rule each command
re-derives, and it is why a second command growing its own ladder is a
structural regression rather than a duplication of a few lines (**C28**).

**There are exactly two document writers, one per site family**, and the split
is the generic shell against the custom adapter — not the ladder, and not the
route form. Every custom-adapter form converges on `adapter`, which is what
makes output layout, public asset staging and static head impossible to drift
apart by route form (**C27**), and why the document invariants are enforced
there rather than at each caller that reaches it; both generic forms converge on
`generic`, which is what keeps the legacy and JSON generic sites from drifting
on markup. The two families are not merged because a generic document emits no
script and reaches no bundler, so a shared writer would be a switch, not a
convergence. **The number to hold on to is two, and any third writer is the
regression** — the property being protected is that no input mode gets a private
write path, and it is a property of each family, not of the package.

**Containment has one owner, `paths`, and the three modules that need it route
through it.** It is stated as a boundary rather than left to each caller because
an invariant implemented once per caller holds wherever someone remembered it —
and the three implementations that preceded this decision were not even the same
check, which is the argument against three rather than an accident of three.
Resolving symlinks before comparing is the property that only a shared owner
can be relied on to have. The owner is two functions rather than one, because a
per-request server and a per-stylesheet loop must not re-resolve the same root
on every call; both resolve both sides before comparing, which is the property
that matters (`90-decisions.md`, 2026-08-19).

**The import-map shape check has one owner, `route`, reached by both input
surfaces.** It sits beside the form discrimination rather than in either surface
because "an import map on a body route" is a form question, the same kind as a
stylesheet on an entry route, and because a check written once per surface is
the same drift the containment boundary exists to prevent. The JSON surface still
owns its own strictness — an unknown route key is refused there before the shape
check is reached — and the adapter writer owns placement. No module gains a
dependency for this, and the generic writer never sees a map, since no generic
route has an entry for one to serve.

**The shared-specifier list has two owners, split by what each can know.** `route`
owns what the declarations alone settle: that the list is a list of bare
specifiers, and that each one is named by at least one route's map. Like path
uniqueness, that is a claim about a site's routes taken together, so it sits
beside that check and is reached by the same callers. `adapter` owns what only the
bundle settles: which routes reach a listed specifier. It also owns the
instruction to the bundler, in both commands, since it already holds both Vite
invocations.

## Control flow

**Building a site.** Triggered by `build`, and reached identically by `check`,
by the build that `preview` runs first, and by generic `dev`. The output
directory is checked for ownership (**C41**), cleared and marked, the precedence ladder selects exactly one resolver, the
resolver produces a site configuration, and that family's document writer turns
it into a tree. The ladder has four rungs and the input forms number five,
because the source-map rung splits once more on the model's own declared kind —
a distinction the ladder does not make, since by then the site has already been
selected and only its family is still in question. The ladder is a precedence
and not a mode flag because each level exists to express something the level
below cannot, and it is additive by construction: a consumer that acquires a
source map without an adapter that declares sources builds exactly what it built
before the seam existed. The one
inversion — a data-declaring adapter outranking the root model — is not an
exception to that reasoning but an application of it, since such an adapter is
that data's consumer rather than a competing description of the same site.

An entry route that declares an import map reaches the same writer by the same
path; nothing in the ladder knows a map exists. The writer emits it inline in the
route's head, ahead of anything the package itself emits as a module, and the
bundler then places its own module scripts and preload links after it — in build
and in dev alike, Vite moves a declared map ahead of the first module script it
injects, its development client included. That second half is the bundler's
behaviour and not the package's, which is why the ordering is tested on both
paths rather than assumed (below). The map shares modules only between code that
leaves their specifiers bare. A host page that composes runtime-loaded modules
without importing the shared ones needs nothing more. One that imports them too is
bundled with its own copy unless the site lists them as shared specifiers.

A listed specifier survives the build as a bare import wherever the site's graph
names it. That includes a CommonJS dependency's `require`, which is turned into an
import: left alone, the bundler emits a call that throws in every browser. Once
the graph is known and before any page or script is written, each entry route is
checked: where its code reaches a listed specifier, statically or through a
dynamic import, that route's own map must name it, or the build ends. A route that
reaches none needs no map. This is what makes a site-wide list safe, since the
route it would otherwise break is refused rather than published
(`90-decisions.md`, 2026-12-25).

**Developing a site.** Triggered by `dev`, which resolves input mode through
the same ladder `build` owns rather than a rule of its own — the ladder decides
_which_ site, and the site's family then decides which server: an adapter-family
site is served by the Vite dev server however it was selected, a generic-family
site is built and served statically. Where `dev` has prefetched declared
sources, it emits the resulting runtime map, so a consumer entry finds the same
element with the same shape locally and in production; a declared source that is
unreachable at startup ends the command rather than starting the server without
it, because no path in this package continues past a failed declared source
(`90-decisions.md`, 2026-08-19).

A Vite dev server holds the site root; the package's own route middleware
registers ahead of Vite's built-ins because neither a route path nor a
stylesheet href names a file on disk, so anything registered later would 404
first (**C22**). Documents are generated per request by the same
generator the build uses, so a declared import map is emitted in development
with the same bytes as in the built page — the same parity, for the same reason,
as the runtime map. Sharing the generator is not enough on its own: Vite replaces
`%NAME%` tokens in any HTML it transforms, with values that differ between the two
commands, and the escaped `%` is what keeps the map out of its reach.

Shared specifiers hold in development too, and there they need the package's help.
Vite rewrites every import it serves to a URL and has no browser-side way to leave
one alone, so the package gives each listed specifier an address of its own and
answers it with a module that re-exports the bare specifier. That answer is
served outside Vite's pipeline, because anything inside it is rewritten again. The
browser therefore consults the page's map, as it does for the built page, and the
dependencies Vite pre-bundles are told to leave the same specifiers bare. Two
differences from the built page remain, and are stated rather than hidden. The
route check needs the finished graph, so in `dev` an unmapped specifier is
reported by the browser when the page loads. And a worker has no import map: a
build bundles a worker with its own copy, while in `dev` a worker that imports a
listed specifier fails (`90-decisions.md`, 2026-12-25).

A request for a route without its trailing slash is redirected before any document
is generated, on the same terms as the static server below. A plain adapter's module is re-read per request, which
is what makes editing it take effect; a data-backed adapter is resolved once at
startup instead, because re-resolving per request would refetch every declared
source on every navigation. The retained cost of that is stated rather than
hidden: editing a data-backed adapter needs a restart.

**Serving built output, and shipping it.** `preview` builds and then serves;
generic `dev` does the same. Both reach one server implementation, so the three
things that decide whether a built site actually runs — path resolution,
containment, and content type — cannot differ between the command that inspects
the output and the environment that ships it. A directory holding an
`index.html`, requested without its trailing slash, is redirected to the form with
it, as GitHub Pages does, so a relative address means the same thing locally and
when deployed there. The redirect keeps the query, is temporary so that a browser
does not remember it for the next site on the same local port, and is decided
after containment. Its target is always a path on the same origin: a request
beginning `//` must not become a redirect to another host. Delivery continues outside the
package: `generate-changelog` derives entries from history, `merge` folds the
landing build into a documentation tree under the fingerprint guard, and the
composite action and reusable workflow carry that into Pages. The workflow
declares no trigger and no concurrency, which is what lets one workflow serve
repositories with different deployment policies; its deploy job's permissions
and environment are not caller-provided because `workflow_call` gives a caller
no mechanism to provide them.

## Failure modes

Every failure is a thrown error carrying a message written for whoever declared
the input, and nothing in this package is retryable by its caller: each
condition below is a declaration or an environment that must change first, so
the same command over the same inputs fails the same way. A network source that
failed transiently looks like an exception to that and is not — re-running the
build retries it, but the package neither retries internally nor labels the
failure transient, because it cannot distinguish a flaky host from a wrong URL.

| Dependency or boundary                               | What fails                                                                                                             | Detected by                                                                                                                        | What the system does                                                                                                                                               | Residue                                                                                                                                      |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Filesystem — reads, a declared stylesheet            | A site-wide stylesheet is unreadable or resolves outside the root                                                      | An explicit check before any write                                                                                                 | Ends the build naming the declaration                                                                                                                              | None: every declared stylesheet is read and contained before anything is written (**C16**)                                                   |
| Filesystem — reads, a generic asset or Markdown file | A local asset or Markdown reference is absent, broken, or resolves outside the root                                    | The walk over the document's links, which copies each asset as it reaches it                                                       | Ends the build naming the declaration and the document it is in                                                                                                    | A partially written output tree, already cleared of its predecessor. **C16**'s ordering is a stylesheet guarantee and does not extend here** |
| Filesystem — writes                                  | The output directory cannot be written, or a write fails partway                                                       | The failing call                                                                                                                   | Ends the build                                                                                                                                                     | A partially written output tree, already cleared of its predecessor                                                                          |
| Filesystem — the output folder                       | `--out-dir` names a folder this tool did not make, the repository root or a folder containing it, or a link            | An ownership check before the clear                                                                                                | Ends the command naming the folder, the reason and the remedy (**C41**)                                                                                            | None: nothing is removed or written                                                                                                          |
| Network / JSON dependency                            | A declared build-time source cannot be fetched or does not validate                                                    | Resolution, before any artifact is written                                                                                         | Ends the build — or, under `dev`, the startup; recovers only where `--fallback-source-id` opts in and the root model is the single failure (**C12**)               | The resolution scratch directory is removed on every path                                                                                    |
| Network — an auxiliary source                        | A source other than the root fails                                                                                     | Same                                                                                                                               | Ends the build with no fallback, deliberately: a failure elsewhere says nothing about whether the root is sound                                                    | Same                                                                                                                                         |
| Adapter-declared sources                             | One or more of a data-backed adapter's sources is missing, non-build, or invalid                                       | Resolution                                                                                                                         | Collects every failure, reports them in declaration order, and never runs composition (**C15**)                                                                    | Same                                                                                                                                         |
| Consumer adapter module                              | The module throws, or exports nothing usable                                                                           | Module load                                                                                                                        | Ends the command naming the module and the two valid export forms                                                                                                  | None                                                                                                                                         |
| Route declaration — an import map                    | A map carries a key the platform does not define or a non-string value, or is declared on a body route                 | Route validation, before any document is written                                                                                   | Ends the command naming the route and the offending key                                                                                                            | Under `build`, an output directory holding only its marker: its predecessor was cleared before the declaration was read                      |
| Shared specifiers — the declaration                  | The list holds something other than a bare specifier, or a specifier that no route's map names                         | Site validation, before any document is written                                                                                    | Ends the command naming the specifier                                                                                                                              | As the import-map row above                                                                                                                  |
| Shared specifiers — a route that needs a map         | A route's code reaches a listed specifier that its own map does not name                                               | Under `build`, a check over the finished graph. Under `dev`, the browser                                                           | Ends the build naming the route and the specifier. Under `dev` the page fails when it loads                                                                        | Under `build`, an output directory holding its marker and copied public files, and no page                                                   |
| Shared specifiers — a module that does not fit       | A mapped module lacks a name its importer uses, or is a build the unlisted parts of the same library cannot run beside | **Nothing.** It is the content of the map, on the terms of the next row                                                            | The page fails in the browser                                                                                                                                      | n/a                                                                                                                                          |
| Consumer import map — content                        | A specifier is wrong, a URL names nothing, a hash does not match, or an entry imports a mapped module nobody listed    | **Nothing.** No specifier is resolved and no URL is fetched                                                                        | The page fails, or loads a module twice, in the browser                                                                                                            | n/a                                                                                                                                          |
| Content security policy                              | The served policy does not authorize the inline map                                                                    | Nothing at build; the browser refuses the map                                                                                      | Bare specifiers fail to resolve in the browser. The emitted bytes are a promise, both escapes included, so a hash the consumer computed survives a package upgrade | n/a                                                                                                                                          |
| Vite — map placement                                 | A bundler upgrade stops moving a declared map ahead of the module scripts it injects                                   | The package's own positive tests over built output and the dev response, run against the one exact Vite version a release declares | The upgrade fails the package's tests and is not released. A consumer that overrides the declared version is outside this                                          | n/a                                                                                                                                          |
| Consumer Vite plugins                                | A plugin redirects output, widens the sandbox, or disables its strictness                                              | Guards over both the merged and resolved config                                                                                    | Ends the run naming what was refused (**C19**–**C21**)                                                                                                             | Whatever the build wrote before the guard fired                                                                                              |
| Consumer Vite plugins — everything else              | A plugin rewrites emitted HTML or asset URLs                                                                           | **Nothing.** Stated, not enforced (**C23**)                                                                                        | The output is the consumer's; the package's layout and head guarantees no longer hold                                                                              | n/a                                                                                                                                          |
| `git`                                                | The binary is absent, or the command fails                                                                             | The subprocess boundary                                                                                                            | One message naming the remedy; the generic build catches it and continues without a repository link, `generate-changelog` does not                                 | None                                                                                                                                         |
| Socket bind                                          | The port is in use                                                                                                     | An asynchronous `'error'` event                                                                                                    | Reported as a message and a non-zero exit, because the event fires after the command's promise has settled                                                         | None                                                                                                                                         |
| Static server — a request                            | A path resolves outside the tree, will not decode, or names nothing                                                    | Resolution inside the server                                                                                                       | 404 with no body detail; all three are indistinguishable to the client by design (**C6**)                                                                          | None                                                                                                                                         |
| `merge`                                              | The protected subtree changed under the copy                                                                           | Per-file digests taken before and after                                                                                            | Ends the command (**C25**)                                                                                                                                         | **A partially merged tree.** The guarantee is detection, not rollback                                                                        |
| GitHub Pages                                         | The deploy fails                                                                                                       | The workflow                                                                                                                       | Outside this package; the caller owns triggers and concurrency                                                                                                     | Whatever Pages holds                                                                                                                         |

Two of those rows are the design's real positions rather than incidental
behaviour, and both are the same position twice. **Silence is the failure being
avoided.** A landing site that quietly serves stale copy, or serves unstyled, is
worse than one that fails to build, because nobody watches a static site the way
a maintainer watches an application — so a declared input that cannot be
honoured ends the build, and the single recovery is opt-in and announced
(**C13**). And **partial failure is admitted where it exists rather than
claimed away**: a build that fails after clearing its output, and a merge that
fails after copying, both leave a tree behind. Neither is transactional, and
saying so is what stops a future reader assuming a rollback that is not there.

The import-map content row is the one place the first position is knowingly not
taken, and the reason is that the check it would need cannot be made honestly. A
map's URLs commonly name modules another build produces, another origin serves,
or a deployment has not published yet; resolving them at build time would refuse
sites that are correct when served, and a check that refuses correct sites gets
turned off. So the package carries the map, says it has not looked inside it, and
leaves correctness to the page that loads it.

The shared-specifier checks do not cross that line. They compare two things the
consumer declared, the list and the map's keys, and one the package built, the
graph. No address is resolved, and what they refuse could not have loaded: a bare
specifier that no key names has no meaning to a browser. They are lenient in one
place for the same reason. A key under any of a map's `scopes` counts as naming
the specifier, because whether that scope covers the importing script depends on
where the site is served.

## Concurrency and ordering

**Within one invocation, nothing this package does is concurrent, and what
enforces it is that every step is sequentially awaited** — there is no work
queue, no worker pool, and nothing resolved in parallel: even the two `realpath`
calls a containment check makes are awaited one after the other. Concurrency
that does exist comes from outside: the two servers handle overlapping requests
on the event loop — which is why the static server's request handler is the one
promise this package deliberately does not await — and the bundler parallelises
internally within a build the package has already serialised around.

Ordering, by contrast, does real work, and in six places it _is_ the
enforcement mechanism rather than an implementation detail:

- **Every stylesheet is read and contained before anything is written.** That
  ordering is what makes an unreadable stylesheet a build failure with no output
  rather than a site published unstyled (**C16**).
- **The output directory is cleared before the build writes**, which is what
  removes stale-file merging as a category of problem, at the stated cost. The
  ownership check comes before the clear, and the marker before any other output,
  so a build that fails partway leaves a folder the next one may replace
  (**C41**).
- **Resolution completes before composition runs.** Every declared source
  resolves, or the build ends; consumer composition code never sees a partially
  resolved set (**C15**).
- **Failures are reported in declaration order**, not grouped by failure class,
  because grouping would order the list by something the consumer never wrote.
- **Site-wide stylesheet links precede a route's own**, in declaration order, so
  the narrower declaration wins the cascade (**C17**). This one is a public
  promise, not just an internal sequence.
- **A declared import map precedes every module script and module preload in
  the document**, because a map that arrives after module loading has begun is
  either rejected or, where a browser merges maps, too late to retarget what
  has already resolved. Enforcement is split: the writer emits the map
  ahead of anything the package itself emits as a module, and the bundler moves
  it ahead of what it injects. The second half belongs to a dependency, which is
  why the order is asserted over both built output and a development response, and
  why that dependency is declared at an exact version: a range would let a
  consumer install a bundler those assertions never ran against.

Two ordering hazards are known and unguarded. **Nothing serialises two
invocations against the same output directory** — no lock, no marker, and no
detection — so a build racing a build, or a build racing the server reading what
it wrote, interleaves destructively. This is accepted because the commands are
run by a person or by one CI job, not scheduled. And **generic `dev` and
`preview` share a default port**, so running both is the ordinary collision; it
surfaces
asynchronously, which is exactly why the bind failure is subscribed to rather
than awaited.

## Alternatives considered

**One document writer per site family, or one per route form.** Chosen: every
custom-adapter form converges on one writer and both generic forms on another,
so the only split is the one the families force (**C27**). Rejected: a body route
bypassing the bundler, which was the obvious shortcut since such a route needs
no module graph — rejected because a second output path is how asset handling,
public-directory copying and output layout drift apart between route forms, and
the drift would appear only in the mode used less
(`90-decisions.md`, 2026-08-05).

**Input resolution as a precedence, or as an explicit mode.** Chosen: a ladder
in one module, additive by construction. Rejected: any adapter outranking the
root model, because it would change the build of a consumer holding both files
today; and rejected: a mode flag, which moves the decision to every invocation
and to every caller's CI configuration, where the modes would be selected
by hand and get it wrong in exactly the case the ladder makes automatic
(`90-decisions.md`, 2026-08-13).

**Fail on a declared source, or fall back to a bundled default.** Chosen: a
declared source that fails ends the build; the one recovery is opt-in, narrow to
the root model, and announced on stderr. Rejected: the implicit fallback a
neighbouring project uses, which keeps the site building when the publisher is
briefly unreachable — rejected because it is silent, and stale copy served
confidently is the worse of the two outcomes. Also rejected: falling back for
any failed source, which would hide a broken publisher behind a working home
page (`90-decisions.md`, 2026-08-13).

**A content model in the package, or a loader in the consumer.** Chosen: the
package owns the site model, the routes and the emitted document, and never
product copy or its shape. Rejected: a section or component model — hero,
features, projects, testimonials — which is the most literal reading of parity
with the neighbouring docs project, and which moves copy structure and visual
identity into a repository whose brief excludes both
(`90-decisions.md`, 2026-08-13).

**Plugins on both surfaces, or on the TypeScript surface only.** Chosen: plugins
are declared in consumer code and are absent from the JSON model, breaking the
symmetry that governs every other capability. Rejected: a plugin-specifier field
on the model, which is the parity rule's own prediction — rejected because the
model is data the package may fetch over HTTP, and a fetched document that names
code the builder then executes is a different class of surface from one that
names a stylesheet (`90-decisions.md`, 2026-08-19).

**`preview` builds first, or serves what is already there.** Chosen: it always
builds, so what is served always reflects current source. Rejected: serve-only,
which avoids the clear-then-fail hazard entirely and was the recommendation when
the fork was raised; the owner chose currency over the guarantee that an
existing build cannot be destroyed (`90-decisions.md`, 2026-08-19).

**A marker, or only ever an empty folder.** Chosen: the build marks the folder it
makes and may empty a marked one. Rejected: refusing every folder that is not
empty, which needs no marker and breaks rebuilding into the previous output
folder, the ordinary use (`90-decisions.md`, 2026-12-16).

**One static server, or one per mode.** Chosen: `preview` and generic `dev`
share an implementation. Rejected: a second implementation for adapter mode,
because the copies would drift on resolution, containment and content type —
the three properties that decide whether the built site runs at all, and the
ones a reader is least likely to check twice
(`90-decisions.md`, 2026-08-19).

**Redirect a URL without its trailing slash, or answer it.** Chosen: both local
servers redirect. Rejected: answering both forms with the same document, because
relative import-map addresses show the two URLs are not equivalent; and refusing relative addresses in a map, which would reject valid
maps and leave every other relative link with the same fault
(`90-decisions.md`, 2026-12-15).

**Declare the bundler exactly, or as a range.** Chosen: exactly, so the version a
consumer installs is the version the release was tested with. Rejected: a range
with the risk stated, and a range with a check over each build's output, which
would turn a bundler regression into a consumer's failed build rather than
prevent it. The cost is that a Vite fix, a security fix included, reaches
consumers only through a release of this package
(`90-decisions.md`, 2026-12-15).

**A closed head with one named seam, or an open one.** Chosen: an entry route may
declare an import map and nothing else, carried by the package's own writer, so
the static-head guarantee survives the one addition a runtime-composed page
needs. Rejected: an arbitrary head seam, which would answer every future request
at once and leave the head unverifiable, with consumer markup outside the
escaping guarantee; a map the package generates from the bundle, which would make
the map's content the package's public surface; and leaving consumers to add the
map through a plugin, which is exactly the route **C23** says forfeits the head.
Also rejected: the TypeScript surface only, on the plugin precedent — the
precedent does not transfer, because the builder never executes a map, and the
JSON model already names an entry module (`90-decisions.md`, 2026-12-15).

**Check a map's shape, or its meaning.** Chosen: shape only — the platform's
three keys, strings throughout, unknown keys refused. Rejected: an opaque value,
which would carry a misspelt key into production where the browser ignores it
silently; and resolving specifiers or URLs, for the reason the failure-modes
section gives (`90-decisions.md`, 2026-12-15).

**Derive the shared specifiers from the map, or declare them.** Chosen: a separate
list. Rejected: deriving it from the map's keys, because a map may name a library
for gadgets alone, and a site with one such route and another that bundles the
same library would stop working, or stop building, without a declaration having
changed. Also rejected: leaving it to a consumer plugin, which costs the site the
guarantees **C23** lists, and which would have to solve `require` and `dev` again
in each consumer (`90-decisions.md`, 2026-12-25).

**One shared list for the site, or one per route.** Chosen: one for the site, with
the route check. Rejected: a list on each entry route, which reads better and
cannot be honoured in one module graph. It would take one bundler run for each
distinct list, duplicating what those routes share, and in `dev` one server for
each, because a module there has one URL whichever page asked for it
(`90-decisions.md`, 2026-12-25).

**Refuse the route that needs a map, or every route without one.** Chosen: only a
route whose code reaches a listed specifier. Rejected: requiring every entry route
to map the whole list, which needs no graph and so would hold in `dev` as well,
but refuses correct sites and makes a page with no shared code carry a map it does
not use. Also rejected: no check, which publishes a blank page
(`90-decisions.md`, 2026-12-25).

**Honour the list in `dev`, or only in a build.** Chosen: both. Rejected: build
only, which needs no help for the browser but gives the page a second copy in
development alone, so a host whose gadgets share state with it would fail under
`dev` and work when shipped (`90-decisions.md`, 2026-12-25).

**Promise the emitted bytes, or leave them unspecified.** Chosen: the map's
serialization is semver-governed, so a consumer can compute its policy hash from
what it declared. Rejected: an unspecified serialization, under which a package
upgrade can invalidate a deployed policy with no build error — the silent
failure this package exists to avoid; and a hash the package emits, which is a
new output surface the seam does not otherwise need. Keeping the promise means
escaping `%` as well as `<`; refusing maps that contain `%` was rejected because
percent-encoded URLs are valid, and inserting the map after the bundler's
replacement pass because it would rest the promise on hook order. A nonce was never an
option: a static page has no response to generate one per
(`90-decisions.md`, 2026-12-15).

## Open questions

None at this level. The shared-specifier list is _decided, not yet in the
contract or the tree_: [`20-contract.md`](20-contract.md) still says that nothing
stops an entry from bundling a mapped module, which stays true until an amendment
and then a slice change it. The import map, the trailing-slash redirect and the
exact bundler version (**C36**–**C40**) are in the tree. Each decision is logged
in [`90-decisions.md`](90-decisions.md) with its rejected alternatives.
