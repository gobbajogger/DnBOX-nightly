# pass22 looker: seq (fails only)

Capture: /workspace/remote-ux-after/20261202-pass22-full/ (after the 08:35 daw.css change: s63 Close gets position:relative; z-index:1)
Compared with: 20261202-pass21-full. Every PNG in the set was opened at real size, all three sizes (s01-s09, s06 x2, s17 x2, s18, s40, s41, s60, s61, s63).
Crops: pass22-crops/p22-seq-s63-844-junction-p21-vs-p22.png and p22-seq-s63-1024-junction-p21-vs-p22.png (pass21 left, pass22 right; 1x / 3x / 8x).

## Fails
1. s63 @844: the note still wraps to three lines (CONNECTION / MIDI access / blocked) and is cramped beside Draft and Connect. Q2/Q7. Carried over.
2. s63: duplicate wording, "Draft · MIDI blocked" and "MIDI access blocked" at all sizes. Q3. Carried over.
3. Roll CHANCE ↻ is 2px from the C; the drum chip's is 4px. These chips are pixel-identical to pass21. Low Q1. Carried over. No legal fix; this note asks for no 8px, tracking change, smaller ↻ or wider chip.
4. s63 @390: the one-line note leaves the left band about 43% empty. Borderline Q5. Carried over.

## Checked, not a fail
- Junction (Q4/Q6): fixed. At real size, 1x and 3x (and 8x), Close's right border is continuous at 844 and 1024 with no notch. The pointer is its own triangle outside the note border and does not grow out of Close. Its tip points at Connect, not the D, and is still about 2px short. 1024 is still one line.
- Diff vs pass21: s63 @1024 changed only in x888-891 (claim: x889-891). @844 the real change is x710-713, y19-25. There is also Δ1-2 antialias at Close's rounded corners, x681-687 and x707-713. It cannot be seen at real size or at 3x, so it is not a Q6 fail. Size, position, padding and copy did not change.
- s61: identical to pass21 at all three sizes; Draft sits beside Connect. s06-909 @1024: 56 px at Δ2, invisible noise. Every other PNG, including all 390s, is identical.
- BREAK @1024 (s03/s09/s41): still GROOVE 4 + RETRIG 4, with MORE below and 44px step rows. WAVE row is clear at all sizes (s02/s18/s40).
- s18-arp (timed out): the PNG shows Bass B MIAMI selected, P5, C4 on step 3, velocity 81, the WAVE MIAMI row, and no ARP button in the roll header. The roll scroll differs slightly from s40 (F4 vs F#4 at the top @844). It is identical to pass21.
- s60 Help: whole at all three sizes; Close is not cut.
- Not raised again (dropped): CONNECTION at 390; Draft moving left while the note is open.
