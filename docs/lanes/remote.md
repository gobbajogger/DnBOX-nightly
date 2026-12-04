# Lane: remote   (copy to docs/lanes/remote.md; update in every push)
Owner: Codex integration lead (sole Remote lane writer, assigned by the User on 2026-12-03). Existing draft chain: #215 (`lane/remote-ux-20261201`) and child #216 (`lane/remote-ux-usb-plan`). Historical owner and lane receipts are retained below and in Git history.

## 2026-12-03 redesign baseline

The User selected desktop prototype A and touch prototype B. [Versioned design baseline](../design/remote-daw-baseline-20261203/README.md). Keep the old Rule 20/R1 reference and historical review evidence until the versioned rule transition is recorded. Both prototypes were independently tested in sandboxed Chromium at six viewport sizes. This checkpoint records the design and ownership handoff. Combined UI, firmware parity, native scheduling, stock qualification, and release gates are still open. Existing PRs remain drafts.

## Draft v2 recovery checkpoint

Projects now downloads a Draft v2 file and can reopen Draft v1 and v2. It preserves the expanded local tempo, kit, bass, preset and parameter state. Legacy BREAK data and the distinction between unset and zero Motion points survive migration. Draft import leaves device tempo and parameters unchanged. The existing 1,024-row codec limit is enforced when authoring Song rows, so the editor can recover every accepted row.

Independent candidate checks passed the Remote and Workspace suites and the sandboxed download and reopen flow at desktop, phone portrait, and phone landscape. A connected simulated peer received no parameter or tempo edits during Draft import. Full gates and physical device acceptance remain open.

## BREAK audition recovery

Restore browser audition for the five admitted starting BREAK samples on the Remote Sequence page. The local audition panel sits below the device step and generator controls. It uses the existing pinned sample contract, clears playback on route exit, and leaves the step editor available if previews fail.

Independent sandboxed Chromium checks played the admitted WAVs, verified cancellation and failure isolation, and saw no outgoing frames during audition with a connected simulated device. Baseline-versus-candidate checks preserved the existing BREAK editor geometry at desktop and phone sizes. Installer and publication remain on their existing delivery paths.

