# Handoff — /redteam on the LandingPage design (#88 import map)

Run one adversarial pass, `/redteam`, over the LandingPage design. You did not
write it, and you are not being asked whether it is good: find where it breaks.

## Target

- Design: https://github.com/The-Running-Dev/SubZeroDev.Platform.UI.LandingPage/blob/8fcd022/design/10-design.md
- Pinned at `8fcd022` on `main` (PR #94 merged it). Record that SHA in the findings file's `Target:` line.
- New since the last revision: the route import map from issue #88. See the PR #94 diff,
  https://github.com/The-Running-Dev/SubZeroDev.Platform.UI.LandingPage/pull/94/files.
  This is the first red-team pass on this repository, so the whole document is in scope;
  the import map is simply the newest part.

## Read, in this order

1. The kit's shared rules: `AGENTS.shared.md` at the root of `AGENTKIT_HOME`, else `~/.agent-kit`.
2. The repository's `AGENTS.md`, then `agent.md`.
3. The procedure: `~/.agent-kit/skills/redteam/SKILL.md`. Follow it exactly, for the
   finding format, severities, attack surfaces, findings file and stopping rule.
4. `design/00-brief.md`, `design/10-design.md`, `design/20-contract.md`.
5. `design/90-decisions.md`: logged decisions, including the two 2026-12-15 import-map entries.
   A decision already recorded there is not a new defect unless you can name new evidence,
   or a consequence it does not already record.

Read the tree as well as the docs (`src/adapter.ts`, `src/route.ts`, `src/data.ts`,
`src/index.ts`, `src/cli.ts`), and check what the design claims about the code and its
dependencies, including Vite's import-map handling in `node_modules/vite`.

## Known state, so it is not reported as a gap

- `design/20-contract.md` does not mention the import map yet. Amending it is the next
  step (`/contract`), so the contract trailing the design is expected and not a finding.
  What the design says the contract must guarantee is in scope.
- No code carries the import map yet.
- Issue #93 tracks, separately, letting an entry leave shared module specifiers unbundled.

## Setup

The branch `redteam/88-import-map` already exists and holds this handoff. Add the findings to it.

```powershell
git fetch origin
git switch redteam/88-import-map
```

`main` is checked out in another worktree. Never commit to `main`.

## Output

- Findings go to stdout and to `design/redteam/2026-12-15-10-design.md`, using the file
  format in the skill. Use today's date if it differs. `Vendor: OpenAI` and your model id.
  Every `Status:` stays `unadjudicated`. Set `Coverage:` honestly.
- No verdict, no summary, no proposed fixes, and no edits to `design/` other than that file.
- Stage it by named path, run `git diff --check`, commit, push, and open a ready (non-draft)
  PR that says `Refs #88`. The handoff file goes in the same PR. No AI attribution in the commit or the PR.
- Do not merge. Do not run `/contract`. Adjudication happens back in a Claude session.

## When done

Report the PR link and the count of findings at each severity, then stop. One pass only.
