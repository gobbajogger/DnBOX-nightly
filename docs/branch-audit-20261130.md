# Nightly branch audit and candidate, 2026-11-30

## Scope and source pins

This audit inspected all eleven remote branches through fresh GitHub refs and
compared their trees and ancestry. The integration base was
`3816024900466f8c096884663323a99b64c06879`. The public artifact base was
`041614b51726cabea0f2bb38841395e7067d324e`. No branch was deleted, force-pushed,
or silently treated as merged because similar work appeared elsewhere.

| Branch | Inspected tip | Disposition |
| --- | --- | --- |
| `backup/dot-20261116` | `3c6ec2d6c09912a9b7a182667752690e3a9742de` | Preserve backup. Two unique historical commits include BREAK preview/provider work; current starting-breaks code covers that purpose with different bytes. No wholesale merge. |
| `backup/integ-before-start-split-20261116` | `b39e99c4197544037896fd4ed463a338a5d423c3` | Fully ancestral to integration; preserve protected backup. |
| `gh-pages` | `041614b51726cabea0f2bb38841395e7067d324e` | Publication base. Backport its latest installer, catalog and assignments; retain all unrelated published assets. Never merge the artifact branch wholesale into source. |
| `integration/dnbox-consolidated` | `3816024900466f8c096884663323a99b64c06879` | Source base; contains the later draft-file, navigation, focus and note-endpoint repairs. |
| `lane/integ` | `a6d3dd6572a8e0a3a77350c70a105a8393a51105` | Divergent historical renderer, gate and evidence work: 48 unique commits, 41 commits behind. Ideas inbox is already retained. Preserve remaining work for selective qualification; do not replace newer source with this tree. |
| `lane/remote` | `adfd60efc2adc3cf85e11161281dafaf2948cd8e` | Divergent older Remote/emulator architecture: 92 unique commits, 51 behind. Not an ancestor of PR206. Its native runtime, preset and UI work remains available; no destructive bulk merge. |
| `lane/web` | `4ff7395bd365001f633727b9233ebbca6bf5539d` | Older lane: 14 unique commits, 57 behind. Several focused changes already arrived through PR180/181/182/184/186/190. Current published BREAK page matches this branch, but remaining R22 work is not wholly qualified. Preserve. |
| `lane/web-preservation-20261124` | `82efff5ef31f1f47b045d878910db6324ca03ed9` | One unique commit, 14 behind. Much product code overlaps PR206/208; its unique Projects exchange trace reader, worker, provider and runtime-pin work needs separate qualification. Preserve; stale installer must not replace the live page. |
| `lane/web-remote` | `ac9001e01566fedebb0cc301f3a2090d079c3a06` | PR206 reconciled locally with the later integration repairs. Typed DNR3 controls, drum pages and firmware labels retained alongside truthful local draft-file actions and accessible Notes/Patterns/Song routes. Browser acceptance remains a separate gate. |
| `lane/web-workspaces` | `fc2ca0489f22de00410037df46390712473493f2` | PR208 safety work reconciled with the newer published installer. See the explicit policy decisions below; its older blanket removal of recovery/default-sample features is superseded. |
| `main` | `30d6d5caa6f60d1fa8847fb840055d41a7eeba20` | Seven unique commits modify AGENTS/README only; 281 behind integration. No code promotion to main is part of this candidate. |

Unique-commit counts describe ancestry, not the number of missing features.
Published fixes can have a different commit identity, and several old lanes use
competing implementations. Preserving those tips avoids losing unqualified work.

## Installer preservation and PR208 reconciliation

The starting page is the current live installer plus the local font work. The
saved font commit `e9c2b00afc9b052e9616cd37f17858adc1a4ea4c` alone predates the
latest live raw-slot fix. The shared Pages worktree contained that fix restored;
its input page SHA-256 was
`b851f393b2ea1d16ba266e7e12825ba1b0171a39dde78ab7d8ec7bf3e9a94e66`.
That complete page, rather than the older saved commit or source copy, was used.

The candidate preserves scanner-empty, non-erased flash as an opaque full-extent
backup. It retains and rereads both that raw sidecar and the regular archive
before accepting the backup. Changed raw extents stop the install. Existing
recognized or raw BREAK data is read back after installation and is never
replaced by bundled defaults.

PR208 adds preflight-versus-backup layout comparison, strict addressed reads,
inventory consistency, exact archive retention for occupied same-map slots, and
snapshot commit binding to the original product and input/output port objects.
An update that would move occupied user samples or raw extents now stops before
OTA. A post-reboot model/version match cannot establish physical-unit identity,
so automatic migration of saved user data was removed.

