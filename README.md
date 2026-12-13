<h1 align="center">Software Build Assurance Kit</h1>

<p align="center">
  <strong>Wrap a coding agent in controls you can check - test-first gates, a second agent that reviews the first one blind, and an evidence trail bound to real commits.</strong>
</p>

<p align="center">
  <a href="https://github.com/kknipe2k/Software-Build-Assurance-Kit/actions/workflows/ci.yml"><img src="https://github.com/kknipe2k/Software-Build-Assurance-Kit/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="License: MIT"></a>
  <a href="RELEASE-NOTES.md"><img src="https://img.shields.io/badge/status-GA%20v1.0.13-green" alt="Status: GA v1.0.13"></a>
  <a href="https://slsa.dev/spec/v1.0/levels"><img src="https://img.shields.io/badge/SLSA-Level%202-blue" alt="SLSA Level 2"></a>
</p>

---

## What problem does this solve?

AI agents write a lot of code, and the hard part is no longer getting code written - it is knowing whether what got written is the thing you asked for, and being able to show your work later.

This is a drop-in kit that wraps a coding agent in controls you can check. It gives an agent armed with a build spec: oversight, test & build approval gates, a second agent that reviews the first one blind, and an evidence trail bound to real commits. The agents do not have to be perfect. The process has to make a red visible.

## How it looks

![Build for the next hundred commits - test-first gates, fresh-context verification, durable memory, receipts: the orchestrator and the human gate relay plan, red-test, and close decisions into a fresh build/verify/refactor session, and everything lands in the durable record of contracts, decisions, findings, and receipts](docs/assets/sbak-readme-light.png)

- **[HOW-IT-WORKS.html](sbak/HOW-IT-WORKS.html)** - the visual overview. A few minutes, in your browser.
- **[example-receipt.html](example-receipt.html)** - what the output looks like on real work. The kit was built with its own process, and this receipt is derived by the collectors from the commit it names, reading the repository's records at that commit (deterministic enforcement), not a staged demo.
- **[WHY-THIS-KIT.md](WHY-THIS-KIT.md)** - deciding if it's worth your evening? Two pages, honest costs.
- **[RELEASE-NOTES.md](RELEASE-NOTES.md)** - this is the v1.0.13 GA release: exactly what is claimed, what is not, and the notes for both.

## How it works

The unit of work is a **stage**. A milestone is a few stages; a project is a few milestones. At the default tier the kit runs as two CLI sessions in two windows. They exchange stage packets over a channel in your repository; every approval waits for your keystroke.

## A Walk: From Boot Through Your First Stage Loop


https://github.com/user-attachments/assets/7c0f1bc6-f077-466c-b49e-8e2c593f88ac



```
  bootstrap session ─ what you want to build ─ project scaffold ─ retires
                                  │
            ┌─────────────────────┴─────────────────────┐
            │                                           │
   ORCHESTRATOR terminal      ── the channel ──   BUILD terminal
   plans, adjudicates,        packets travel      one fresh session per stage
   never edits code           automatically;
                              you approve         1. Read    a short stamp; files
                                                             read when a step needs them
                                                  2. Plan    stage plan, then approval
                                                  3. Red     failing tests first; a hook
                                                             blocks implementation until
                                                             you approve them
                                                  4. Green   implement until the gate
                                                             line is clean
                                                  5. Commit  stage done, session ends
            └─────────────────────┬─────────────────────┘
                                  │
                     VERIFIER   a fresh session with no memory of the build;
                                must pass a seeded-defect calibration before
                                its findings are counted
                     REFACTORER at milestone boundaries, when the tech-debt
                                ledger crosses its threshold
                     CLOSEOUT   ledgers reconciled against the milestone's own
                                commits, plus a retrospective - you stamp it
```

Not a hosted service and not an agent runner. It is files in your repository, running wherever your agent runs, and **nothing leaves your machine until you explicitly say "push" or "open the PR"** - those are single, separate approvals near the end of a run. Until then, everything is local.

