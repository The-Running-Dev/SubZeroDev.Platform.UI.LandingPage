# Decisions

### 2026-08-19 — `pages.yml`'s repository-inference workarounds are retained with the stated cause marked unverified

Context: `.github/workflows/pages.yml` passes `--repository` to
`generate-changelog` and `--repository-url` to `build`, both commented as working
around `src/git.ts` `inferRepository` rejecting this organisation's dotted
repository names, and both citing this file and "the spawned fix task".
`/reconcile` found no entry here and could not reproduce the defect: running
`repositoryFromRemote`'s expression directly against four remote forms of this
repository's name — HTTPS with and without `.git`, SSH with `.git`, and an
undotted control — returned the correct `owner/name` every time. The CI
environment was not reproduced, so what actually failed there is unknown.
Chosen: keep both flags and record the cause as **unverified**. The stated
diagnosis is not supported by the regex, so it must not be inherited as fact by
whoever next reads those comments; the flags stay because they are correct
regardless of cause — passing the repository explicitly is what a caller-owned
workflow ought to do — and removing them tests the hypothesis in the deploy path.
Diagnosis is filed rather than done here.
Rejected: **deleting the flags to see whether the deploy still works** — the
experiment runs in production, and a wrong answer ships a landing page with no
Repository link and a failed changelog step. **Correcting only the workflow
comments and writing no entry** — cheaper, but it leaves two workarounds with no
recorded reason, which is how they get removed later by someone who reads the
corrected comment as "unnecessary". **Treating the flags as plainly redundant and
the comments as simply wrong** — possible, and it may prove true, but the failure
was observed by someone and the regex is only one of the two things
`inferRepository` depends on; `git config --get remote.origin.url` under
`actions/checkout` is not ruled out, and neither is the published `0.5.0`
differing from this tree.
Reversibility: cheap. If diagnosis clears `inferRepository`, both flags and both
comments come out in one commit.

### 2026-08-19 — The self-hosted deploy installs the published package globally rather than invoking it through `npx`

Context: the 2026-08-18 entry below chose to invoke the package "via `npx`
against the last-published version, exactly as any external consumer would".
That does not work from this repository's own root, and the reason is specific to
dogfooding: `npm exec` prefers a same-name binary already declared by the current
project, so `npx subzerodev-platform-ui-landing-page@<version> …` resolves to
_this_ repository's `package.json` — same name, same `bin` — instead of fetching
the registry tarball, and the Pages workflow never builds `dist/` at the
repository root, so the resolved binary does not exist. `/reconcile` found the
change already in the tree (commit `6d63f9f`) with the reasoning in a workflow
comment that points at this file, and nothing here to point at.
Chosen: install the published package globally, putting the published binary on
`PATH` and sidestepping `npm exec`'s resolution entirely. The 2026-08-18 entry
keeps its wording — this file is append-only, and that the `npx` form was chosen
and then failed is the part worth keeping.
Rejected: **building `dist/` at the repository root in the workflow** so the
same-name resolution finds a real binary — it would make the deploy exercise the
working tree rather than the published artifact, which is the one property the
2026-08-18 entry chose `npx` for in the first place. **Renaming the repository's
own package or `bin`** to break the collision — a public-surface change made to
work around a local tooling behaviour. **Invoking the tarball path explicitly**
— possible, but it encodes npm's cache layout into a workflow.
Reversibility: cheap. Reversing is one workflow step, and the constraint is
npm's, not this package's — a consumer that is not also this repository never
meets it.

### 2026-08-19 — The GitHub delivery surface carries no CLI flags, and the limitation is stated rather than fixed here

Context: `/reconcile` compared the delivery surface against `10-design.md`
§ _Control flow_, which says the composite action and reusable workflow "carry
that into Pages". They do, but neither forwards a CLI flag, so `--base-path`
cannot reach a build run through either. A legacy generic site deployed that way
onto a GitHub Pages project subpath serves unstyled with broken navigation — the
failure `.github/workflows/pages.yml`'s own header comment describes at length,
and the one **C29** names for the JSON generic form. Nothing recorded it, because
this repository deploys by invoking the CLI directly (2026-08-18 below) and so
never exercises the surface. `action.yml`'s default `package-version` and the
action SHA `deploy-pages.yml` pins have both stayed at the initial release.
Chosen: state the limitation in `20-contract.md` § _GitHub delivery_, as a
limitation with no id — nothing checks it, and an id implies something to check —
and file the fix rather than writing it here. Threading a base path through a
composite action and a reusable workflow adds an input to a published surface,
which is a contract amendment and a slice, not a reconciliation's to invent.
Rejected: **staging it for `/fix` with no contract change** — cheaper, but it
leaves the contract silent about a failure that is already silent in production,
which is how the JSON-generic half of this went unrecorded until `/contract`
found it. **Treating it as a consumer-side concern**, on the grounds that the
2026-08-18 entry knowingly declined to use `deploy-pages.yml` here — declining to
_use_ a surface is not declining to _support_ it, and `package.json` publishes
both files.
Reversibility: cheap. Reversing means deleting one paragraph and one `## Open`
item; no code has been written against it.

### 2026-08-19 — Containment's owner is two functions, and the two lexical helpers stay exported

Context: `/reconcile` compared the tree against the containment decision earlier
the same day. That entry specifies one `assertWithin` resolving both sides
through `realpath`; UI11 landed three call sites reaching two functions, and the
contract still described one. The reason is a cost the decision did not
anticipate: `src/staticServer.ts` checks once per request and
`src/adapter.ts` `readStyles` once per declared stylesheet, so a single-function
owner re-resolves the same invariant root on every call. The entry had flagged
only the sync-versus-async cost. `src/paths.ts` also still exports `resolveFrom`,
which no module, test or script calls, and `isWithin`, which nothing outside the
module calls — both left in place by UI11's stated _Out of scope_, with nothing
recording why.
Chosen: the owner is `assertWithin` and `assertWithinResolved`, which differ only
in whether the caller has already resolved the parent and are the same check
either way; `assertWithinOrThrow` wraps a failure in the calling module's own
words, keeping the original as `cause`, so a consumer reads about the stylesheet
it declared rather than about a path comparison. `resolveFrom` and `isWithin`
stay exported and are named in the contract as reaching no other module.
`isWithin` in particular is kept and annotated rather than hidden: it is the
lexical comparison both assert functions are built on, it resolves no symlink,
and the annotation is what stops the next author reaching for it as though it
were the containment check — which is the mistake **C33** exists to prevent.
Rejected: **one function, resolving the parent on every call** — the shape the
containment decision assumed, rejected because it puts a `realpath` in the
per-request path of the static server to save one parameter. **Deleting
`resolveFrom` and un-exporting `isWithin`** — the smallest surface, and it would
make that one hazard structural rather than instructional; rejected for now
because it contradicts UI11's stated scope and buys a narrowing no caller is
asking for, but it is the cheap move if `paths` is ever touched again.
Reversibility: cheap in both directions. Merging the two assert functions is a
mechanical change at three call sites; deleting the two helpers is a deletion and
a contract row.

### 2026-08-19 — `--base-path` is a deployment flag both generic forms honour

Context: `/contract` verified **C29** against the tree and found the invariant
holds for one generic form only. `--base-path` was added by the fix for #49 so a
generic site deployed under a GitHub Pages project subpath addresses its own
documents; `src/generic.ts` `buildGenericData` composes the options it writes
from the JSON model alone and sets no base path, and `src/cli.ts` hands it no
flags, so a JSON-generic site emits root-absolute links whatever the flag says.
Nothing recorded the omission as deliberate — the flag appears in no prior entry,
no slice, and not in `README.md`. This entry also supplies the record `C29`
itself never had: the invariant entered `20-contract.md` describing shipped
behaviour rather than a decision, so no alternatives were on file for it.
Chosen: the code is the wrong side, and **C29** keeps its unqualified scope with
a _decided, not yet in the tree_ marker naming `buildGenericData` as the gap —
the same treatment **C10**, **C12**, **C28** and **C33** already carry. Breaking
under a project subpath is a property of the deployment and not of the input form
that produced the site, so the two generic forms cannot correctly differ here.
The base path stays a CLI flag and does not become a field on the JSON model:
one model deployed at a domain root and under a project subpath needs two
prefixes and is one document, so a model-level field would have to be rewritten
per deployment target by whoever publishes it.
Rejected: **narrowing C29 to the legacy README/CHANGELOG form** and recording
that a JSON-generic site cannot deploy under a project subpath — cheaper, and it
makes the document true today, but it accepts the silent failure this design
otherwise refuses: such a site builds green, `check` passes, and it serves with
broken navigation and no stylesheet only once deployed. **Reading the gap as
covered by C27** — both forms do converge on one `documentHtml`, so it was
tempting to treat the markup convergence as covering the hrefs too; rejected
because the convergence is on the writer and the drift is in what each caller
computes to feed it, which is the distinction the amended C29 now states.
Reversibility: cheap. Reversing means deleting one marker from **C29** and
recording the limitation instead; no code has been written against it yet.

### 2026-08-19 — `dev` resolves input mode through the ladder `build` owns, then branches by family

Context: `/design` found `dev` and `build` disagreeing about which mode a site
is in. Where a source map and a plain adapter module are both present, `build`
selects the root JSON model and `dev` never reads the map at all — it finds the
adapter file and serves it. The precedence is stated over input resolution
generally in `20-contract.md`, `README.md` and the documentation site, so the
same repository serves one site locally and ships another, and nothing says so.
Chosen: the code is the wrong side. `dev` consults the same ladder, so the
precedence is one rule rather than one rule with a command-shaped hole. The
ladder decides _which site_; the site's family then decides _which server_ — an
adapter-family site, however it was selected, is served by the Vite dev server,
and a generic-family site is built and served statically. This is what keeps the
fix from being a regression: the naive version sends every source-map site to
build-and-serve, which would take the Vite dev server away from exactly the
consumer whose combination this entry is about.
Rejected: **reading `dev`'s behaviour as a deliberate preference for a local
adapter over a published model**, and writing it into the contract as a stated
exception — defensible, and cheaper today, but it splits four commands two-to-two
on the same repository and makes the precedence something every reader has to
learn twice. **Filing it and deciding later** — the false statement sits in the
contract, the README and the published documentation meanwhile, and the answer
was not in doubt once the divergence was named. **The uniform fix, sending any
source-map site to build-and-serve** — most consistent with `build` and the
smallest change, rejected because it silently withdraws HMR and per-request
reload from the one combination being repaired.
Reversibility: moderate. Aligning `dev` with the ladder is a behaviour change to
a shipped command in the direction the documents already promise, so reversing
it means contradicting them again.

