#!/usr/bin/env node
// @kit-version 1.0.13
// validators/validate-closeout-packet.cjs
//
// The closeout floor (M30.I, audit fades 2 + 4, rows 48/49 - all RULED at M30.B):
//
//   --packet <file>   The closeout packet's three hard rules: (1) it LEADS with
//                     deltas-from-plan and the open V/R findings - a tidy all-good packet
//                     is the false-green shape and REDs; (2) it is reviewed AGAINST
//                     RECEIPTS, never artifact-vs-artifact - a `reviewed-against:` line
//                     naming receipts is required; (3) the CHANGELOG entry is DERIVED
//                     from the commit list (a `derived-from:` line naming the command)
//                     and the authored part is the one why-it-matters line.
//   --gap <file>      The gap-analysis content contract: the entry CITES its sources
//                     (receipts / retrospectives / V-R findings) instead of restating
//                     them, and stated counts are seeded (a ```reconcile block), never
//                     typed. Append-only is untouched - the hook owns it.
//                     M34.7.B: where the project root (--root, default the working folder) has a
//                     spec chain (spec/spec-chain.json), the packet carries a "## Requirement
//                     changes" section holding either "no requirement changed" or the change files
//                     it reconciled (spec/changes/ lines) - the block `validate-spec-chain.cjs
//                     --closeout <milestone>` prints, which also refuses a chain that does not close.
//                     Presence only: whether the section is the block that command printed is the
//                     review's (agent judgment).
//   --verdict <milestone> [--summary <file>] [--changelog <file>]
//                     The closeout's verdict line (M34.8.C): the summary (default
//                     retrospectives/<milestone>-summary.md) and the milestone's CHANGELOG.md
//                     entry each carry `verdict: <word>` at a line start, the word one of
//                     Strong, Sound, Rough but shipped, Recovery needed, and the two agree. The
//                     build receipt reads the CHANGELOG's line; an entry without it reads UNKNOWN
//                     once the project's first line exists. Run by the closeout's step 2 (agent
//                     judgment: no hook runs it); the receipt's read of the line is deterministic.
//   --ladder <milestone> --release-state <file>
//                     The ladder hook (row 49): the closing milestone must have a row in
//                     the release-state ledger - a missed update breaks the next cut
//                     silently, so its absence REDs the closeout.
//
// Honest locus (stated, not hidden): these are presence checks over a stated shape. The
// mechanical half can enforce that citations exist and numbers carry a seed; it cannot
// grade whether the synthesis is GOOD or the cited receipt supports the sentence - the
// owner's review of the packet is that wall.
//
// Usage:
//   node validators/validate-closeout-packet.cjs --packet <file> [--root DIR]
//   node validators/validate-closeout-packet.cjs --gap <file>
//   node validators/validate-closeout-packet.cjs --ladder <MNN> --release-state <file>
//   node validators/validate-closeout-packet.cjs --verdict <MNN> [--summary <file>] [--changelog <file>]

'use strict';

const fs = require('fs');
const path = require('path');
const { escapeRegExp } = require('./lib/escape-regexp.cjs'); // the shared payload escape: --ladder is a CLI arg

function die(msg, code) { process.stderr.write(msg.endsWith('\n') ? msg : msg + '\n'); process.exit(code); }
function readOrDie(f) {
  try { return fs.readFileSync(f, 'utf8'); } catch (_) { die(`FAIL  closeout-packet: cannot read ${f}`, 2); }
  return '';
}

function checkPacket(file, root) {
  const t = readOrDie(file);
  const errors = [];
  // M34.7.B: a project with a spec chain names its requirement changes, or says none happened.
  if (fs.existsSync(path.join(root, 'spec', 'spec-chain.json'))) {
    const m = t.match(/^##\s+Requirement changes\b[^\n]*\n([\s\S]*?)(?=^##\s|(?![\s\S]))/m);
    if (!m) errors.push('no "## Requirement changes" section - this project has a spec chain, so the closeout names the requirement changes it reconciled or says "no requirement changed" (node validators/validate-spec-chain.cjs --closeout <milestone> prints the block)');
    else if (!/^no requirement changed\s*$/m.test(m[1]) && !/spec\/changes\/\S+\.md/.test(m[1])) errors.push('the "## Requirement changes" section lists no change file and does not say "no requirement changed" - paste the block node validators/validate-spec-chain.cjs --closeout <milestone> prints');
  }
  const headings = [...t.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1].trim());
  if (headings.length === 0 || !/^deltas from plan/i.test(headings[0])) {
    errors.push('the packet does not LEAD with "## Deltas from plan" - an all-good packet is the false-green shape; deltas and open findings come first (hard rule 3)');
  }
  if (!headings.some((h) => /^open findings/i.test(h))) {
    errors.push('no "## Open findings" section - the open V/R findings lead the packet beside the deltas (hard rule 3)');
  }
  if (!/^reviewed-against:\s*receipts/im.test(t)) {
    errors.push('no `reviewed-against: receipts` line - the review runs against receipts, never artifact-vs-artifact (hard rule 1)');
  }
  if (!/^derived-from:\s*git log/im.test(t)) {
    errors.push('no `derived-from: git log ...` line - the CHANGELOG entry derives from the commit list (hard rule 2)');
  }
  if (!/^why-it-matters:\s*\S/im.test(t)) {
    errors.push('no `why-it-matters:` line - the one authored sentence is required (hard rule 2)');
  }
  return errors;
}

