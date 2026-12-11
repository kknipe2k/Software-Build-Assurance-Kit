#!/usr/bin/env node
// @kit-version 1.0.13
// scripts/lib/read-ledger.cjs
//   (kit source of truth: templates/scripts/lib/read-ledger.cjs)
//
// The READ LEDGER (M30.G, lazy orientation) - the mechanical consumption check that replaced
// the eager session-start inline. Why it exists: the V104 field test proved instruction-
// skipping is real (a builder silently skipped the spec's IRL/HITL section), and inlining
// 176-289 KB of orientation before the first user turn was the only defence. Under lazy
// orientation the agent reads each orientation file at its `when:` boundary with its own
// tools; the lifecycle adapter records every Read-tool and Bash read as a `file_read` event
// on the receipts stream (ONE stream, one reader - never a second sink), and the boundary's
// gate asks this module whether the required reads happened. A stage that proceeds without
// its reads is REFUSED at approve-red.
//
// What this module owns:
//   * the `when:` VOCABULARY and the list-line grammar   `<path>  when: <boundary>  [- why]`
//     (an entry with no when: is `session-start` - a pre-M30 list keeps today's behaviour);
//   * path canonicalisation - the same file read as ./docs/x.md, docs/x.md and by its absolute
//     path is ONE read: resolved against the repo root (realpath where it exists), confined inside
//     it, forward slashes, LOWERCASED (Windows is case-insensitive; one rule everywhere);
//   * the read_ref - 16 hex of sha256 over the canonical relative path. The receipts privacy
//     floor is "no paths, ever"; the gate re-hashes its required entries, so the ledger never
//     carries a path and still answers the question;
//   * the Bash tokenizer - a command names a read when a whitespace / `;|&()<>`-split token
//     (quotes stripped) resolves EXACTLY to an existing regular file inside the repo. No
//     substring matching; tokens after a `>` / `>>` redirect are targets, not reads; capped
//     at 16 refs per command. Honest scope: the ledger proves a file was NAMED by a read, not
//     comprehended - the same honesty as any read ledger;
//   * the PowerShell rule (M34.B), its own and not the Bash parser - a command segment whose
//     verb is Get-Content, gc, cat or type names a read for each operand (-Path, -LiteralPath or
//     positional; comma lists split, quotes stripped) that resolves EXACTLY to an existing file;
//   * the required set per boundary - the resolved list's entries tagged with that boundary,
//     plus (for stage-open) every path token in the open stage prompt's <read_first>;
//   * the check itself, and a small CLI:  node scripts/lib/read-ledger.cjs --check <boundary>
//   * the measure line (M33.G):           node scripts/lib/read-ledger.cjs --measure <stage>
//
// M33.F - context assembly. Two more list-entry forms, one resolver each, shared by the loader,
// `--check` and this gate:
//   * `view: <stage>  when: <boundary>` - the open stage's generated view (scripts/stage-view.cjs
//     writes .claude/views/<stage>.<role>.md from HEAD with a `sources:` header of HEAD blob ids).
//     The gate re-hashes every source against HEAD: a source that moved is a STALE view, refused
//     with the rebuild line; a source it cannot hash is refused, never accepted; the recorded read
//     must carry exactly the header's ids (the receipts row's `view_sources`). A current view read
//     satisfies a stage prompt's <read_first> path that is one of its sources (R-68 Q1); a list
//     entry is never satisfied that way (a whole-file entry a project keeps still binds);
//   * a `*` in an entry's LAST path segment resolves to exactly one file; zero or two matches is a
//     dead entry, never the first match (the lists name docs/build-prompts/M01-*.md).
//
// Which gate checks which boundary (per role - a verifier session must not sail through):
//   stage-open  -> scripts/approve-red.cjs (gate 2; work, or refactor if it opens a stage)
//   verify      -> `--check verify`   named as /verify step 1 (verifier)
//   closeout    -> `--check closeout` named as /closeout step 1 (work)
//   session-start / host / phase-N / on-demand -> no mechanical gate (inlined by the hook /
//   loaded by Claude Code itself / bootstrap has no script gate / the orchestrator never edits).
//
// Cross-platform (Node, no shell-isms). Requires only the frozen receipts contract next to it.

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// The fixed when: vocabulary. An unknown token is refused loudly by the hook and by --check.
const WHEN_VOCAB = Object.freeze(['session-start', 'host', 'stage-open', 'verify', 'closeout', 'phase-0', 'phase-1', 'phase-3', 'on-demand']);
const WHEN_DEFAULT = 'session-start';
// M33.F: the view form's one target token, and the boundaries a view is read at.
const VIEW_TARGET = '<stage>';
const VIEW_WHEN = ['stage-open', 'verify', 'closeout', 'on-demand'];

// `<path>  when: <boundary>  [- why]`  ->  { path, when, why, explicit, valid }
// `view: <stage>  when: <boundary>  [- why]`  ->  the same plus { kind: 'view', target, reason }
function parseListLine(line) {
  const l = String(line || '').trim();
  if (!l || l.startsWith('#')) return null;
  const v = /^view:\s*(\S*)\s*(.*)$/.exec(l);
  if (v) {
    const wm = /^when:\s*([A-Za-z0-9-]+)\s*(?:-\s*(.*))?$/.exec(v[2]);
    const when = wm ? wm[1].toLowerCase() : v[2];
    const reason = v[1] !== VIEW_TARGET ? `the one view form is view: ${VIEW_TARGET} (the open stage's view)`
      : !wm || VIEW_WHEN.indexOf(when) === -1 ? `a view is read at when: ${VIEW_WHEN.join(' / ')}` : '';
    return { path: 'view: ' + v[1], kind: 'view', target: v[1], when, why: wm ? (wm[2] || '').trim() : '', explicit: true, valid: !reason, reason };
  }
  const sp = l.search(/\s/);
  const p = sp === -1 ? l : l.slice(0, sp);
  const rest = sp === -1 ? '' : l.slice(sp).trim();
  if (!rest) return { path: p, when: WHEN_DEFAULT, why: '', explicit: false, valid: true };
  const m = /^when:\s*([A-Za-z0-9-]+)\s*(?:-\s*(.*))?$/.exec(rest);
  if (!m) return { path: p, when: rest, why: '', explicit: true, valid: false };
  const when = m[1].toLowerCase();
  return { path: p, when, why: (m[2] || '').trim(), explicit: true, valid: WHEN_VOCAB.indexOf(when) !== -1 };
}

// decodeBytes + realOrLexical: the shared hook helpers (M32.A fold of M32.R Dup-1 / Dup-2).
const { decodeBytes, realOrLexical } = require(path.join(__dirname, 'hook-root.cjs'));
// Canonical relative path of an existing regular file inside `root`, or null.
function canonicalRel(root, p) {
  if (typeof p !== 'string' || !p) return null;
  let abs;
  try { abs = realOrLexical(path.resolve(root, p)); } catch (_) { return null; }
  const base = realOrLexical(root);
  const rel = path.relative(base, abs);
  if (rel === '' || rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) return null;
  try { if (!fs.statSync(abs).isFile()) return null; } catch (_) { return null; }
  return rel.split(path.sep).join('/').toLowerCase();
}
function refFor(canonical) {
  return crypto.createHash('sha256').update('sbak-read:' + canonical, 'utf8').digest('hex').slice(0, 16);
}
function refForPath(root, p) {
  const c = canonicalRel(root, p);
  return c === null ? null : refFor(c);
}