### 2026-08-19 — `dev` emits the runtime source map where it has prefetched, and refuses to start on an unreachable source

Context: issue #39, and the half of the 2026-08-19 dev-stylesheets entry that was
filed rather than answered. That entry scoped `#szd-json-sources` to built output
because a faithful map is the _prefetched_ map, whose build-time entries carry
resolved payloads inline, and no prefetch had run under `dev`. Two things have
changed since. `dev` now resolves a data-backed adapter's sources at startup, so
on that path a prefetch has run; and the prefetched map's build entries are
inline values, so it depends on no scratch directory and survives the temporary
directory's removal. `resolveDataBackedConfig` discards it anyway, and the source
comment attributes that to the directory being gone — a reason that is not the
operative one.
Chosen: emit the map wherever `dev` has prefetched, so a consumer entry finds the
same element with the same shape locally and in production. A declared source
that is unreachable at startup ends the command rather than starting the server
without it, which keeps one failure rule across the package.
Rejected: **starting degraded on an unreachable source**, warning and serving
without it — it would make `dev` the only path in this package that continues
past a failed declared source, inverting the silence rule the whole
input-resolution design rests on, and the page developed against would not be the
page that ships. **Keeping the element out of `dev` and documenting the
limitation** — the cheapest edit, and it leaves the divergence issue #39 was filed
about in place; it also still needs a documentation change, because the reason
currently given for the limitation stopped being true when `dev` acquired the
prefetch.
Reversibility: cheap for the emission — one argument at one call site, the same
change the 2026-08-15 composed-runtime-sources entry made on the build path.
Expensive for the refusal, once a consumer's workflow depends on `dev` starting
offline.

### 2026-08-19 — Filesystem containment is centralised in `src/paths.ts` rather than deleted

Context: `/design` found `src/paths.ts` imported by nothing — no source module,
no test — while three live modules each implement their own containment check,
and not the same check: one rejects an absolute or exactly-`..` relative path,
one compares against a resolved boundary, one tests only for a leading
traversal. `assertWithin` is the only implementation that resolves symlinks
before comparing, and it never runs. `20-contract.md` lists the module in its
cross-module surface table with a constraint about that symlink resolution,
which is therefore a promise about a caller that does not exist.
Chosen: it is the intended owner and was never wired up. The three live checks
route through it. That the three disagree with each other is the argument
against leaving them as three — an invariant implemented once per caller is one
that holds wherever someone remembered it, which is the shape `AGENTS.md`
warns about under _Single ownership_.
Rejected: **deleting the module and its contract row** — the cheaper and safer
move, since it narrows nothing on a shipped path; rejected because containment
then stays implemented three inconsistent ways with no symlink resolution
anywhere, and the next author reaching for a fourth check has no owner to reach
for. **Filing it and correcting only the false contract row** — it fixes the
document and leaves the defect, and the row is not the part that matters.
Reversibility: expensive in one direction. Routing through `assertWithin` is a
narrowing: a symlinked stylesheet or asset resolving outside the root builds
today and would stop, so withdrawing the narrowing later is fine but the
narrowing itself needs a release that says so. `assertWithin` is also async
where two of the three call sites are currently synchronous.

### 2026-08-19 — The reusable Pages workflow owns its permissions and environment

Context: `/contract` compared `AGENTS.md` § _Project identity_ against the tree
and found the line "callers provide permissions, triggers, concurrency, and
environments" false of two of its four items. `.github/workflows/deploy-pages.yml`
declares neither a trigger nor concurrency, so those halves hold; its `deploy`
job declares both `permissions` and `environment: github-pages`. The environment
half is not a choice the workflow made — `workflow_call` exposes only `inputs`
and `secrets`, so no caller has a mechanism to supply a called job's environment,
and `actions/deploy-pages` requires one.

Chosen: narrow the identity line to triggers and concurrency, and state that the
deploy job's permissions and environment are the workflow's own, with the reason.
The document was the side that was wrong.

Rejected: dropping `permissions` from the called job so it inherits the caller's
— it only closes half the gap, since `environment` cannot move regardless, and it
breaks every existing caller that does not already declare `pages: write` and
`id-token: write`. Rejected: leaving both and filing an issue — the misleading
line sits in the binding agent contract meanwhile, and the answer was not in
doubt. Rejected: reading "callers provide" as policy-in-spirit — an identity
statement that cannot be checked against the tree is the kind that rots.

Reversibility: cheap — one paragraph in `AGENTS.md`.

### 2026-08-19 — The dev server owes the built document's stylesheet links, but not its source map

Context: `/reconcile` found two contract statements true of `build` and false of
the adapter dev server. Site-wide `styles` are stated over "every custom-adapter
route, entry and body alike"; `szd-json-sources` over "every entry route with
`dataSourceIds`". The dev middleware passed neither to the document generator, so
one config produced a styled page with a source map under `build` and an
unstyled page with none under `dev`. Both had been missed across UI5, UI7 and
UI8 — UI8.3 names site-wide stylesheet links explicitly and still only checked
built output.
Chosen: fix the stylesheets, scope the source map. The two look symmetrical and
are not. A stylesheet is a file the package has already read into memory and
already contained, so the dev server answers the emitted href from those bytes —
no sandbox change, no new field, no resolution step. The emitted source map is
the _prefetched_ map, whose build-time entries carry resolved payloads inline
rather than the declared path or URL, so a faithful one cannot exist before a
build has run; emitting the public map instead would hand a consumer's loader a
different shape than production does, which is worse than emitting nothing.
Rejected: **scoping both to built output** — consistent on the page and worse in
the tree, since it leaves a consumer's dev pages unstyled for no reason beyond
symmetry with a limitation that does not apply to them. **Fixing both** — a
faithful dev `szd-json-sources` means `dev` acquiring a prefetch step, and so a
decision about whether `dev` resolves declared sources at all; that is `/design`'s
question, not a reconciliation's, and it is filed under `## Open` rather than
answered here. **Serving the stylesheet through Vite by widening `fs.allow`** —
it would reopen the `fs.allow`-stays-package-owned entry below to serve a file
the package is already holding.
Reversibility: cheap both ways. The dev styles are one call site; the scoping is
one paragraph over a property no consumer can have depended on, since it has
never been true.

### 2026-08-19 — `dev` resolves a data-backed adapter once, at startup

Context: `/reconcile` found that `dev` could not serve a `defineLandingPageData`
site at all. `devAdapter` loads the adapter through `loadAdapter`, which refuses a
data-backed export with "declares build-time data sources, which need a JSON
source map" — while the map sat beside it and `build` used it successfully. This
is the same defect shape as the 2026-08-15 composed-runtime-sources entry: a
message asserting an absence that is not there.
Chosen: `dev` resolves the declared sources once before starting the server and
hands `devAdapter` the composed configuration to hold. The absent-source-map
error is kept, moved to where it is actually true — no map present — so the
message and the condition finally agree.
Rejected: **resolving per request, as the middleware already reloads a plain
adapter's module** — it would refetch every declared source on every navigation,
including remote ones, turning a page reload into network traffic proportional to
the site's data. **Leaving `dev` unsupported and narrowing the design to say so**
— it withdraws nothing a consumer could want less, and still needs a code change
to stop the message claiming something false, so it is not the cheaper option it
looks like.
Reversibility: cheap. One optional parameter on an internal function and one
branch in the CLI.
Known cost, retained: a data-backed adapter's `dev` does not hot-reload its
configuration, because reloading means re-resolving. Editing one needs a restart,
the same trade generic `dev` already makes.

### 2026-08-19 — `preview` forwards input flags and suppresses only the mode flags

Context: the contract said `preview` "honours `--out-dir` and `--port` and no
other flag". Verified false: on a generic site every input flag reaches the build
it runs, so `preview --title X` serves a site titled X. The narrower gloss in the
same sentence — that `--adapter` and `--source-map` are read past — is what the
code holds.
Chosen: correct the contract to the code. `preview` builds before serving, so it
must read the flags that describe _what to build_; suppressing them would make
`preview` and `build` given identical flags produce different sites, which is the
disagree-about-mode hazard the ladder entry above exists to close, arriving by the
other door. Only the two flags that select which _mode_ a site is in stay
suppressed, because mode is `build`'s to resolve once.
Rejected: **suppressing every flag but `--out-dir` and `--port`** — it makes the
sentence true by making the command less useful and less consistent with `build`,
and a consumer inspecting a site built with flags could no longer inspect that
site.
Reversibility: cheap. The sentence describes behaviour that has shipped since
`preview` did.

### 2026-08-19 — The two plugin guards added as UI8 hardening are stated invariants