## Delivered footer correction and current native scope
- Fix #167 feedback layout regression: reserve a stable compact status row so Undo does not shrink the piano roll or hide a resize edge; keep real errors visible and keyboard reachable.
- Independent baseline browser negatives reproduce the geometry loss and end-edge hit failure. Candidate all14 FunkyBeats cases and seven recovery cases pass, with Undo/resize at 1440x900, 390x844 and 844x390. Evidence: `evidence/remote-feedback-20261118/`.
- Exact-head full gate, authenticated status and consolidation are separate delivery steps. No device or gh-pages publication is part of this slice.
- Full gate at `7844570e4d9922b08f67e154fbdd7759589447d1` failed honestly (status `59263165171`): runtime tests rejected an ancestor symlink in the temporary path, loopback HTTP used the proxy, and the Mix fixture attempted Draft export while the conflict dialog was modal. Complete log SHA256 `fc29d6fac2ca1764bc9b713e4d0acbd82e8762da58770dc5f0a9413d76fb45e1` is preserved in the recovery evidence.
- The temporary directory is now a real owned directory with unchanged HOME; NO_PROXY/no_proxy append loopback hosts. All eight affected focused runtime/HTTP tests pass without gate or product changes. The Mix fixture now asserts visible conflict feedback and disabled replacement, dismisses with the real Cancel button, and retains the unchanged-Draft assertion before continuing. No threshold or rejection assertion was removed.
- Independent fixture review found no actionable defects; actual Mix family passes all three sizes (ten sends, five levels, cancel, Undo and five Sound routes), exit0. Log SHA256 `798eb77a3072b4b4b1c7c0bf89ec7606f6d55abbcd83f8ae0cc1e42e2936fedd`. Expanded shared-footer visual review remains separate from owner-PDF acceptance.
- #167 exact successor `9fab9d092887ebab9faf75d9eadf2fec1fd1a5ee` passed the authentic full gate, exit0, status `59265100114`; complete log SHA256 `8539b5efbb474fbc9b3ebc4a66bcf1d2bf090fe42c4d800e0f124efdcf40749b`. Independent shared-footer review inspected 25 states at each of three sizes and scored the bounded layout criteria 10/10. PR comment: https://github.com/gobbajogger/DnBOX-nightly/pull/167#issuecomment-6982824904. Tip is retained by `archive/lane/remote-pr167-9fab9d092887-20261118`; the automatically deleted branch name was restored from consolidated. Exact post-merge gate is running separately.
- Current candidate binds producer4758's native Chicago Sound provider through the existing owning MessagePort for both20-control voices. Exact engine/bank/voice/choice/revision/domain validation, native formatter readback, opaque Undo16, explicit verified busy/noWrite retry and generation retirement preserve independent Draft banks/values/history. Runtime4758 is pinned only in this candidate; its exact-source full gate remains required before consolidation.
- Actual WASM/AudioWorklet acceptance attempt5 passed all three sizes:40controls, both p17 endpoints and outward-key clamp, formatter/revision/expected SET,17edits/16opaque Undo, active-note busy/token retention/manual retry, away/back stale-choice refusal, pending READ/SET/Undo retirement, distinct-voice pending READ supersession, authored nondefault Draft banks/values and both Sound Undo/Redo histories, exact exported bytes and MIDI0. Preserved negative attempts exposed fixture selector and retired-session clock mistakes, not established product defects. Final test adds session/request/voice qualification to audit lookups; compilation and independent source review pass, and the mandatory published-head gate will execute these final bytes.
- The independent owner-PDF audit found three semantic panels using8px despite the R22 panel token7px. Mix, Connect feedback and startup error now use `--r-panel`. Actual baseline was red; all18 UI/size cases pass after the correction, including an11px active-token change with unchanged bounds. Independent actual panel captures support scoped10/10. Both new browser tests are registered in `test:browser`; the sandbox contract sees17 launch sites with0findings.
- Independent native layout probes use the existing R22 hit token40px and mounted live canvas glyphs. Initial probe assumptions of44px and retained SVG were corrected against source; product dimensions and thresholds were not changed to satisfy the probe.
- Evidence and recovery: `docs/LIBRARY-INDEX.md` and https://chatgpt.com/space/page_d663ea30f1b48191acd9762ff4732a33. Source/tests remain on this lane; complete logs, receipts and recovery instructions are in the named evidence archive.

## Whole-lane acceptance remains open
| ID | Status | Evidence or remaining work |
|---|---|---|
| C1 | FAIL | Footer9fab full gate passed; post-merge dd3 and this new4758 candidate still require their exact terminal receipts. No result is inherited across SHAs. |
| C2 | PASS | Candidate fast-forwards through merged consolidated dd3; no files deleted. Recheck live before delivery. |
| C3 | FAIL | Footer75-state and R22 panel reviews passed their bounded criteria. Final native Sound visual review and whole-page owner-baseline acceptance remain separate. |
| C4 | FAIL | Footer9fab limits passed; new native candidate limits must run in its full gate. |
| C5 | FAIL | R1/R5/R6 and universal live/native coverage remain open. |
| C6 | FAIL | #167 merged after exact-head gate/review; current native/R22 slice remains draft until its own qualification. Whole-lane completion remains open. |
| R1 | FAIL | Historical gate renders 109 screens but compares only 5 baselines; 104 have no baseline. Owner-PDF/page acceptance is not established by gate success alone. |
| R2 | PASS | Scoped browser/source port coverage for roll, step sequencer, mixer, launcher and synth editor; MIT notice retained. Native binding completeness is tracked in R6. |
| R3 | PASS | Candidate 14 actual gesture cases pass, including create/move/Undo/resize/delete/zoom/pan and no tool row. Explicit physical-touch timing and slow controls preserved. |
| R4 | PASS | Existing thin per-step velocity/chance/pitch/pan lanes and no selected-note panel retained; actual step lane cases pass. |
| R5 | FAIL | Shared-footer75-state and R22 panel18-case checks pass all three sizes; full owner-baseline/page/keyboard acceptance remains open. |
| R6 | FAIL | Mix29 and real observer subset qualified; actual Chicago40 candidate acceptance passed, but final published-head gate is pending. Full native controls and TouchOSC/host integration remain incomplete. |
| R7 | FAIL | Footer9fab structural detector ran9 fixtures in normal sandbox, exit0. This new candidate still requires its own exact full-gate fixture run. |

## Remaining owner requirements and dependencies

