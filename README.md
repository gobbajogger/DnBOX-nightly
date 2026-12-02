# Evidence: Remote UX pass22

Source commit: `275ad72efd5ad01272cad75f4e25acca8e1eb079`
(`lane/remote-ux-20261201` — `remote: one-go DAW consistency pass (pass22 look)`).

These captures were taken from the then-uncommitted working tree. After the
source commit above, `git diff HEAD --stat -- web/ tests/` is empty, so that
tree is byte-identical to `275ad72efd5ad01272cad75f4e25acca8e1eb079`.

## Capture

- When: 08:39–08:43 VLAT (Asia/Vladivostok) on 2026-12-02
- Viewport sizes: 844x390, 390x844, and 1024x640
- Contents: 177 PNGs plus `probe.json` in `captures/`, and the capture log
  `captures/20261202-pass22-full.log`
- Notes: `notes/pass22-LIST.md` and `notes/pass22-looker-*.md`

## s18-arp shooter timeout

The s18-arp shooter timed out (`#open-synth-sequence` Locator.click, 2500ms).
The frames labeled s18-arp show Bass B MIAMI Sequence+WAVE, not ARP.

## Open list items (7; no legal fix under current bans)

From `notes/pass22-LIST.md`:

1. s63 @844: the connect-failed message wraps to three cramped lines.
2. Duplicate status: note "MIDI access blocked" beside header "Draft · MIDI blocked".
3. s63 @390: the note band is about 43% empty.
4. Roll CHANCE: ↻ sits ~2px from the word, against ~4px on the drum chip.
5. Drum Sound empty page @1024: content ends near y≈462, with ~178px blank below.
6. 909 RIMSHOT spanning TUNE tile is hollow (s16-sound-909-v05 @844 and @1024).
7. BREAK Sound @1024: tiles 2–5× wider than their pictures, empty below MORE.

None of these seven has a legal fix under the current bans.