Context: `/reconcile` found `buildOutDirGuardPlugin` and the `server.fs.strict`
checks implemented, documented in `README.md`, and absent from both
`20-contract.md` and UI8's acceptance criteria. They arrived in a hardening commit
closing bypasses found in review; the commit message is the only place the
reasoning existed outside a source comment.
Chosen: state both in the contract's plugin section, with the reason each is an
invariant rather than a check. `fs.strict` is inseparable from `fs.allow` — it is
what gives the list force — so refusing one and permitting the other would be a
sandbox with a documented way out. `build.outDir` is trusted unconditionally by
the step that lifts generated documents into place, so a redirected build is not a
different output location but an unpredictable one.
Rejected: **leaving them to `README.md`** — the contract owns invariants and the
README owns CLI input and error behaviour; an invariant living only in the README
is a promise the document that governs promises does not make. **Enforcing only
at the `config` hook** — Vite never freezes the resolved configuration, so a
plugin can mutate the running server from `configureServer` after every config
hook has passed, which is the bypass the hardening commit closed.
Reversibility: cheap for the wording. Withdrawing either guard is not: a consumer
whose plugin works today does so because the guard permits it.

### 2026-08-19 — `preview` builds before serving

Context: issue #5's own "one real decision," left open when the rest of
`preview`'s contract was drafted. Not building leaves an existing `outDir`
alone and makes the served tree unambiguously whatever produced it; building
first removes the absent-`outDir` error and always shows the current source,
at the cost that `build` clears `outDir` before writing, so a build failing
after the clear leaves `preview` with nothing to serve.
Chosen: `preview` always builds first, then serves. No `--no-build` flag, no
absent-`outDir` error path.
Rejected: **serve-only, requiring an existing build** — avoids the clear-then-
fail hazard entirely, and was the recommendation when this fork was raised, but
was not the owner's choice: shown the tradeoff, the owner chose the command
that always reflects current source over the one that cannot destroy an
existing build.
Reversibility: expensive once consumers depend on `preview` always building —
withdrawing that and requiring a separate `build` step first is a breaking
behaviour change to a shipped command.

### 2026-08-19 — Consumer Vite plugins reach both `build` and `dev`

Context: issue #4's own flagged design question, left open when the rest of
the plugin contract was drafted: whether `LandingPageConfig` plugins apply to
`build`, `dev`, or both, and what that implies for the package's output
guarantees.
Chosen: one field, `plugins?: readonly PluginOption[]`, spread into both Vite
calls identically. Declaring plugins affects the shipped artifact, not only
the dev experience; the static-head, route-path and output-layout guarantees
hold only where no plugins are declared.
Rejected: **dev-only (`devPlugins`)** — keeps the built-output guarantees
unconditional regardless of whether plugins are declared, and was the
recommendation when this fork was raised, but was not the owner's choice: a
consumer needing a build-time transform (an SVG-as-component or i18n plugin,
not only Fast Refresh) would have had no route without reopening this
decision. **Two separate lists (`buildPlugins`/`devPlugins`)** — no capability
loss, most explicit at the call site, but the widest surface to maintain and
later withdraw, for a need issue #4 demonstrated only for `dev`.
Reversibility: expensive. Once a consumer's `build` depends on a declared
plugin, narrowing the field to dev-only is a breaking change.

### 2026-08-19 — `preview` holds no ladder of its own and shares one static server with `dev`

Context: issue #5. The static file server exists but only on `dev`'s generic
branch, so an adapter consumer cannot look at its built output without
reinstating the direct `vite` dependency the package exists to remove. Two
shapes were available: a `preview` that resolves input mode the way `build`
does and serves accordingly, or one that treats the built tree as its whole
input.
Chosen: `preview` holds no precedence ladder of its own. `--out-dir` and
`--port` are the only flags it honours; `--adapter` and `--source-map` are read
past, not forwarded. One static server implementation serves both `preview` and
generic `dev`.
Rejected: **resolving input mode in `preview`** — it would duplicate `build`'s
precedence ladder in a command that serves files, and give the two a way to
disagree about which mode a site is in while one of them is being used to check
the other's output. **A second server implementation for adapter mode** — the
duplication issue #5 explicitly rules out, and the copies would drift on the
three things that decide whether the built site actually runs: resolution,
containment and content type.
Reversibility: cheap for the server sharing. Adding a second, `preview`-owned
ladder later would be a behaviour change to a shipped command, so that
direction is not.

Amended 2026-08-19, same day. As first written, `Chosen` read "`preview` reads
no adapter module and no source map. `outDir` is the input" and `Rejected`
ruled out resolving input mode at all — which the build-before-serving decision
above, taken later the same day, contradicts outright, since building requires
resolving mode. Build-first is the one in force, and the wording here is
narrowed to what this decision was actually protecting, which still holds: mode
is resolved once, in `build`. `preview` calls `build` rather than reimplementing
its ladder, so the duplication and the disagree-about-mode hazard named under
`Rejected` are both closed — more firmly than a serve-only `preview` would have
closed them. Read `Rejected` as ruling out a _second_ ladder, not the one
`build` already owns.

### 2026-08-19 — The shared static server normalises directory URLs, contains resolution to `outDir`, and sets `Content-Type`

Context: writing `preview`'s contract against the existing server surfaced three
properties it does not have. It appends `index.html` only when the URL already
ends in `/`, so `/roadmap` 404s while `/roadmap/` works — the adapter's own dev
middleware normalises exactly this case, so the three servers disagree. It joins
the raw `request.url` to `outDir`, so a query string reaches the filename and a
`..` segment resolves outside the directory. It sets no `Content-Type` at all,
which a built adapter route does not survive: a module script served without a
JavaScript type does not execute.
Chosen: state all three as invariants of the shared server — pathname only,
percent-decoded once, directory URLs resolving to `index.html`, anything
resolving outside `outDir` answered as a 404 with no filesystem detail, and a
`Content-Type` on every 200. Issue #5's non-goal forbids changing `dev`'s
behaviour, and sharing the server does change it: a request that 404s today may
answer 200, and responses gain a header. Each of those changes is on a path that
is currently a defect rather than a behaviour anyone can be relying on.
Rejected: **keeping the server exactly as it is and reading the non-goal
literally** — it ships a `preview` that cannot serve the adapter output it was
written for, since the module scripts would not execute. **Fixing containment
and content type but not directory normalisation** — it leaves `preview`
disagreeing with the adapter dev server about the same URL, which is the
divergence sharing the implementation is meant to prevent.
Reversibility: cheap. Each is a property of one server function, and none is a
declared public field.

### 2026-08-19 — Consumer Vite plugins are a TypeScript-adapter surface only, never a JSON-model field

Context: issue #4. The 2026-08-15 `styles` entry established the opposite
default — a capability carried on `LandingPageConfig` should also be carried on
`AdapterLandingPageData` so a TypeScript adapter, a JSON model and a
`defineLandingPageData` site express it identically. Plugins cannot follow that
rule.
Chosen: the plugin declaration lives on `LandingPageConfig` alone. A plugin is
code; the JSON model is data the package may fetch over HTTP; a fetched document
that could name code the builder then executes is a different class of surface
from one that names a CSS path. A `defineLandingPageData` site returns a
`LandingPageConfig` and so declares plugins like any other adapter, which is why
the exclusion costs no capability.
Rejected: **a plugin-specifier field on `AdapterLandingPageData`** (a module
path resolved at build time) — it is the parity the `styles` entry would
predict, and it turns the JSON model into remote code selection. **Widening the
model later if a consumer asks** — recording the exclusion now is what stops the
question being reopened as an oversight; it is a stated boundary, not a gap.
Reversibility: cheap in the chosen direction — nothing is added to the model.
Expensive to reverse: adding a code-naming field to a fetched model is a
security decision, not an additive one.

### 2026-08-19 — `fs.allow` stays package-owned, and a plugin cannot widen it

Context: issue #4's third acceptance criterion. Vite merges plugin-returned
configuration into the inline configuration, and `server.fs.allow` is an array,
so a consumer plugin returning one would extend the sandbox the adapter
narrowed — implicitly, and invisibly to the `allow` field that exists to make
that widening reviewable.
Chosen: the resolved `fs.allow` is exactly the site root plus the resolved
`allow` entries. Plugin-supplied additions do not take effect and end the run
naming the entries refused.
Rejected: **silently re-narrowing after plugin resolution** — the consumer's
dev server then fails to read a file its plugin asked for, with nothing saying
why; a refusal that names the entries points straight at `allow`. **Letting
plugins widen it, since dev is not the shipped artifact** — the narrowing exists
because a dev server serves the filesystem to a browser, and that argument does
not weaken because the output is not published.
Reversibility: cheap. It is a check at one call site with no declared field
attached.

### 2026-08-15 — `LandingPageMetadata.repositoryUrl` is withdrawn

Context: `/contract` found a third public field read by nothing. It is typed on
route metadata and validated by the JSON model, and no code consumes it; the
generic shell's repository link comes from `GenericLandingPageData`'s separate
field of the same name, and the custom-adapter head never reads route metadata's
copy. The contract's static-head section never listed it, so it is unspecified
as well as unused.
Chosen: remove the field and its validation, as `hydrate` was removed the same
day and for the same reason — a validated no-op invites a consumer to set it and
believe the document changed. The contract needs no amendment, having never
claimed it.
Rejected: **specifying and emitting it** as a per-route repository link — the
head has no established `rel` for one, and the generic shell already expresses
the idea as a nav link, so the two forms would diverge on a field neither
consumer asked for. **Recording it as reserved-with-no-effect** — the cheapest
edit today, and it leaves a public interface with no specification, which the
hard rules forbid and the next reconciliation finds again.
Reversibility: cheap. Re-adding an optional field is additive during `0.x`.

### 2026-08-15 — `styles` is specified as ordered site-wide links, and a missing file fails the build