The actual24-page owner PDF and eight correction notes were audited independently. Chicago's duplicate raw list is removed; modeless roll and thin per-step lanes have scoped tests; Chicago WAVE has real names/blends. The remaining real SuperJ6/Synth One maps, native transport/playhead and broader envelope/control observers require their upstream catalog/formatter/runtime contracts. The current JUNO map cannot be renamed to imply those contracts. Historical visual rendering still has104 missing pixel baselines; do not auto-promote them. Complete page-to-owner comparison, full keyboard/reachability coverage, TouchOSC emitted/received protocol fixtures against the actual host and cross-lane firmware/website R22 proof remain open. No fabricated live FILTER stage, transport position or engine state is acceptable.

## Preserved requirements and scope
R22 and owner page geometry; flat shared styling; live glyphs represent real parameter action; full-row available envelope stages; circular TAPE reels; pan L50..C..R50; no tool row or selected-note panel; controls/values only on Remote screens. No invented FILTER/live transport/native state. Follow handoff consumer lifecycle and Draft separation. No main writes, force-push, device access, Codex or Actions. Source transfer/push uses GitHub API; no network Git.

## Deletes
None.

## Conflicts noted
Current owner handoff supersedes older Dot/Codex execution guidance and preserves the existing lane/PR. Current user prohibitions remain binding. Runtime and browser credentials are reused in place; none are copied into source or evidence.

## Prior delivered slices

- 2026-11-18: #167 feedback recovery merged as `dd3e2cfb7a0cde404415029e6d1bca3aefb7960a` after authentic full PASS at `9fab9d092887ebab9faf75d9eadf2fec1fd1a5ee`, independent three-size footer review and archived tip. Exact post-merge qualification is tracked separately.

- 2026-11-17: Item 1 FunkyBeats R22 port merged via #153 (squash 5840d8aa2dbe60d5d2aaa5dc2be6742d9d49eb21); DNBOX-GATE: PASS 01fc2421780b0336e9d942bcc45c5688ca3ebd3f.

- 2026-11-17: Shipped Remote module closure corrected in #157 (squash 234f38958fdfa1c6ace0c6c8ebf5ad42ff8b2a7d); DNBOX-GATE: PASS 6a4918230389638dad5f08e8b73e15797627465d.
- 2026-11-17: #158 modeless gestures squash-merged as 45d98696646fb50e08de12858edd2e13eaae1a32; external PASS status on f2986b316aed8ffe8636fa466496e4f72e9f0c22, local full PASS only on earlier fc08e3bd; exact consolidated post-merge gate failed visual networkidle timeout (browser chain passed), diagnosis ongoing.

- 2026-11-18: Merged consolidated 495d212282434fad6be5256dca7aa4d0962d404b into the per-step parameter candidate for PR #159. This keeps the starting-breaks preview changes in the same checkout as the Remote. Next gate covers both on this merge.
- 2026-11-18: Replaced the Remote's square TAPE tabs with the firmware's digital-delay threshold, two round reels, phase-dependent spokes and wear bar. FX encoder glyphs now follow the edited parameter in the Mix view. Added reel geometry, wear range and actual browser-pixel regression coverage. The catalog entry for Wear lacks a bound control in the current Mix view. End-to-end tape playback and the full page comparison remain open.

- 2026-11-18: The local Remote comparison repair supplies a BREAK sequence draft with two loop assignments, 16 slice overrides and the five pinned auditions. Connect distinguishes missing catalog and missing MIDI ports. The Mix view edits the stored 0–127 FX Wear parameter, shows its percentage and updates both the reel glyph and the saved draft. These edits remain local to the draft. The full lane acceptance and connected-instrument qualification remain open.
- Independent browser review found the legacy BREAK note editor was unreachable and a naturally ended preview retained its Stop button. The Slices/Notes switch now keeps historical note edits accessible, and preview controls follow the media state. With an active simulator lease, editing Loop A, step 5 and Tape Wear emitted zero DNR2 frames and kept Apply disabled.
- Chicago and compact JUNO now share a full-width envelope row with four editable percentage controls in both local bass slots. Chicago's compiled VCA values match the firmware oracle at all 512 stage/settings. JUNO uses its own linear attack and decay and geometric release. Miami has no ADSR row. Drafts carry targets only. The source firmware rotates Tape's circular spokes on measured input/wet activity; the Remote protocol exposes stored Wear and delay type but no activity reading, so offline transport cannot assert a spinning tape.

