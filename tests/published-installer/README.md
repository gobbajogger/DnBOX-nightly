# Published installer regressions

These five suites retain the final installer regressions from the Pages
checkout. They extract and execute the actual inline JavaScript from the
canonical source page at `web/product-site/install/index.html`. Catalogue reads
use `web/product-site/versions.json`; the loader hold suite also checks the
catalogue embedded in the page. The original assertions and orchestration are
unchanged. Only input paths and the firmware fixture resolver differ.

From the source repository root, run:

```sh
DNBOX_PAGES_ROOT=../nightly node --test tests/published-installer/*.test.mjs
```

`DNBOX_PAGES_ROOT` must point to a separate `gh-pages` checkout that contains
the firmware artifacts referenced by the source catalogue. Relative values are
resolved from the command's working directory. No firmware binaries are copied
into this source directory and no fixtures are downloaded by the tests. A
missing environment variable or required artifact fails clearly; it never
skips the affected test.

| Suite | Coverage |
|---|---|
| `font-readback.test.mjs` | Actual package font extraction, including both 0.0.31 models, CRC rejection, strict ED_XDATA replies, completion ordering, resume and connection changes |
| `bundled-breaks.test.mjs` | Exact bundled BREAK validation, preservation of verified existing samples, sample readback and completion ordering |
| `connect-font-diagnostics.test.mjs` | Read-only INFO/font diagnostics, malformed or absent replies, stale scans, disconnects and recovery eligibility |
| `safe-mode-recovery.test.mjs` | Recovery admission, consent and port continuity, font/FITTAB/bank/map postflight, and actual embedded FITTAB extraction |
| `loader-recovery-hold.test.mjs` | Stalled or missing loader handling and the withdrawn package hold |

## Fixture limits

The font suite reads the catalogue's 0.0.31, 0.0.30, 0.0.27 and 0.0.26 packages.
The recovery and bundled BREAK suites read the retained
`nightly-f6ecccfc-complete-dev` packages for their embedded FITTAB and sample
checks. Keep those catalogue entries and their matching Pages artifacts
available when reproducing this regression set.

MIDI ports, device replies, discovery and timing are controlled fixtures.
Recovery admission also uses synthetic package fixtures, while the explicitly
named font, FITTAB and bundled BREAK cases read actual `.fwsc` bytes. These tests establish
offline JavaScript behavior; they do not run the native firmware, access a
keyboard, prove hardware boot/font state, or establish a successful device
installation.