Context: the entry below chose to specify `LandingPageConfig.styles` rather than
withdraw it, and left the amendment to `/contract`. Writing it forced three
questions that entry did not answer: whether the JSON `kind: "adapter"` model
carries the field, where the links sit relative to a body route's `stylesheet`,
and what becomes of a declared path that cannot be read.
Chosen: carry `styles` on `AdapterLandingPageData` too, so a TypeScript adapter,
a JSON model and a `defineLandingPageData` site express it identically; emit the
links in declaration order, ahead of the `<style>` the head already places last,
so a route's own CSS overrides site-wide rules; and end the build on an
unreadable path.
Rejected: **the TypeScript config only** — it leaves a JSON-backed site with no
site-wide stylesheet at all, a capability gap that has to be explained rather
than read. **Emitting the links after a route's `stylesheet`** — a site-wide
file would silently override the route that declared its own CSS, inverting the
specificity a consumer expects from the narrower declaration. **Dropping an
unreadable path with a warning** — a site that builds and serves unstyled is the
silent failure the declared-source rules already reject, and that argument does
not weaken because the value is CSS rather than content.
Reversibility: expensive, as the entry it completes already recorded.
Specifying a public field is additive during `0.x`; withdrawing it after a
consumer adopts it needs a breaking release.

### 2026-08-15 — The document's invariants are enforced where the document is written

Context: `/reconcile` found two halves of one gap. The contract states that every
value the package interpolates into a document it owns is HTML-escaped and names
exactly two verbatim exceptions, but a route's `entry` reached the module-script
`src` unescaped beside attributes that were escaped — and `entry` is reachable
from a JSON model the contract permits to arrive over HTTP. Separately,
duplicate route paths were rejected by `defineLandingPage` and by the JSON model
validator but not by the function that writes the entry documents, so an adapter
object that reached the writer by another route silently produced one document
where two were declared.
Chosen: escape `entry` at its interpolation, and check path uniqueness in the
writer beside the per-route path check already there. Both are idempotent for
callers that already validate, so no valid consumer's output changes.
Rejected: **validating `entry` against a path grammar as well** — it is a
narrowing of a shipped public surface, and escaping already closes the document
hole the contract is stated over; a grammar can be added later as its own
narrowing release if a second reason appears. **Naming `entry` as a third
verbatim value in the contract** — unlike `body` and `stylesheet` it is validated
by nothing else, so the contract would be documenting an injection surface into a
document whose whole promise is that it loads only what the package put there.
**Leaving uniqueness to the two entry points the contract names** — that is the
same asymmetry the 2026-08-13 route-path entry already ruled against, and a
silently wrong build is the worst failure this package can produce.
Reversibility: cheap. Both are single-expression changes with no contract effect.

### 2026-08-15 — A composed adapter's entry routes may carry runtime sources

Context: the contract promises that every entry route declaring `dataSourceIds`
gets its filtered public map emitted inertly. The path that composes routes from
build-time data did not pass the resolved runtime map to the document writer, so
such a route failed with a message claiming no source map existed — while the map
was open in the calling function. No test or document covered the combination.
Chosen: pass the resolved runtime map through, exactly as the root-model path
already does. One emission mechanism serves both adapter forms, and the contract
becomes true rather than aspirational.
Rejected: **narrowing the contract so a composed route may not declare
`dataSourceIds`** — defensible, since a composed site already holds its data at
build time, but it withdraws a shipped surface and still needs a code change to
make the error message honest, so it is not the cheaper option it appears to be.
**Filing it and deciding later** — the contract stays false in the meantime and
the misleading message stays in front of the next consumer to try it.
Reversibility: cheap. One argument at one call site.

### 2026-08-15 — `styles` becomes site-wide stylesheet links rather than being withdrawn

Context: `LandingPageConfig.styles` has been a public field since the first
commit, consumed by nothing, absent from the contract and from this log. It is a
public interface with no specification, which the hard rules forbid.
Chosen: specify it as repository-relative CSS paths copied to the output and
emitted as `<link rel="stylesheet">` in every route's head, entry and body alike.
It is per-site rather than per-route, so it does not reopen the 2026-08-05
decision, which rejected a second _per-route_ mechanism competing with an entry
route's module graph. The contract amendment belongs to `/contract`; the
implementation follows it.
Rejected: **removing the field** — the cheaper and safer move, and the one
recommended, but it forgoes a genuinely absent capability: a site-wide
stylesheet has no expression today outside the generic shell's theme file.
**Inline CSS strings instead of paths** — it would mirror a body route's
`stylesheet` and keep CSS a string in the JSON model, but it forces every
site-wide rule through the config file and forgoes the bundler's asset handling.
**Body routes only** — the most conservative reading, rejected because a
site-wide field applying to only some routes is a contract that has to be
explained rather than read.
Reversibility: expensive. Specifying and implementing a public field is additive
during `0.x`, but withdrawing it after a consumer adopts it needs a breaking
release — which removing it now would not have.

### 2026-08-15 — `hydrate` is withdrawn rather than implemented

Context: `LandingPageEntryRoute.hydrate` has been typed and validated since the
first commit and read by nothing, while the README told consumers it was
available for a server-rendered mount. A documented no-op is worse than an
absent field: a consumer sets it and believes the page hydrates.
Chosen: remove the field, its validation, and the README claim.
Rejected: **specifying and implementing it** — the package has no prerendering
step to produce the markup a hydrating mount would attach to, so this is a design
question rather than a fix and would belong to `/design`, not to the correction
of a false claim. **Keeping the field and correcting only the README** — it
leaves a public field whose sole effect is to be validated, which is the shape
this entry exists to remove.
Reversibility: cheap. Re-adding an optional field is additive; the README claim
is the part that had to go either way.

### 2026-08-13 — The adapter seam accepts build-time data, typed by the consumer

Context: the entry earlier the same day rejected build-time data injection on the
grounds that the adapter module can already call Data.Json directly, so the seam
"buys nothing it does not have". That reasoning was incomplete. What the adapter
module can do directly is construct `nodePorts()`, call `prefetch`, build a
loader and hold a temporary directory — build plumbing this package already owns
and already performs for the root model. Every consumer composing from content
would write that twice. The `Interface<T>` framing is what made the omission
visible: `Validator<T>` is the seam that keeps the package ignorant of shape, and
it is already in Data.Json's vocabulary, so exposing it costs no new concept.
Chosen: `defineLandingPageData(sources, config)`. `sources` names one id and one
`Validator` per key of the consumer's `T`; `config` receives the resolved `T`.
The package resolves and validates; `T` and `config` are the consumer's. The
validator is required, because an optional one would make `T` an unchecked cast
over JSON this package never authored. Precedence is additive: a data-declaring
adapter outranks the root model, an adapter declaring none behaves exactly as
before.
Rejected: **an optional validator with a bare `T` cast** — it is the same lie
`projects` avoids in SubZeroDev.com by routing through `validateInventory`.
**A marker field on the returned object** — structural detection recognises a
plain object literal identically, so a configuration need not import this package
to be data-backed, which is what keeps the adapter tests free of a package
resolution step. **Changing precedence so any adapter outranks the root model**
— it would alter the build of a consumer holding both files today.
Reversibility: moderate. The export is additive during `0.x`; withdrawing it
after a consumer adopts it needs a breaking release.

### 2026-08-13 — A failed root model may fall back to a declared source, opt-in and loudly

Context: Docs-Template resolves each content document from a bundled default or
a configured remote URL, and when the remote fails it keeps the bundled default.
UI4 chose the opposite — a declared source that fails ends the build — so a
consumer moving a landing site to a published artifact loses the property that
its site still builds when the publisher is briefly unreachable. The gap was
first estimated as passing `JsonRequest.fallback` at the loader call. That is
wrong: `prefetch` resolves every `at: build` entry and throws `build.failed`
before returning, so the loader call is never reached and the request-level
fallback governs nothing here.
Chosen: an optional `--fallback-source-id` naming another `at: build` source in
the same public map. When `prefetch` fails and the root model is the _single_
failed source, the root entry is replaced by the fallback entry and the prefetch
is retried. Substitution is written to stderr naming the failed source, its
reason and the fallback. Default behaviour is unchanged: with no flag, a failure
still ends the build.
Rejected: **Docs-Template's implicit fallback** — it is silent, and a landing
site that quietly serves month-old copy is a worse outcome than one that fails
to build, because nobody is watching a static site the way a maintainer watches
a docs app. **Falling back for any failed source** — an auxiliary source failing
says nothing about whether the root is trustworthy, and recovering from it would
hide a broken publisher behind a working home page. **A `--fallback-path` naming
a file directly** — it would be a second source mechanism beside the map, which
is the duplication `subzerodev-data-json` exists to remove.
Reversibility: high. The flag is additive and defaults to the previous
behaviour, so withdrawing it affects only consumers who opted in.

### 2026-08-13 — A consumer owns its own content loader; the package owns the site model

Context: Docs-Template resolves many feature-scoped content documents — projects,
portfolio, CV, navigation, badges — each from a bundled JSON file or a remote URL
selected by configuration. The Data repository authors those in YAML, converts
them with `data-json-yaml`, and publishes the JSON artifacts. The question was
whether the landing package should grow the same per-feature content model so a
consumer like SubZeroDev.com could declare its projects and testimonials in JSON.
Chosen: it should not. The package's JSON path already delivers the loader
property that matters — a root model resolves from `path:` or `url:`
interchangeably, because `subzerodev-data-json` abstracts the difference and the
builder never branches on it. A consumer with structured content calls Data.Json
itself from `site/landing.config.ts`, exactly as Portfolio and Docs-Template do,
and composes its own body. The package keeps owning the site model, the routes
and the emitted document; it never owns product copy or its shape.
Rejected: **a section or component content model in the package** (`kind:
"sections"` with hero, features, projects, testimonials) — it is the most literal
reading of Docs-Template parity, and it moves copy structure and visual identity
into a repository whose brief excludes both. **build-time data injected into
`defineLandingPage`** — a factory receiving resolved sources would save each
consumer a little wiring, at the cost of a contract change and of the package
owning port construction that Data.Json already owns; the adapter module can
already call the loader directly, so the seam buys nothing it does not have.
Reversibility: high. Nothing was added, so nothing has to be withdrawn; the
build-time-injection seam remains available as an additive `0.x` change.

### 2026-08-13 — Route paths are validated as directory names, and every owned value is escaped