Protected catalog/factory installs still require atomic snapshot support.
Existing local/stock intake keeps its warning path when preservation support is
unavailable; known occupied or raw data cannot use that fallback. The later
published exact-pin SAFE MODE recovery path and fresh-layout bundled defaults
remain. PR208's blanket prohibition of every recovery/default-sample path was
not adopted. Legacy local loader recovery keeps the existing admission rules;
catalog/split builds still refuse blind loader resume, including a write-27
stall. These decisions preserve the current supported paths while closing the
identified migration risk.

Font work validates the package XDATA envelope and requires the running firmware
to report active fonts and the expected sixteen-byte header before success.
Connect-time font diagnostics are read-only. These checks do not identify the
physical keyboard's historical font failure or prove the full installed font
payload by readback.

## Catalog and publication

The stable/default entry remains `nightly-94197fc8-dev` (0.0.26). Only the current
0.0.31 TEST entry is replaced, at the user's request, by
`nightly-8c92eaa1-consolidated-dev`, firmware commit
`8c92eaa1ea45924d7f121b9de7d7db2be8247b0f`, tree
`45e6321b7e99c43173737cabb97be6b2b861be08`. It remains explicitly device untested.

| Model | Package bytes | SHA-256 |
| --- | ---: | --- |
| Elite | 857761 | `78618c1b42f97f42502b95a1a02399cc8ef96dc57c1ff12343e64b01cc59dc1b` |
| Pro | 857761 | `1b70304dc4e1abc8dc99a91dc0c5dfb9c10ba7a4e0050cc9b1631109ec8c57d3` |

TEST packages use `artifacts/nightly-dev/<sha256>/<filename>.fwsc`. Existing
package paths remain immutable and are retained. The replaced TEST entry's old
identity remains in Git history and its original artifact files remain present.
The historical FINAL-GOAL instruction and current task authorize this TEST
publication route; a `dev_validate` marker is not treated as evidence.

Publication sequence: review the merged source and the precise Pages overlay;
verify both candidate package bytes and native evidence; complete focused
installer and browser gates; then let the sole publisher update the source and
Pages refs. Verify the served installer, catalog and both package digests after
deployment. No GitHub Actions or hardware writes are part of these checks.

The publication worktree starts from the live commit. A full source rebuild
also changes unrelated Samples, Projects and reference files, so only the
reconciled source paths are overlaid. The existing emulator and screen runtime
pins are checked, and their published bytes and links are retained.

## Focused evidence and limitations

Before the final catalog substitution, the complete focused installer command
passed 223 tests with no skips. It covers font corruption/fallback, read-only
connect diagnostics, split/SAFE MODE loader holds, exact FDATA readback, backup
retention failures, raw opaque preservation, changed layouts, and port changes.
The final metadata-only substitution is checked again before handoff.

`npm run test:remote` passes 220 tests, with eight optional native-runtime checks
skipped. `npm run test:workspace` passes its 92 unit tests and every app event
regression program. These are not physical MIDI or browser touch acceptance.
The first browser attempt could not launch the required Playwright headless
shell; the standard Chromium download returned HTTP403 and the cloud test devices
were offline. Browser acceptance is NOT_RUN. No sandbox flag or test threshold
was weakened. Remote source is consolidated but its live UI overlay is held.
Only the reviewed installer, catalog, assignments and two firmware packages
are prepared for publication; independent review remains required.

The full-file installer pin is a reproducibility check, not a declaration of
independent review. The old forty-entry catalog fixture and duplicate assignment
path expectation were updated for the current forty-two-entry published
catalog and the canonical product assignment ledger. Draft label fixtures retain
the newer truthful Download/Open draft behavior instead of the older PR206
"Project saved" claim.

### Final focused replay

The final installer (SHA-256
`da3111c5f887f740fe4fe8bae4165de56c2e131987581cb53a4b5f18600eaa28`)
passes227/227 focused tests, including a real inline-code transport regression
for a known raw header followed by a wrong-address or failed body read. Raw
occupancy is reported immediately, before that body read, so these failures
cancel the snapshot and send no OTA or sample-write commands. A separate
regression preserves the ordinary warning path when no occupied/raw data is
observed. The complete Product chain and16 rendering/parity controls pass.
Evidence is in [the candidate receipt](installer-recovery/combined-20261130/receipt.json)
and its adjacent logs.

All34 declared installer runtime paths match the publication worktree exactly.
The broad whole-site parity tool also compares unchanged Samples and Projects
renderings and the qualified renderer's catalog key order; these differences
are documented, not reported as a whole-site PASS. The canonical installer is
byte-identical to the candidate page, and the qualified-render catalog values
and full remaining page match. Unrelated published pages remain unchanged.
