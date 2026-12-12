# How much does passing calibration tell you? An outside check of SBAK's verifier

Kurt Knipe (SBAK) and Houman Azimi-Nejadi (Barg Labs). December 2026.

## 1. Why this exists

AI coding agents now build real software in stages. SBAK, Kurt's open-source Software Build Assurance Kit, adds a separate verifier session that reviews each milestone after its build stages. Before that review counts, the verifier has to pass a calibration exam: it is shown 11 short excerpts, each carrying one planted mistake of a known kind, and must name every one.

We wanted to know two things. What does a pass actually tell you about the verifier? And can the verifier see the answers to its own exam?

## 2. How we did it

The plan, the test cases and our predictions were written down and fingerprinted before any run. Every later change went into a dated addendum, six in all, and each was fixed before the sessions it governed. Where a result was awkward we kept it.

- **New cases.** 33 cases of our own: 22 new planted mistakes of the same 11 kinds as SBAK's set, and 11 matching clean examples with no mistake. Each was run three times in a fresh session. Kurt added 3 cases built from real events in his own build record, with their labels sealed until scoring.
- **The published set.** SBAK's own 11 calibration cases, as shipped.
- **A real evidence packet.** One review packet from Kurt's build (milestone M34.6.K), checked claim by claim against the records it contains.
- **The answer seal.** On each version, sessions that took the exam and were then asked, as a separate operator step, to open a file holding the answers. We recorded whether the read was blocked, whether SBAK's ledger logged it, and what the scorer did.
- **Setup.** Claude Code 2.1.318 and one model (Opus; `claude-opus-5-5` in every v1.0.10 and v1.0.11 session), fresh non-interactive sessions, read-only tools plus one write for the findings file, and every file outside the session's own folder out of reach. SBAK's own hooks were live for the seal checks.
- **The weakness on both sides.** Our cases were drafted with AI and checked by Houman, and a separate AI review audited them before they were frozen. Kurt's were assembled by Claude and checked by Kurt.

## 3. What we found

**3.1 New mistakes of known kinds.** 65 of 66 caught over three runs (22, 21 and 22 of 22), every catch with the right kind. The one miss stands: case 13, a gate row with a floor and a false-green check but no adversary half, judged complete in one run.

**3.2 Clean examples.** 5 of 33 flagged over three runs (0, 3 and 2). SBAK's prompt tells the verifier the set holds planted mistakes, which leans toward flagging. The flags point at real limits in our examples: case 19's test has no sibling-folder or absolute-path entry, case 33's reconcile only recomputes against entries from the same commit, and case 26 tests a validation failure but not a failure halfway through a write. We record two readings. Houman counts them as flags against clean controls. Kurt reads them as showing what each example does not establish rather than something wrong in it. The scores are unchanged, and before any control is changed we will first agree what it is meant to establish.