Context: the route-path validator accepted `/../`. A model route so declared
generated `../index.html`, which the adapter wrote outside its temporary entry
directory and left behind when the build then failed; `20-contract.md` had
claimed invalid route paths were errors. Separately, the generic shell
interpolated `docsUrl` and `repositoryUrl` into `href` attributes unescaped
while escaping the canonical URL beside them, so either value could close its
attribute and open a script element — in a document whose contract is that it
loads nothing. UI4 made both reachable from a JSON model that may be fetched
over HTTP.
Chosen: validate the path grammar in `assertRoute`, so the TypeScript adapter
and the JSON model enforce one rule rather than two; reject duplicate paths in
both; refuse to write an entry document resolving outside the generated
directory; and escape the two navigation URLs.
Rejected: **validating only the JSON path** — the adapter writes the file, so
the check belongs where the write is, and the asymmetry was itself the defect.
**Escaping a body route's `body` or `stylesheet`** — those are the two values
the contract names as caller-owned and validates by other means.
Reversibility: high for the escaping. The path grammar is a narrowing, so a
consumer using a segment outside `[A-Za-z0-9._-]` would need a widening release.

### 2026-08-13 — UI4 pins Data.Json 0.2.0

Context: the UI4 dependency gate required an immutable npm release exporting
`readSourceMap`; registry `0.1.0` did not include it. The newly published
`subzerodev-data-json@0.2.0` exports the reader from `/node` alongside the
prefetch and Node-port APIs UI4 needs.
Chosen: pin `subzerodev-data-json` exactly at `0.2.0` and implement UI4 against
that package. The landing package reads only the public map through Data.Json,
prefetches build-time values, and emits route-filtered inert runtime maps.
Rejected: a version range — it weakens the immutable consumer boundary; a local
reader — it duplicates the dependency's contract; a Git commit dependency — it
is not a released package artifact.
Reversibility: moderate. A correction requires a new immutable landing-package
release and an exact replacement dependency version.

### 2026-08-13 — Landing data moves through Data.Json without changing static-route ownership

Context: the generic builder reads Markdown directly and custom consumers encode
route primitives in TypeScript, while Docs-Template already carries an
independent YAML-to-JSON loading path. `subzerodev-data-json` exists to make the
source, timing and validation of a JSON payload declarative, but its published
`0.1.0` does not yet export the source-map reader needed to use the public YAML
map safely.
Chosen: define UI4 as an additive, JSON-backed `LandingPageData` path. A public
source map and build-time root source take precedence over the existing adapter
and Markdown inputs; declared JSON errors fail rather than falling back. Entry
routes alone may expose declared public runtime sources through inert
`#szd-json-sources`, and consumer code owns any loader or React provider. Body
and generic routes remain static. UI4 is blocked until the first immutable npm
release exporting `readSourceMap`, which it will pin exactly.
Rejected: **a local YAML reader** — duplicates Data.Json's contract and lets the
two validators drift. **a Git SHA dependency** — does not provide the immutable
package boundary consumers need. **package-owned React wiring** — makes React a
toolkit dependency and narrows the adapter seam. **runtime generic or body
rendering** — reverses their no-script static contract.
Reversibility: moderate. The JSON path is additive during `0.x`; withdrawing it
after consumers adopt it needs a breaking release.

### 2026-08-05 — A route declares either an entry module or its own document body

Context: `0.2.0` composes one body for every custom-adapter route: `<div id="root"></div>` plus a module
script for the route's entry. A consumer whose page is fully composed at build time cannot use the
adapter at all — it would have to ship an empty document plus a bundle whose only job is to fill it,
and it has no valid place for its stylesheet, because `<style>` is not conforming in `<body>`.
Chosen: make `LandingPageRoute` a union of an entry route and a body route. A body route's markup is
emitted verbatim as the document body, no script element is emitted, and an optional `stylesheet` is
emitted as a `<style>` element at the end of the head. Exactly one form must be declared; the
constraint is a type-level fact and is validated again at build time for JavaScript callers. Entry
routes are untouched, so this is additive for existing consumers.
Rejected: **An optional `body` beside the required `entry`** — the two never apply together, so the
type would admit "both" and "neither" and defer every mistake to a build-time error. **Escaping the
supplied body** — escaping is what makes the typed static head safe, and it is exactly what makes a
supplied body useless; the difference from the raw-head escape hatch rejected on 2026-08-04 is that
the head carries package-owned semantics a raw hole could contradict, whereas the body is entirely
consumer-owned content. **A body route that bypasses Vite** — a second output path would let asset
handling, public-directory copying and output layout drift between route forms. **A `stylesheet` on
entry routes too** — an entry route's CSS already travels through its module graph, and a second
mechanism would compete with it.
Reversibility: moderate. The union is easy to extend with further route forms; withdrawing the body
form after a consumer adopts it needs a new breaking package release.

### 2026-08-04 — The custom adapter owns declared static head, not consumer entry HTML

Context: `0.1.0` generated custom-adapter entry HTML but could express only a title, description,
canonical URL and one Open Graph image. A consumer with a complete static-head contract would lose
its Open Graph fields, X/Twitter card, icon links, theme colour and no-script fallback during
migration — a public regression caused by the integration it was meant to remove.
Chosen: add typed, route-local metadata for Open Graph, X/Twitter, icons, theme colour and no-script
content. The adapter emits exactly those declarations and HTML-escapes all supplied text and
attributes. This remains an adapter concern: consumers own values and public assets; the package
owns entry HTML generation.
Rejected: **Keep the fields in consumer-owned HTML** — preserves the values only by retaining the
duplicated mechanism. **Add an untyped raw-head escape hatch** — covers future tags, and makes an
HTML-injection surface part of the public API with no semantic validation. **Have the package infer
metadata from assets or route names** — guesses public copy and can silently change a consumer's
social card.
Reversibility: moderate. The additive `0.x` contract is easy to extend; removing a field after a
consumer adopts it needs a new breaking package release.

### 2026-08-04 — Vite and existing Markdown libraries are adopted

Context: Platform and Game Engine already prove Vite for custom landing pages;
generic Markdown must be safely rendered.
Chosen: Vite owns custom bundles; unified, remark, and rehype own Markdown,
GFM, and sanitization.
Rejected: hand-written parser or sanitizer — security-sensitive duplicate work;
hand-written HTML — no reusable Markdown contract; consumer-owned Vite config —
the duplicate configuration this repository exists to remove.
Reversibility: moderate.

### 2026-08-04 — UI1 release is pinned at 0.1.0

Context: UI2 must consume an immutable prerelease rather than the toolkit
working tree; Git tags are labels, not an immutability boundary.
Chosen: publish `subzerodev-platform-ui-landing-page@0.1.0` from source commit
`d2625b7be51585371d9f0b6c0b435c25e6ea4ade`, use that SHA for action references,
and provide `v0.1.0` as a convenience tag.
Rejected: a floating npm range or action branch — either can change under a
consumer without review; a Git submodule — preserves duplicated integration
ownership.
Reversibility: moderate; a correction requires a new immutable `0.x` release.

### 2026-08-13 — `AGENTS.md` merged with the kit contract, project identity kept verbatim

Context: `/install` found `AGENTS.md` unchanged since the repository's first
commit (`d2625b7`) — a 20-line project-identity note with no kit sections
(Source of truth, Model/effort, Command routing, Session boundaries, Hard
rules, Single ownership, Verification, Working with me, Git and delivery,
Tracking work, Decision logging, House conventions), even though
`.claude/commands/*`, `tools/*.ps1`, and `design/` were already installed and
in active use. `CLAUDE.md` was already the correct pointer form, so only the
content side needed the merge.
Chosen: keep the target's project-identity paragraph as a new `## Project
identity` section directly under the title, append every kit section
unchanged below it. Two target rules restated the same thing as a kit rule:
"Stage named paths only" folded into Git and delivery's existing "Stage
explicitly, by named path" (kit's fuller wording kept, including "add a
follow-up commit" for the force-push case, which the target's phrasing
lacked); "Every validator needs a positive and a negative test" kept in
Project identity in the target's own words, dropped from Verification's
overlapping "A schema or validator change is not done until it has rejected
something" bullet.
Rejected: leaving `AGENTS.md` as the 20-line file — the repository's commands
already assume concepts (model tiers, session boundaries, the design freeze)
that were nowhere written down; replacing the target's content wholesale with
the kit's `AGENTS.md` — the project-identity paragraph and its two house
rules are real, repository-specific content with no kit equivalent.
Reversibility: cheap — a documentation file, not a public interface.

### 2026-08-18 — This repository dogfoods its own package as a caller; Docusaurus added to `docs/`

Context: the repository had no self-hosted landing page or documentation
site of its own, unlike `SubZeroDev.GameEngine`, which uses this package as a
consumer for both. Setting one up needed a documentation-site generator for
`docs/` (fed by `/make-human-docs`'s `guide.md`, previously written to the
repository root with nowhere to be hosted) and a way to build/deploy this
repository's own `README.md`-driven landing page without changing the
package's public interface.
Chosen: (1) the package's own generic README/CHANGELOG mode, invoked via
`npx` against the last-published version, exactly as any external consumer
would — this repository is a CLI tool with no product UI to justify a custom
`site/landing.config.ts` adapter, unlike GameEngine. (2) `docs/` as a
standalone Docusaurus project with its own `package.json`
(`@docusaurus/core`, `@docusaurus/preset-classic`), built and deployed by a
new caller-owned workflow (`.github/workflows/pages.yml`) that merges the
docs build with the landing build via the package's existing `merge` CLI
command. (3) `CHANGELOG.md` is generated fresh on every deploy by the
package's own `generate-changelog` command and never committed.
Rejected: **GameEngine's docs pattern verbatim** — a private base container
image (`ghcr.io/the-running-dev/docs-template`) with Docusaurus and
PowerShell scripts baked in, and a `docs-deploy.yml` built around that image.
This repository has no PowerShell or Docker tooling today; adopting that
image would be a materially larger infrastructure decision (standing up or
depending on a shared private image) than "add a docs generator," and is out
of scope for this task. **Reusing `.github/workflows/deploy-pages.yml`
as-is** — its `build`/`merge` steps run inside a fresh job checkout that
never sees a `CHANGELOG.md` generated in a prior job, so it cannot be used
without either committing a stale changelog or modifying the reusable
workflow's contract; a new single-job caller workflow avoids both.
**Hand-authoring `CHANGELOG.md`** instead of generating it — duplicates what
`git log` already holds and goes stale, which is the exact failure the
package's own `generate-changelog` command exists to prevent.
Reversibility: moderate. The Docusaurus dependency and the new workflow are
additive and repo-local; removing them is cheap. The `docs/` directory now
means something different (a Docusaurus project, not two loose reference
files) — reverting that shape change means moving files back and fixing the
one relative link in `README.md` that changed with them.

### 2026-08-20 — `pages.yml`'s repository-inference workarounds removed; `inferRepository` cleared

Context: issue #61 tasked testing the two untested candidates the 2026-08-19
entry above left open. `repositoryFromRemote`'s regex, tested against the
exact URL form `actions/checkout@v7` produces for HTTPS (confirmed by reading
`getFetchUrl` in that action's published `dist/index.js`:
`${serviceUrl.origin}/${encodedOwner}/${encodedName}`, no `.git` suffix,
`encodeURIComponent` leaves dots unescaped) — `https://github.com/The-Running-Dev/SubZeroDev.Platform.UI.LandingPage`
— matches and returns the correct `owner/name`. The published
`subzerodev-platform-ui-landing-page@0.5.0` tarball's `dist/git.js` is
byte-identical to this tree's compiled `src/git.ts`. Both candidates
`inferRepository` depends on are now verified, not merely argued from the
regex in isolation.
Chosen: remove `--repository` from the `generate-changelog` step and
`--repository-url` from the `build` step in `.github/workflows/pages.yml`,
and their explanatory comments — both steps now fall back to `inferRepository`,
which is confirmed correct for this repository's actual CI-checked-out remote.
Rejected: **leaving the flags in place as harmless redundancy** — the 2026-08-19
entry was explicit that an uncorrected comment citing a cleared cause is how a
workaround outlives its reason; with the cause now verified absent, the flags
are dead weight the next reader would have to re-diagnose. **Reproducing the
original CI failure directly** by dispatching `pages.yml` — rejected because
any dispatch of this workflow performs a real Pages deployment, which is the
same "runs the experiment in production" objection the prior entry raised
against deleting the flags; reading `actions/checkout`'s own source for its
exact fetch-URL construction gave an equally conclusive answer without it.
Reversibility: cheap. Both flags and their github.repository/build-URL
interpolation were narrowly scoped to these two steps; restoring them is a
two-line revert if `inferRepository` regresses.