function checkGap(file) {
  const t = readOrDie(file);
  const errors = [];
  const cites = /retrospectives\/[\w.\/-]+|\.claude\/receipts|[\w.-]+-findings\.md/.test(t);
  if (!cites) {
    errors.push('the entry cites NO source (no retrospectives/, receipts, or -findings.md reference) - the contract is cite, never restate (fade 2)');
  }
  const hasCountClaims = /\b\d+\s+(tests?|commits?|findings?|lines?|checks?|files?|mutants?)\b/i.test(
    t.replace(/```reconcile[\s\S]*?```/g, ''));
  if (hasCountClaims && !/```reconcile/.test(t)) {
    errors.push('the entry states counts with no ```reconcile block - numbers are seeded from their source, never typed');
  }
  return errors;
}

function checkLadder(milestone, file) {
  const t = readOrDie(file);
  const re = new RegExp('^##\\s+\\d{4}-\\d{2}-\\d{2}[^\\n]*\\(' + escapeRegExp(milestone) + '\\b', 'm');
  if (!re.test(t)) {
    return [`the release-state ledger has no row for ${milestone} - the ladder update is part of closing (row 49); append the milestone's rung before the closeout commit`];
  }
  return [];
}

// The closeout's four verdict words, as the summary template's Verdict section names them. Each
// is in the receipt collector's closed vocabulary, so the line the closeout writes is a line the
// receipt reads.
const CLOSEOUT_VERDICTS = ['Strong', 'Sound', 'Rough but shipped', 'Recovery needed'];
const VERDICT_LINE_RE = /^verdict:[ \t]*(.*?)[ \t]*$/gm;
function verdictLines(text) {
  const out = [];
  let m;
  VERDICT_LINE_RE.lastIndex = 0;
  while ((m = VERDICT_LINE_RE.exec(text)) !== null) out.push(m[1]);
  return out;
}
function oneVerdict(text, where) {
  const lines = verdictLines(text);
  const words = CLOSEOUT_VERDICTS.join(', ');
  if (lines.length === 0) return { error: `${where} carries no verdict line - write one line at a line start, "verdict: <word>", the word one of ${words}` };
  if (lines.length > 1) return { error: `${where} carries ${lines.length} verdict lines - write exactly one` };
  const word = CLOSEOUT_VERDICTS.find((w) => w.toLowerCase() === lines[0].toLowerCase());
  if (!word) return { error: `${where}'s verdict line reads "verdict: ${lines[0]}" - the word is one of ${words}` };
  return { word };
}
function checkVerdict(milestone, summaryFile, changelogFile) {
  const errors = [];
  const sum = oneVerdict(readOrDie(summaryFile), summaryFile);
  if (sum.error) errors.push(sum.error);
  const cl = readOrDie(changelogFile);
  const head = new RegExp('^###\\s+' + escapeRegExp(milestone) + '\\s+(?:\u2014|-)\\s+[^\\n]*$', 'm');
  const hm = head.exec(cl);
  if (!hm) { errors.push(`${changelogFile} has no entry headed "### ${milestone} - <title> (<date>)"`); return errors; }
  const rest = cl.slice(hm.index + hm[0].length);
  const next = rest.search(/^#{1,3}\s/m);
  const entry = next === -1 ? rest : rest.slice(0, next);
  const ent = oneVerdict(entry, `${changelogFile}'s ${milestone} entry`);
  if (ent.error) errors.push(ent.error);
  if (sum.word && ent.word && sum.word !== ent.word) errors.push(`the summary says "verdict: ${sum.word}" and the CHANGELOG entry says "verdict: ${ent.word}" - one verdict, the same line in both`);
  return errors;
}

function main() {
  const args = process.argv.slice(2);
  const get = (flag) => { const i = args.indexOf(flag); return i === -1 ? null : (args[i + 1] || null); };
  const packet = get('--packet');
  const gap = get('--gap');
  const ladder = get('--ladder');
  const verdict = get('--verdict');

  let errors = [];
  let ran = false;
  if (packet) { errors = errors.concat(checkPacket(packet, path.resolve(get('--root') || '.'))); ran = true; }
  if (gap) { errors = errors.concat(checkGap(gap)); ran = true; }
  if (ladder) {
    const rs = get('--release-state') || 'docs/release-state.md';
    errors = errors.concat(checkLadder(ladder, rs));
    ran = true;
  }
  if (verdict) {
    errors = errors.concat(checkVerdict(verdict, get('--summary') || `retrospectives/${verdict}-summary.md`, get('--changelog') || 'CHANGELOG.md'));
    ran = true;
  }
  if (!ran) die('usage: validate-closeout-packet.cjs --packet <file> [--root DIR] | --gap <file> | --ladder <MNN> [--release-state <file>] | --verdict <MNN> [--summary <file>] [--changelog <file>]', 2);

  if (errors.length > 0) {
    for (const e of errors) process.stderr.write(`FAIL  closeout-packet: ${e}\n`);
    process.exit(1);
  }
  process.exit(0);
}

main();