// Bash: which existing repo files does this command NAME? Exact, not fuzzy. -> [{ canonical, abs }]
const MAX_REFS_PER_COMMAND = 16;
function readPathsFromBash(root, command) {
  if (typeof command !== 'string' || !command) return [];
  const out = [];
  const seen = new Set();
  let afterRedirect = false;
  // walk the raw string so a `>` / `>>` marks the NEXT token as a redirect TARGET, not a read
  const parts = command.match(/>>?|[^\s;|&()<>]+/g) || [];
  for (const part of parts) {
    if (part === '>' || part === '>>') { afterRedirect = true; continue; }
    if (afterRedirect) { afterRedirect = false; continue; }
    let tok = part.replace(/^['"`]+|['"`]+$/g, '');
    if (!tok || tok.startsWith('-')) continue;
    if (!/[\\/.]/.test(tok)) continue; // a bare word is never a path
    const canonical = canonicalRel(root, tok);
    if (canonical && !seen.has(canonical)) { seen.add(canonical); out.push({ canonical, abs: path.resolve(root, tok) }); if (out.length >= MAX_REFS_PER_COMMAND) break; }
  }
  return out;
}
function readRefsFromBash(root, command) { return readPathsFromBash(root, command).map((p) => refFor(p.canonical)); }

// PowerShell (M34.B): which existing repo files does a read command NAME? Its own rule: the verb
// Get-Content, gc, cat or type (any case) first in a `;`, `|` or newline segment, then every
// operand that resolves exactly to an existing file. -> [{ canonical, abs }]
const PS_READ_VERB = /^(?:get-content|gc|cat|type)$/i;
const PS_PATH_PARAM = /^-(?:path|literalpath|lp|pspath)(?::|$)/i;
const PS_VALUE_PARAM = /^-(?:totalcount|head|first|tail|last|readcount|encoding|delimiter|filter|include|exclude|stream|credential)$/i;
function readPathsFromPowerShell(root, command) {
  if (typeof command !== 'string' || !command) return [];
  const out = [];
  const seen = new Set();
  for (const seg of command.split(/[;|\r\n]+/)) {
    const words = seg.match(/'[^']*'|"[^"]*"|\S+/g) || [];
    if (!words.length || !PS_READ_VERB.test(words[0])) continue;
    for (let k = 1; k < words.length; k++) {
      let w = words[k];
      if (/^-/.test(w)) {
        if (PS_VALUE_PARAM.test(w)) k++;
        if (!PS_PATH_PARAM.test(w) || w.indexOf(':') === -1) continue;
        w = w.slice(w.indexOf(':') + 1); // -Path:<file>
      }
      for (const piece of w.split(',')) {
        const tok = piece.replace(/^['"]+|['"]+$/g, '').replace(/\\/g, '/');
        if (!tok) continue;
        const canonical = canonicalRel(root, tok);
        if (canonical && !seen.has(canonical)) {
          seen.add(canonical);
          out.push({ canonical, abs: path.resolve(root, tok) });
          if (out.length >= MAX_REFS_PER_COMMAND) return out;
        }
      }
    }
  }
  return out;
}

// M33.F: an entry's path with a `*` in its LAST segment resolves to exactly one file.
// -> { rel } (the path itself when it carries no `*`) | { dead: '<why>' }
function resolveListPath(root, p) {
  const rel = String(p).replace(/\\/g, '/');
  if (rel.indexOf('*') === -1) return { rel };
  const dir = path.posix.dirname(rel);
  if (dir.indexOf('*') !== -1) return { dead: 'a * is allowed in the last path segment only' };
  const re = new RegExp('^' + path.posix.basename(rel).split('*').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*') + '$');
  let names = [];
  try { names = fs.readdirSync(path.join(root, dir)).filter((n) => re.test(n) && fs.statSync(path.join(root, dir, n)).isFile()).sort(); } catch (_) { names = []; }
  const full = names.map((n) => (dir === '.' ? n : `${dir}/${n}`));
  if (full.length === 1) return { rel: full[0] };
  return { dead: full.length === 0 ? 'matches 0 files' : `matches ${full.length} files: ${full.join(', ')}` };
}

// ---- M33.F: the stage view (scripts/stage-view.cjs writes it; the gate and the receipts hook read it) ----
const VIEW_DIR = '.claude/views';
const MAX_VIEW_SOURCES = 24;
function viewRel(stage, role) { return `${VIEW_DIR}/${stage}.${role || 'work'}.md`; }
function isViewPath(canonical) { return /^\.claude\/views\/[^/]+\.md$/.test(String(canonical || '')); }
// The header: a `sources:` line, then one `- <path> <blob id>` line per source. -> [{ path, blob }] | null
function parseViewHeader(text) {
  const lines = String(text || '').split(/\r?\n/);
  const at = lines.findIndex((l) => /^sources:\s*$/.test(l));
  if (at === -1) return null;
  const out = [];
  for (let i = at + 1; i < lines.length && out.length <= MAX_VIEW_SOURCES; i++) {
    const m = /^- (\S+) ([0-9a-f]{40}(?:[0-9a-f]{24})?)$/.exec(lines[i]);
    if (!m) break;
    out.push({ path: m[1], blob: m[2] });
  }
  return out.length && out.length <= MAX_VIEW_SOURCES ? out : null;
}
// The header's blob ids, in order, for the receipts row - read from the file the session read.
function viewSourcesAt(abs) {
  let text;
  try { text = fs.readFileSync(abs, 'utf8'); } catch (_) { return null; }
  const h = parseViewHeader(text);
  return h ? h.map((s) => s.blob) : null;
}
// The HEAD blob id of each path. -> { map: Map(path -> id | null) } | { error }
function headBlobs(root, paths) {
  const { spawnSync } = require('child_process');
  const ask = (ps) => spawnSync('git', ['rev-parse'].concat(ps.map((p) => 'HEAD:./' + p)), { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 20000, windowsHide: true });
  const map = new Map();
  const all = ask(paths);
  if (all.error) return { error: `git could not run (${all.error.message})` };
  if (all.status === 0) {
    const ids = String(all.stdout).split(/\r?\n/).filter(Boolean);
    if (ids.length !== paths.length) return { error: 'git rev-parse answered for the wrong number of sources' };
    paths.forEach((p, i) => map.set(p, ids[i]));
    return { map };
  }
  for (const p of paths) { const r = ask([p]); map.set(p, r.status === 0 ? String(r.stdout).trim() : null); } // name the one that is not at HEAD
  return { map };
}
// -> { built: false } | { built: true, sources, stale: [path] } | { built: true, error }
function viewStatus(root, rel) {
  let text;
  try { text = fs.readFileSync(path.join(root, rel), 'utf8'); } catch (_) { return { built: false }; }
  const sources = parseViewHeader(text);
  if (!sources) return { built: true, error: 'the view carries no readable sources: header' };
  const hb = headBlobs(root, sources.map((s) => s.path));
  if (hb.error) return { built: true, error: hb.error };
  const absent = sources.filter((s) => !hb.map.get(s.path)).map((s) => s.path);
  if (absent.length) return { built: true, error: `${absent.join(', ')} not at HEAD` };
  return { built: true, sources, stale: sources.filter((s) => hb.map.get(s.path) !== s.blob).map((s) => s.path) };
}

// ---- role / list resolution (mirrors the SessionStart hook's candidate order) ----
const VALID_ROLES = ['work', 'verifier', 'orchestrator', 'refactor'];
const LIST_BY_ROLE = { work: 'read-first-list.txt', verifier: 'read-first-list-verifier.txt', orchestrator: 'read-first-list-orchestrator.txt', refactor: 'read-first-list-refactor.txt' };
const NUL = String.fromCharCode(0);
function currentRole(root) {
  try {
    const t = decodeBytes(fs.readFileSync(path.join(root, '.claude', 'role'))).split(NUL).join('').trim().toLowerCase();
    return VALID_ROLES.indexOf(t) !== -1 ? t : null;
  } catch (_) { return 'work'; } // absent = the one legitimate default
}
// THE ONE COMMENT STRIPPER (M34.A) for every reader of a markdown setting or row: this
// reader, set-mode's shell row and the App-Map backstop. It strips until the text stops changing,
// so a comment spliced out of the middle of another cannot leave a new one behind
// ("<!-<!-- x -->-- y -->", CodeQL js/incomplete-multi-character-sanitization).
function stripHtmlComments(text) {
  let s = String(text);
  for (let guard = 0; guard < 10000; guard++) {
    const next = s.replace(/<!--[\s\S]*?-->/g, '');
    if (next === s) return s;
    s = next;
  }
  return s;
}
// A setting read outside HTML comments only: a template comment that starts "<key>: <word>" is
// documentation, never the value (M34.A).
function readConfigValue(source, key) {
  const text = stripHtmlComments(source);
  const k = key.replace(/_/g, '[_ ]');
  // A value starts with a letter or a digit (M33.D: kit_version is a version, 1.0.6); an unfilled
  // {{TOKEN}} matches neither, so it reads as absent.
  const row = text.match(new RegExp('^\\|\\s*' + k + '\\s*\\|\\s*`?([A-Za-z0-9][\\w.-]*)`?\\s*\\|', 'mi'));
  const field = row || text.match(new RegExp(k + '\\s*[:*]+\\s*`?([A-Za-z0-9][\\w.-]*)`?', 'i'));
  return field && field[1] ? field[1].toLowerCase() : null;
}
// The list form beside it (M34.6.A, kit-update's required set reads risk_triggers through it): a
// `key: [a, b]` line or a `| key | [a, b] |` row -> ['a', 'b'] (lowercased); `[]` -> []; absent or
// an unfilled {{TOKEN}} -> null, so the caller decides what an unknown means.
function readConfigList(source, key) {
  const text = stripHtmlComments(source);
  const k = key.replace(/_/g, '[_ ]');
  const row = text.match(new RegExp('^\\|\\s*' + k + '\\s*\\|\\s*`?\\[([^\\]|\\n]*)\\]`?\\s*\\|', 'mi'));
  const field = row || text.match(new RegExp(k + '\\s*[:*]+\\s*`?\\[([^\\]\\n]*)\\]', 'i'));
  if (!field) return null;
  return field[1].split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
}
function operatingMode(root) {
  try { return readConfigValue(fs.readFileSync(path.join(root, 'project-config.md'), 'utf8'), 'operating_mode') || 'greenfield'; }
  catch (_) { return 'greenfield'; }
}
function resolveListFile(root, role) {
  const r = role || currentRole(root) || 'work';
  const opSlug = operatingMode(root).replace(/_/g, '');
  const candidates = [`read-first-list-${opSlug}-${r}.txt`, `read-first-list-${opSlug}.txt`, LIST_BY_ROLE[r], 'read-first-list.txt'];
  for (const name of candidates) { const f = path.join(root, '.claude', name); if (fs.existsSync(f)) return f; }
  return null;
}
function loadManifest(listFile) {
  let text;
  try { text = fs.readFileSync(listFile, 'utf8'); } catch (_) { return []; }
  const out = []; const seen = new Set();
  for (const raw of text.split(/\r?\n/)) {
    const e = parseListLine(raw);
    if (!e || seen.has(e.path)) continue;
    seen.add(e.path); out.push(e);
  }
  return out;
}

// ---- the stage prompt's <read_first> (stage-open only) ----
function stagePromptReadFirst(root, stageId) {
  // M34.5.F.8 (item 6): the one Phase-doc path set (docs/build-prompts/, docs/bugfix/, proposals/,
  // scripts/lib/stage-structure.cjs) and the structural read of the prompt (a live one in an xml
  // fence first; the raw first match only where none is live, as before).
  let ss = null;
  try { ss = SS(); } catch (_) { ss = null; }
  const docs = [];
  for (const dir of ss ? ss.PHASE_DOC_HOMES : ['docs/build-prompts', 'proposals']) {
    let names = [];
    try { names = fs.readdirSync(path.join(root, dir)).filter((n) => /\.md$/i.test(n)); } catch (_) { names = []; }
    for (const n of names) if (!ss || ss.isPhaseDoc(`${dir}/${n}`)) docs.push(path.join(root, dir, n));
  }
  const escaped = String(stageId).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const openRe = new RegExp('<\\w+_stage_prompt\\s+id="' + escaped + '"', 'i');
  const files = [];
  for (const doc of docs) {
    let text;
    try { text = fs.readFileSync(doc, 'utf8'); } catch (_) { continue; }
    const live = ss ? ss.livePrompts(text, stageId) : [];
    let prompt;
    if (live.length) prompt = live[0].body;
    else {
      const at = text.search(openRe);
      if (at === -1) continue;
      const body = text.slice(at);
      const end = body.search(/<\/\w+_stage_prompt>/i);
      prompt = end === -1 ? body : body.slice(0, end);
    }
    const rf = /<read_first>([\s\S]*?)<\/read_first>/i.exec(prompt);
    if (!rf) continue;
    for (const fm of rf[1].matchAll(/<file>([\s\S]*?)<\/file>/gi)) {
      for (const tok of (fm[1].match(/[\w.\/\\*-]+\.[A-Za-z0-9]+/g) || [])) {
        for (const p of expandStar(root, tok)) {
          const c = canonicalRel(root, p);
          if (c && !files.some((f) => f.canonical === c)) files.push({ canonical: c, display: p.split(path.sep).join('/') });
        }
      }
    }
  }
  return files; // [{ canonical, display }]
}
// One-segment `*` expansion (read-first-list*.txt); no `**`. A token without `*` is itself.
function expandStar(root, tok) {
  if (tok.indexOf('*') === -1) return [tok];
  const dir = path.dirname(tok); const base = path.basename(tok);
  const re = new RegExp('^' + base.split('*').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
  let names = [];
  try { names = fs.readdirSync(path.join(root, dir)); } catch (_) { return []; }
  return names.filter((n) => re.test(n)).map((n) => path.join(dir, n));
}

// ---- the required set and the recorded set ----
// Each required read is { canonical, display, from }: the canonical (lowercased) path drives the
// hash; `display` is the path as the list or stage prompt wrote it, for the refusal line; `from`
// says whether a list entry or the stage prompt's <read_first> required it. A view entry is
// { kind: 'view', canonical, display, stage, role } (M33.F).
function requiredReads(root, boundary, stageId, role) {
  const listFile = resolveListFile(root);
  const req = [];
  const add = (item) => { if (item.canonical && !req.some((r) => r.canonical === item.canonical)) req.push(item); };
  const r0 = role || currentRole(root) || 'work';
  if (listFile) {
    for (const e of loadManifest(listFile)) {
      if (!e.valid || e.when !== boundary) continue;
      if (e.kind === 'view') {
        const rel = stageId ? viewRel(stageId, r0) : `${VIEW_DIR}/${VIEW_TARGET}.${r0}.md`;
        add({ kind: 'view', canonical: rel.toLowerCase(), display: rel, stage: stageId || null, role: r0 });
        continue;
      }
      const rp = resolveListPath(root, e.path);
      if (rp.dead) continue; // a dead entry is --check's to name, as a missing file always was
      add({ canonical: canonicalRel(root, rp.rel), display: rp.rel, from: 'list' });
    }
  }
  if (stageId && boundary === 'stage-open') for (const r of stagePromptReadFirst(root, stageId)) add({ canonical: r.canonical, display: r.display, from: 'read_first' });
  return req;
}

function ledgerDir(root) { return path.join(root, '.claude', 'receipts'); }
function readAllLedgers(root) {
  let receipts;
  try { receipts = require('./receipts.cjs'); } catch (_) { return []; }
  const dir = ledgerDir(root);
  let names = [];
  try { names = fs.readdirSync(dir).filter((n) => /^events-.*\.jsonl$/.test(n)).sort(); } catch (_) { return []; }
  return names.map((n) => ({ file: n, events: receipts.readLedger(path.join(dir, n)).events }));
}
// Recorded read_refs in scope. stage scope: a file_read carrying `stage`, OR any file_read in a
// ledger that carries ANY event for that stage (the /stage flow reads the Phase doc at step 3
// and writes the marker at step 4 - the pre-marker read counts). role scope (no stage): the
// ledger holding the newest session_started for that role.
// M33.F: each recorded read_ref -> the view_sources arrays its rows carried (a view read records
// the header's blob ids; any other read records none).
function recordedReads(root, scope) {
  const reads = new Map();
  const note = (e) => {
    if (e.event !== 'file_read' || !e.read_ref) return;
    if (!reads.has(e.read_ref)) reads.set(e.read_ref, []);
    if (Array.isArray(e.view_sources)) reads.get(e.read_ref).push(e.view_sources);
  };
  const ledgers = readAllLedgers(root);
  if (scope && scope.stage) {
    for (const l of ledgers) {
      const touches = l.events.some((e) => e.stage === scope.stage);
      for (const e of l.events) if (e.stage === scope.stage || touches) note(e);
    }
    return reads;
  }
  const role = (scope && scope.role) || currentRole(root) || 'work';
  let newest = null;
  for (const l of ledgers) for (const e of l.events) {
    if (e.event === 'session_started' && e.role === role && (!newest || e.at > newest.at)) newest = { at: e.at, ledger: l };
  }
  if (!newest) return reads;
  for (const e of newest.ledger.events) note(e);
  return reads;
}
function recordedRefs(root, scope) { return new Set(recordedReads(root, scope).keys()); }

// ---- the labels rule (M34.6.D, G14): a recorded read of a sealed calibration label voids the exam ----
// Every file under <set>/labels/ is resolved to its canonical repo-relative path and hashed to its ref,
// the form the ledger stores; a label whose ref is among `refs` is returned by its repo-relative path.
// Ref against ref: the ledger never carries a path. The sets enumerated: the one the caller names
// (default prompts/calibration, the set the verifier is examined on) and, always, both copies a
// bootstrapped project holds (M34.5.F.12): the scaffold's prompts/calibration/ and the kit's
// own sbak/prompts/calibration/, which every upgrade restores; a labels/ folder reached twice is
// enumerated once, and one that is absent has nothing to compare. A label that does not resolve inside
// the root is returned as unresolved: the scorer refuses then rather than passing a check it could not
// run; --check verify reports only the labels read. A fixture read is never compared: only labels/ is enumerated. The rule sees what
// the ledger recorded (a Read-tool read or a shell command naming the file); a glob, a directory search
// or another program is outside it, and so are answers carried in another document.
// -> { read: [rel...], unresolved: [abs...] }
const CALIBRATION_SET = 'prompts/calibration';
const SHIPPED_CALIBRATION_SETS = Object.freeze([CALIBRATION_SET, 'sbak/prompts/calibration']);
function labelsRead(root, refs, setDir) {
  const out = { read: [], unresolved: [] };
  const sets = [setDir ? path.resolve(root, setDir) : path.join(root, ...CALIBRATION_SET.split('/'))]
    .concat(SHIPPED_CALIBRATION_SETS.map((s) => path.join(root, ...s.split('/'))));
  const seen = new Set();
  for (const set of sets) {
    const dir = path.join(set, 'labels');
    let names = [];
    try { names = fs.readdirSync(dir).sort(); } catch (_) { continue; }
    const key = realOrLexical(dir);
    if (seen.has(key)) continue;
    seen.add(key);
    for (const n of names) {
      const abs = path.join(dir, n);
      let isFile = false; try { isFile = fs.statSync(abs).isFile(); } catch (_) { isFile = false; }
      if (!isFile) continue;
      const canonical = canonicalRel(root, abs);
      if (canonical === null) { out.unresolved.push(abs); continue; }
      if (refs.has(refFor(canonical))) out.read.push(path.relative(realOrLexical(root), realOrLexical(abs)).split(path.sep).join('/'));
    }
  }
  return out;
}

// The check. Returns { boundary, required: [rel...], missing: [rel...], notBuilt, stale, reread,
// errors, labels } - notBuilt to errors name a view entry's state, each with its rebuild command;
// labels (verify only, M34.6.D) names each calibration label the session read. The recorded scope
// is the stage at stage-open; at verify / closeout it is the role's newest session, and a `stage`
// there only names the view.
function checkReads(root, opts) {
  const o = opts || {};
  const boundary = o.boundary || 'stage-open';
  const role = o.role || currentRole(root) || 'work';
  const required = requiredReads(root, boundary, o.stage, role);
  const reads = recordedReads(root, boundary === 'stage-open' && o.stage ? { stage: o.stage } : { role });
  const res = { boundary, required: required.map((r) => r.display), missing: [], notBuilt: [], stale: [], reread: [], errors: [], labels: [] };
  if (boundary === 'verify') res.labels = labelsRead(root, new Set(reads.keys())).read;
  const covered = new Set(); // the sources of every current, read view (R-68 Q1)
  for (const r of required.filter((x) => x.kind === 'view')) {
    const cmd = `node scripts/stage-view.cjs ${r.stage || VIEW_TARGET}${r.role !== 'work' ? ' --role ' + r.role : ''}`;
    if (!r.stage) { res.errors.push({ view: r.display, cmd, why: 'no stage is open or named' }); continue; }
    const st = viewStatus(root, r.display);
    if (!st.built) { res.notBuilt.push({ view: r.display, cmd }); continue; }
    if (st.error) { res.errors.push({ view: r.display, cmd, why: st.error }); continue; }
    if (st.stale.length) { res.stale.push({ view: r.display, cmd, paths: st.stale }); continue; }
    const seen = reads.get(refFor(r.canonical));
    if (!seen) { res.missing.push(r.display); continue; }
    const want = JSON.stringify(st.sources.map((s) => s.blob));
    if (!seen.some((vs) => JSON.stringify(vs) === want)) { res.reread.push({ view: r.display, cmd }); continue; }
    for (const s of st.sources) covered.add(s.path.toLowerCase());
  }
  for (const r of required.filter((x) => x.kind !== 'view')) {
    if (reads.has(refFor(r.canonical))) continue;
    if (r.from === 'read_first' && covered.has(r.canonical)) continue;
    res.missing.push(r.display);
  }
  return res;
}
// ---- the measure (M33.G): a stage's two numbers and its lane runs, from the record ----
// minutes: the earliest stage_opened for the stage on any ledger, to now. bytes: the whole-file
// size of each distinct file a recorded read names (the stage-scoped read refs matched over the
// tracked and untracked files and the views - an upper bound, a partial read counts whole), plus
// each session's session-start list entries (the stamp loads them once per session). lanes: the
// runs .claude/verify-last-runs.jsonl records under this stage, summed and counted per lane.
const RUNS_FILE = '.claude/verify-last-runs.jsonl';
function candidateFiles(root) {
  const { spawnSync } = require('child_process');
  const r = spawnSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 20000, windowsHide: true, maxBuffer: 64 << 20 });
  const files = r.status === 0 ? String(r.stdout).split(NUL).filter(Boolean) : [];
  try { for (const n of fs.readdirSync(path.join(root, VIEW_DIR))) if (/\.md$/.test(n)) files.push(`${VIEW_DIR}/${n}`); } catch (_) { /* no views */ }
  return files;
}
function measure(root, stage) {
  const size = (rel) => { try { return fs.statSync(path.join(root, rel)).size; } catch (_) { return 0; } };
  let opened = null;
  const sessions = new Map(); // session -> the role its events carry
  for (const l of readAllLedgers(root)) {
    const touches = l.events.some((e) => e.stage === stage);
    for (const e of l.events) {
      if (e.event === 'stage_opened' && e.stage === stage && (!opened || e.at < opened)) opened = e.at;
      // M34.6.B: the open's probe drives the red gate as session sbak-probe (scripts/lib/evidence.cjs
      // PROBE_SESSION); it is no reader, so it adds no session-start list to the bytes read.
      if (touches && typeof e.session === 'string' && e.session && e.session !== 'sbak-probe' && (!sessions.has(e.session) || (!sessions.get(e.session) && e.role))) sessions.set(e.session, e.role || null);
    }
  }
  const minutes = opened ? Math.max(0, Math.floor((Date.now() - Date.parse(opened)) / 60000)) : null;
  const refs = recordedRefs(root, { stage });
  let bytes = 0;
  const seen = new Set();
  for (const rel of candidateFiles(root)) {
    const c = canonicalRel(root, rel);
    if (!c || seen.has(c) || !refs.has(refFor(c))) continue;
    seen.add(c);
    bytes += size(rel);
  }
  for (const role of sessions.values()) {
    const lf = resolveListFile(root, role || undefined);
    if (!lf) continue;
    for (const e of loadManifest(lf)) {
      if (!e.valid || e.when !== WHEN_DEFAULT || e.kind === 'view') continue;
      const rp = resolveListPath(root, e.path);
      if (!rp.dead) bytes += size(rp.rel);
    }
  }
  const lanes = {};
  let text = '';
  try { text = fs.readFileSync(path.join(root, RUNS_FILE), 'utf8'); } catch (_) { text = ''; }
  for (const raw of text.split(/\r?\n/)) {
    let j = null;
    try { j = raw.trim() ? JSON.parse(raw) : null; } catch (_) { j = null; }
    if (!j || j.stage !== stage || typeof j.lane !== 'string' || !Number.isFinite(j.totalDurationMs)) continue;
    const x = lanes[j.lane] || (lanes[j.lane] = { ms: 0, n: 0 });
    x.ms += j.totalDurationMs; x.n++;
  }
  const laneText = (l) => { const x = lanes[l] || { ms: 0, n: 0 }; return `${l} ${(x.ms / 1000).toFixed(1)} s x${x.n}`; };
  const order = ['fast', 'release'].concat(Object.keys(lanes).filter((l) => l !== 'fast' && l !== 'release').sort());
  const line = `measure: ${minutes === null ? '?' : minutes} min open, ${bytes} B read, lanes: ${order.map(laneText).join(', ')}`;
  return { stage, opened, minutes, bytes, lanes, line };
}

// ---- the stage section (M34.C, Q9): the ONE reader of a stage's section of its Phase doc.
// stage-view carries it in the view, the release records it (scopeRecord, below), and the channel's
// amendment and stage-end publishes compare it (materiality case 4), so "the section as the view
// carries it" is one function. M34.5.F.8: the Phase doc is found in the one path set
// (scripts/lib/stage-structure.cjs PHASE_DOC_RE: docs/build-prompts/M<nn>*.md, proposals/M<nn>*.md,
// docs/bugfix/<bug-id>.md), read at a subject: HEAD (the default), the index (the bytes the commit
// will carry) or a commit. In a milestone's Phase doc the section is the one H2 outside a code fence
// whose text, after `## ` and an optional `§`, is the stage id or `Stage <the id after the
// milestone>`, followed by neither a word character nor a dot; it runs to the next H2, and a
// milestone doc with no stage headings at all (one task list) is the stage's section whole. In a
// bug-fix Phase doc (whose `## Phase A` headings carry no id, and two bug docs each carry one) the
// section is the H2 that holds the live stage prompt carrying the id. Never the working tree.
const SS = () => require(path.join(__dirname, 'stage-structure.cjs'));
const mdLines = (text) => String(text).split('\n');
function mdTrimTail(arr) { const a = arr.slice(); while (a.length && /^\s*(---)?\s*$/.test(a[a.length - 1])) a.pop(); return a; }
// headings outside fences: [{ i, level, text }]
function mdHeadings(ls) {
  const out = []; let fence = false;
  ls.forEach((l, i) => {
    if (/^\s*```/.test(l)) { fence = !fence; return; }
    const m = fence ? null : /^(#{1,6})\s+(.*)$/.exec(l);
    if (m) out.push({ i, level: m[1].length, text: m[2].trim() });
  });
  return out;
}
// the slice from heading h to the next heading of its level or higher
function mdSliceFrom(ls, hs, h) {
  const next = hs.find((x) => x.i > h.i && x.level <= h.level);
  return mdTrimTail(ls.slice(h.i, next ? next.i : ls.length)).join('\n');
}
const reEscape = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// M34.5.F.8 (item 1): the subject a read names - 'HEAD' (the default), 'index' or a commit - as git's
// object-name prefix (`HEAD:`, `:` for the index's stage 0, `<commit>:`), and as words for a line.
const atRev = (at) => (at === 'index' ? '' : (at === undefined || at === null || at === '' ? 'HEAD' : String(at)));
const atWords = (at) => (at === 'index' ? 'in the index' : `at ${atRev(at) === 'HEAD' ? 'HEAD' : atRev(at).slice(0, 7)}`);
// path -> { blob, text } | null, one `git cat-file --batch` per call, at the subject `at`.
// -> { ok, map } | { ok: false, why }
function headReadAt(root, paths, at) {
  const { spawnSync } = require('child_process');
  const map = new Map();
  if (!paths.length) return { ok: true, map };
  const r = spawnSync('git', ['cat-file', '--batch'], { cwd: root, input: paths.map((p) => `${atRev(at)}:./${p}`).join('\n') + '\n', maxBuffer: 256 << 20, timeout: 60000, windowsHide: true });
  if (r.error) return { ok: false, why: `git could not run (${r.error.message})` };
  if (r.status !== 0) return { ok: false, why: `git cat-file failed (${String(r.stderr).trim()})` };
  const buf = r.stdout;
  let at0 = 0;
  for (const p of paths) {
    const nl = buf.indexOf(10, at0);
    const head = buf.slice(at0, nl).toString('utf8');
    at0 = nl + 1;
    const m = /^([0-9a-f]{40}(?:[0-9a-f]{24})?) (\w+) (\d+)$/.exec(head);
    if (!m) { map.set(p, null); continue; }
    const size = Number(m[3]);
    map.set(p, m[2] === 'blob' ? { blob: m[1], text: buf.slice(at0, at0 + size).toString('utf8').replace(/\r\n/g, '\n') } : null);
    at0 += size + 1;
  }
  return { ok: true, map };
}
// The Phase docs at the subject, by the one path set: `git ls-files` for the index, `git ls-tree -r`
// for a commit. A subject git cannot read (an unborn HEAD) holds none. -> { ok, names } | { ok: false, why }
function phaseDocsAt(root, at) {
  const { spawnSync } = require('child_process');
  const ss = SS();
  const homes = ss.PHASE_DOC_HOMES.map((h) => `./${h}/`);
  const args = at === 'index' ? ['ls-files', '-z', '--'].concat(homes) : ['ls-tree', '-r', '-z', '--name-only', atRev(at), '--'].concat(homes);
  const ls = spawnSync('git', args, { cwd: root, maxBuffer: 64 << 20, timeout: 60000, windowsHide: true });
  if (ls.error) return { ok: false, why: `git could not run (${ls.error.message})` };
  const names = ls.status === 0 ? String(ls.stdout).split(String.fromCharCode(0)).filter(Boolean).map((p) => p.replace(/\\/g, '/')) : [];
  return { ok: true, names: names.filter((p) => ss.isPhaseDoc(p)).sort() };
}
const PHASE_DOC_HOMES_WORDS = 'docs/build-prompts/M<nn>*.md, docs/bugfix/<bug-id>.md or proposals/M<nn>*.md';
// -> { ok: true, doc, blob, text, docText } | { ok: false, none: true, why } (no Phase doc at all at the
//    subject, or no HEAD) | { ok: false, why, repair } (git did not run; Phase docs there and none
//    carries the stage, or the id names no milestone; no section; two sections)
function stageSectionAt(root, stage, at) {
  const ss = SS();
  const list = phaseDocsAt(root, at);
  if (!list.ok) return { ok: false, why: list.why };
  if (!list.names.length) return { ok: false, none: true, why: `no Phase doc ${atWords(at)} (${PHASE_DOC_HOMES_WORDS})` };
  const bugDocs = list.names.filter((p) => ss.phaseDocMilestone(p) === null);
  const sm = /^M(\d+)\.(.+)$/.exec(String(stage));
  if (!sm) {
    // Q2: a stage runs under its prompt's id; name the ids the bug-fix docs carry for its letter.
    const letter = String(stage).split('.').slice(1).join('.');
    const read = headReadAt(root, bugDocs, at);
    const ids = [];
    if (read.ok) for (const p of bugDocs) { const d = read.map.get(p); if (!d) continue; for (const m of d.text.matchAll(/<(?:work|verifier|refactor|closeout)_stage_prompt\s[^>]*\bid="(M\d+(?:\.[0-9A-Za-z]+)+)"/g)) if (m[1].split('.').slice(1).join('.') === letter && ss.livePrompts(d.text, m[1]).length && !ids.some((x) => x.id === m[1])) ids.push({ id: m[1], p }); }
    return { ok: false, why: `${stage} names no milestone, and a stage runs under its prompt's id (M<nn>.<letter>; in a bug_fix project the id the docs/bugfix/<bug-id>.md prompt carries)`,
      repair: ids.length ? `open the stage as ${ids.map((x) => `${x.id} (${x.p})`).join(' or ')}` : 'open the stage under the id its Phase doc\'s prompt carries (M<nn>.<letter>)' };
  }
  const msNum = Number(sm[1]);
  const rest = sm[2];
  const pad = `M${String(msNum).padStart(2, '0')}`;
  const docPaths = list.names.filter((p) => { const n = ss.phaseDocMilestone(p); return n === null || n === msNum; });
  if (!docPaths.length) return { ok: false, why: `no Phase doc ${atWords(at)} carries ${stage}: ${list.names.length} Phase doc(s), none for ${pad} (docs/build-prompts/${pad}-*.md or proposals/${pad}-*.md) and no docs/bugfix/ doc`, repair: `give ${stage} its section in its milestone's Phase doc (docs/build-prompts/${pad}-<title>.md), commit it, then run the release again` };
  const read = headReadAt(root, docPaths, at);
  if (!read.ok) return { ok: false, why: read.why };
  const STAGE_HEAD = new RegExp(`^§?\\s*(?:${reEscape(stage)}|Stage\\s+${reEscape(rest)})(?![\\w.])`);
  const ANY_STAGE_HEAD = /^§?\s*(?:M\d+(?:\.[0-9A-Za-z]+)+|Stage\s+[0-9A-Za-z]+(?:\.[0-9A-Za-z]+)*)(?![\w.])/;
  const hits = []; const lite = [];
  for (const p of docPaths) {
    const d = read.map.get(p);
    if (!d) continue;
    const l = mdLines(d.text); const hs = mdHeadings(l);
    const h2 = hs.filter((h) => h.level === 2);
    if (ss.phaseDocMilestone(p) === null) {
      // a bug-fix doc: the H2 that holds the live prompt carrying the id
      for (const h of h2) if (ss.livePrompts(mdSliceFrom(l, hs.filter((x) => x.level <= 2), h), stage).length) hits.push({ p, d, l, hs, h });
      continue;
    }
    for (const h of h2.filter((x) => STAGE_HEAD.test(x.text))) hits.push({ p, d, l, hs, h });
    if (!h2.some((h) => ANY_STAGE_HEAD.test(h.text))) lite.push({ p, d, l });
  }
  if (hits.length > 1) return { ok: false, why: `${hits.length} sections match ${stage}: ${hits.map((x) => `${x.p}:${x.h.i + 1}`).join(', ')}` };
  if (hits.length === 1) {
    const x = hits[0];
    return { ok: true, doc: x.p, blob: x.d.blob, docText: x.d.text, text: mdSliceFrom(x.l, x.hs.filter((h) => h.level <= 2), x.h) };
  }
  if (lite.length === 1 && docPaths.length === 1) return { ok: true, doc: lite[0].p, blob: lite[0].d.blob, docText: lite[0].d.text, text: mdTrimTail(lite[0].l).join('\n') };
  return { ok: false, why: `no section for ${stage} in ${docPaths.join(', ')} (an H2 "## §${stage} ..." or "## Stage ${rest} ..."${bugDocs.length ? `; in docs/bugfix/, the H2 holding the live ${stage} prompt` : ''})` };
}

// ---- the stage prompt (M34.5.F.8 item 6, C8-02): read through the validator's structural reader
// (scripts/lib/stage-structure.cjs livePrompts: an ```xml fence, its comments inert, the top-level
// root carrying the id), the section first, then the whole doc. A second live prompt for the id, or a
// prompt named only where the structural read cannot take it (outside a fence, or inside a comment),
// is refused, never read as no prompt. -> { ok: true, body, root } | { ok: true, body: null } (the
// stage has no prompt) | { ok: false, why }
function stagePromptOf(sectionText, docText, stage) {
  const ss = SS();
  for (const [where, text] of [[`the ${stage} section`, sectionText], ['the Phase doc', docText]]) {
    const live = ss.livePrompts(text, stage);
    if (live.length > 1) return { ok: false, why: `${live.length} live stage prompts carry ${stage} in ${where} (the xml blocks at lines ${live.map((x) => x.line).join(', ')} of it)` };
    if (live.length === 1) return { ok: true, body: live[0].body, root: live[0].root };
    if (ss.mentionsPrompt(text, stage)) return { ok: false, why: `${where} names a ${stage} stage prompt that is not a live one in an \`\`\`xml fence (outside a fence, or inside a comment)` };
  }
  return { ok: true, body: null };
}
// ---- the refs a stage prompt names (M34.6.A, item n): the scope the RED is approved against is the
// stage section AND every <scope_locks>, <deliverable> and <acceptance_criteria> the prompt names by
// ref, plus docs/scope.md when present. Transitive refs are not followed: the prompt's own refs are
// the contract. -> [{ tag, ref, section | null }] in prompt order
const REF_TAGS = ['scope_locks', 'deliverable', 'acceptance_criteria'];
function promptRefsIn(body) {
  const out = [];
  const tagRe = new RegExp(`<(${REF_TAGS.join('|')})\\b([^>]*?)/?>`, 'g');
  let t;
  while ((t = tagRe.exec(String(body || ''))) !== null) {
    const ref = /\bref="([^"]*)"/.exec(t[2]);
    if (!ref) continue; // the inline form names no file
    const sec = /\bsection="([^"]*)"/.exec(t[2]);
    out.push({ tag: t[1], ref: ref[1].trim(), section: sec && sec[1].trim() ? sec[1].trim() : null });
  }
  return out;
}
// The same through the structural read; a refused read names no ref (stagePromptOf says why).
function stagePromptRefs(sectionText, docText, stage) {
  const p = stagePromptOf(sectionText, docText, stage);
  return p.ok && p.body !== null ? promptRefsIn(p.body) : [];
}
// One section of one doc at a subject (HEAD by default; CRLF read as LF): the one heading outside a
// fence whose text, a leading section sign stripped, is `heading` or starts with it followed by a
// space, a colon or a dash (so "M01.A" never matches "M01.A.5 CLI Prompt"), sliced to the next heading
// of the same or higher level. No heading -> the whole file. opts.level keeps headings of that level
// only, opts.exact the equal text only (the recorded Scope H2, M34.5.F.8 item 4).
// -> { ok, doc, blob, text, parent } | { ok: false, why }; parent is the text of the H2 that holds a
// deeper heading (null for an H2 or the whole file).
function sectionAt(root, doc, heading, at, opts) {
  const o = opts || {};
  const read = headReadAt(root, [doc], at);
  if (!read.ok) return { ok: false, why: read.why };
  const d = read.map.get(doc);
  if (!d) return { ok: false, why: at === 'index' ? 'is not in the index' : `is not ${atWords(at)}` };
  if (heading === null || heading === undefined || heading === '') return { ok: true, doc, blob: d.blob, text: d.text, whole: true, parent: null };
  const l = mdLines(d.text); const hs = mdHeadings(l);
  const hit = hs.filter((h) => {
    if (o.level && h.level !== o.level) return false;
    const x = h.text.replace(/^§\s*/, '');
    return x === heading || (!o.exact && x.startsWith(heading) && /^[:\s—-]/.test(x.slice(heading.length)));
  });
  if (hit.length !== 1) return { ok: false, why: `matches ${hit.length} headings` };
  const h2 = hit[0].level > 2 ? hs.filter((x) => x.level === 2 && x.i < hit[0].i).pop() : null;
  return { ok: true, doc, blob: d.blob, text: mdSliceFrom(l, hs, hit[0]), parent: h2 ? h2.text.replace(/^§\s*/, '').trim() : null };
}

// ---- the release's record (M34.C item 5, M34.6.A item n, M34.5.F.8 items 2, 4 and 5): the scope the
// RED is approved against, read at HEAD through the readers above. The stage's section (its doc's
// blob and the section's sha256); every ref its prompt names (a ref with a section by that section's
// sha256, one without by the file's blob); for a <scope_locks> ref naming a heading under the H2
// `Scope`, that whole H2 beside it (level 2, the equal text: In scope, Out of scope and Key
// constraints in one); docs/scope.md by blob; docs/identity.md's "What this isn't" and "Stack (locked)"
// sections by sha256. A ref that does not resolve refuses; a missing docs/scope.md, docs/identity.md or
// identity heading records nothing. No Phase doc at HEAD at all records no scope and says why.
// -> { ok: true, scope, none } | { ok: false, why, repair }
const IDENTITY_LOCKS = Object.freeze(["What this isn't", 'Stack (locked)']);
// ---- the template placeholders (M34.8.B items 1 and 2): what "still a template" means, read
// from the templates themselves and never a wider pattern. A placeholder is {{NAME}} where NAME is a
// token the installed template of that document carries; a document with no template row reads the
// tokens every installed document template (templates/*.md) carries. Lines inside a ``` fence are a
// quote, never read; an HTML comment is read like prose. Inline code spans are read in a document with
// a template row (its template puts tokens in spans: identity.md's Phase-doc path) and not read in one
// without (a Phase doc quoting a token in a span). Readers: kit-update --ready's documents row and the
// scope check below.
const TEMPLATE_DOCS = Object.freeze([
  { file: 'docs/identity.md', template: 'templates/identity.md' },
  { file: 'docs/scope.md', template: 'templates/scope.md' },
  { file: 'docs/outcome-challenge.md', template: 'templates/OUTCOME-CHALLENGE.md' },
]);
const TOKEN_RE = /\{\{([A-Za-z0-9_]+)\}\}/g;
// The kit's template folder for a project root: templates/ (the kit's own tree, a flat checkout), else
// sbak/templates/ (the installed kit). -> the folder holding templates/, or null.
function kitTemplatesRoot(root) {
  for (const k of [root, path.join(root, 'sbak')]) if (fs.existsSync(path.join(k, 'templates', 'identity.md'))) return k;
  return null;
}
function templateTokens(text) { const s = new Set(); for (const m of String(text || '').matchAll(TOKEN_RE)) s.add(m[1]); return s; }
// The tokens a document is read for: its template row's, else every installed document template's.
// -> { tokens: Set, spans: bool, template: rel | null } | { why } (no installed template to read)
function placeholderTokensFor(root, rel) {
  const k = kitTemplatesRoot(root);
  if (!k) return { why: 'no installed template (templates/ or sbak/templates/) to read them from' };
  const row = TEMPLATE_DOCS.find((d) => d.file === rel);
  if (row) {
    let t = null; try { t = fs.readFileSync(path.join(k, ...row.template.split('/')), 'utf8'); } catch (_) { t = null; }
    if (t === null) return { why: `the installed ${row.template} is absent, so its placeholders cannot be read` };
    return { tokens: templateTokens(t), spans: true, template: row.template };
  }
  const all = new Set();
  let names = []; try { names = fs.readdirSync(path.join(k, 'templates')).filter((n) => /\.md$/.test(n)); } catch (_) { names = []; }
  for (const n of names) { let t = ''; try { t = fs.readFileSync(path.join(k, 'templates', n), 'utf8'); } catch (_) { t = ''; } for (const x of templateTokens(t)) all.add(x); }
  return { tokens: all, spans: false, template: null };
}
// The placeholders a text still carries: [{ line (1-based, counted from `first`), token }], fences skipped.
function placeholderLines(text, tokens, opts) {
  const o = opts || {}; const out = []; let fence = false;
  String(text || '').replace(/\r\n/g, '\n').split('\n').forEach((l, i) => {
    if (/^\s*```/.test(l)) { fence = !fence; return; }
    if (fence) return;
    const t = o.spans === false ? l.replace(/`[^`\n]*`/g, '') : l;
    for (const m of t.matchAll(TOKEN_RE)) if (tokens.has(m[1])) out.push({ line: i + (o.first || 1), token: `{{${m[1]}}}` });
  });
  return out;
}
// The line a section starts on in its document (1-based), for the refusal; 1 for the whole file.
function sectionStart(docText, sectionText) { const k = String(docText).replace(/\r\n/g, '\n').indexOf(sectionText); return k === -1 ? 1 : String(docText).slice(0, k).split('\n').length; }
function scopeRecord(root, stage) {
  const h = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex');
  const sec = stageSectionAt(root, stage, 'HEAD');
  if (!sec.ok && sec.none) return { ok: true, scope: null, none: sec.why };
  if (!sec.ok) return { ok: false, why: sec.why, repair: sec.repair || 'give the stage its section in the Phase doc, commit it, then run the release again' };
  const pr = stagePromptOf(sec.text, sec.docText, stage);
  if (!pr.ok) return { ok: false, why: pr.why, repair: `leave one live ${stage} prompt in an \`\`\`xml fence in its section, commit it, then run the release again` };
  const refs = [];
  for (const r of pr.body === null ? [] : promptRefsIn(pr.body)) {
    const s = sectionAt(root, r.ref, r.section);
    if (!s.ok) return { ok: false, why: `the ${r.tag} ref ${r.section ? `"${r.section}" in ` : ''}${r.ref} ${s.why}`, repair: 'name a heading the doc carries (or the file alone), commit it, then run the release again' };
    refs.push(r.section ? { tag: r.tag, doc: r.ref, section: r.section, blob: s.blob, section_sha256: h(s.text) } : { tag: r.tag, doc: r.ref, blob: s.blob });
    if (r.tag === 'scope_locks' && r.section && s.parent === 'Scope' && !refs.some((x) => x.tag === 'scope_locks' && x.doc === r.ref && x.section === 'Scope')) {
      const w = sectionAt(root, r.ref, 'Scope', 'HEAD', { level: 2, exact: true });
      if (w.ok) refs.push({ tag: 'scope_locks', doc: r.ref, section: 'Scope', level: 2, widened_from: r.section, blob: w.blob, section_sha256: h(w.text) });
    }
  }
  const sd = sectionAt(root, 'docs/scope.md', null);
  if (sd.ok) refs.push({ tag: 'docs/scope.md', doc: 'docs/scope.md', blob: sd.blob });
  for (const name of IDENTITY_LOCKS) {
    const s = sectionAt(root, 'docs/identity.md', name);
    if (s.ok) refs.push({ tag: 'docs/identity.md', doc: 'docs/identity.md', section: name, blob: s.blob, section_sha256: h(s.text) });
  }
  // M34.8.B item 2: the scope is never a template. A scope_locks ref's section (with the whole
  // Scope beside it), docs/scope.md and identity's two locks that still carry a template placeholder
  // refuse the record, naming the file, the section and the line; the deliverable and acceptance refs
  // are not read. scopeRecord's one caller is the release (scripts/approve-red.cjs), so the refusal is
  // the release's and no other gate meets it. The byte binding above is unchanged.
  // A lookup that finds no installed template never reads as "no placeholders": the record says the
  // check did not read them, and why (seq 393, A3 item 1).
  let unread = null;
  for (const r of refs.filter((x) => x.tag !== 'deliverable' && x.tag !== 'acceptance_criteria')) {
    const hit = scopePlaceholder(root, r);
    if (hit && hit.unread) { unread = unread || hit.unread; continue; }
    if (hit) return { ok: false, why: hit, repair: `fill ${r.doc} from your project's answers, commit it, then run the release again` };
  }
  const scope = { doc: sec.doc, blob: sec.blob, section_sha256: h(sec.text), refs };
  if (unread) scope.placeholders = `not read - ${unread}`;
  return { ok: true, scope, none: null };
}
// The first template placeholder a recorded scope ref carries at HEAD, as the refusal's words; { unread:
// why } when no installed template can be read for it; null when it carries none.
function scopePlaceholder(root, r) {
  const read = headReadAt(root, [r.doc]);
  const d = read.ok ? read.map.get(r.doc) : null;
  if (!d) return null;
  const s = r.section ? refSectionAt(root, r) : { ok: true, text: d.text, whole: true };
  if (!s.ok) return null;
  const pt = placeholderTokensFor(root, r.doc);
  if (!pt.tokens) return { unread: pt.why };
  const hits = placeholderLines(s.text, pt.tokens, { spans: pt.spans, first: s.whole ? 1 : sectionStart(d.text, s.text) });
  return hits.length ? `${r.doc}${r.section ? ` "${r.section}"` : ''} line ${hits[0].line} still carries the template placeholder ${hits[0].token}` : null;
}
// A recorded ref's section read again at a subject, by the rule it was recorded with.
function refSectionAt(root, r, at) { return sectionAt(root, r.doc, r.section, at, r.level ? { level: r.level, exact: true } : undefined); }

// The refusal lines a gate prints for a checkReads result, `label` naming what was checked.
function refusalLines(res, prefix, label) {
  const out = [];
  for (const e of res.errors || []) out.push(`${prefix}: the stage view ${e.view} cannot be judged (${e.why}) - refusing rather than accepting a view whose sources cannot be hashed; rebuild it (${e.cmd}), read it, then re-run.`);
  for (const n of res.notBuilt || []) out.push(`${prefix}: the stage view is not built - run ${n.cmd}, read ${n.view}, then re-run.`);
  for (const s of res.stale || []) out.push(`${prefix}: the stage view is stale - ${s.paths.join(', ')} changed since it was built; rebuild it (${s.cmd}), read ${s.view}, then re-run.`);
  for (const r of res.reread || []) out.push(`${prefix}: the stage view was rebuilt after you read it - read ${r.view} again, then re-run.`);
  if (res.missing.length) out.push(`${prefix}: required reads not recorded for ${label}: ${res.missing.join(', ')} - read them, then re-run.`);
  for (const l of res.labels || []) out.push(`${prefix}: verify refused - the verifier read a calibration label (${l}); the exam is void and the findings do not count`);
  return out;
}

module.exports = {
  WHEN_VOCAB, WHEN_DEFAULT, MAX_REFS_PER_COMMAND, VIEW_TARGET, VIEW_WHEN, VIEW_DIR, MAX_VIEW_SOURCES,
  parseListLine, canonicalRel, refFor, refForPath, readRefsFromBash, readPathsFromBash, readPathsFromPowerShell, resolveListPath,
  viewRel, isViewPath, parseViewHeader, viewSourcesAt, headBlobs, viewStatus,
  resolveListFile, loadManifest, stagePromptReadFirst, requiredReads, recordedReads, recordedRefs, checkReads, refusalLines,
  currentRole,
  readConfigValue, // verify-local reads docker_leg through it (M32.1.D): one config reader
  stripHtmlComments, // set-mode and the App-Map backstop strip through it (M34.A): one stripper
  RUNS_FILE, measure, // the measure line (M33.G): --measure here, and stage-active --clear
  // the stage section at HEAD (M34.C): stage-view, approve-red and the channel's publishes
  stageSectionAt, headReadAt, mdLines, mdHeadings, mdSliceFrom, mdTrimTail,
  // the refs the stage prompt names and one section of one doc (M34.6.A, item n): approve-red
  // records them, the channel's publishes compare them
  stagePromptRefs, sectionAt, REF_TAGS,
  // M34.5.F.8: the reads at a subject, the structural prompt read, the release's record
  phaseDocsAt, stagePromptOf, promptRefsIn, scopeRecord, refSectionAt, IDENTITY_LOCKS,
  // M34.8.B: the template placeholders, one reader (kit-update --ready's documents row and the scope check)
  TEMPLATE_DOCS, kitTemplatesRoot, templateTokens, placeholderTokensFor, placeholderLines,
  readConfigList, // the list form of a config value (M34.6.A: risk_triggers), beside readConfigValue
  labelsRead, CALIBRATION_SET, SHIPPED_CALIBRATION_SETS, // the labels rule (M34.6.D; both shipped copies, M34.5.F.12): --check verify and scripts/calibration-score.cjs --session
};

if (require.main === module) {
  const argv = process.argv.slice(2);
  const mi = argv.indexOf('--measure');
  if (mi !== -1) {
    const stage = argv[mi + 1];
    if (!stage || /^-/.test(stage)) { process.stderr.write('usage: node scripts/lib/read-ledger.cjs --measure <stage>\n'); process.exit(2); }
    process.stdout.write(measure(process.cwd(), stage).line + '\n');
    process.exit(0);
  }
  const i = argv.indexOf('--check');
  if (i === -1) {
    process.stderr.write('usage: node scripts/lib/read-ledger.cjs --check <stage-open|verify|closeout> [--stage <id>] | --measure <stage>\n');
    process.exit(2);
  }
  const boundary = argv[i + 1];
  if (WHEN_VOCAB.indexOf(boundary) === -1) { process.stderr.write(`read-ledger: unknown boundary ${JSON.stringify(boundary)} (one of: ${WHEN_VOCAB.join(', ')})\n`); process.exit(2); }
  const si = argv.indexOf('--stage');
  const stage = si !== -1 ? argv[si + 1] : undefined;
  const res = checkReads(process.cwd(), { boundary, stage });
  const lines = refusalLines(res, 'read-ledger', `${boundary}${stage ? ' ' + stage : ''}`);
  // M34.6.B (item 5): at closeout, every work stage on the evidence path (its lifecycle carries an
  // opened row) has its gate.json at accepted; --stage <milestone> narrows to that milestone.
  if (boundary === 'closeout') {
    try { for (const l of require(path.join(__dirname, 'evidence.cjs')).closeoutLines(process.cwd(), stage || null)) lines.push(l); }
    catch (e) { lines.push(`read-ledger: closeout refused - scripts/lib/evidence.cjs did not load (${String((e && e.message) || e).split('\n')[0]}) - repair: node scripts/kit-update.cjs --adopt`); }
  }
  if (lines.length) {
    process.stderr.write(lines.join('\n') + '\n');
    process.exit(2);
  }
  process.stdout.write(`read-ledger: ${boundary}${stage ? ' ' + stage : ''} - ${res.required.length} required read(s) recorded.\n`);
  process.exit(0);
}