### 2026-08-20 — The GitHub delivery surface takes one named input per deployment-scoped flag, and `package-version` defaults to `latest`

Context: the 2026-08-19 entry above stated the delivery surface's missing
`--base-path` as a limitation and filed the fix as "a contract amendment and a
slice", which issue #60 tracks. `/contract` is that amendment. `10-design.md`
determines no signature for it, so both questions were put to the owner. The
package is at `0.5.0`; `action.yml`'s `package-version` default is still `0.1.0`,
and `.github/workflows/deploy-pages.yml` pins the action at `d2625b7`, which
predates any input this amendment adds.
Chosen: **C34** — one named input per deployment-scoped flag, where
deployment-scoped is the test `20-contract.md` § _CLI_ already applies to
`--base-path` in refusing it a field on the JSON model. Applied consistently that
test selects three of the CLI's flags: `--base-path`, `--docs-url` and
`--canonical-url`. And **C35** — the SHA `deploy-pages.yml` pins must declare
every input the workflow passes, because a stale pin drops the flag rather than
failing on it, which is **C29**'s failure arriving by a different door.
`package-version` stays optional on the action and defaults to `latest`.
Rejected, on the input shape: **a `base-path` input alone**, which was the
recommendation and matches issue #60's `Done when` literally — rejected by the
owner because `--docs-url` fails the same way and this repository's own
`pages.yml` already passes both, so the narrow fix would leave the same class of
silent breakage one flag away. **A free-text `args` pass-through**, the literal
reading of the issue's plural title — rejected because it makes the surface
unenumerable, so nothing can semver-govern or refuse it, and because it
interpolates caller-supplied text into a composite action's `bash` step.
Rejected, on `package-version`: **required with no default**, which was the
recommendation and matches `deploy-pages.yml`'s existing `required: true` —
rejected by the owner as a breaking change to a published surface to solve a
staleness problem. **Optional with the default bumped each publish** — rejected
because nothing enforces the bump, which is exactly how `0.1.0` survived four
minor releases. The accepted cost of `latest` is stated in the contract rather
than hidden: a deploy through this surface is current rather than reproducible,
and a caller who needs reproducibility passes the version.
Reversibility: cheap while both invariants remain _decided, not yet in the tree_
— reversing is deleting two invariants and one section's worth of prose. It
becomes expensive once the slice lands: an input published on a composite action
is a surface consumers write against, and `latest` cannot be narrowed back to a
pinned default without breaking whoever relied on currency.

### 2026-10-16 — The self-hosted deploy runs through the shared GitHub Actions library

Context: `.github/workflows/pages.yml` carried its own checkout, Node setup,
docs build, Pages upload and deploy, the same steps every Pages site in this
organisation repeats. The-Running-Dev/GitHub-ActionTemplates now publishes a
reusable `pages.yml` that does them, deploys only from `main`, serialises
deployments and skips one whose commit is no longer the branch head.
Chosen: the workflow calls the library's `pages.yml@v0` to build `docs/`, and
the landing-page half — the global install of the published package,
`generate-changelog`, `build` and `merge` — moves verbatim into
`tools/Build-LandingPage.ps1`, run as its post-build script. The package
version moves from the workflow's `PACKAGE_VERSION` to the `env` input's
`LANDING_PAGE_VERSION`. The base path comes from the library's
`PAGES_BASE_PATH`, read from the Pages settings, instead of a hardcoded
subpath. Pull requests now build the site without deploying. The 2026-08-19
global-install decision is unchanged; only where its command lives moved.
Rejected: **routing the deploy back through this package's own
`deploy-pages.yml` or `action.yml`** — still out of scope per `30-slices.md`,
for the same `npm exec` collision. **Keeping the landing-page commands inline
in the workflow** — the library has no input for them, and logic belongs in a
script rather than embedded in YAML.
Reversibility: cheap. Reverting the one commit restores the hand-written
workflow; nothing outside this repository depends on it.

### 2026-12-14 — Pull requests run `npm run check` through the shared library

