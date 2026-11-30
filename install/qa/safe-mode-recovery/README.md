# SAFE MODE recovery installer qualification

This change adds a screen-confirmed recovery route for a running SMK-37 Elite or Pro DnBOX application whose editor service is unavailable in SAFE MODE. Recovery revision 0.0.28.1 uses the current complete 0.0.28 application, including its encrypted in-application startup tables, with a corrected RAM updater. Normal complete-build installation and the stable 0.0.26 default are preserved.

The exact firmware source is `5d658f83f0d88e3e4d5fdd2a8c5354d13aceaace` (tree `6a84494773c09d0b4b1d5efbe58bc4763e2fb26c`). Native build, package reconstruction, sanitizer replay, compiled-app verification and preservation evidence are in that source's `docs/installer/safe-mode-recovery-f6/` directory.

## Final package identities

| Model | Bytes | Package SHA-256 |
| --- | ---: | --- |
| Elite | 857761 | `baaec3c668422a998e6659eda09e3229fe3732f5b790a0b4b6a6ad51223c4346` |
| Pro | 857761 | `9a3f30074765849e74ff928c0ca5b83ec5ade02ef1420837c199ae5d1886be10` |

Only the RAM updater payload changes from the current complete 0.0.28 package. Its required descriptor, alignment and container checksums are recalculated. Application/controller, XDATA, factory bank and bundled BREAK bytes are retained. SAFE MODE recovery leaves existing samples/projects in place and does not upload bundled BREAKs or create a fresh sample backup. Oversized or unsafe sample headers still stop the updater before writes.

## Verification

- 132 Node tests pass for the merged page, including the existing normal complete-build and automatic-backup paths.
- Both native models pass all four initial states: original or current application, each with erased or corrupt startup tables. Stage one serves 22 requests; stage two completes 1780 requests. Samples, shadows, projects, calibration and protected ranges remain unchanged. Thirty-two oversized-header runs refuse at request 19 with complete NOR equality.
- Cloud Chrome UI exercised the actual candidate controls against an isolated fake Web MIDI device. Elite and Pro each completed 22/1780 requests, zero byte mismatches, zero page errors, and strict postflight commands 51/52/15. Pro refusal displayed terminal error -20 after 19 requests with no success/postflight. `browser-ui.json` records observed evidence.
- A subsequent copy-only adjustment replaces the inherited backup assertion with acknowledgement that SAFE MODE cannot make a fresh backup. It does not change admission, transfer, packages or postflight. The final-copy test log records the same 132 passing tests.
- Independent audits verify source tree, metadata equality, retained prior catalog entries, package and embedded-loader identities, encrypted FITTAB contents, and public HTTP bytes.

The isolated preview is at `previews/safe-mode-recovery/`. Its early immutable MIDI stub prevents hardware access even if the bootstrap fails. Browser UI and host replay do not prove physical keyboard recovery or the hardware flash controller's behavior. Completion in the real installer additionally requires the application and read-only postflight responses.

Files whose names omit `complete-` and refer to the earlier 9891/d42-based candidate are historical evidence only; that candidate was never enabled by the live recovery registry. The final registry contains only the complete-application packages above.
