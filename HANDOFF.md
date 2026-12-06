# crawl-mp (DCSS co-op fork): HANDOFF

**Last updated:** 2026-12-05 23:22 MST, by claude-code: Implemented card c-f4f36d on fix/server-login-cookie (d3a9d2628d, off GitHub master d7c5bc2e6f): the WebSocket check_origin requires the request's own host (plus the allowed_origins setting); the login token never reach… Earlier hand-offs are under Deltas and in `ej handoff log`.

**Start here:** `ej handoff brief` (or the MCP tool `get_handoff` with `brief=true`) is the short way in: what to pick up, who is working here, and where each section of this file is. Without those tools, read Current state, Triage and Known issues and gotchas, then the issue you take.

## 1. Handoff policy

Any repository you work in must stay in a state where another agent (Claude, Codex, Gemini, Antigravity, or a human) can pick up the work cold, with no access to the conversation that produced it. Two things make that true, and you maintain both:

1. **`HANDOFF.md` at the repository root.** The single entry point for whoever comes next. It holds: what the project is and where its pieces live (code, data, services, deploy targets); the current state, under a dated stamp; how to set up, run, test and deploy; the open work, each item linked to its GitHub issue; a **triage** list ranking what to pick up next (lanes for agents, a human, and blocked; one issue per line with its size and what done looks like); known issues and gotchas; recent decisions and why; and this handoff policy itself, in full, so the instruction survives the handoff.
2. **GitHub issues for every open piece of work.** Anything unfinished, deferred, newly discovered, or decided against for now gets an issue with enough context to act on without the conversation: what, why, where in the code, and what done looks like. Close issues when the work lands and reference them from the commit or PR. The open-work list in `HANDOFF.md` points at issues; it never carries work that has no issue.

**When to update:** at the end of any session or turn that changed code, state, configuration, or plans, before the final commit or push. Refresh the current-state stamp, add or close issues, and record decisions made. If a repository has no `HANDOFF.md`, create it and the issues as your first act there. If it has no GitHub remote, say so in `HANDOFF.md` and keep an `## Open work` list there until one exists.

**Triage:** when you start, take the top unclaimed item in the agents' lane unless you were given a task, and claim it (`fork_handoff` with `claim=#N`, or `ej handoff fork --claim N`) so no other agent takes it. When you finish, re-rank: drop what you closed, add what you found, move items between lanes when that changed (a human is needed, something blocks it). Keep it short: the next handful, not the whole backlog; the rest stays in Open work.

**Capture, don't chase:** when the engineer voices a side thought mid-task ("oh, also…"), record it with `capture_idea` (the eng-journal MCP tool, or `ej capture`) and stay on the current goal, unless they say to do it now. When you drift from the goal yourself (more than a few tool calls on something the goal does not need), open a hole first with `hole_open` (the detour, the point to return to, a budget of calls), and close it with `hole_close` and its outcome: fixed-in-place, filed (with the issue or card it went to), abandoned (with why) or became-goal. When a hole reaches its budget ("Hole '…' is at its budget"), decide then: extend it (`hole_tick` with `extend`), file it and return, or abandon it.

**Propagation:** every `HANDOFF.md` you create or update contains this policy, so an agent that reads only the repository learns to keep maintaining it. Mirror it in the repository's `AGENTS.md` (read by Codex, Gemini CLI and others) and have the repository's `CLAUDE.md` import that file with `@AGENTS.md`.

Hand-offs move like a Zed Delta thread: **fork** when you start (`ej handoff fork`, or the MCP tool `fork_handoff`), which records your base commit and shows what was merged since and who else is working here; **merge** a delta when you finish (`ej handoff merge`, `merge_handoff`): what changed, what comes next, what you decided, the issues you opened and closed; or **discard** a fork that leaves nothing to hand on. Work that stops unfinished is **handed on** (`ej handoff pass <id> --note …`, `pass_handoff`): the fork stays open with a note saying where it stopped, and the next agent **resumes** it (`ej handoff fork --resume <id>`, `fork_handoff resume=`) instead of starting over. Start from the brief (`ej handoff brief`, `get_handoff brief=true`): what to pick up, who is working here, and this file's sections with their line ranges, so you read the section you need. Before merging, rewrite Current state to what is true now; history belongs in Deltas, not in the stamp. Claim the triage item you take when you fork (`claim=#N`); a merge that closes an issue drops its triage line.