- 2026-11-18: #159 squash-merged as dfdca35dc6aec44c74552c74e2d27e3a3ec8cd0c; DNBOX-GATE: PASS 7671156a44576c2ec05a893767ca1d74c3c1707b. Native observation runtime deployment remains separately qualified.
- 2026-11-18: #163 Mix family squash d372ce1b3d12; exact d602ce5a full remote gate PASS, alias-safe edits/Undo and three-size browser checks; host binding and deployment remain separate.

- 2026-11-18: #164 native Mix/Master/FX squash ff164b72cb10; exact 9976c75b full remote gate PASS, 29 controls with adopted readback/Undo and three-size gesture/lifecycle tests; deployment remains separate.
- 2026-11-18: #165 accessibility squash d1812209e61d; exact bceeebf0 full remote gate PASS, current encoder values and stable slider names; first visual timeout retained as unresolved external-load diagnosis.

- 2026-11-18: #166 glyph-domain correction squash cd2926dc7892; exact f8892ae7 full remote gate PASS with raw0/1/2/127 browser checks at all three sizes; initial ENOSPC failure retained.
- 2026-11-23: #183 merged as 46acab30bb5a5d51f8431be0797d3be7ff5e7576; [exact focused proof](https://github.com/gobbajogger/DnBOX-nightly/pull/183#issuecomment-7088175751) passed both Chicago slots (40 native edit/readback/Undo checks plus touch); scoped landscape review passed, whole-page owner parity remains open.
- 2026-11-23: #185 merged as 9951781f9153932068b38aff77984fba2fa8dbb8; [exact focused proof](https://github.com/gobbajogger/DnBOX-nightly/pull/185#issuecomment-7088266364) at head 0fc68bbd verified step 16 edits only the in-window hit, keeps the terminal pulse, and restores the exact Draft on Undo.
- 2026-11-23: #187 merged as 9253b0a6bdefb272345badfc2d31825ff65558e6; [exact-head proof](https://github.com/gobbajogger/DnBOX-nightly/pull/187#issuecomment-7088418623) at 9c155fa3 passed Shift+wheel horizontal pan and unchanged wheel, pinch and note state; independent 10/10 at three browser sizes.
- 2026-11-23: #191 merged as `99add075`; [exact-head proof](https://github.com/gobbajogger/DnBOX-nightly/pull/191#issuecomment-7090914705) qualifies the isolated Miami Carrier WAVE edit, fresh readback and Undo fixture, not production Remote admission.

## 2026-11-30 live Remote repairs

This slice starts from integration and targets the published browser workspace.
It keeps PR #206's device controls in their existing lane.

- Sequence opens the drum grid for 808/909. Notes, Song, Motion, and More
  actions are reachable by keyboard and on phones. Roll navigation can reach
  every note, including the trace-end pulse.
- Draft files retain their schema. Opening one restores engine selection and
  visible roll geometry. Draft Review includes pattern targets and bank choices.
- Connect diagnostics reflect browser support and reviewed catalog admission.
  The published build still requests no MIDI access without a reviewed bundle.
- Stage the already integrated BREAK labels with their shared module and panel.
  Stage the current emulator loader using the pinned artifact and scoped
  compression fix documented in the web lane. Compare the full Pages overlay
  against its parent before promotion.

No files deleted. Firmware-backed Remote acceptance and whole-lane completion
remain open.


## 2026-11-30 combined source reconciliation

PR #206 is reconciled with the later #210 accessibility and editing repairs. The current More actions and Open draft buttons, focus restoration, endpoint note geometry, Motion keyboard control and Patterns/Song routes remain. DNR3 pages, firmware controls, connection and tempo handling come from #206. Retired Remote-emulator journeys remain as historical files; the active browser chain tests the dedicated emulator route. This is source integration; browser and physical-device acceptance are separate.

## Typed Remote product draft · 2026-11-25
The both-engine bridge is applied to product source with the ARP & Steps route beside (not replacing) Bass track notes. See [focused evidence and release blockers](../remote-verification/typed-product-admission/README.md). The website and full typed release are not promoted; native owner-generation and sandboxed Chromium gates remain.
The client now negotiates the coherent synth owner token; a typed receiver without it is read-only in the new editor. Local typed host round-trips pass with the updated receiver; the touch browser and real target runtime gate are still open. Nothing is promoted or published.

