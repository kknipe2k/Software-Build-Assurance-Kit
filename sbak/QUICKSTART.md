# QUICKSTART

>**This page covers the Claude Code path (the framework's primary target).**
>
>**Using GitHub Copilot in VS Code instead of Claude Code?** Read [`QUICKSTART-COPILOT.md`](QUICKSTART-COPILOT.md) instead.
>
> If you have never seen this framework before, this page is the shortest path from "I have the repo" to "the build loop is running." Task-focused, no methodology. For the *why*, read `README.md` or open `HOW-IT-WORKS.html`. For the *how the agent works*, the framework files are listed at the bottom.

## Just get going

In a hurry? One file, one word, then the kit drives **(you need Git, Node 22+, and Claude Code 2.1.295 or newer, for the install and every upgrade - §0)**:

1. Download `sbak-install.cjs` from the [releases page](https://github.com/kknipe2k/Software-Build-Assurance-Kit/releases) into the directory the kit should live in - a blank folder for a new project, or the root of an existing repo. The directory you run in is the directory that gets written to.
2. Start `claude` there and type `sbak-install`. The script verifies what it downloads, asks before it writes anything, arms the hooks, and prints `Done` (§1 has the full walk-through, including the manual ZIP path).
3. Stay in that window: Claude goes straight on in the same session. The line under `Done` tells you to switch back to auto mode (Shift+Tab); the scaffold step asks for Manual again before it writes `.claude/`.
4. Say what you want: *"fix a bug in this app"*, *"add CSV export to my app"*, *"build me a game"*, or just `go`. The kit works out the kind of work from your answer, derives the risk posture from the spec it writes with you, and shows the whole calibration as a single line to accept.

**Nothing leaves your machine until you explicitly say "push" or "open the PR"** - those are single, separate approvals near the end of a run (no pushes between stages; `git commit`/`git push` sit at "ask" on every permission-fence level, though a push run from inside an allow-listed command is not asked). Until then, everything is local.

**Don't study the docs - ask.** The session you just opened has full visibility of the kit's docs and your repo (once your project is running, that session is the orchestrator): any *"what now / how do I / where is"* question gets answered in-session, with the right doc quoted when it matters.

**Repo already running the kit? Just coming back from a fully closed session?** Skip the bootstrap entirely: `node scripts/set-mode.cjs orchestrator`, then `claude`, and tell the orchestrator what you want: *"Author the next milestone - \<your feature\>."* That one paste is the steady state of the whole framework.

The sections below unpack the same path in full - prerequisites, the install paths, what the kit works out for you, the loop.

---

## 0. Prerequisites

You need three things installed before anything below works, and a fourth is optional:

| Tool | Why | Check it's there |
|---|---|---|
| **Git** | To clone the kit and because the framework commits per stage | `git --version` |
| **Node.js 22+** | Claude Code requires it; the SessionStart hook and the validator are Node scripts. The floor is 22 rather than 18 because the test command this kit prescribes is a path-scoped glob (`node --test "tests/**/*.test.cjs"`), and glob positionals require Node 21 or newer - 22 is the lowest maintained line that runs it. CI pins 24 (Active LTS). | `node --version` |
| **Claude Code 2.1.295+** | This framework drives Claude Code. It is the CLI tool `claude` - *not* the claude.ai chat website. The kit's settings carry a field (`onFailure`) older releases may reject, so the install and every upgrade of the kit need 2.1.295 or newer; `node scripts/kit-update.cjs --ready` checks it. | `claude --version` |
| **gh** (optional) | Only for the release attestation: installed and signed in (`gh auth login`), it lets the installer check that the ZIP is the one the repository built. Without it the install goes ahead on the checksum alone, and the installer says which of the three it found (signed in, not found, found but not signed in) before it asks to download. | `gh auth status` |

If `claude` is missing, install Claude Code per the official instructions (typically `npm install -g @anthropic-ai/claude-code`, but follow the current official docs as the authoritative source). The web app at claude.ai/code can host the orchestrator session (see the "Two roles" section); build and verifier sessions run the fully enforced path in the terminal-launched CLI.

---

## 1. Get the kit

The kit comes three ways. **Most users: the installer** - one downloaded file, one command, every check done by a script. The release ZIP is the **manual fallback**, and `git clone` stays available as the **alternate** path (below).

### Install with sbak-install - recommended

Download ONE file from the [releases page](https://github.com/kknipe2k/Software-Build-Assurance-Kit/releases): `sbak-install.cjs` (attested with the release; its `.sha256` is beside it). Put it in the directory where the kit should live - a blank folder for a new project, or the root of an existing repo - start `claude` there, and type `sbak-install`:

```
sbak-install
```

That is the whole job. The script carries its own instructions; Claude reads them and runs it one step at a time. **Permissions:** the install writes `.claude/` and `.git`, which Claude Code never approves on its own; if your session is in auto mode, press Shift+Tab until the mode indicator reads Manual. The script downloads the release ZIP, verifies it, and creates the git repo if there is none and the folder is not inside another repository. It asks one thing at a time: first the download (it names the exact URL and where the ZIP will land, then shows you the checksum and attestation result), then the proceed - `OK to proceed? Type install, list, or no`, where `list` shows every file first; every question ends with the exact word to type, and the person types nothing else. On an existing repo the script hands Claude a blast-radius report (collisions, what the kit's files would sit next to, the detected stack, and the git hooks your repository already runs) to talk through with you before that proceed. If git already runs hooks of yours there, it asks one more question first: chain (yours run first, then the kit's checks, in this clone) or replace (yours stop running; the previous setting is recorded in `sbak/INSTALL.log`). Nothing is written before your word, your git configuration included; the ZIP lands in `.sbak-install/` inside the folder (removed after a successful install) and a plain-text install log at `sbak/INSTALL.log`, versioned with the kit. Running the script by hand at a terminal does nothing but tell you to start claude here. **Upgrading** an installed kit is the same command: the report becomes an upgrade report (installed vs pinned version, what changes under `sbak/`), then a single proceed question - `OK to upgrade? Type upgrade, list, or no` - and nothing is written before you type `upgrade`. `sbak/` and the live kit files refresh; files you changed are kept and named; live kit files the new release no longer ships are retired, an edited one kept and named; the upgrade ends on the readiness block (the one below, at the end of bootstrap), one line per check and one next command; your pre-commit hook and `verify-local` are placed from the new release with your fills read back from your own copies (the prior bytes archived under `.claude/floor.archive/`), so the commit the upgrade asks for passes your own pre-commit, and a copy you edited beyond its fills is left as it is and named, with its two doors (deterministic enforcement); any generated CI workflow stays at the version it was installed at: commit the upgrade, then run `node scripts/kit-update.cjs --migrate`, which shows the change file by file and writes nothing until you re-run it with `--apply-all`; it merges each file left at the installed version three ways and keeps your fills (deterministic enforcement). Where your own edit sits in or beside a line the release changed, that file is written with conflict markers and the kit pin stays: resolve them, keeping what you want from both sides (your judgment), and commit, together with `.claude/kit-migrate.json`, the record the run wrote; re-run, and a file you resolved is kept as you committed it for this upgrade; once no file is left with markers the pin rises, which removes the record (deterministic enforcement). The other two exits: move your edit away from the lines the release changed, or mark the file `INTENTIONAL DIVERGENCE` near its top to keep it and stop receiving its fixes. A kit file that is not bootstrap-filled is never merged: one you changed is kept whole, or taken whole with `--release`. If you changed a file inside `sbak/` itself, the upgrade stops and names it before anything is written: mark it `INTENTIONAL DIVERGENCE` near its top to keep it, or put it back. The previous version stays in git history. The script pins the release it installs: the published installer refuses any flag that would change the release or its checksum, and an installer older than the installed kit refuses to downgrade it (deterministic enforcement). It verifies the ZIP's checksum and its attestation. It never writes through a symbolic link: a `CLAUDE.md`, or a folder it writes into, that is a link stops the install before any kit file is written, naming the link and where it points, and an upgrade keeps a linked `CLAUDE.md` as it is (deterministic enforcement). Inside another repository's folder, a monorepo package for instance, it stops and names that repository; it never creates a repository inside another (deterministic enforcement). The report lists every file and folder it leaves at the repository root, the line-ending rule `.gitattributes` among them. It then runs the adopt step, so the hooks are live when it prints `Done`, and the `Done` line names any hooks of yours it chained or replaced. Stay in this window: Claude reads the kit's `CLAUDE.md` and asks what you want to build in the same session, and the line under `Done` tells you to switch back to auto mode (Shift+Tab) until the scaffold step asks for Manual again.

The attestation result is one of four:

- **verified** - `gh attestation verify` confirmed the repository built this ZIP.
- **unavailable** - `gh` is not installed, so the checksum alone stands; the install goes on.
- **could not run** - `gh` is there but failed (not signed in, no network). You get one retry, then type `checksum only` to go on without it.
- **REJECTED** - the asset is not the one the repository built. Nothing is installed, and only `re-download` or `abort` continue.

### Download the release ZIP - the manual fallback

Each release ships one asset named `sbak-<version>-starter.zip` plus its `.sha256`. Get the current one - `sbak-v1.0.13-starter.zip` - from the [releases page](https://github.com/kknipe2k/Software-Build-Assurance-Kit/releases), and **verify before you unpack**:

- **Checksum, macOS / Linux:** `sha256sum -c sbak-v1.0.13-starter.zip.sha256` (or compare `sha256sum sbak-v1.0.13-starter.zip` against the published value).
- **Checksum, Windows (cmd or PowerShell):** `certutil -hashfile sbak-v1.0.13-starter.zip SHA256`, then compare the printed hash against the published value.
- **Build attestation (stronger, optional):** `gh attestation verify sbak-v1.0.13-starter.zip -R kknipe2k/Software-Build-Assurance-Kit` - confirms the ZIP was built by this repo's release workflow (SLSA build provenance). An `HTTP 404` from it means the repository holds no attestation for that file: it is not the asset the repository built.

**What the unzip lands:** one root file, `CLAUDE.md`, and one kit directory, `sbak/` (everything else lives inside it). The adopt step then adds `.claude/`, `.githooks/` and `scripts/` at the root, and the installer also writes a root `.gitattributes` where the repository has none, listed in its report before anything is written. On an existing repository the installer asks before it replaces a `CLAUDE.md` of yours (overwrite, combine or no; your word is human authorization), and adopt keeps any file of yours at its paths and names it (deterministic enforcement).

**Copy is not install.** Unzip alone lands no `.claude/`, so the session would run unhooked. The `adopt` step installs and verifies the live hook layer.

**New repo** - the full sequence. Run it from the folder the ZIP downloaded to (usually `Downloads`), and replace `<projects-path>` with wherever you keep code - the point is that the project gets a real home, not `Downloads`. The project name (`my-project`) is yours to change too.

macOS / Linux:

```
unzip sbak-v1.0.13-starter.zip -d <projects-path>/my-project
cd <projects-path>/my-project
git init
node sbak/templates/scripts/kit-update.cjs --adopt
CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP=1 claude --model opus
```

Windows (cmd):

```
mkdir "<projects-path>\my-project"
tar -xf sbak-v1.0.13-starter.zip -C "<projects-path>\my-project"
cd "<projects-path>\my-project"
git init
node sbak\templates\scripts\kit-update.cjs --adopt
set "CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP=1" && claude --model opus
```

Windows (PowerShell):

```
mkdir "<projects-path>\my-project"
tar -xf sbak-v1.0.13-starter.zip -C "<projects-path>\my-project"
cd "<projects-path>\my-project"
git init
node sbak\templates\scripts\kit-update.cjs --adopt
$env:CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP="1"; claude --model opus
```

(The `CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP` variable keeps Claude Code from stopping the kit's background channel watcher when memory runs low; it works only when set on the line that starts `claude`.)

(Already unpacked into `Downloads` before reading this? The project folder is self-contained - move the whole folder to its real home and carry on; nothing inside it breaks.)

**Existing repo with no `CLAUDE.md`:** unzip into the repo, run the same adopt command, then start `claude`. If git already runs hooks of yours there (a `core.hooksPath`, hooks in `.git/hooks/`, a user-level or system hooks path, or your own `.githooks/pre-commit`), adopt names them, changes nothing in your git configuration and exits 1: re-run it with `--hooks chain` (yours run first, then the kit's checks, in this clone) or `--hooks replace` (yours stop running; the previous setting stays in git config as `sbak.hooksReplaced`). In a linked worktree adopt leaves the shared setting alone: run it from the main checkout. Until the bootstrap ends, the kit's pre-commit refuses every commit in the repository, yours included: the bootstrap fills it and places the validators it runs (deterministic enforcement); the installer's report and its `Done` line say so.

**Existing repo with a `CLAUDE.md` of its own** (committed or not): install with `sbak-install` (above), not the unzip. It asks first: on `combine` it keeps your file byte for byte and adds one import line (your word, human authorization; the combine itself, deterministic enforcement), and it stops on a `CLAUDE.md` that is a link (deterministic enforcement). An unzip there either replaces your file (`unzip` asks first; on Windows `tar -xf` replaces it silently, and an uncommitted one cannot be recovered) or, if you decline, leaves the kit's instructions loading nowhere (observed evidence).

**Order matters:** `git init` must come before `adopt`. Skip it and adopt exits 1, prints `ADOPTION INCOMPLETE`, names the control (`MISSING: Git hook activation (core.hooksPath)`), and prints the fix (`repair: git init`). Run the printed repair, then re-run adopt.

**The adopt step verifies itself, and its exit code is the contract:**

- **Exit 0 means adoption COMPLETE** - every required enforcement layer is active (the kit's own Git hooks armed via `core.hooksPath`, with yours chained when you chose that, no destination refused, no incomplete settings merge), read by content: the kit's hooks are compared with the installed release (your project's fills read as the kit's; an earlier release's copy is the migration's to merge), and every file this project's tier requires is present (before the bootstrap no validator is required, and the bootstrap places them; while a migration is pending, a file new since your kit pin waits for it) - and it prints exactly that (deterministic enforcement).
- **Exit 1 means `ADOPTION INCOMPLETE`** - the missing control is named on a `MISSING:` line, with a `repair:` command that runs as printed.
- **Exit 2 is a usage or fail-closed refusal.**
- An incomplete install cannot silently look complete: adopt names a required file that is absent, or a git hook that is not the kit's by content, with the repair that restores it; run the printed repair, then re-run `--adopt` - re-running is always safe; a clean re-run changes nothing.

**First-session heads-up:** the kit's permission `allow` entries are inert until you accept the workspace trust dialog - an opening "Ignoring permissions.allow entries" line in the claude CLI is the host talking, not the kit (`ask` prompts and the `deny` floor still work pre-trust).

### Clone the repo - the alternate path

`git clone` creates the target directory. Don't pre-create it. From the parent dir where the project should live:

```
git clone https://github.com/kknipe2k/Software-Build-Assurance-Kit.git my-project
cd my-project
node sbak/templates/scripts/kit-update.cjs --adopt
CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP=1 claude --model opus
```

Windows: `set "CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP=1" && claude --model opus` in cmd, `$env:CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP="1"; claude --model opus` in PowerShell, in place of the last line.

The cloned directory becomes your project root. The adopt step is not optional on the clone path either: `core.hooksPath` is local Git configuration and does not travel with a clone, so a fresh clone's git hooks stay unarmed until adopt arms and verifies them (the same exit-code contract as the ZIP path).

> **Windows line endings (pre-existing clones only).** A fresh clone is healed by the kit's shipped `.gitattributes` - nothing to do. A clone taken before that file shipped can hold CRLF working copies that fail the kit's byte-exact checks. Easiest fix: take a fresh clone. To repair in place instead - **destructive precondition: a clean tree only (`git status` shows no changes); any uncommitted work is lost** - run `git reset --hard HEAD && git add --renormalize .`. Never run a bare `git add --renormalize .` on a dirty tree.

> **Heads-up on the git remote:**
>- Because you cloned from the kit, `origin` still points at the kit's repo. Don't `git push` yet - it would target the kit, not your project. The bootstrap resets this at handoff (Phase 5) and asks where your project should live (local-only / your own GitHub repo / create a new one). If you want to set it yourself first: `git remote remove origin`.
>- If your repo has same-named root files as the kit, rename or move them before copying the clone in.

---

## 2. First run

After `sbak-install` you are already here: stay in that window and answer Claude's question. For the manual ZIP path or a clone, start Claude in the project folder:

```
cd my-project
CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP=1 claude --model opus
```

Windows: `set "CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP=1" && claude --model opus` in cmd, `$env:CLAUDE_CODE_DISABLE_BG_SHELL_PRESSURE_REAP="1"; claude --model opus` in PowerShell, in place of the last line.

**The kit's `CLAUDE.md` auto-loads, but the CLI waits for you to speak first.** Type anything - `go` works, or state what you want.

What you should see next:

1. **First response:** Claude echoes the read-first stamp - one line naming the session's role and its reading list - and asks what you want to build. The install session has no stamp (the hooks arrived after it started), so there you get just the question.
2. **Then:** discovery and the spec follow. The acceptance line (`Full / <mode> / risk triggers: <list> [type accept; a mode word or trigger token corrects it]`) appears once the spec lands, derived from it by script. Type `accept` to accept it, or type a correction.

If you do not see this sequence, jump to Troubleshooting.

---

## 3. What the kit works out for you

You calibrate nothing by hand. From your answer and the spec it writes with you, the kit derives the three values that shape the run and shows them on the acceptance line:

| Derived | From | On the line as |
|---|---|---|
| The kind of work | your first answer - greenfield, bug_fix, research_publish or audit | the mode; say a mode word to correct it |
| The assurance level | Full, the default | the tier |
| Risky surfaces | the spec, read against the six risk triggers (destructive data ops, archives, untrusted writes, credentials, untrusted HTML, installers) | the trigger list; each one raises verification on that surface |

**Everything else is derived and confirmed back to you in plain English.** Deliverable type, where tests run, review cadence, validator severity - each derived value arrives with a one-line why and an invitation to correct it.

You can change any of these later - see `FRAMEWORK-CONFIG.md` §7.

**The deliverable type is the branch point that decides which gates apply** - it changes *what* the framework verifies, not how much ceremony:

- **Web/UI** triggers a design brief (`docs/design.md`) authored before any UI code, plus browser-load and design-conformance verification passes.
- **Library** adds an API-surface contract.
- **Service** adds endpoint contracts.
- **CLI** adds command-surface checks.

---

## 4. Describe what you want to build

**A paragraph may be enough - but a more detailed description will get better results.** Claude runs bootstrap in order:

1. Discovery questions - depth depends on tier.
2. A spec. At the bootstrap commit it is frozen as the original (`spec/project-spec.md`, the record of what was first agreed), and a live copy (`spec/live-spec.md`) becomes the only spec that changes: the commit floor refuses an edit of the original, and a live spec the hash chain from the original does not reach (deterministic enforcement). Before the freeze, a fresh-context session challenges the draft spec against your discovery answers, its findings recorded with your sign-off and a second person's where you have one, or the words "no second person" (the kit records the text and does not check who signed).
3. **Web/UI only:** a design discovery interview and the `docs/design.md` brief.
4. A milestone plan.
5. Scaffold files - 54 for Lite, 123 for Full (counts derived from this release's scaffold set; a declared risk trigger adds 4).

**Each phase surfaces for your approval** per the `pre_write_surface` toggle. The default: the spec and the milestone plan surface before they are written; the scaffold and Phase docs are written directly and surfaced for post-write review.

**Before any disk write, Claude states the blast radius** - "I'll create about N files across `.claude/`, `.githooks/`, `scripts/`, `docs/`, `.github/`, plus root files" - so you consent to the footprint up front.

At the end of bootstrap:

- The kit's `CLAUDE.md` is **replaced** by your project's own `CLAUDE.md`.
- The `origin` remote is reset - it pointed at the kit; you choose local-only, your own repo, or `gh repo create`.
- The bootstrap commit lands, and `node scripts/kit-update.cjs --ready` prints the readiness block below: one line per check, then the READY line.
- Bootstrap is done. The build loop begins.

```
modules: <n> kit scripts present (every scripts/*.cjs and scripts/lib/*.cjs the release's payload map names)
state: project (the project files are present; no stage open)
config: every placeholder in project-config.md is filled
documents: docs/identity.md, docs/scope.md and docs/outcome-challenge.md carry none of their templates' placeholders (docs/outcome-challenge.md read to "C. Outcome drives (at verification)": parts C and D are filled at verification, not read), and spec/project-spec.md frozen at <sha>; its status is not read
wiring: .claude/settings.json registers the kit's <n> hook registrations with their matchers, the red gate's onFailure block and the session hooks, every hook script a node command names under .claude/, scripts/ or validators/ is present (other commands are not resolved), and neither it nor .claude/settings.local.json sets disableAllHooks to anything but false (user, managed and command-line settings are not read: a session started with disableAllHooks true at user or command-line level, with --setting-sources that leaves out project, or with --bare runs with no project hooks, and this row cannot see it)
hooks: core.hooksPath reads .githooks; .githooks/pre-commit and .githooks/pre-push are regular, executable, runnable files, both the installed release's by content (this project's fills read as the kit's)
read-first: the read-first lists pass the hook's own --check
cli: claude <installed> (floor 2.1.295)
payload: <n> files verified against sbak/release-manifest.json
managed: <n> managed files are the installed release's by content (v<version>; the git hooks on the hooks row), <m> filled with this project's fills, 0 unfilled tokens, <k> not rendered by this project's tier or toggles
smoke: scripts/smoke-project.cjs passed <n> checks (<k> visible skips) in <s> s: each present hook and validator fired on its fixtures, and the pre-commit refused an assertion-free test
HEAD: <sha> (the bootstrap commit has landed)
tree: clean, ignoring .claude/channel/ (the channel's own logs, cursors and markers)
migration: none pending (kit_version v<version> is this kit's version)
READY. Project committed at <sha>. Next: open a fresh terminal as the orchestrator.
```

A failing check prints `NOT READY: <check> - <reason>` in its place, and the last line becomes `NOT READY: <k> of <n> rows. Next: <the one command that repairs the first>`. While an upgrade's migration is pending, that command is the migration, `--migrate`, through the script that can run it.

Readiness reads this project's own files and runs this project's mini-smoke: every kit file it manages is compared by content with the installed release, but a file the installed release does not list is not compared, and a setting outside the project (a user-level setting, a command-line flag) is not read (deterministic enforcement over the project's files only). It asks the git on its own PATH whether each git hook can start (a git older than 2.36, which has no `git hook run`, is judged by the hook's bytes on Linux and macOS and cannot be judged on Windows), so run it from the shell you commit from; a commit from another shell or tool, whose git or PATH differs, is not judged. The mini-smoke shows the kit's hooks and validators fire on its own fixtures; it does not run your project's tests.

### Important: the two terminals, and the channel between them

Before the build begins, Claude leads you through opening a **2nd Terminal** - this will house the build/verify agents. **The Orchestrator terminal 1 remains open through the entire build process**; in terminal 2 the build or verifier session is closed at the end of each stage, then reopened with a fresh session for the next.

The two terminals talk over **the channel** - an append-only log inside your repository. Stage packets (the stage opening, the plan, the red-stop, the stage-end, the verdicts) are picked up automatically in both directions, so you are not carrying blocks between windows. The verifier and refactor sessions use it too. The orchestrator works in the main checkout; the builder, verifier and refactor sessions run in one builder-side worktree, and the roles rotate through it, because the channel needs exactly one builder tree. **Approvals are never automated:** the red release and the commit approval are yours: the red release is your click on its prompt in the build window, or the release command in your own terminal (human authorization), and `/send --approval` carries the orchestrator's verdict to it. Any permission prompt on record from the last two minutes counts as the click, not only the release's own (observed evidence). These are a bar-raise, not a wall: a program the agent wrote that an allow-listed command runs, and a program on your account outside the session, are outside every ask rule and hook. Every turn in either terminal ends by saying what it moved to the channel and whether that session is still listening, so silence never has to be guessed at.

The channel starts at this split. Until then - the bootstrap session, and the first handoff into terminal 2 - anything that has to move between windows moves by hand.

## 5. Run the build loop

This is the operational part the visual overview doesn't spell out.

Each stage runs as its own agent: a fresh session in an enforced role.

**Each stage is a fresh Claude session.** Context is cleared between stages on purpose. At session start a hook prints a short stamp naming the session's role and its reading list; the files themselves are read at the moment a step needs them, and each read is recorded - so a stage cannot open its red gate on reads that never happened.

---

For **Lite tier**: just open a fresh session and say *"let's start M01."* Work from the markdown task list in `docs/build-prompts/M01-*.md`.

---

For **Full tier** - the **three-gate per-stage loop**:

1. Open a fresh Claude session in the project (`claude`, or `/clear` in an existing one - both work; `STAGE-LOOP.md` is the home doctrine for the difference).
2. **Verify the hook fired:** Claude's first response should include a line like `[read-first stamp] role=work, op=greenfield, loaded N of M files (M on the manifest, read at their when:), 0 skipped`. If it doesn't, jump to Troubleshooting - orientation didn't load and the stage is unreliable.
3. **Run the stage.** In the orchestrator's terminal, `/listen` puts that session on the stage first (a stage opens only while the orchestrator is listening - a recent prompt in its window does not count); the orchestrator sends its blocks on its own, and `/send --approval` carries the orchestrator's RED verdict across. Then, easiest: type `/stage M01 A` in the build terminal - the slash command (installed at Full) reads the Phase doc, extracts the matching `### A.5 CLI Prompt` block, and runs it. No paste. (`/verify M01`, `/refactor M01` and `/closeout M01` work the same way, and `/on-track` checks the work against the backlog whenever you want it.)
   - *Or* paste by hand: open `docs/build-prompts/M01-<title>.md`, find `### A.5 CLI Prompt`, copy the fenced ` ```xml ` block, paste it in.
4. **Gate 1 - plan approval.** Claude states its deliverable + test plan, and the packet travels the channel to the orchestrator. You adjudicate what the orchestrator surfaces; the orchestrator sends its approval to the build terminal itself.
5. **Gate 2 - red-stop.** Claude writes the failing tests, confirms they fail for the right reason, then **stops and surfaces the test files for your review** before implementing to green (a bar-raise, not a wall: the hook judges the agent's edit tools and the shell commands it can read, and a program the agent writes that an allow-listed command runs is outside it). The red-stop packet reaches the orchestrator over the channel; you adjudicate the test design there, then release the gate or send it back.
   - This catches shallow or wrong-contract tests at the cheapest moment - especially valuable on weaker models. There is no per-project switch for this gate: the red gate's hook refuses the implementation edit until the approval, and `red_review` in `project-config.md` is read by no script.
   - **The release rides the orchestrator's verdict packet.** It ends with this explicit line: `RED-RELEASE: approved - builder, run node scripts/approve-red.cjs --stage <id> --release-seq <n>`
   - Claude acts only on that line. Approval language without it **is not a release** - Claude stops and tells you `/approve-red` is required. Enter `/approve-red` slash command in the terminal to invoke.
6. **Gate 3 - stage-end.** Claude implements to green, runs gates, fills a retrospective, and the stage-end packet travels the channel to the orchestrator for adjudication with you:
   - The surface: diff, gate results, retrospective, draft commit message. It says *"I will not commit until you approve."*
   - The retrospective includes a required **user friction stamp** you fill yourself: `verdict:` pass or fail, plus an optional sentence - the independent check on the agent's self-grade. Default is pass; an explicit fail forces the Friction-heavy outcome.
   - The stamp slot is enforced by a pre-commit validator - an empty stamp fails the commit.
7. **Review.** Your stamp word is the commit word, and the orchestrator commits on it. Do **not** expect it to commit before you approve - gate G1, the framework's single most important rule. If it ever commits without approval, that's a bug; surface it.
8. **Open a fresh session for the next stage.** Repeat through the stages, the last stages after the main build stages (A, B, C, ...) follow - **each will execute in a fresh build session in terminal 2, on the same channel, and will be guided by the orchestrator in terminal 1**:
   - The **Verifier**: `/verify M01` in a verifier session - set `node scripts/set-mode.cjs verifier` first; the UserPromptSubmit hook blocks mode mismatches.
   - The **Refactor** check when its trigger fires - at milestone boundaries, when the tech-debt count crosses its threshold or the milestone interval elapses, whichever comes first, always after the Verifier; Lite skips it (`/refactor M01` in a refactor session - `node scripts/set-mode.cjs refactor`).
   - **Closeout**: `/closeout M01` - surfaces the explicit *continue / ship v1 here / pause to re-tier* choice. This closes the milestone.
   - Then the milestone PR.

### When a requirement changes

The original spec never changes; the live spec changes one recorded step at a time.

1. Copy `prompts/SPEC-CHANGE-TEMPLATE.md` to `spec/changes/NNNN-<slug>.md` (the next four-digit number) and fill it: the milestone that implements the change, the requirement ids and assumptions it touches, the five fields, and your approval line.
2. Edit `spec/live-spec.md` to the updated contract.
3. Run `node validators/validate-spec-chain.cjs --change spec/changes/NNNN-<slug>.md`: it checks the fields and writes the live spec's sha256 before and after into the change file and the link into `spec/spec-chain.json`.
4. Commit the live spec, the change file and the chain together. The commit floor refuses a live-spec edit with no change file in the same commit, and a change whose hashes do not chain (deterministic enforcement). Your approval line is recorded as the text you typed; the kit does not check who typed it.

The stage that implements the change names the change file's tests in its RED, and the milestone's closeout lists the change with its ids, tests and approval line, or says "no requirement changed".

---

## Two roles - orchestrator + build (Full)

At Full tier the agent runs as **two distinct session types**, never sharing a session:

- **Orchestrator** - authors Phase docs / ADRs, adjudicates the build's surfaces, routes Verifier findings, runs PR/merge. Governed by `ORCHESTRATOR.md`.
- **Build** - executes one stage from a pasted §X.5 prompt. Governed by `CLAUDE.md` + the stage prompt; never reads `ORCHESTRATOR.md`.

**You are the decision-maker, not the courier** - the channel carries the packets both ways. You adjudicate what the orchestrator surfaces, release each gate with your own keystroke, and run any live testing it directs. Only one role acts at a time.

How to host the two roles (`ORCHESTRATOR.md` §1 has the full table):

- **Recommended - two CLIs + git worktrees, one machine.** From the repo root: `node scripts/set-mode.cjs --split <milestone-branch>` (it creates `../<project>-build-wt` fail-closed and prints the launch block). Run the **build** with `claude` inside `../<project>-build-wt`; run the **orchestrator** with `claude` in the main checkout. Shared `.git`, isolated working trees, no cross-machine drift.
  **`worktree-after-first-commit`:** bootstrap ends with its own commit - the bootstrap commit is the project's first commit - so the split works as soon as bootstrap closes, and the orchestrator walks you through it on its first turn. Only a repo with no commit at all (never bootstrapped) has to wait: there the split refuses, so use "two CLIs, same directory" (below) until its first commit lands, then create the worktree and move the build session into it.
- **Web orchestrator + local CLI build** - valid only if the build genuinely runs on a separate machine; then the cross-machine pre-flight in `ORCHESTRATOR.md §3` is mandatory.
- **Two CLIs, same directory** - simplest; fine because you serialize the two roles.

**Set the session's role before opening it:**

- `node scripts/set-mode.cjs orchestrator` for an orchestration session.
- `node scripts/set-mode.cjs work` for a build session - deleting the `.claude/role` file works too.
- The SessionStart hook loads the matching read-first list, and the agent echoes `[read-first stamp] role=<role>` so you can confirm.
- A second hook (UserPromptSubmit) blocks a pasted stage prompt whose mode disagrees with `.claude/role`. If you forget to switch modes, you get a clear error instead of a verifier reading retrospectives it shouldn't.

**Run the orchestrator as terminal-launched `claude` or on claude.ai/code - not a chat panel.**

- The orchestrator is a *long-lived* session: it holds the why-of-decisions across many stages. `claude --resume` gives it durable continuity across days; a chat panel does not persist reliably across restarts.
- **Build and verifier sessions are the opposite - always fresh per stage.** Close and re-run `claude`; do not reuse. The fresh-context bias guard only holds if each build or verifier session actually starts clean.

At **Lite tier** the two roles collapse into one session - there is no separate orchestrator and `ORCHESTRATOR.md` is not generated.

---

## 6. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Claude's first response ignores the kit - no stamp, no ask about what you want to build | `CLAUDE.md` didn't auto-load | Confirm you ran `claude` from the project root (where `CLAUDE.md` is). Confirm Claude Code reads `CLAUDE.md` (it does by default). |
| The session you installed from shows no `[read-first stamp]` | That session started before the kit's hooks existed | Keep going: stay in that window. The install is complete, and every session after it shows the stamp. |
| No `[read-first stamp]` line in a session | SessionStart hook didn't fire: the session was started with `disableAllHooks` true (your user settings, or `--settings`), with `--setting-sources` leaving out `project`, or with `--bare`, or the project's hook entry is missing | Open a session without those settings. Run `/hooks` in Claude Code - the SessionStart entry should be listed. If not, validate `.claude/settings.json` is valid JSON. Confirm `node` is on PATH (`node --version`). |
| `git clone` says destination not empty | Target dir exists with files | `git clone` creates the directory - don't pre-create it. Pick a new name or clone to a fresh path. |
| Agent committed without asking | G1 violation - should never happen | Surface it immediately. Check `git log`. The framework's most important guarantee failed; investigate before continuing. |
| Adopt printed `ADOPTION INCOMPLETE` (exit 1) | A required control is not active - the output names it on a `MISSING:` line | Run the printed `repair:` command exactly as printed (e.g. `repair: git init` when adopt ran before the repo was initialized), then re-run adopt as the output instructs: `node scripts/kit-update.cjs --adopt` (adopt has already installed that copy). Re-running is always safe; a clean re-run changes nothing. |
| Bootstrap stopped partway | Aborted or errored mid-phase | Re-run `claude`. The bootstrap detects partial state (spec exists but no scaffold, etc.) and offers to resume from the right phase rather than restart. |
| CI failing on `validate-stage-prompts` | A Phase doc's XML drifted from the schema | Run `node validators/validate-stage-prompts.cjs --all` locally for line-pointed errors. See `validators/README.md`. |
| `node` missing - `node: command not found` (macOS / Linux); `'node' is not recognized as an internal or external command` (Windows cmd); `The term 'node' is not recognized` (Windows PowerShell) | Node not on PATH | Install Node.js, reopen the terminal, `node --version`. Claude Code needs it anyway. |

---

## 7. Where everything is - the file map

Read these when you need them. You do **not** need to read them all up front; the SessionStart hook loads the right subset per session.

> **Where you are:** in an unzipped install the files in this map live inside `sbak/`, with two exceptions: `CLAUDE.md` sits at the repo root, one level up from this file; `README.md` is the public repo's front page, not packed into the ZIP. Paths below are relative to `sbak/` inside the ZIP; rows under `templates/` are copied or rendered into your project by the bootstrap.

### Start here

| File | Read it for |
|---|---|
| `QUICKSTART.md` (this file) | The shortest path to a running build loop |
| `HOW-IT-WORKS.html` | Visual overview - open in a browser; good for explaining to others |
| `README.md` | Full prose overview: what it is, tiers, what's in the box, when to use which tier. Lives at the public repo root (the repo's front page), not inside `sbak/`; the ZIP does not pack it. |

### The methodology (framework-level references - immutable except via ADR)

| File | Read it for |
|---|---|
| `BUILD-PLAYBOOK.md` | The methodology. Part 0 = tier model. §3 = the per-stage loop. §3.4 = the Verifier. §4 = discipline, gates, retrospectives. |
| `FRAMEWORK-CONFIG.md` | The dial: 2 tiers, every toggle, the re-tier protocol, per-tier overhead estimates |
| `persistence-architecture.md` | The 5-layer memory model - where each artifact lives, who reads/writes when, the mutability matrix |
| `STAGE-PROMPT-PROTOCOL.md` | The XML schema for the stage prompts you paste each stage (5 schemas: work / verifier / refactor / closeout / audit-pass) |
| `PROCESS-VALIDATION.md` | The scoring framework - three axes, hard + soft gates (G1–G16), outcome matrix, tier-conditional retrospective shape |

### The entry point + the calibration

| File | Read it for |
|---|---|
| `CLAUDE.md` | The bootstrap orchestration. Auto-loaded on first session; replaced by your project's own at end of bootstrap. You normally don't edit this. |
| `templates/PROJECT-CLAUDE.md` | What `CLAUDE.md` becomes after bootstrap - your project's standing execution rules (read by both session types) |
| `templates/ORCHESTRATOR.md` | The orchestration operating manual - installed as `ORCHESTRATOR.md` at Full. Decision index for authoring / adjudication / routing + topology table + consultation protocol + pushback authority. Build sessions ignore it. |
| `templates/SPEC-TYPE-SECTIONS.md` | Per-deliverable-type contract section appended to the spec (cli command surface / library API surface / service endpoint contracts / web design.md pointer + visual acceptance) |
| `templates/DESIGN-DISCOVERY-INTERVIEW.md` | Used only when `deliverable_type: web` - the Phase 1.5 interview script (Path A imports from Claude Design; B1 from-scratch; B2 from community template) |
| `templates/design.md` | The 9-section `docs/design.md` brief (visual theme / color tokens / typography / components / layout / depth / do's-don'ts / responsive / agent prompt guide) - generated for web/UI projects, read before any UI code |

### Enforcement

| File | Read it for |
|---|---|
| `validators/validate-stage-prompts.cjs` | XML schema validator for Phase docs. Runs at pre-commit + CI. Warns when a Phase doc exceeds 600 lines. |
| `validators/validate-retrospective.cjs` | User friction-stamp gate (Full). Pre-commit fails on an empty/placeholder stamp in a staged retrospective (`verdict:` pass or fail); an explicit fail is accepted with an advisory NOTE that the outcome is forced to Friction-heavy. |
| `validators/README.md` | Validator usage + combined pre-commit recipe |
| `templates/scripts/verify-local.cjs` | The one local verification entrypoint (pre-push + CI), rendered into your project by the bootstrap. It runs in three lanes over one registry: `fast` on every push, `stage` at a stage boundary, `release` the complete floor and the only release evidence. On the kit's own tree the `fast` lane measured 117.5 s and the `release` lane 1277.6 s (win32, at the M30 closeout), and it prints per-phase elapsed seconds. Size any wrapping tool's command budget *above* the release lane (a 120 s default timeout kills it mid-run; fixture work is sandbox-confined, so re-run the push). A generated project runs its own, far smaller floor. |
| `scripts/lib/sandbox.cjs` | The fixture-confinement primitive: sandbox roots, fail-closed path guard, pinned fixture git env - why an interrupted or worktree-orchestrated suite run cannot mutate the repo it lives in. |
| `templates/scripts/build-receipts.cjs` | Build receipts, rendered into your project by the bootstrap: normal sessions leave local event ledgers under `.claude/receipts/`; `render` turns them + committed history into a deterministic JSON/HTML/MD report under `reports/` - gitignored as a default, not a wall (negate the entry to track a report deliberately); `--check` is the release preflight. |
| `templates/dot-github/workflows/validate-stage-prompts.yml` | CI workflow installed into the project |
| `templates/dot-claude/hooks/session-start-read-first.cjs` | The SessionStart hook - auto-loads the mode-aware read-first list + emits the `[read-first stamp]` |
| `templates/dot-claude/hooks/user-prompt-submit-mode-check.cjs` | The 3-brain enforcement hook - blocks a stage prompt pasted into a session whose `.claude/role` doesn't match the prompt's declared mode |
| `templates/dot-claude/commands/{stage,verify,refactor,on-track,listen}.md` and `templates/dot-claude/skills/{approve-red,send,closeout}/SKILL.md` | The slash commands installed at Full: `/stage M01 A`, `/verify M01`, `/refactor M01` and `/closeout M01` read the Phase doc and run the matching block (no XML paste); `/on-track` checks the work against the backlog; `/approve-red` is your release of the red gate; `/listen` and `/send` are the orchestrator's two ends of the channel. `/approve-red`, `/send` and `/closeout` are skills only you can run - Claude cannot invoke them on its own |
| `templates/dot-claude/README.md` | What's in `.claude/` and mode-aware loading (stays here; the install copies the files it describes into `.claude/`, not the README) |

## 8. The one rule that never changes

In every tier, every mode, every session: **the agent does not commit without your explicit approval.** If that ever breaks, stop and investigate - it is the guarantee the entire framework rests on.