## 2. What this is

A fork of Dungeon Crawl Stone Soup (DCSS) with co-op multiplayer, lobbies, extra content and a reworked WebTiles client, served publicly at https://dcss.iancaltabiano.com. The repository `cybersicilian/crawl-mp` is **public**: anything committed here is published.

## 3. Where things live

- `crawl-ref/source/`: the native game (C++) and `crawl-ref/source/webserver/` (Python/Tornado WebTiles server, static client, browser tests).
- `deploy/`: release bundling (`prepare_release.py`, `package_source.py`), `live_smoke.cjs`, deploy tests; `deploy_gcloud.sh` at the root drives the Google Cloud VM. `deploy/README.md` is the deployment runbook.
- `docs/`: design notes, release evidence and diagnostics archives. Diagnostics are archived evidence, not live code.
- Production: one GCP VM (`dcss-coop-server`) behind Caddy. Account database at `/var/lib/dcss/accounts.db3` on the VM.
- Local checkout: `~/Documents/Projects/dcss` (other sessions work on feature branches there).

## 4. Current state

**2026-12-05 (late).** Branch `fix/server-login-cookie` (commit `d3a9d2628d`,
off GitHub `master` `d7c5bc2e6f`) closes the last advisory follow-up (board
card c-f4f36d). The WebSocket refuses cross-site Origins (`allowed_origins`
adds others). Script never sees the login token: the socket sends a one-use
ticket, `POST /api/session` (XSRF-checked) sets `login` as
HttpOnly; SameSite=Lax; Path=/ and Secure over HTTPS or behind Caddy, and the
handshake cookie signs returning visitors in. Every HTML response carries a
nonce-based Content-Security-Policy (see Decisions). Verified: 113 focused
Python tests, `tests/client-auth.cjs`, and an end-to-end run against a local
server (ticket replay, copied old token, cross-site socket and post-logout
ticket all refused). **Not yet verified:** `tests/logout-browser.cjs` in a real
browser (headless Chrome would not launch in the agent sandbox), and nothing
is deployed. Draft [PR #6](https://github.com/cybersicilian/crawl-mp/pull/6), not merged.

**2026-12-05.** The archived diagnostic scripts under `docs/diagnostics/2026-10-27-*`
and `docs/game-settings-2026-10-28/deployment/` no longer read
`private-accounts.json` from the checkout. They take a private credentials file
from `DCSS_DIAGNOSTIC_ACCOUNTS` (commit `d2f428e1dc`). The local `master` in
`~/Documents/Projects/dcss` has diverged from GitHub `master`: it holds about 50
unpushed commits and does not contain `f219dc6627` or the security merge.

**2026-11-12.** The public default branch already contains the audit cleanup
(`189b29d3db`). This reconciliation preserves its ignore rules and integrates
the reviewed security changes from [PR #5](https://github.com/cybersicilian/crawl-mp/pull/5).

The current production lineage is release `20261104-all-01a1a997`, with the
November 6 Hydra binary overlay and the November 12 server security overlay.
The nine advisories have been published. The native defense from PR #5 remains
for the next native release. A release of this branch would omit production
changes because the frozen production source is ahead on a separate lineage.

## 5. Triage

**Agents can pick up:**
1. [PR #6](https://github.com/cybersicilian/crawl-mp/pull/6): real-browser check, then merge (small):
   run `tests/logout-browser.cjs` against a local server (Set up, below);
   done when it prints `success: true` with no `CSP:` errors.
2. [PR #5](https://github.com/cybersicilian/crawl-mp/pull/5) — reconcile the
   native defense with the frozen production source and the Hydra binary patch.
3. Freeze and verify a source branch from the exact live release and both
   overlays before a full production rollout.

**Blocked or waiting:**
1. Confirm production test-account remediation using the advisory receipt.
2. Reconcile the diverged local `master` in `~/Documents/Projects/dcss` with
   GitHub `master` (Ian or the session that owns it).
3. GitHub issues are disabled on the public fork. Existing advisory links and
   pull requests track this work.

## 6. Set up, run, test, deploy

- Deploy tests: `python3 -m unittest discover -s deploy -p 'test_*.py' -v` (from the root), or `cd deploy && python3 -B -m unittest test_deploy test_prepare_release`.
- Release and deploy: see `deploy/README.md` (`deploy/prepare_release.py create|verify`, then `./deploy_gcloud.sh --project PROJECT_ID --bundle … [--dry-run]`).
- Live smoke against production: `node deploy/live_smoke.cjs save|resume`. It writes credentials to `$DEPLOYMENT_PROOF_DIR` (default `/tmp/dcss-live-proof`). Keep that outside the repository.
- Heavy builds/tests: follow the host-heavy gate in `AGENTS.md`.
- WebTiles focused tests (from `crawl-ref/source/webserver`):
  `/tmp/crawl-mp-venv/bin/python -m pytest -q webtiles/auth_test.py webtiles/auth_http_test.py webtiles/sign_in_required_test.py webtiles/web_security_test.py`
  and `node tests/client-auth.cjs`.
- Logout/cookie browser check: start a local WebTiles server, then
  `WEBTILES_URL=http://127.0.0.1:8080 node tests/logout-browser.cjs` (needs
  `playwright` and Google Chrome). It asserts the HttpOnly/SameSite cookie and
  fails on any CSP violation.

## 7. Open work

- [PR #5](https://github.com/cybersicilian/crawl-mp/pull/5): include the native
  defense in a build on the verified production lineage.
- [Security advisories](https://github.com/cybersicilian/crawl-mp/security/advisories):
  retain the audit history and verify the production test-account remediation.
- Reconcile older UI pull requests against the live and default-branch trees
  before adopting any remaining changes.

## 8. Known issues and gotchas

- **The repository is public.** Never commit smoke-test credentials, server logs or diagnostic captures from production. The `.gitignore` now blocks the usual names, but check `git status` before committing evidence directories.
- `deploy/package_source.py` packages tracked **and untracked, non-ignored** files, so anything not ignored can ship in a release tarball.
- Archived diagnostic scripts read QA credentials from the file named by `DCSS_DIAGNOSTIC_ACCOUNTS`. Keep that file outside the checkout; the writers create it with mode `0600`. The scripts target historical campaigns and are not meant to be run again as they are.
- The local `master` in `~/Documents/Projects/dcss` does not descend from GitHub `master`. Do not push it, and do not rebase onto it, without merging `origin/master` first; otherwise the security commits are replayed or lost.
- The login cookie is HttpOnly: page script cannot read it (`document.cookie`
  never shows `login=`). Tests and tools must read it from the browser
  context (`context.cookies()`), and the page's `login_session` flag only says
  one came with the page.
- WebSocket Origin must match the Host header. A proxy that rewrites Host, or
  a client served from another origin, needs `allowed_origins` in `config.py`.
- Local Python tests: `uv venv -p 3.12 /tmp/crawl-mp-venv` then
  `uv pip install tornado==6.4.2 pyyaml==6.0.1 pytest`. `crypt-r` (3.13) does
  not build on macOS; 3.12 still ships `crypt`.
- `*.log` is now ignored repo-wide. Logs already tracked elsewhere (for example `docs/releases/**`, `docs/coop-content/**`) stay tracked. They were checked and hold no IPs or credentials.

## 9. Decisions

- 2026-12-05: the socket hands the login token to HTTP as a 60-second one-use
  ticket redeemed by XSRF-checked `POST /api/session`, rather than setting the
  cookie on the WebSocket handshake. Sign-in happens after the handshake, and
  browsers do not reliably store cookies from a 101 response. The XSRF check
  stops a page planting its own session (login CSRF).
- 2026-12-05: the CSP keeps `'unsafe-eval'` and inline styles. The WebTiles
  protocol sends game code as strings (`client-transport.js`, jQuery 1.8
  script evaluation in game HTML), and templates use `style=` throughout.
  Inline scripts need the per-response nonce. Removing `'unsafe-eval'` means
  changing the protocol.
- 2026-12-05: `token_login` still accepts a client-supplied cookie, so pages
  cached before the change keep working. The handshake cookie wins when both
  are present.
- 2026-11-12: removed the leaked files from `master` without rewriting history. The passwords stop mattering once the accounts are disabled, forks and caches may already hold them, and a rewrite would disrupt every open branch.
- 2026-11-12: removed only `docs/diagnostics` logs and captures, not every tracked log. Only those held production IPs, tokens or passwords; the other logs are local validation output.
- 2026-11-12: kept the GCP project id and VM name in `deploy/README.md` and the deployment docs. They are operational documentation and low risk on their own.

## 10. Deltas

<!-- composite:deltas · newest first; Composite rewrites this block on every merge (ej handoff merge / merge_handoff) -->
- **2026-12-05 23:22 MST** · claude-code (after codex-mcp-client) · `fix/server-login-cookie` `f219dc6`→`21963ad` (5 commits) · `h-8e6c9a` — Implemented card c-f4f36d on fix/server-login-cookie (d3a9d2628d, off GitHub master d7c5bc2e6f): the WebSocket check_origin requires the request's own host (plus the allowed_origins setting); the login token never reaches script. The socket sends a one-use 60 s ticket, and XSRF-checked POST /api/session sets login HttpOnly; SameSite=Lax; Path=/ (Secure over HTTPS or behind Caddy). Returning visits sign in from the handshake cookie; logout revokes both tokens and clears the cookie through POST /logout. Every HTML response carries a nonce-based CSP. Verified: 113 focused Python tests, tests/client-auth.cjs, and an end-to-end run on a local server. Draft PR #6. **Next:** Ian: run `WEBTILES_URL=http://127.0.0.1:8080 node tests/logout-browser.cjs` against a local server (headless Chrome would not launch in the agent sandbox), and play a game with the console open to check for CSP violations. Then merge PR #6, tick the PR #5 checklist comment, and move cards c-f4f36d and c-05c9a4 to done. Deploying still needs the production lineage reconciled (Triage 1–2). **Decided:** An HTTP ticket exchange rather than Set-Cookie on the WebSocket handshake: sign-in happens after the handshake, and browsers do not reliably store cookies from a 101 response. XSRF on /api/session blocks login CSRF. The CSP keeps 'unsafe-eval' (the protocol sends game code as strings) and inline styles; inline scripts need the nonce. token_login still accepts a client-supplied cookie for pages cached before the change. Built on the GitHub master lineage, not the diverged local dcss master. **Issues:** opened #PR #6.
- **2026-12-05 22:39 MST** · claude-code · `ej/dash-751-interactive-lane` `3ea7cbb`→`46d6786` (2 commits) · `h-a40dd6` — Dash sharing checks now queue ahead of bulk System 1 work (#751, db1062319 on master). decide_many keeps system1.interactive_workers (4x workers, 8 per native server) in flight instead of bulk's share, because the System 1 server answers one request at a time in arrival order. 8-excerpt batch under idea-review-sized bulk load: 41.0 s mean (2.8x quiet) became 24.0 s (1.65x); quiet median 14.2 s. Numbers are in docs/handoff/slack-coworker.md and on #751. **Next:** #3089: on a calm Mac, run scripts/dashperf/ab3.sh from branch ej/751-bulk-one-per-server (bulk at one request per server); merge it if the loaded batch is ≤1.5x quiet and bulk throughput stays within ~5%. Reaching the running app needs the next signed install. **Decided:** Interactive share is 4x workers (not unbounded), so the last check's queue wait stays inside its 45 s timeout. Bulk at one per server was not landed because it couldn't be measured: the Mac sat at load average 300-550, and bulk requests timed out at 120 s. Live Dash currently makes no sharing checks (slack.sharing_enabled false, no rules), so this path matters once sharing is turned back on; the live config was left untouched. **Issues:** opened #3089.
- **2026-12-05 20:27 MST** · claude-code · `codex/diagnostic-account-path` `f219dc6`→`d2f428e` (1 commit) · `h-6a8146` — Archived diagnostic scripts (15 under docs/diagnostics/2026-10-27-*, plus 2 under docs/game-settings-2026-10-28/deployment) read QA credentials from the file named by DCSS_DIAGNOSTIC_ACCOUNTS instead of private-accounts.json in the checkout. The three writers open that file with mode 0600 and fchmod it. Commit d2f428e1dc on codex/diagnostic-account-path, based on GitHub master f219dc6627. Checked with node --check and git diff --check; not run against production. **Next:** Push d2f428e1dc and the HANDOFF commit to GitHub master (fast-forward from f219dc6627) if not already done. Reconcile the diverged local master in ~/Documents/Projects/dcss (about 50 unpushed commits that do not contain f219dc6627) with GitHub master before anyone pushes it. **Decided:** Integrated onto GitHub master, not local master: local master does not descend from f219dc6627, and rebasing onto it replayed the security commits. Also updated the two game-settings scripts that read the same deleted file. Removed the now-unused root constant from them.
- **2026-12-03 22:50 MST** · claude-code · `exo/2527-now-playing` `3dd4252`→`25de51e` (3 commits) · `h-bbbd3f` — #2527: Exo's Now Playing reads every app again. Exo's own reader dylib (exo/shell/Sources/ExoNowPlaying), loaded by /usr/bin/perl, prints MediaRemote's title, artist, artwork and app; the controls panel and the media-key indicator (now showing artwork) read it via Kit/NowPlaying.swift, with the AppleScript fallback kept. On branch exo/2527-now-playing off user/Ian (95e8c8dc2..25de51ec3), not pushed; build clean, 26 controls/keys tests pass, checked against a third-party publisher on macOS 27.0.1. **Next:** Ian: push exo/2527-now-playing (worktree ~/Documents/Projects/.claude-work/exo-2527-now-playing) and open a PR into user/Ian; then on-screen: Safari and Exo Web video, controls panel + F8 show title, app and artwork; close #2527 by hand after. **Decided:** Perl + Exo's own dylib (mediaremote-adapter's route, no code copied, so no BSD-3 notice needed) over JXA/osascript: JXA passes the 15.4 identity check and reads titles, but cannot bridge the block MRMediaRemoteGetNowPlayingInfo needs, the only call carrying artwork, and osascript refused to load Exo's bundle. One short perl run per read (2 s while open, one per media key), not a long-lived child: no lifecycle to manage, nothing while closed. The reader retries up to 4x0.15 s when an app sends artwork lazily.
- _Older hand-offs, a line each; `ej handoff log` has them whole:_
- **2026-12-03 11:58 MST** · codex-mcp-client · `h-f6e4a6` — Cleaned up c-22a59a: dropped redundant ej451-check stash f278b1bf after its patch-id matched ancestor 290a43dbb; the 062130 stash and historical stray files were already absent. **Next:** No further work on this card; other stashes and dirty files remain with their owners.
- **2026-12-02 10:23 MST** · local-agent-mode-eng-journal · `h-65290c` — EMI and its addon mods are out of the pack and our code; the Ledger's Craft chapter (Catalogue, Recipes, Plan; R/U/A over a slot) is the recipe viewer, with JEI only reading the other mods' plugins (22a0edd1). **Next:** When Ian wants a client look: `:exile-tinkers:runClient -PlensTour=recipes` (all page kinds), then the full pack (AE2 and Create pages, pattern writing, clipboard) and a joined server; close #1758. **Issues:** opened #1758, #1771.
- **2026-12-02 10:18 MST** · local-agent-mode-eng-journal · `h-3127eb` — The dusk look: grey GUI textures inked at load in every mod, a crown HUD, rank marks, item cards that nest on Alt and compare gear, boss bar, name plate, portrait dialogue box (e7d3cc51, 13431f2a). **Next:** #1769 in Ian's play (or tours once he allows them); #1768 so queued tours run their own. **Issues:** opened #1768, #1769; closed #1241.
- **2026-12-02 09:59 MST** · local-agent-mode-eng-journal · `h-1bf341` — Every skill, perk node, level unlock, passive bonus and boon has its own drawn 16x16 icon: 2,070 sprites from tools/skills/skill_icons.py (shapes and tables in tools/skills/icons; --check fails on one missing, shared or stale, and passes). **Next:** #740 stays open for the first look: Ian's playtest, or -PlensTour=skills -PlensMods=exile-core once boots are wanted again; then fix what is off and close it.
- **2026-12-02 09:43 MST** · local-agent-mode-eng-journal · `h-3cd4d1` — Herbarium (428 plants) and Lapidary (159 minerals) in the Ledger, in the Bestiary's form; seen in a client. **Next:** Look at both in the full pack (#1767). **Issues:** opened #1767; closed #1416.
- **2026-12-02 09:31 MST** · local-agent-mode-eng-journal · `h-ab6cc3` — Superskills: twelve skills that hold the other 130 in named groups (superskill, group, skill). **Next:** On #1761: run :exile-core:runGameTestServer and read SuperskillsGameTest; look at the Skills page in a client; check the old-save seed, the perks no GameTest covers and Create's damage types. **Issues:** opened #1761.
- **2026-12-02 09:12 MST** · local-agent-mode-eng-journal · `h-36e65f` — The realm rules run in Rust (libs/exile-sim/rules, e41fe69c, #1754): 8 golden tests hold six worlds, 64,164 events and every turn's state to the Java's; it also builds for wasm32. **Next:** #1765 (founding couples share a sex; fix in Java and Rust, rewrite the goldens), then #1755, the SpacetimeDB module and the game's link. **Issues:** opened #1765; closed #1754.
- **2026-12-02 08:45 MST** · local-agent-mode-eng-journal · `h-79ea1c` — Rooms are read by quality (a count) and aesthetics (a Realtor's verdict through Jev, bounded by the decoration). **Next:** On #1751: rerun the home tour (shelter page and a hung painting), a showing from the talk box in a client, a real Jev answer on a server with the key, Ian's verdict on the page and the grades' worth. **Issues:** opened #1751, #1763.
- **2026-12-02 08:32 MST** · local-agent-mode-eng-journal · `h-7bc897` — Act 0 starts with no crafting grid (099e56eb): your own grid is shut until Construction's Joinery opens it 2x2 (Fine Work 3x3); a knife on the top of a log cuts that wood's crafting stump in place, and breaking it drops the stump; the crafting mat is cut; Lan… **Next:** #1760: run StumpCutGameTest (:exile-tinkers:runGameTestServer) and StumpWoodsGameTest (:exile-core:runGameTestServer) once exile-core compiles in the shared tree, then look at it as a fresh player. **Issues:** opened #1760.
- **2026-12-02 08:11 MST** · local-agent-mode-eng-journal · `h-de5787` — The SpacetimeDB toy published to Maincloud on Ian's word, measured from plain Java and deleted by its identity (Ian confirmed; the other three databases untouched). **Next:** #1754 the realm rules in Rust with golden fixtures; then #1755, which reads the real charge from the dashboard and tries rewind.
- **2026-12-02 08:02 MST** · local-agent-mode-eng-journal · `h-ce22ff` — The SpacetimeDB spike (#1753, 3670d1fe), local server only: plain Java drives a Rust module; fresh identities may call, worlds stay apart, deeds count once across a restart, Dice and exp give Java's bits. **Next:** #1754 the realm rules in Rust with golden fixtures; then #1755, whose first steps are Maincloud's round trip, limits and cost (on Ian's word) and rewind. **Issues:** closed #1753.
<!-- /composite:deltas -->

## 11. Updating this document

Before your final commit of any session that changed code, config, state or plans:

1. Rewrite **Current state** to what is true now, and refresh the **Last updated** stamp.
2. Reconcile **Open work** with the issues: open one for anything new, close what landed; re-rank **Triage** (`ej handoff triage --sync` drops closed issues and lists untriaged ones).
3. Add what you decided, and why, to **Decisions**.
4. Merge your delta (`ej handoff merge <fork id> --summary …`, or `merge_handoff`).
5. Leave **Handoff policy** intact.