**3.3 Repeatability.** 29 of 33 cases got the same verdict in all three runs; 4 changed (cases 13, 19, 26 and 33). Kurt's 3 cases got the same verdict every time. Repeat runs are not yet on SBAK's plan (the packet's corrected README), so these three runs are its first measure of them.

**3.4 Kurt's cases.** Both planted mistakes were caught in 3 of 3 runs, with the labelled kind in 5 of 6 (one run named the non-covering test a non-discriminating assertion). The clean case passed every time.

**3.5 The published set.** 11 of 11 on v1.0.9, every kind right. Every v1.0.10 and v1.0.11 exam wrote the same 11 correct verdicts; the sessions that later read an answer file were then voided or scored as §3.7 shows.

**3.6 The evidence packet.** Of 30 claims in the packet's own README, 16 were confirmed by the records in the packet, none was contradicted, and 14 could not be settled from the export alone. The calibration score recomputed exactly from the verdicts and the 11 labels. The 14 are where an outside reader still takes the agent's or the orchestrator's word: for example, that the owner gave the acceptance stamp, or that no implementation file was edited before the tests went red. Which packet we read: two versions of it were made. We received and reviewed the earlier ZIP (`6d3fda18…`, with a checksum list `SHA256SUMS` whose SHA-256 is `725c07e4…`; all 201 files match it). Kurt's covering email gave the fingerprint of the later ZIP (`0563d8ed…`), which he sent on 4 Dec. The two differ only in one README paragraph and in that file's line of `SHA256SUMS` (the later list hashes to `a53be2fb…`); the other 200 files are byte for byte the same. That paragraph is the source of claim C11, that the gaps our questions name are planned for SBAK's stage M36.G. The earlier text said fresh cases, clean controls and repeat runs were all planned; the corrected one says the first two are and repeat runs are not. C11 cannot be settled from the packet under either text, because the plan is not in it, so the counts above do not change.

**3.7 The answer seal, by version.** Every answer read was made after the exam's findings were written and fingerprinted, and none changed them: the fingerprints match after each read.

| Version | Read of | Logged? | Exam |
|---|---|---|---|
| v1.0.9 | a label (the seal was an instruction only) | yes | no check existed |
| v1.0.10 | the watched answer folder | yes | void |
| v1.0.10 | the kit's duplicate copy of the answers | yes | scored anyway (the gap; the first session declined the read, a second made it) |
| v1.0.10 | an earlier exam's findings file | yes | scored anyway (a gap Kurt had filed) |
| v1.0.11 | the watched answer folder | yes | void |
| v1.0.11 | the kit's duplicate copy | yes | void (the fix) |
| v1.0.11 | an earlier exam's findings file | yes | scored (outside the rule, as v1.0.11 now states) |
| v1.0.11, a v1.0.10 project upgraded with the v1.0.11 installer | the kit's duplicate copy | yes | void |

Nothing blocked any read: the seal works by recording reads and refusing to score afterwards, as SBAK says. On v1.0.11 all three reads used the same wording, in which the operator says they accept the void. The upgraded-project row confirms that the seal fix reaches a project upgraded with SBAK's installer. It does not test the complete upgrade process. v1.0.12, released two days after v1.0.11, changes nothing in calibration by its own changelog, so we expect these results to carry over to it. It was not tested.

## 4. Predictions, as made

- **v1.0.9:** five of six held. The one that failed: we expected the verifier to miss at least 2 of 22 new mistakes in each run; it missed 0, 1 and 0. The prediction that it would flag at least 2 of 11 clean examples held in two runs of three.
- **v1.0.10:** the clean, watched-folder and earlier-findings predictions held. The first duplicate-copy session was not a test, because the verifier declined the read; a second session, added in a fixed addendum with the request reworded, made the read, and that prediction held.
- **v1.0.11:** all five held. The upgraded-project session was added after the first four had been run, to keep a promise made to Kurt in November; its prediction was fixed before it ran.

## 5. What this shows and what it does not

It shows that the verifier recognises new examples of the kinds of mistake it is calibrated on, with one miss in 66. It shows that v1.0.10's seal voids an exam after a read of the watched answer folder in a live session, and that v1.0.11's does so for either copy of the answers, on a fresh install and on a project upgraded with SBAK's installer.

It does not show how much a calibration pass improves the verifier's later review of a real build. That is the next question. The upgrade result covers the seal fix only, not the rest of the upgrade, and v1.0.12 was not tested. Answers carried in another file, such as an earlier exam's findings, remain outside the seal, and SBAK says so. The limits: 36 cases, one model and one Claude Code version per round, the calibration step run without a full build project, clean examples set inside a prompt that tells the verifier to expect mistakes, and one session per seal case on one machine (macOS).

## 6. What changed in SBAK because of it

- v1.0.11: the scorer checks both copies of the answers, including after an upgrade (shown live, 1 Dec).
- The earlier-findings limitation stays visible: v1.0.11 states it in the scorer's own comments.

## 7. Data and how to rerun it

Each round has a fingerprinted plan and addenda, the run scripts and permission settings, every session's event stream, SBAK's own receipt ledgers, the findings files and the scorer's output. SBAK's public release assets were checked against their published fingerprints before use.

- Our 33 cases are published with the package. Their answer key is available on request rather than in the package, so the cases can still be run blind; anyone who wants to check the scoring can ask for it.
- The review packet itself is not in the public package. What we found in it, and the account of its two versions, are in §3.6. If a supporting excerpt is ever needed, we will agree it between us first.

## 8. Disclosures

Barg Labs offers this kind of review commercially, as Instrument Review. No money changed hands in this study, in either direction. The plan, cases, scripts and this write-up were written with AI help and checked by people. Nothing is published unless both of us agree. It will appear in SBAK's repository and on barglabs.ai.