## Mobile MIDI admission checks · 2026-11-25
- The product connection test now explicitly exercises a missing Web MIDI API and denial of its SysEx permission. Both must remain Disconnected with usable Draft controls and no outgoing edits; the denied case must actually request `{sysex: true}`.
- Focused Node suite: 217 passed, eight skipped, zero failures. The new touch fixture compiles, but sandboxed Chromium did not start because the browser executable was missing. A mock touch pass would verify Remote gestures and navigation, not a real phone's USB or SysEx connection. No phone connection or new release is claimed.

## Same-candidate Remote acceptance still open
- In a connected Init-only fixture, open Bass Sound with a settled typed owner and verify that its controls replace Draft bank and preset selectors. Separately verify that a fallback Draft preset choice produces no PARAM_SET. Source bank names are not a list of installed banks.
- Exercise actual pad ingress on the same firmware candidate the page is connected to, then capture the resulting VOICE and a separate POSITION witness. A note injected over external MIDI proves transport, not the pad input path. VOICE identifies a sounding row, not its source or step. Keep this separate from protocol-only and mobile mock tests.

### Combined source check, 2026-11-30

The reconciled Remote Node suite passes 217 tests, with eight firmware-runtime checks skipped because their optional native artifacts are absent. The Workspace unit suite passes 92 tests; all source-event regression programs pass, including correction, sound, draft round-trip and lifecycle checks. These checks are not browser or physical-device acceptance. Browser review remains required before publication.

Three incoming expectations were stale relative to the newer integration source: named Open/Download draft file actions are allowed while a separate Draft connection mode is not; a download request is not a confirmed saved project; and Sequence routes drum parts through the shared sequenceView helper while manual Notes remains accessible. The fixtures now check those retained behaviors. The event-double Projects click now supplies the dataset that actual element targets have. No product file was deleted.

### Publication disposition, 2026-11-30

The combined Remote source is retained in integration. `npm run test:remote`
passes220 tests with eight optional native-artifact checks skipped; Workspace
unit and source-event regressions pass. Browser acceptance is NOT_RUN: the
required standard headless-shell executable is absent, its CDN download returns
HTTP403, and the cloud test devices are offline. No sandbox or gate was changed.
The Remote live overlay is held; the installer/package publication is separate.

## 2026-12-02 Remote console finish

