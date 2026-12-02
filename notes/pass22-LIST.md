# pass22 LIST — does not comply (verified on 20261202-pass22-full at real size and 3x zoom; pixel diff vs pass21 used only to find what changed: s63 @844 and @1024, plus 56 sub-visible pixels on s06-seq-909-params @1024)

1. **s63 @844: the message wraps to three lines and is cramped** — s63-connect-failed @844x390. Q2.
   - What the pixels show: still "CONNECTION" / "MIDI access" / "blocked" at 9–10px in Connect's height, against the 11px header status. "blocked" sits ~1–2px above the bottom border, with ~2px of padding. Unchanged from pass21.
   - Legal fix: none. One line needs ~25px, and only ~14px is free before redo. Taking it trips place()'s below() fallback, the landscape shift that cut C3 (banned). Dropping the heading would be hiding (banned), and there is no full-width bar.
2. **Duplicate status: note "MIDI access blocked" beside header "Draft · MIDI blocked"** — s63 @844x390, @1024x640, @390x844. Q2/Q5. Still true.
   - Legal fix: none. Both strings come from dnr3-link.mjs (lines 152 and 94), so a fix needs an edit to dnr3-link.mjs, hiding, or a new status (all banned).
3. **s63 @390: note band ~43% empty** — s63 @390x844. Q5 (minor). Pixel-identical to pass21.
   - Legal fix: none. It needs a full-width bar, or an overlay that covers the part strip (banned).
4. **Roll CHANCE: ↻ ~2px from the word, against ~4px on the drum chip** — s01, s02, s17×2, s18, s40, s60, s61, s63 @844x390 and @1024x640. Q1 (low). Pixel-identical to pass21.
   - Legal fix: none. A wider chip fuses the outline; 8px is banned; tighter tracking fuses A/N/C; a ↻ under 11px brings back the ⏻ look.
5. **Drum Sound empty page @1024** — s10, s11, s12, s16-909-v00..v10, s16-808-v00..v10 @1024x640. Q5/Q7.
   - What the pixels show: content ends at y≈462, with ~178px blank below. Unchanged.
   - Legal fix: none within the bans (stretch, icon row, new chrome).
6. **909 RIMSHOT spanning TUNE tile is hollow** — s16-sound-909-v05 @844x390 and @1024x640. Q5. Unchanged.
   - Legal fix: none within the bans (stretch, second tile, KIT beside SOUND, invented AMP ENVELOPE, empty remainder).
7. **BREAK Sound @1024: tiles 2–5× wider than their pictures, empty below MORE** — s13, s13b @1024x640. Q5/Q1. Unchanged.
   - Legal fix: none within the bans (stretch, tall 3-col empty cards, another 3-col try, changing PITCH or the A/B SLICES hug, KNOBPIPS).

7 items; 0 have a legal fix. None of the remaining items can be fixed without breaking a ban.