Step-by-step detail is under [The stage loop](#full-documentation) below.

## Outside review

Kurt Knipe and Houman Azimi-Nejadi ([Barg Labs](https://barglabs.ai)]) tested SBAK's verifier on new examples of known mistakes and checked its answer seal. The report covers the results, limitations and fixes.

[Read the report](docs/studies/2026-12-verifier-calibration.md) · [View the study data](https://doi.org/10.5281/zenodo.25031119)

## Installation

**Prerequisites, exactly:** **Node.js 22 or newer** (the only runtime the validators and hooks need), **git**, and a coding agent - **Claude Code 2.1.295 or newer** for the fully enforced path (the kit's settings carry a field older releases may reject, so an upgrade of the kit needs it too); GitHub Copilot works too, with one copy step creating the auto-load shim. `gh`, the GitHub CLI, is optional: installed and signed in (`gh auth login`), it lets the installer check the release's build attestation; without it the install checks the checksum only. The kit itself is stack-agnostic.

**Recommended:** download **`sbak-install.cjs`** from the [releases page](https://github.com/kknipe2k/Software-Build-Assurance-Kit/releases) into the directory the kit should live in - a blank folder for a new project, or the root of an existing repo. The script is attested with the release; its `.sha256` is beside it. The signed ZIP stays available as the manual path (below, under "Install and download, in full").

## Recommended Path Video:


https://github.com/user-attachments/assets/4e4f279b-f0be-4020-ab35-0aa5d90f17ef



## Quickstart

Put `sbak-install.cjs` in the target directory - the directory you run in is the directory that gets written to, so give the project a real home, not `Downloads`.

**1. Start the session in that directory and type the one word.**

```
CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP=1 claude --model opus
```

Windows: `set "CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP=1" && claude --model opus` in cmd, `$env:CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP="1"; claude --model opus` in PowerShell, in place of that line.

```
sbak-install
```

**Result:** the script carries its own instructions; Claude reads them and runs it one step at a time. It names the download URL and where the ZIP will land, shows you the checksum and attestation result, and asks `OK to proceed? Type install, list, or no` - `list` shows every file first. Every question ends with the exact word to type. On an existing repo you get a blast-radius report (collisions, what the kit's files would sit next to, the detected stack, and the git hooks your repository already runs) to talk through before that proceed; if git already runs hooks of yours, it asks chain (yours run first, then the kit's checks, in this clone) or replace (yours stop running; the previous setting is recorded). Nothing is written before your word, your git configuration included. It creates the git repo if there is none and the folder is not inside another repository, runs the adopt step, and prints `Done` with the hooks live, naming any hooks of yours it chained or replaced. Stay in this window: in the same session, Claude asks what you want to build. Switch back to auto mode now (Shift+Tab); the scaffold step asks for Manual again before it writes `.claude/`.

**The attestation result** is one of four:

- **verified** - `gh attestation verify` confirmed the repository built this ZIP.
- **unavailable** - `gh` is not installed, so the checksum alone stands; the install goes on.
- **could not run** - `gh` is there but failed (not signed in, no network). You get one retry, then type `checksum only` to go on without it.
- **REJECTED** - the asset is not the one the repository built. Nothing is installed, and only `re-download` or `abort` continue.

**Permissions:** the install writes `.claude/` and `.git`, which Claude Code never approves on its own. If your session is in auto mode, press Shift+Tab until the mode indicator reads Manual.

**2. Say what you want.**

Your answer can simply be what you want - *"fix a bug"*, *"add a feature"*, *"build something new"* - or just `go`.

**Result:** the kit infers the kind of work, derives the risk posture from the spec, and shows the whole calibration as one acceptance line - `Full / <mode> / risk triggers: <list> [type accept; a mode word or trigger token corrects it]` - type `accept`, or type a correction. The kit then writes your project's scaffold, and from then on every session inherits the same rules automatically.

### Verify your install

- [ ] The installer printed `Done` with `adoption COMPLETE - Hooks live` (the adopt step's own verdict, read back by the installer).
- [ ] Claude asked what you want to build in the same window, with no restart. The `[read-first stamp]` line starts every session after this one.
- [ ] You said what you want to build and got the acceptance line.

If the adopt step exited non-zero it says why: exit 1 is `ADOPTION INCOMPLETE` - the missing control is **named**, with a `repair:` command that runs as printed; exit 2 is a usage or fail-closed refusal. An incomplete install cannot silently look complete: adopt names a required file that is absent, or a git hook that is not the kit's by content, and nothing downstream may read a non-zero adopt as armed. Re-running `--adopt` is always safe; a clean re-run changes nothing.

**Upgrading** an installed kit is the same command: `sbak-install` inside `claude`. The report becomes an upgrade report (installed vs pinned version, what changes under `sbak/`), a single proceed question, nothing written before your word, and the previous version stays in git history. `sbak/` and the live kit files refresh; files you modified are kept and named; live kit files the new release no longer ships are retired, an edited one kept and named; the upgrade ends on the readiness block, one line per check and one next command; the commit floor (the pre-commit hook and `verify-local`) is placed from the new release with your fills read back from your own copies, the prior bytes archived under `.claude/floor.archive/`, so the commit the upgrade asks for passes your own pre-commit, and a copy you edited beyond its fills is left as it is and named (deterministic enforcement); any generated CI workflow stays at the installed version - then `node scripts/kit-update.cjs --migrate` shows what the new version changes in the files left at the installed version, file by file, and merges it three ways from the version you were on, keeping your fills (deterministic enforcement; a project that records no kit pin names the version it was built on once, with `--pin`). An edit of yours in or beside a line the release changed is written with conflict markers and the pin stays: resolve them (your judgment) and commit, with the record the run wrote, `.claude/kit-migrate.json`; on the re-run a file you resolved is kept as you committed it for this upgrade, and once no file is left with markers the pin rises, which removes the record. Or move your edit away from the changed lines, or mark the file `INTENTIONAL DIVERGENCE` and stop receiving its fixes. A kit file that is not bootstrap-filled is kept whole when you changed it, or taken whole with `--release`.

**Need more detail?** Full documentation is below, or see [QUICKSTART.md](sbak/QUICKSTART.md) §1 - which also covers the manual ZIP path, adopting into an existing repo, and the clone alternate.

---

## Full documentation

<details>
<summary><strong>What this is</strong></summary>

A set of documents, hooks, validators, and scripts you copy into a project/repo. They give an agent session a fixed shape: read the spec, write a failing test, get a human to look at the failing test, write the code, hand the result to a second agent that starts with no memory of the first, fix what it finds, then write down what happened.

The spec it reads is two files from the bootstrap commit on: the original, which the commit floor refuses to let change (deterministic enforcement), and a live copy, the only spec that changes, and only where a hash chain from the original reaches it. Each requirement change is one file the person approves (human authorization), committed with its live-spec edit or refused (deterministic enforcement), and the milestone's closeout names what changed or says that nothing did.

Three things hold that shape in place, and none of them is a document the agent can skip:

- **The gates are mechanical, and they are tested like code.** Most process frameworks are prose, and agents demonstrably ignore prose. Here the floors are the shipped validators, 4 session hooks, and committed git hooks that run before a commit lands. The enforcement layer has its own regression suite in the development repository, and `sbak/scripts/bake-inheritance.cjs` ships as the proof a reader can run: it renders a real project and a planted defect must fail a baked gate. Presence is never taken for effectiveness: `node scripts/kit-update.cjs --ready` reads every kit file it manages by content against the installed release and runs the project's mini-smoke, whose pre-commit check must refuse an assertion-free test wherever the tier renders that gate (deterministic enforcement over observed evidence); it cannot see a file the installed release does not list, or a setting outside the project.
- **The reviewer starts blind, and has to prove it can see.** Every milestone ends with a verifier session whose read-first list structurally omits the builder's notes - a bias guard the hooks enforce rather than a convention. Before its findings count for anything, it must find every defect in a set of deliberately seeded ones. A verifier that rubber-stamps is caught by construction, not by trust.
- **The ceremony is priced, chosen, and revisable.** Full is the default tier. You can move up or down later by telling the orchestrator, who edits one file and logs why. Nothing about the tier is baked into the code.

The result is a build that can tell its own story: what was decided, what broke, what was fixed, and what remains unknown - with unknowns shown as unknown rather than rounded to zero.

</details>

<details>
<summary><strong>What this isn't</strong></summary>

- **Not a hosted service or an agent runner.** It is files in your repository. It runs wherever your agent runs.
- **Not a guarantee that agents stop making mistakes.** It is the set of controls that make a mistake visible and fixable while it is still cheap.
- **Not a replacement for tests, review, or judgment.** It assumes you have those and gives them a place to stand.
- **Not a sandbox.** The generated permission fence denies secret reads and irreversible commands at the agent's tool layer, but a subprocess the agent spawns can still read a file on disk or make changes you don't want. Its secret deny covers every `.env` file at any depth, `.env.example` included, and `.netrc` and `.git-credentials` (deterministic enforcement), so you keep `.env.example` yourself: the agent's file tools can neither read nor write it (human authorization). The fence raises the bar; the real backstops are secrets kept off disk and the OS sandbox and your judgement.
- **Not audited.** This framework was generated for the most part by Claude with human guidance - but no human security review has been performed on this code. See [SECURITY.md](SECURITY.md).
- **Not checked everywhere yet.** One host, one runner adapter, one transport: Claude Code at 2.1.295 or later, the node --test reporter read by scripts/verify-local.cjs, and the stage commit; any other host, any other test runner (its RED is taken on its exit code with the labels unread, and the orchestrator judges whether the failures are the approved tests), an artifact store and a separate evidence ref are unsupported on this path. On Windows a killed test process and a test file that fails to load both reach node --test as exit code 1 with no signal, so a RED there whose only failures are file-level is classified cancelled_or_load and the release refuses it, naming both readings (deterministic enforcement at the release): make the test fail by an assertion, or run the RED on a POSIX host. The records are checked against each other and against the commit, never against their author: anyone who can write the repository can rewrite a record together with its manifest hash and evidence.cjs --verify still passes, so a fabricated record is outside the local trust boundary this path claims (observed evidence, not proof of authorship).

</details>

<details>
<summary><strong>When not to use it</strong></summary>

When to skip this kit. If the overhead will cost you more than it returns:

- **If the work fits in an afternoon.** The measured evidence is unkind here: a spec-driven rebuild of a small task ran roughly ten times slower for no quality gain. Here iterate in a plain session instead.
- **If the code is throwaway.** The ceremony and audit trail pays off when the expected outcome is useful - or if someone must reconstruct *why* a decision was made. No future, no payoff.
- **If you will not actually review the work.** You do not need to read the code - but the gates assume a human who stamps each stage has read the builder agent's review and orchestrator comments and run any live testing. Rubber-stamp them and you keep all of the ceremony and lose the one control that makes it work. You.

There is no guarantee that a heavyweight process framework beats a concise `CLAUDE.md` plus tests plus code review. This kit is a bet on mechanical floors and independent verification, priced by tier. It is a reasoned bet, not a proven one.

**However, the idea is that you will gain an application that is working at the end of the process with better structured code, audit trail, and less time on the back-end fixing things. So weigh the trade-offs.**

</details>

<details>
<summary><strong>The stage loop, step by step</strong></summary>

At Full tier (the default), the kit runs as **two separate CLI sessions in two separate windows**. They never share a context. They talk through **the channel** - an append-only log in your repository over which stage packets (stage open, the plan, the red-stop, the stage-end, the verdicts) are picked up automatically in both directions. **Approvals are never automated:** the RED release and the commit approval are yours: the RED release is your click on its prompt in the build window, or the release command in your own terminal (human authorization), and `/send --approval` carries the orchestrator's verdict to it. Any permission prompt on record from the last two minutes counts as the click, not only the release's own (observed evidence). These are a bar-raise, not a wall: a program the agent wrote that an allow-listed command runs, and a program on your account outside the session, are outside every ask rule and hook.

At start you open one window - the **bootstrap session**. It asks what you want to build, plans the project with you, and scaffolds the files - then it retires, and its last act is walking you through opening the two windows that run the build. The channel starts at that split; until then, anything that has to move between windows moves by hand.

The first is the **orchestrator** - a long-lived coding partner that directs the work, builds each milestone doc and ensures adherence to the kit's policy. This terminal does not code or write (generally). You put it on listen for a stage with `/listen`, and the builder's packets wake it.

The second is **the build terminal**, which hosts the short-lived working sessions: a fresh **builder** session per stage - **the coder/tester/writer** - and, when the stage work is done, a separate fresh **verifier** session that reviews it blind (the two never share a context). The verifier and refactorer sessions use the same channel.

The orchestrator works in the main checkout; the builder, verifier and refactorer sessions run in one builder-side worktree, and the roles rotate through it, because the channel needs exactly one builder tree.

**You sit between the terminals as the decision-maker**, not the courier: you adjudicate what the orchestrator surfaces, release each gate, and run any live testing the orchestrator directs.

**The relationship between user and orchestrator is best thought of as that between a lead engineer and CEO. The user is free to ask anything, change anything** - the orchestrator will adjudicate and prepare the prompt, and sends it to the build terminal.

(At Lite tier the roles collapse into one session - no second terminal, and the channel commands do not ship.)

After bootstrap each stage is generally run the same:

1. **Read.** A session-start hook prints a short stamp naming the session's role and its reading list. The files themselves are read at the moment a step needs them, and each read is recorded; a stage cannot open its red gate on reads that never happened.
2. **Stage Plan.** The build agent writes the plan for the entire stage. The plan travels the channel to the orchestrator for adjudication. Once approved, the orchestrator sends the approval to the build terminal, and the stage starts.
3. **Red.** The agent writes failing tests first. A hook blocks it from touching implementation files until the test summary has reached the orchestrator, been reviewed, and you have released the gate (a bar-raise, not a wall: a program the agent writes, run by an allow-listed command, is outside the hook). This is the one control that stops a test being written to fit code that already exists.
4. **Green.** The agent implements until the test passes and the gate line is clean.
5. **Commit.** Once the stage is complete and clean, the orchestrator reviews and, once fully approved, recommends the commit. Once the build commits, that stage is done. That build session is complete and claude is exited from the terminal.
6. Repeat for all standard build stages with a new build session each time.

After the standard build stages complete, a new session opens in the build terminal:

7. **Verify.** A separate session, with no memory of the build, reviews the work. It must pass a seeded-defect calibration before its findings are counted.

After verification completes, a final closeout session opens in the build terminal:

8. **Closeout.** Findings, fixes, and rework land in append-only ledgers and a retrospective. You stamp it pass or fail; a fail is expensive on purpose.

**At every step the results reach the orchestrator over the channel for review and conversation with you. Once accepted, the orchestrator prepares a prompt for the builder to fix something or to approve the gate and move forward, and your keystroke sends it.**

A milestone ends with **closeout** - the ledgers reconciled against the milestone's own commits, a summary the next milestone reads, and (in some cases when the trigger fires) the fourth role: the **refactorer** runs at milestone boundaries, after the verifier, when the tech-debt ledger crosses its threshold count or the milestone interval elapses - whichever comes first - asking "is the code maintainable?" under the strictest read-first bias guard in the kit. Lite Tier skips this process.

Four operating modes reuse that loop at different shapes: `greenfield` (build something new), `bug_fix` (reproduce, fix minimally, verify once), `audit` (review an existing codebase and produce findings, not code), and `research_publish` (synthesize sources into a paper and an illustrative app).

The gate line is 16 hard gates and 5 soft ones. Stage prompts are XML and validated against a published protocol (currently protocol v1.9), so a malformed stage cannot enter the loop. There are 5 schemas covering the stage kinds.

Once you're building, [STAGE-LOOP.md](sbak/STAGE-LOOP.md) covers how each session re-orients and how a stage actually runs.

</details>

<details>
<summary><strong>Where are the agents?</strong></summary>

They're roles, not files. The kit runs your coding assistant as four distinct agents - orchestrator, builder, verifier, refactorer - each a separate session with its own read list, its own permissions, and its own job: the builder writes the failing tests first, and a hook blocks it from touching implementation until a human approves them; the verifier starts blind - it structurally cannot see the builder's notes, and must catch every seeded defect before its findings count; the orchestrator plans and never edits code; the refactorer reads under the strictest bias guard.

One agent has a standing manual (the orchestrator). The rest are built per stage from shipped parts - a role file, a read list the hooks compose, and a stage prompt the orchestrator writes and a validator checks. No complete agent definitions ship because your assistant supplies the agent; the kit supplies the roles and the walls between them. What makes most multi-agent setups fragile is that the separation is a suggestion; here it's a hook that says no.

</details>

<details>
<summary><strong>Harnesses - what runs where</strong></summary>

| Host | What runs |
|---|---|
| **Claude Code** | Everything: session hooks, red-gate, role enforcement, the slash commands (`/stage`, `/verify`, `/refactor`, `/closeout`, `/on-track`, `/approve-red`, `/listen`, `/send`), the channel, plus the git-hook + CI layer. |
| **GitHub Copilot** | One copy step creates the auto-load shim ([QUICKSTART-COPILOT.md](sbak/QUICKSTART-COPILOT.md) §1); the git + CI enforcement is real, the session hooks, slash commands and channel don't run - you carry packets between windows by hand. The installer needs `claude`; use the ZIP path. |
| **Codex / others** | Untested - the git + CI layer is plain Node and should run; the session-layer enforcement will not. |

The real shape of that table: **picking a Claude model inside another host does not make it Claude Code.** The model changes; the harness doesn't - and the session hooks belong to the harness. In any other host besides Claude Code the framework still works: the roles, the red-first discipline, and every artifact are instructions the agent is asked to follow - but honor-system instead of mechanically enforced. Two layers stay mechanical in every host, because they sit below the session: the git hooks (pre-commit / pre-push validators) and CI run no matter what wrote the commit. If you have Claude Code installed, running `claude` in your editor's integrated terminal is the fully enforced path.

</details>

<details>
<summary><strong>The tiers</strong></summary>

Pick by the highest of complexity, time horizon, and audit needs. Re-tier whenever, by editing one file and logging the reason.

| Tier | For | Scaffold files | Approvals | Retrospective | Ledger | Review cost per stage |
|---|---|---|---|---|---|---|
| **Lite** | Under a week, low audit needs | 54 | per pull request | brief paragraph | changelog only | ~10 min |
| **Full** (default) | a second reader, an audit need, or a multi-week horizon | 123 | per stage | process + product | append-only advisory; CI-enforced when a risk trigger is declared | ~30 min |

Declaring a risk trigger at calibration arms CI enforcement of the append-only ledger and adds 4 files to the scaffold.

The generated project's verification floor runs in three lanes over one registry: `fast` on every push, `stage` at a stage boundary, `release` as the complete floor. Only the full floor is release evidence.

Details and every toggle: [FRAMEWORK-CONFIG.md](sbak/FRAMEWORK-CONFIG.md).

**The cost against a lighter loop is not measured on this release.** The trial that measured it ran on an earlier release, before the weight was cut; that result no longer describes the kit, and it is being re-run. The result will be published here.

</details>

<details>
<summary><strong>Already running the kit? The steady state</strong></summary>

Skip the bootstrap entirely: run in terminal `node scripts/set-mode.cjs orchestrator`, then `claude`, and tell the orchestrator what you want - *"Author the next milestone - \<your feature\>."* That one line is the steady state of the whole framework.

</details>

---

## Advanced topics

<details>
<summary><strong>What's in the box</strong></summary>

The ZIP - and the `sbak/` payload of this repository, which is the same set - is 214 files (the count and every row below are derived from the release manifest's assembled inventory, not hand-tallied):

| Directory | Files | What it is for you |
|---|---|---|
| `sbak/templates/` | 121 | Copied into your project by the bootstrap; never read here. |
| `sbak/prompts/` | 23 | The verifier's seeded-defect exam; runs itself. |
| `sbak/validators/` | 30 | Enforcement (the project-floor validators plus mode-specific and append-only checkers, `lib/`, and docs); CI runs it. |
| `sbak/scripts/` | 18 | You run 2–3, read none. |
| `sbak/` root docs + `sbak/bootstrap/` | 21 | The methodology spine, the bootstrap playbooks, and the topology image; you read none to start. |
| `CLAUDE.md` (ZIP root) | 1 | The agent's bootstrap instructions - auto-loaded, not for you. |

The installer, `sbak-install.cjs`, is a release asset beside the ZIP, not a file inside it. CI and release automation (`.github/`) live in this repository only - they are not part of the ZIP. Most of these files are the product: templates the bootstrap copies into your project, and validators that keep it honest. You read one file to start - this one. The whole kit is about 2 MiB.

</details>

<details>
<summary><strong>What's verified</strong></summary>

The CI badge above is not decoration. On every pull request and every push to main, this repository runs its own enforcement layer against itself (deterministic enforcement; it does not run the release verification lane):

- the stage-prompt schema check, over the shipped templates;
- an enumeration check proving every shipped validator is catalogued everywhere that claims to list them;
- the seeded-defect calibration set, checked in both directions: no fixture may carry a verdict token, and every fixture must have a complete sealed label the verifier never reads;
- a self-description check proving the numbers on these pages match the code they describe;
- the golden scaffold check - a template edit cannot silently change what a bootstrapped project receives;
- a bake harness that renders a real project and proves the inherited gates *fire* there: it plants a violation and requires the baked validator to reject it.

Release artifacts are built from a signed tag, not a working tree, and carry build provenance at SLSA Level 2 - the ZIP and the installer both. The same tag always produces the same archive hash. No human security audit is claimed.

</details>

<details>
<summary><strong>Install and download, in full</strong></summary>

**Recommended:** download `sbak-install.cjs` from the releases page into the target directory, start `claude`, type `sbak-install` - the script does the verification below for you and asks before writing.

**Manual:** download `sbak-v1.0.13-starter.zip` and its `.sha256` and verify before you unpack - the `.sha256` checksum, and stronger, `gh attestation verify sbak-v1.0.13-starter.zip -R kknipe2k/Software-Build-Assurance-Kit` (SLSA build-provenance attestation; an `HTTP 404` from it means the repository holds no attestation for that file, so it is not the asset the repository built). Run these from the folder the ZIP downloaded to, and replace `<projects-path>` with wherever you keep code:

macOS / Linux:

```
unzip sbak-v1.0.13-starter.zip -d <projects-path>/my-project && cd <projects-path>/my-project
git init
node sbak/templates/scripts/kit-update.cjs --adopt
CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP=1 claude --model opus
```

Windows (cmd):

```
mkdir <projects-path>\my-project
tar -xf sbak-v1.0.13-starter.zip -C <projects-path>\my-project
cd <projects-path>\my-project
git init
node sbak\templates\scripts\kit-update.cjs --adopt
set "CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP=1" && claude --model opus
```

Windows (PowerShell):

```
mkdir <projects-path>\my-project
tar -xf sbak-v1.0.13-starter.zip -C <projects-path>\my-project
cd <projects-path>\my-project
git init
node sbak\templates\scripts\kit-update.cjs --adopt
$env:CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP="1"; claude --model opus
```

(The `CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP` variable keeps Claude Code from stopping the kit's background channel watcher when memory runs low; it works only when set on the line that starts `claude`.)

The adopt step verifies itself by content, and its exit code is the contract: exit 0 means adoption COMPLETE and it prints exactly that, and the installer's `Done` line carries it on an install, while an upgrade prints its `Done` line only after it (deterministic enforcement); anything less exits non-zero and says why.

**Already have a project?** The installer hands you the blast-radius report before it writes. On the manual path, unzip the ZIP into that repo - the only collision is `CLAUDE.md` - then run the adopt step. The directory you run in is the directory that gets written to.

**Prefer to clone?** The clone alternate (same rule - give it a real home):

```
git clone https://github.com/kknipe2k/Software-Build-Assurance-Kit.git <projects-path>/my-project
cd <projects-path>/my-project
node sbak/templates/scripts/kit-update.cjs --adopt
CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP=1 claude --model opus
```

Windows: `set "CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP=1" && claude --model opus` in cmd, `$env:CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP="1"; claude --model opus` in PowerShell, in place of the last line.

One heads-up on that path: `origin` still points at the kit's repository until the bootstrap resets it at handoff - don't `git push` before then (it would target the kit, not your project). Detail: [QUICKSTART.md](sbak/QUICKSTART.md) §1.

Using GitHub Copilot in VS Code rather than Claude Code? Start at [QUICKSTART-COPILOT.md](sbak/QUICKSTART-COPILOT.md).

</details>

<details>
<summary><strong>The doc map - if you want the background</strong></summary>

The only file you should read before starting is this Readme - saying what you want to build does the rest. And you don't need to study the rest to proceed: **ask instead of reading**. The session you open has full visibility of the kit's docs and your repo - once your project is running, that session is the orchestrator - so any "what now / how do I / where is" question gets answered in-session, with the right doc quoted when it matters. The order below is for when you *want* the background:

1. **This README** - what the kit is, what it isn't, when not to use it.
2. **[example-receipt.html](example-receipt.html)** - what the output looks like on real work.
3. **[WHY-THIS-KIT.md](WHY-THIS-KIT.md)** - the costs and the evidence, both directions. Read it if you're deciding; skip it if you're sold.
4. **[QUICKSTART.md](sbak/QUICKSTART.md)** - get it running; its "Just get going" section is the whole start. On Copilot in VS Code instead, use: [QUICKSTART-COPILOT.md](sbak/QUICKSTART-COPILOT.md).
5. **[HOW-IT-WORKS.html](sbak/HOW-IT-WORKS.html)** - the visual overview.
6. **[STAGE-LOOP.md](sbak/STAGE-LOOP.md)** - once you're building: how each session re-orients and how a stage actually runs, step by step.

Everything else under [sbak/](sbak/) - [BUILD-PLAYBOOK.md](sbak/BUILD-PLAYBOOK.md), [FRAMEWORK-CONFIG.md](sbak/FRAMEWORK-CONFIG.md), [PROCESS-VALIDATION.md](sbak/PROCESS-VALIDATION.md), [STAGE-PROMPT-PROTOCOL.md](sbak/STAGE-PROMPT-PROTOCOL.md), [persistence-architecture.md](sbak/persistence-architecture.md) - is the methodology spine: **the agent's reading, not yours.** Dip in when a specific question sends you there (a toggle, a gate, a schema); no need to read them front to back.

</details>

---

---

## Feedback and issues

Development happens in a private repository and this is a published snapshot, so pull requests are not the model. **Issues are read and reviewed; no response time is promised.** Bug reports, false greens, and bootstrap failures are the most useful thing you can send. Read [CONTRIBUTING.md](CONTRIBUTING.md) before filing.

To report a security vulnerability, do not open an issue - see [SECURITY.md](SECURITY.md).

## License

MIT. Copyright (c) 2026 Kurt Knipe. See [LICENSE](LICENSE).