Context: after the Pages workflow moved to the shared library, the only check on
a pull request was the site build. Nothing ran the repository's own gate, and a
Prettier failure in `.github/workflows/pages.yml` reached `main` unnoticed
(issue #82).
Chosen: `.github/workflows/ci.yml` calls the library's `node-ci.yml@v1` with
`scripts: check` on Node 22, Ubuntu only, on pull requests and pushes to `main`.
Rejected: **adding the gate as a job inside `pages.yml`** — that workflow is
deploy policy, and a test failure would then read as a deploy failure. **A
hand-written job** — the library already does the checkout, Node setup and
install, and the Pages workflow already depends on it at `@v1`. **A Windows
matrix entry** — the suite has known Windows-only failures (symlink permissions,
locked temp folders); adding one would make every pull request red for reasons
unrelated to the change.
Reversibility: cheap. Deleting the one workflow file removes it.

### 2026-12-15 — An entry route may declare an import map; the design is written before the contract

Context: the #69 spike (`spikes/composable-gadgets-spike.md`) chose native ES
modules sharing one React through an import map for runtime-loaded gadgets. It
found that a page built by LandingPage cannot carry an import map: the head is
built from route metadata alone, and the only way to add one is a plugin, which
voids the head guarantees (**C23**). Issue #88.
Chosen: an entry route may declare an optional `importMap`. Both the TypeScript
configuration and the JSON site model accept it. The adapter writer emits it as
one inline `<script type="importmap">` in the head, ahead of every module
script, escaping `<` as **C9** does for the source map. The consumer owns the
content: the package neither generates nor merges a map. It checks only the
shape — `imports` and `scopes` are the only keys, each maps strings to strings,
and any other key is rejected — and never what a specifier or URL resolves to. A
body route that declares one is rejected, as **C4** rejects a misplaced
`stylesheet`, and a generic document never emits one. `/design` writes this into
`design/10-design.md` before `/contract` amends `design/20-contract.md`. Three
questions are left for `/design`: whether `dev` emits the map identically, how a
site with a Content-Security-Policy authorises the inline script (spike §11),
and whether to admit the `integrity` key.
Rejected: **no seam** — a runtime-loaded gadget would cost a site the C23
guarantees, which is the gap #88 exists to close. **An arbitrary head seam** —
it would cover this and everything else, but the head could no longer be
checked, and consumer HTML would sit outside **C7**'s escaping. **A
package-generated map** — the map's content would become part of LandingPage's
public surface (spike §12 Q3), and the builder would need to know about
consumers' dependencies. **TypeScript only** — **C24** keeps plugins off the
JSON model because the builder would execute them. The builder never executes
an import map, and JSON entry routes already name `entry`, so a second break in
parity has no reason behind it. **Opaque JSON** — the browser silently ignores a
malformed map, and this would be the only route field with no shape check.
**Shape plus a URL check** — it copies the browser's resolution rules into the
contract to catch mistakes the browser already warns about. **Amending only the
contract** — `/contract` allows an addition the design doc does not imply, but
the design would then trail the contract until the next `/reconcile`.
Reversibility: cheap until implemented, because only documentation changes.
Once shipped, removing the field is a breaking change to the public route types
and the JSON schema.

### 2026-12-15 — The import map: dev parity, no externals seam, promised bytes, and `integrity` admitted

Context: the entry above left three questions for `/design`, and writing the
design raised a fourth. The spike's host marks React as external so that the
host and its gadgets share one copy, and an import map alone does not do that.
Chosen: **`dev` emits the map identically.** The dev server already generates
each document with the build's writer, and Vite (8.2) moves a declared map ahead
of the first module script and preload it injects, in both commands, its
development client included. Settled by reading the dev path and Vite's
ordering hooks, not by asking. **No externals seam in #88.** The design states
the limit: an entry that imports a mapped module itself still bundles its own
copy, and marking it external today takes a plugin (**C23**). A host that
composes runtime-loaded modules without importing the shared ones works fully.
The seam is tracked as its own issue, #93. **The emitted bytes are
promised.** The map is serialized as compact JSON in the declared value's
JavaScript property order, with `<` escaped as `<` and nothing else
changed, and that text is semver-governed. A consumer under a content security
policy therefore computes the inline script's hash from what it declared. A
static page cannot carry a nonce, and browsers do not support an external
import-map file. JavaScript lists integer-like keys first, so "declared order"
is the property order of the validated value, not of the source text.
**`integrity` is admitted** beside `imports` and `scopes`, with the same
string-to-string shape. It is the only way to put subresource integrity on a
mapped module without a plugin. Browsers that do not support it ignore it.
This supersedes the "only keys" sentence in the entry above.
Rejected: **a build-only map** — `dev` would load modules the built page
resolves differently, and the writer is already shared, so parity costs nothing.
**Externals derived from the map's `imports` keys** — externals apply to the
whole build, which has one Vite configuration over every entry, so a route that
declares no map but imports the same module would load nothing at runtime. In
`dev`, the dependency optimizer rewrites bare imports regardless. **A separate
externals declaration in this amendment** — a second public interface in an
amendment scoped to one, before any consumer has needed it. **Unspecified
bytes** — a package upgrade that changes whitespace or key order would
invalidate a deployed hash, and the page would fail only in the browser. **A
hash the package emits** — a new output surface that the promised bytes make
unnecessary. **`imports` and `scopes` only** — adding `integrity` later is a
minor version, but a consumer that needs it now would have to wait or use a
plugin.
Reversibility: dev parity and `integrity`, cheap until shipped. No externals
seam, cheap: the seam can be added later without breaking anything. The byte
promise, expensive once shipped: changing the serialization breaks every hash a
consumer has deployed, so it is a major version.

### 2026-12-15 — The import map's serialization escapes `<` as `\u003c` and `%` as `\u0025`

Context: the red-team review of the #88 design
(`design/redteam/2026-12-15-10-design.md`, F1 and F9). **F9:** the entry above
prints the escape for `<` as `<` itself, which is no escape at all, while the
entry before it and the code for **C9** use the six characters `\u003c`. **F1:**
Vite replaces `%NAME%` in any HTML it transforms when the name is one of its
environment keys. Run against Vite 8.2.0, a map key `pkg-%MODE%` became
`pkg-production` in a build and `pkg-development` in the dev server, so the
promised bytes did not hold and the two commands disagreed.
Chosen: the map is compact JSON in the declared value's JavaScript property
order, with every `<` written as the six characters `\u003c`, every `%` written
as the six characters `\u0025`, and nothing else changed. That text is
semver-governed, and a consumer computing a policy hash applies both escapes.
Both are JSON string escapes, so the browser parses the declared value. In the
same run the escaped map came through the build and the dev server byte for byte.
This corrects the serialization sentence in the entry above and replaces its
"nothing else changed"; the rest of that entry stands.
Rejected: **inserting the map after Vite's replacement pass** — the promise would
rest on the order of a dependency's HTML hooks. **Refusing a map that contains
`%`** — percent-encoded URLs are valid, and the check is shape only. **Escaping
only tokens that match a Vite key** — the keys depend on the mode and on the
consumer's environment files, so the bytes would too. **Withdrawing the byte
promise** — a consumer's policy hash would depend on Vite's environment, and one
map would still mean different things in the two commands.
Reversibility: cheap until shipped. Expensive after that: changing the
serialization breaks every hash a consumer has deployed, so it is a major
version.

### 2026-12-15 — The local servers redirect a page URL without its trailing slash

Context: red-team finding F5 on the #88 design. `/alpha` and `/alpha/` both
return the page in `dev` and `preview`, with no redirect. A browser resolves a
relative import-map address against the document's URL, so `./shared/react.js`
names `/shared/react.js` from one and `/alpha/shared/react.js` from the other.
GitHub Pages answers the first form with a 301 to the second.
Chosen: the adapter dev server and the shared static server redirect a page URL
without its trailing slash to the form with it. The redirect keeps the query. It
is temporary, because a browser can cache a permanent one and apply it to another
site served later on the same local port. It is issued only where the slash form
would return a document, and only after containment is decided, so **C6** is
unchanged. Its target is always a path on the same origin: `//alpha` must not
produce a `Location` that a browser reads as the host `alpha`. This applies to
every site, not only to routes that declare a map, because every relative address
has the same fault.
This supersedes one part of the 2026-08-19 static-server entry: a directory URL
without its slash is now redirected rather than answered with `index.html`. Its
reason, that the servers agree about one URL, is kept, since all of them change
together. Its pathname, decoding, containment and content-type parts stand.
Rejected: **documenting the difference and changing nothing** — a map could work
locally and fail when deployed, or the reverse, with no error from the package.
**Refusing relative addresses in a map** — it rejects valid maps, goes past the
shape-only check, and leaves other relative links wrong. **A permanent redirect**
— it matches GitHub Pages more closely, for the caching cost above.
Reversibility: cheap. It is local server behaviour and no declared field. A
client that does not follow redirects sees a different response.

### 2026-12-15 — Vite is declared at an exact version

Context: red-team finding F6 on the #88 design. The design says a Vite upgrade
that stops moving the import map fails this package's tests and reaches no
consumer. `package.json` declares a caret range, and a published package does not
carry its lockfile, so a fresh install can take a Vite those tests never ran
against. The composite action installs with `npx` and no lockfile, so it resolves
Vite again on a fresh runner.
Chosen: `package.json` declares Vite at the one exact version the release was
tested with, as it already does for `subzerodev-data-json`. An upgrade is then a
change in this repository that has to pass the placement and byte tests over both
the built page and the dev response. The manifest change lands with the #88 slice.
The limit is stated: a consumer that overrides the version, or a plugin that
rewrites the HTML (**C23**), is outside the guarantee.
Rejected: **keeping the range and correcting the claim** — consumers would carry
a risk this package can remove. **Keeping the range and checking each build's
output** — it turns a Vite regression into a consumer's failed build, needs a
second check for `dev`, and refuses a plugin that edits the map on purpose. **The
pin and the check together** — the check would cover only overrides and plugins,
which are already the consumer's own.
Reversibility: cheap. Widening the range again is a one-line change. The running
cost is that every Vite fix, a security fix included, needs a release of this
package, and a site with its own Vite may install two copies.

### 2026-12-15 — What the #88 contract amendment fixes that the design left open

Context: `/contract` carried the settled #88 design into `design/20-contract.md`
as **C36** to **C40**. Writing it as checkable statements needed four details the
design does not give.
Chosen: **the type is exported as `LandingPageImportMap`**, following the names
beside it, with all three keys optional. **A map is a plain object**, one whose
prototype is `Object.prototype` or `null`, and so is each map inside it. An
`undefined` field is absent, a `null` one is refused, and an empty map is declared
and emitted. **The redirect is a `307`.** The design says only that it is
temporary. The static server does not look at the request method, and `307` is the
temporary status that keeps it. **A `Location` may not begin `/\` either.** The
design names `//`; a browser reads a backslash there as a slash, so both reach
another host.
Rejected: **an unexported type** — a consumer composing a map outside a route
literal would have to recover its type from the route's. **Any non-array object**,
the JSON surface's own test for an object — it accepts a `Map`, which serializes
to `{}`, so a declared map would be dropped without an error. **`302`** — a client
may turn another method into a `GET`. For `GET` and `HEAD` the two do not differ.
**Leaving the status open** — the slice would choose it, and a test could not name
it.
Reversibility: the type name, expensive once published. The rest, cheap: loosening
the object rule breaks no one, and the status is local server behaviour.

### 2026-12-16 — The build empties only an output folder it marked

Context: issue #97, and red-team finding F4 of 2026-12-15. `build` and generic
`dev` remove whatever `--out-dir` names before they write. A mistyped path deletes
source files. The 2026-08-19 entry on `preview` accepted losing an earlier build,
not losing the files the site is built from.
Chosen: the build writes a marker file into the folder it produces. It may empty
`outDir` only where that folder is absent, empty, or carries the marker. Anything
else is refused with an error before anything is deleted. Rebuilding into the
previous output folder still replaces it.
Rejected: **refusing any folder that is not empty** — it needs no marker, but
rebuilding into the previous output folder would no longer replace it.
Reversibility: expensive once published. Output folders in use will carry the
marker, and removing the check brings the deletion back.

### 2026-12-16 — What the #97 contract amendment fixes that the decision left open

Context: `/contract` wrote the marker rule as **C41**. The decision gives the rule
and not the marker's form, which commands it covers, or the paths that need an
answer of their own.
Chosen: **the marker is `.szd-output`, at the top level of `outDir`.** Its name is
promised, and its content is not read or promised. **It is written before any
other output and outlives a clear that stops partway**, so a failed run never
locks the next one out. **Every path that empties `outDir` follows the rule**:
`build`, `check`, `preview` and generic `dev`. **The refusal is a plain `Error`**,
as every other failure here is. **A folder built before this change is refused
once**, until a person removes it; a CI job that restores or checks in built
output meets this too. **The repository root and any folder containing it are
refused even if marked**, because a marker left there once would let a later build
delete sources added since. **An `outDir` that is a link is refused.** Today the
link itself is removed and its target kept (checked with a Windows junction), and
the build then puts a real folder in its place. A link further up the path is
unaffected. **`merge` does not copy the marker**, because it copies every other
top-level item into a documentation tree that is not disposable.
Rejected: **a marker next to the folder** — it is lost when the folder moves, and
stays behind when the folder is removed. **Checking the content** — it makes the
content a format to keep compatible, for protection only against a file someone
named `.szd-output` by hand. **Accepting an unmarked folder that looks like a
build** — an `index.html` and an `assets` folder also describe a hand-written
site. **A flag that overrides the refusal** — it is the mistake again, one flag
longer. **Following a link, or replacing it as today** — the first empties a folder
the path does not show, and the second silently undoes a link someone made.
**Comparing `outDir` with every declared input** — a folder that holds sources is
already refused unless it is marked.
Reversibility: the marker's name, expensive once published. The rest, cheap:
allowing a refused case later breaks no one.

### 2026-12-16 — A public folder outside the repository is refused, whoever names it

Context: issue #96, and red-team finding F3 of 2026-12-15. `publicDir` is resolved
and copied with no containment check. It can arrive in a site model fetched from a
server the consumer does not control, so that server can choose a folder of the
build machine to publish. It can also come from `--public-dir` or from the
consumer's own adapter, which the consumer wrote.
Chosen: one rule for every origin. A public folder that resolves outside the
repository root is refused, whether a site model, the flag or the adapter named it.
Rejected: **refusing it only where a JSON site model names it** — it would keep a
`--public-dir ../shared` layout in a monorepo working, but the code would have to
track where each value came from, and the contract would carry two rules for one
field.
Reversibility: cheap. Allowing a trusted origin later breaks no one. The change
itself is breaking: a site that names a folder outside its repository stops
building until that folder moves inside. No documented use or test relies on one.

### 2026-12-16 — What the #96 contract amendment fixes that the decision left open

Context: `/contract` wrote the rule as **C42**. The decision gives the rule and not
when the check runs, what becomes of a folder that is missing or not declared, or
where the rule stops.
Chosen: **a new invariant, beside C33.** C33 says how a path is compared, and C42
says that this path must be. **The check comes before any other output is written.**
Today the public folder is reached after the stylesheets and assets. **A folder
that does not exist stays a skipped copy**, even where its path leaves the
repository, because there is nothing in it to publish. **The defaults are
checked too.** A default can be a link, and an adapter outside the repository has
its default public folder beside it. **The check is on the folder and not on what
is inside it.**
Rejected: **widening C33** — it has a list of call sites held by code, and a
pending one among them would blur which are held. **Refusing a missing folder that
points outside** — the shared check resolves links and cannot run on a path that
is not there, so this needs a second, weaker comparison that protects nothing.
**Trusting the defaults** — they need an exception in the code and in the rule, and
the exception is wrong for a link. **Checking every link inside the folder** — only
someone who can already write to the repository can put one there, and a site model
cannot. **Refusing the repository root as the public folder** — it would stop one
over-wide choice and none of its subfolders, and which folders inside are fit to
publish is not something the tool can know.
Reversibility: cheap. Each is a check that can be tightened or loosened without
changing an interface.

### 2026-12-25 — A site may list shared specifiers that the bundler leaves bare

Context: issue #93. An import map (2026-12-15) shares a library between a page and
its runtime-loaded gadgets only if the page's own code leaves the import bare, and
the package bundles it. That entry rejected deriving externals from a route's
`imports` keys, because externals apply to the whole build and a route without the
map would load nothing. It left open what `dev` does. Every behaviour below was
observed in Chromium, against this package's own `buildAdapterConfig` and
`devAdapter` on Vite 8.2.0 with React 19. A throwaway plugin stood in for the seam;
none of it is in the tree. Without the seam the page and its gadget held two
Reacts, and the gadget's first hook threw, in both commands.
Chosen: **a site-wide list, `external`**, of exact bare specifiers, on the
TypeScript configuration and the JSON site model. It names data and no code, so
**C24**'s reason for keeping plugins off the JSON model does not reach it. A module
shared by two routes is emitted once, so the list cannot differ between them.
**Two checks answer the 2026-12-15 objection.** Each listed specifier must be named
by at least one route's map, which catches a misspelling before bundling. And a
build ends if a route's code reaches a listed specifier that its own map does not
name. The finished bundle gave the right answer for every route tried: one that
imports the library through a shared module, one that imports it dynamically, one
that shares its entry with a mapped route, and one that never imports it. **Every
import is left bare**, a bundled dependency's included. Vite's plain external
setting leaves a CommonJS dependency's `require` in place, and the page throws on
load. Rolldown's own conversion plugin, which Vite re-exports, turned it into an
import, and the page ran with one React. **`dev` honours the list**, through a
module the package serves for each listed specifier that re-exports it bare.
**Nothing is said when a listed specifier is reached by no route**, because there is
an ordinary case: JSX compiles to `react/jsx-dev-runtime` in `dev` and to
`react/jsx-runtime` in a build, so a React site lists both and a build reaches one.
Limits accepted: a mapped module's content stays the consumer's. In `dev` that
shows twice with React: a production build of `react/jsx-dev-runtime` exports no
working `jsxDEV`, and a production React beside an unlisted development `react-dom`
fails, so a site lists a library's whole family. A worker has no import map: a
build gives it its own copy, and in `dev` its import fails. The route check runs
only in a build, since `dev` has no finished graph, and `dev` shows the browser's
own error.
Rejected: **a list on each entry route**, the issue's own wording. It needs one
bundler run and one dev server for each distinct list, and duplicates the modules
those routes share. **Requiring every entry route to map the whole list**: simpler,
and the same in both commands, but it refuses correct sites. **No route check**:
the page is published blank. **Deriving the list from the maps, now with the
check**: the check would turn the 2026-12-15 failure into a refused build, but a
site that maps a library for its gadgets on one route and bundles it on another is
correct today and would stop building. **Prefixes or patterns**: `react` would
silently take `react/jsx-runtime` with it, mapped or not. **A build-only list**:
the second copy would return in development alone. **Excluding the listed names from
Vite's dependency optimizer**: it matches whole packages, so an unlisted subpath was
served as raw CommonJS and failed.
Reversibility: cheap until implemented. Once shipped, removing the field is a
breaking change to the public configuration type and the JSON schema. Moving from a
site-wide list to one per route could be added later beside it.

### 2026-12-25 — What the #93 contract amendment fixes that the design left open

Context: `/contract` carried the #93 design into `design/20-contract.md` as **C43**
to **C45**. Writing it as checkable statements needed six details the design does
not give. The second, third, fourth and sixth were tried in Chromium, on Vite 8.2.0,
with a throwaway plugin that is not in the tree.
Chosen: **an entry ending in `/` is refused.** In an import map that form is a
prefix, and this list has none. **A map's prefix key names what it matches**: a map
holding `react/` names `react/jsx-runtime`, because the browser resolves it.
**"Reaches" is read from the scripts the build would emit**, so an import the
build removed does not count, and neither does one inside a worker, which gets its
own copy. **`dev` promises the mapped module's exports, not the same namespace
object**, and a mapped module with no default export must load there: a plain
re-export of `default` would fail on one that a build runs. **`dev` reads the list
once, at startup**, because the bundler takes it when the server is created.
**A changed list takes effect at the next start.** Vite keeps the dependencies it
bundled for `dev` and does not see that the list changed: after adding a library to
the list and restarting, a CommonJS dependency still ran its old private copy.
Rejected: **accepting an entry that ends in `/`** — it is a legal specifier, and a
few packages are imported that way, but a reader who meant a prefix would get a
second copy and no message. **Only an exact key names a specifier** — it refuses
sites that work. **Reading the imports as written in the source** — it would demand a
map for code the page never receives. **Restarting the server when the list
changes** — `allow`, `plugins` and `publicDir` already need a restart by hand.
**Telling consumers to clear Vite's cache after an edit** — the second copy would
return in `dev` with no message.
Reversibility: cheap. The first can be loosened without breaking a site. The rest
describe behaviour and add no interface.

### 2026-12-25 — The shared-specifier tests drive the machine's own Chrome

Context: **C44** is held by a test in a browser, because only a browser resolves an
import map. This package has had no browser test, and a new dependency needs an
entry here. CI runs on GitHub's `ubuntu-latest`, whose image includes Google Chrome.
Chosen: **`playwright-core` as a development dependency at one exact version**,
starting the Chrome already installed, with an environment variable naming another
Chromium-based browser where there is none. The package downloads no browser when it
is installed, and a consumer never receives it. **A missing browser fails the
tests**, since a skipped one would report **C44** as held without looking.
Rejected: **the full `playwright` package**, whose own browser needs a download step
that the shared CI workflow would have to gain. **Running Chrome's `--dump-dom` with
no dependency**: it prints the page when loading ends, which is before a gadget
loaded at run time has finished, and it does not report the page's errors.
**`jsdom`**: it runs no module scripts and has no import maps. **Matching the text of
the built scripts**: it shows an import was left bare, not that the page and the
gadget got one object, and it says nothing about `dev`.
Reversibility: cheap. It is a development dependency behind one test file.

### 2026-12-25 — UI16: `dev` accepts a default import that a build rejects

Context: **UI16.2** has a mapped module with no default export load under `dev`.
The server does not know what a mapped module exports, so the module it serves
always has a default export, read off the namespace.
Chosen: keep it, and state the difference in the guide. A default import of such
a module is `undefined` under `dev`, and the built page fails to link.
Rejected: re-exporting `default` by name, which fails to link every mapped module
that has none, against **UI16.2**. Fetching the mapped module from the server to
read its exports, because no mapped address is ever resolved (**C43**).
Reversibility: cheap. It adds no interface.

## Open

Staging only. Once an item becomes a GitHub issue, `/track` removes it from here.
