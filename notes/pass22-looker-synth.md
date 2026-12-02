# pass22 looker: synth

Capture: /workspace/remote-ux-after/20261202-pass22-full/ (177 PNGs, shot 08:39–08:43 VLAT), compared with pass21-full. Not r11.
Set, every frame opened at real size at 844x390, 1024x640 and 390x844: s14 chicago/superj6/synthone, s15, s01, s02, s17 superj6/synthone, s18-arp, s40, s61, s63.
Crop (1): pass22-crops/p22-synth-s63-junction-1x-3x.png. It stacks four rows, each at 1x and 3x: 844 pass21, 844 pass22, 1024 pass21, 1024 pass22.
Stills only: no live DNR3, no Bluetooth.

## Fails

1. LOW, Q2, s63 at all three sizes (not new, still there): the header "Draft · MIDI blocked" sits right next to the note's "MIDI access blocked". It is the same message twice in one view.

## Claims checked, not fails

### s63 Close/pointer junction (looked at real size, 3x, and as a pixel bitmap)
- 844: Close's right border column x713 is now continuous through rows 14–29. In pass21, rows 20–24 there were note-fill dark (16,26,31).
  Those pixels are now border colour (41,61,67), a shade brighter than the rest of the border (38,58,64). That difference is invisible at 1x.
  The pointer fill that used to bleed into x710–712 rows 20–24 is gone; those pixels are now Close's own fill (22,36,43). The pointer is a separate triangle, x718–725, outside the note.
- 1024: the same at x888–891 rows 21–27. Close's right border x891 is continuous through rows 14–34.
- At real size, both sizes read as a whole Close button with a separate pointer. Nothing is cut or doubled.

### Q6 (what changed vs pass21)
- 1024: changes are only at x888–891, y21–27. That is one pixel wider than the claimed x889–891 (x888 y24 is part of the same bleed fix).
- 844: the visible change is x710–713, y19–25. The diff box runs to x681–713 only because Close's rounded outline shifted by 1–2 RGB levels at its corners and left edge (e.g. 38,58,64 → 37,57,62). That shift is invisible, so it is not a fail.
- Every other frame in the set, and s63 at 390, is pixel-identical to pass21.

### Other s63 checks
- 1024 is still one line ("MIDI access blocked").
- 844 still wraps to two lines.
- The tip is still 2px short of Connect (844: x725 vs x728; 1024: x903 vs x906; no pixel change there).
- Draft is in the header row next to the note, not below Connect.
- C3 is whole.
- 390 is unchanged, and CONNECTION reads as one word at real size.

### Unchanged from pass21 (identical pixels; confirmed by looking)
- s61: Draft beside Connect at all three sizes.
- Roll CHANCE ↻ vs C: the same 2px gap as pass21 (the drum's is 4px). It does not touch the C and reads at 1x.
- WAVE shows only on Miami.
- The Draw pill and the ruler.
- ARP lamps: Chicago filled, SuperJ6 and Synth One hollow, none on Miami.
- The C3 last-step pulse.
- R22 widths.
- FILTER ENV (Synth One) and XMOD TUNE (Miami).
- Sound pages s14×3 and s15.

## s18-arp
Same as before: it shows Bass B MIAMI Sequence P5. That is the roll with a C4 note at beat 3, VELOCITY 81 and the WAVE lane. It does not show ARP (intentional Draft). s40 also shows the Miami Sequence P5 roll, scrolled differently.