Continue the approved DAW map and guarded-edit draft in [#216](https://github.com/gobbajogger/DnBOX-nightly/pull/216), based on the [#215](https://github.com/gobbajogger/DnBOX-nightly/pull/215) page map. The new built-browser sweep covers seven viewports and every exposed Sound voice and engine. Compact layouts keep all seven workspace tabs visible, give BREAK controls and dense bass Sound cards room for full labels, and keep the pane clear of phone safe areas. Motion tracks the piano roll's zoom and pan. Projects follows the visual order for keyboard navigation.

Remote uses the approved R22 controls and firmware glyphs. For interaction references, see Ableton's [MIDI editor](https://www.ableton.com/en/live-manual/12/editing-midi/), [Session View](https://www.ableton.com/en/live-manual/12/session-view/), [Mixer](https://www.ableton.com/en/live-manual/12/mixing/), and [keyboard navigation](https://www.ableton.com/en/live-manual/12/accessibility-and-keyboard-navigation/).

The baseline umbrella suite reproduces two iOS installer failures due to an undefined `packageXdata`. The legacy BREAK publication browser fixture waits for `Play BR1 1`; the current Remote uses the slice editor. Exact-head evidence belongs on #216. Physical Elite and Pro USB latency and audio timing still need device verification. No files deleted.

### Pass24 Remote UX candidate, 2026-12-02

Continuation of draft PR #215 and the [Pass22 evidence](https://github.com/gobbajogger/DnBOX-nightly/tree/docs/remote-ux-pass22-evidence). Candidate addresses all seven visual findings: compact stage-specific connection notice, reserved portrait band (including 320px wrap), matched lane-switch spacing, responsive drum Sound groups, sparse RIMSHOT and BREAK Sound. The revised grouping is a candidate design choice, not owner visual approval. No control, parameter identity, glyph implementation, MIDI/DNR3 framing, device write, installer, or Pages change. Production browser regression coverage added for all 22 voices and sequence routing on all five parts. The reduced sandboxed Chromium fixture (representative markup and copied layout declarations, substitute font and placeholder glyph geometry) ran 49 drum/BREAK cases with no geometry failures and four header cases with no text clipping, no 844/1024 transport displacement. Production browser qualification and independent visual review remain open; the connector supplies exact files and prior screenshots, but cannot mount the full production checkout into the local browser runner and direct clone is unavailable. Corrected the prior unsubstantiated Chromium claim in the PR comment. No merge or publication.

### Live mixer drag and touch follow-up

Browser candidate based on draft PR #215 (`06de35e`). A connected track-level
drag sends guarded DNR3 edits while the pointer is down. One request may be
in flight and the newest unsent level replaces older ones. A final device
read confirms the level and the entire gesture owns one Undo. Cancellation
restores the original level when the device still holds a value attributable
to the gesture. External changes win on conflict. Retired sessions discard
queued writes. The wire format and v1 Draft schema are unchanged.

The browser proof uses a delayed DNR3 test peer for pointer and touch
coverage. Physical USB/Bluetooth latency and audible response require device
verification. The available public emulator has no DNR3 handler.

Touch layouts use two banks of 16 Patterns with 44 px pads. Track shortcuts
use the same routing as the track strip. The Bass rolls use modeless edits
and a tap-accessible action dialog. Drum Voice steps and tempo have larger
touch controls. Phone landscape shares the lower lane between Bass B MIAMI
Motion and the standard parameter lane. Legacy Remote URL aliases retain
their redirects. This is a local draft follow-up for browser review.

Verified in sandboxed Chromium: all 25 FunkyBeats cases and all 48 Remote
control cases, Mix and draft recovery at three viewport sizes, 844×390 route
coverage, and delayed-peer mouse and touch fader tests. Remote unit tests,
Workspace and product tests passed. Eight Remote unit checks require
optional native inputs. The installer continuity fixture (two failures)
and the legacy visual gate's removed header selector also fail on the
unmodified draft baseline.

## 2026-12-02 full-console Remote follow-up

This source update continues draft [#216](https://github.com/gobbajogger/DnBOX-nightly/pull/216)
from `bc7aa607`. The shared transport keeps connection details below the shell.
The 844×390 console fits both drum grids with Accent, the Bass roll,
and five Mix strips with Master, Reverb and Delay. Touch layouts use the two
pattern banks and desktop keeps all 32 columns. Precision edits, the Song
table, Motion and Projects reuse the existing Draft and negotiated Live paths.

Review covered the seven workspaces at 1440×900, 390×844 and 844×390 alongside
the pinned 240×240 R22 reference. The follow-up includes regressions for
connection overflow, portrait PAN labels, focused Motion steps, modal history,
and focus restoration when device readback retires an edit. Exact-head test
results are recorded on #216. Physical Elite and Pro USB/audio timing remains
open alongside the existing lane qualification items.

## 2026-12-04 isolated DAW contribution (not a competing lane)

Owner requested implementation and real mockups. Based on #216 b9d8621316d3cc5d2562f1d6e65d5499826d1a56; hand back to the assigned lead. Candidate adds a bounded 16-repetition window of the existing Draft Song, preserving row editing, native indices and no device playback claim. It also repairs dropped rapid launches: one submitting request, newest unsent per track, confirmed cues distinct, retired send guards and uncertain-state reconciliation. Existing DNR3 wire encoding is unchanged. No new firmware capability is claimed.

Local focused evidence: 19/19 Node checks (8 projection, 7 controller queue, 4 predecessor controller checks with intentional duplicate-click expectation updated). Original controller and old test blob identities verified; local controller tests imported an isolated fixture with the exact codec CAP/NOTIFY_KIND exports, not the full codec or native runtime. Red runs: projection 7 failures before implementation, queue 6 failures on original source, duplicate regression 1 failure before fix. New app/client/link/launcher wiring and two added integration tests are **NOT_RUN** on a full checkout; full Remote/Workspace/build/browser/native/physical and independent review remain open. No sandbox was disabled. Browser preview PNGs are local SVG design renders, not production browser evidence. Continue #216; do not mark ready, merge or publish. No hardware writes.
