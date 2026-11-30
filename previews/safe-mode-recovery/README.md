# Safe Mode recovery browser simulation

This preview runs an exact snapshot of the candidate installer against the fake
Web MIDI board from `install/tests/safe-mode-recovery-browser.py`. It is a UI and
served-byte check, not a physical keyboard or native flash test.

## Generate after changing the candidate page or pins

From the site checkout:

```sh
python3 -B previews/safe-mode-recovery/generate.py
python3 -B previews/safe-mode-recovery/check-fixture.py
```

The generator checks both local immutable package blobs against the candidate
pins. It changes only files inside this preview directory. It preserves every
original module tag and module body, records the source HTML and harness hashes,
and adds a base URL, a frame-blocking policy, and an early bootstrap. No raw
package is embedded. The bootstrap fetches the selected immutable public package
and verifies its size and SHA-256 before creating the fake board.

The fixture check compares every logical byte, request address/length, and
postflight reply against the Python harness for both models; checks JavaScript
syntax and source module preservation; and proves the early immutable MIDI stub
does not call native MIDI even if the external bootstrap is absent. It writes
`static-checks.json`. These checks do not replace the browser scenarios below.

Publish this directory and both pinned package paths before using the preview.
The ordinary shared site CSS and module assets must also be available. Promotion
of `install/index.html` is not required: the preview has the candidate's embedded
catalog.

## Three manual UI scenarios

- `/DnBOX-nightly/previews/safe-mode-recovery/?model=elite`
- `/DnBOX-nightly/previews/safe-mode-recovery/?model=pro`
- `/DnBOX-nightly/previews/safe-mode-recovery/?model=pro&refuse=1`

Wait for **fixture ready** in the yellow **SIMULATED KEYBOARD** banner. Click
**Connect USB**, check **Keyboard shows DnBOX SAFE MODE**, accept the development
build checkbox, click **Install firmware**, and confirm the SAFE MODE dialog.
The app controls, transfer logic, package checks, status, and receipt are the
candidate installer. Reopening a scenario resets the board.

Successful cases must show the app's **Recovery installed** status and a green
**PASS** banner: stage 1 = 22, stage 2 = 1804, upgrades = 2, zero served-byte
mismatches, no unexpected MIDI or page errors, at least two unanswered editor
probes before recovery, and postflight commands exactly `[51, 52, 15]`.

The refusal case must show a sample-boundary error with `-20`, stage 1 = 22,
stage 2 = 27, upgrades = 2, no postflight commands, and no completion log. The
banner's PASS means the expected refusal was correctly displayed, not that an
installation succeeded.

The banner exposes live counters and a JSON evidence panel; the same evidence
is available as `window.simulation` and the original counters as
`window.board.stats`. The package, source HTML, and harness hashes are also in
`manifest.json`.

## Isolation and scope

An inline head guard replaces `navigator.requestMIDIAccess` synchronously with an
immutable fake-access promise before loading the external bootstrap or any
installer script, so missing preview assets cannot enable native MIDI. It never
retains or calls native Web MIDI. The fake harness differs only in resolving that promise
instead of replacing the navigator property itself. Sample/project frames are
blocked by preview-only CSP, links outside the simulation are intercepted,
GitHub report reads return an empty fixture, new windows are disabled, and
non-read fetches are rejected. The live installer is not modified.

This exercises the safe application identity, stage transition, request
servicing, terminal error presentation, strict postflight, and UI flow. Native
loader/package replay remains separate evidence. The preview does not establish
that any physical keyboard has recovered, preserve real device state, or send
an install report.
