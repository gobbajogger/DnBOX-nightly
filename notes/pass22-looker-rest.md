# pass22 looker: rest (fails only)

## What was looked at
- Capture: /workspace/remote-ux-after/20261202-pass22-full/, compared against pass21-full.
- Every page in the set was opened at real size, at 1024x640, 844x390 and 390x844: s13, s13b, s18, s20, s30, s31, s32, s33, s40, s41, s50, s60, s61, s62, s63, s70, s71, s72.
- The s63 Close/pointer junction was zoomed at 1x and 3x at both 1024 and 844.

## Pixel diff against pass21 (Q6 aid)
- In this set, only s63 @1024 and s63 @844 changed. Outside the set, s06-seq-909-params @1024 also changed (not my set).
- **@1024:** 16 pixels changed, at x888–891 y21–27.
  - Matches the claimed x889–891, apart from one pixel of diff 1 at x888.
- **@844:** the junction change is at x710–713 y19–25, so the claimed x711–713 holds within 1px.
  - The bbox is wider (x681–714 y9–35) because of difference-1 anti-alias noise on Close's rounded corners.
  - That noise cannot be seen at real size. Not a fail.

## Fails
1. **s63 @844 note text (minor, Q2, carried; unchanged).**
   - Still three lines: CONNECTION / MIDI access / blocked.
   - "blocked" still sits about 1px above the note's bottom border.
   - The text is 9–10px, below the 11px header.
2. **s63 duplicate wording (minor, Q3, carried; all sizes).** "MIDI access blocked" still sits right beside "Draft · MIDI blocked".
3. **s63 @390 band (minor, Q5, carried; pixel-identical to pass21).** The band under Connect still leaves about 43% of its width empty on the left.
4. **s13/s13b BREAK Sound @1024 (carried; unchanged).**
   - Wide tiles remain: LEVEL is about 600px wide around a ~125px line; PITCH and B CHANCE are about 495px wide around ~210px pictures.
   - The page below MORE is empty.

## Fixed this pass
- **The pass21 notch is gone.**
  - Close's right border column is now continuous, value 56 top to bottom: x891 y16–31 @1024 and x713 y14–25 @844. It is no longer broken to 24.
  - At 1x and 3x, Close reads as a closed rounded button inside the note.
  - The pointer is a separate triangle that starts at the note's outer edge and points to Connect. It no longer seems to grow out of Close.
  - Crops: pass22-crops/p22-rest-s63-1024-junction-x3.png and p22-rest-s63-844-junction-x3.png.

## Checked and OK
- **s63 @1024:** still one line. The tip still points to Connect. Draft · MIDI blocked is clear of redo, C3 is whole and nothing is covered.
- **s63 @390:** CONNECTION is one word at real size.
- **s61 closed:** Draft sits beside Connect at all sizes.
- **Holdings hold** at all sizes:
  - Mix, Patterns, Patterns-set, Song (one row; the space below is for +ROW), Projects (one project), Help and Review.
  - s18/s40 Bass B Draft view and the WAVE row; the icon row stays gone.
  - s41 BREAK seq.
  - The s70/s71 "has moved" stubs and the s72 landing page.
- Replace-layout stays off.
- No orphan names.
