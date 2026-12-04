// SPDX-License-Identifier: GPL-3.0-only
// DnBOX Remote DAW layout helpers (approved map 2026-12-01). Names, pages and value text come from
// firmware-labels.json; this file only orders, numbers and formats them. No device I/O lives here.
import {firmwarePages, firmwareParam, firmwareValue} from './firmware-labels.mjs';
import {DRUM_VOICE_GEOMETRY} from './drum-voice-icons.generated.mjs';
import {renderSvg, tableArg} from './glyph-render.mjs';
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
// Track strip order and firmware part index (firmware-engines.json parts: 909 0, 808 1, Bass A 2, Bass B 3, BREAK 4).
export const TRACKS = Object.freeze([
  {part: 'drum909', label: '909', index: 0, color: '#ff9628'},
  {part: 'drum808', label: '808', index: 1, color: '#ff4840'},
  {part: 'breaks', label: 'BREAK', index: 4, color: '#d678ff'},
  {part: 'chicago', label: 'Bass A', index: 2, color: '#82f05a'},
  {part: 'miami', label: 'Bass B', index: 3, color: '#46cdff'}
]);
export const trackOf = part => TRACKS.find(t => t.part === part) ?? null;
// Patterns grid marks (LIST 8 / 9). The launcher's data-launch-part index, launch.targets and the firmware ppat all use
// firmware part order 909, 808, Bass A, Bass B, BREAK, keyed by the same part ids as the header and TRACKS.
export const LAUNCH_PART_IDS = Object.freeze(['drum909', 'drum808', 'chicago', 'miami', 'breaks']);
// Assigned-cell colour per launcher row: the Song part colour from TRACKS.
export const launchColors = () => LAUNCH_PART_IDS.map(p => trackOf(p)?.color ?? null);
const validPattern = p => Number.isInteger(p) && p >= 0 && p < 32;
// The header P# rule per part: connected = the confirmed active pattern (none until confirmed); Draft = the held launch target, else P1.
export function currentPatterns({connected = false, active = null, targets = null} = {}) {
  return LAUNCH_PART_IDS.map((_, i) => connected ? (validPattern(active?.[i]) ? active[i] : null) : (validPattern(targets?.[i]) ? targets[i] : 0));
}
// Drum voices by their firmware names (KICK, SNARE, …), never BD/SD.
export const VOICE_NAMES = Object.freeze({'909': DRUM_VOICE_GEOMETRY['909'].map(v => v[0]), '808': DRUM_VOICE_GEOMETRY['808'].map(v => v[0])});
// Value text as the firmware paints it, minus its known glitches: no space before a unit
// ("10%", "+0.1st", "1.0s"). A dotted note value keeps the firmware's own spelling "1/8." (ui.c Mix delay:
// the period is the dot), so 1/8 and dotted 1/8 stay distinct.
export function unitText(value) {
  let s = String(value ?? '').trim();
  s = s.replace(/^([-+]?\d+(?:\.\d+)?)\s+(%|st|ms|s|Hz|kHz|dB|ct|bpm|x)$/i, '$1$2');
  return s;
}
const TITLE_FIX = {'AMP ENVELOP': 'AMP ENVELOPE', 'FILTER ADSR': 'FILTER ENVELOPE', 'AMP ADSR': 'AMP ENVELOPE', 'FILTER ENV': 'FILTER ENVELOPE', 'AMP ENV': 'AMP ENVELOPE'};
const DRUM_ABBR = new Set(['BD', 'SD', 'LT', 'MT', 'HT', 'RS', 'CP', 'CH', 'OH', 'CR', 'RD', 'CB', 'CY']);
// Kinds 41/42/43 are ENGINE / PRESET / bank selectors, painted as selectors, not knobs.
const SELECTOR_KINDS = new Set([41, 42, 43]);
// Numbered firmware rows for one sound: every page the instrument has for that part/voice/engine,
// in firmware order with MORE last, each ref shown once.
export function soundRows(view, partIndex, {sel = 0, mix = 0, engine} = {}) {
  const pages = firmwarePages(view, partIndex, {sel, mix, engine});
  const ordered = [...pages.filter(p => p.page >= 0).sort((a, b) => a.page - b.page), ...pages.filter(p => p.page < 0)];
  const seen = new Set(), out = [];
  for (const p of ordered) {
    const refs = p.refs.filter(r => r && !seen.has(r) && !SELECTOR_KINDS.has(Number(String(r).split(':')[0])));
    refs.forEach(r => seen.add(r));
    if (!refs.length) continue;
    let title = TITLE_FIX[p.title] ?? p.title;
    if (DRUM_ABBR.has(title)) title = 'SOUND';
    const same = out.find(o => o.title === title);
    if (same) same.refs.push(...refs); else out.push({title, refs});
  }
  return out.map((r, i) => ({...r, n: i + 1}));
}
// The firmware's own label for a ref, with the 909 KICK pitch-depth shown the way its screen paints it
// (ui.c: native P.Dpth is presented as "Depth"; it keeps the pitch-sweep glyph).
export function refLabel(ref, engine, {part, sel} = {}) {
  const p = firmwareParam(ref, engine); if (!p) return null;
  if (part === 0 && sel === 0 && String(ref).startsWith('1:0:0:4')) return 'DEPTH';
  return p.name;
}
export function refText(ref, raw, engine) { return unitText(firmwareValue(ref, raw, engine) ?? String(raw)); }
// One control card: label + live glyph + value (with unit) on one row. data-param drives the shared
// drag/wheel/keyboard gesture; the glyph is the shared R22 role glyph for that label.
export function card({id, occurrence, label, glyph = label, engine = 'chicago', frac = 0, text = '', cls = '', draftOnly = false, title = '', attrs = '', scope = ''}) {
  const f = Math.max(0, Math.min(1, Number(frac) || 0));
  const fader = cls === 'fader';
  const liveGlyph = '<span class="glyph"'+(fader?'':' data-scalar-drag')+' aria-hidden="true" data-glyph-fn="' + esc(glyph) + '" data-glyph-engine="' + esc(engine) + '" data-glyph-domain="normalized" data-glyph-value="' + f + '">' + renderSvg(glyph, f, engine, {live: false, valueDomain: 'normalized'}) + '</span>';
  return '<button type="button" class="fwc' + (cls ? ' ' + cls : '') + '" data-param="' + esc(id) + '"' + (occurrence !== undefined ? ' data-param-occurrence="' + esc(occurrence) + '"' : '') +
    (draftOnly ? ' data-draft-only' : '') + ' style="--v:' + f.toFixed(4) + '" aria-label="' + esc((title ? title + ' ' : '') + label + ' ' + text + (scope ? ' · ' + scope : '')) + '"' + attrs + '>' +
    '<span class="fwc-label">' + esc(label) + '</span>' +
    (fader ? '<span class="fader-rail" data-scalar-drag aria-hidden="true">'+liveGlyph+'</span>' : liveGlyph) +
    '<output'+(fader?'':' data-scalar-drag')+' data-param-value="' + esc(id) + '">' + esc(text) + '</output></button>';
}
// A non-editable honest state (missing / no loop / not connected) uses words, never "—" or INVALID.
export function stateCard(label, text, cls = '', glyphSvg = '') {
  return '<div class="fwc fwc-state' + (cls ? ' ' + cls : '') + '" role="group" aria-label="' + esc(label + ' ' + text) + '"><span class="fwc-label">' + esc(label) + '</span><span class="glyph" aria-hidden="true">' + glyphSvg + '</span><output>' + esc(text) + '</output></div>';
}
export function sectionsHtml(sections, current = 0) {
  return '<div class="fw-sections">' + sections.map((s, i) => '<section class="fw-section' + (i === current ? ' current' : '') + '" data-fw-section="' + i + '" aria-label="' + esc(s.n + ' ' + s.title) + '"><h3><b>' + s.n + '</b>' + esc(s.title) + '</h3><div class="fw-cards">' + s.cards.join('') + '</div></section>').join('') + '</div>';
}
export const HELP_ROWS = Object.freeze([
  ['STEPS & CLIPS', 'Tap to toggle a step or clip.'],
  ['SOUND & MIX', 'Drag the graphic or value to adjust it. Drag the fader rail for Level. Swipe elsewhere on a card to scroll. Tap an editable card or fader for precise adjustment.'],
  ['FINE ADJUST', 'Use Shift + drag or tap + and − in the precision editor.'],
  ['ROLL', 'Double-tap empty space to add a note or a note to delete it. Drag a note to move it or drag its edge to resize it. Open Roll actions for more controls.'],
  ['WHEEL:', 'nudges the card under the pointer · Ctrl + wheel zooms the roll'],
  ['SPACE:', 'play / stop when Live · R or Shift + Space record'],
  ['1–5:', '909 · 808 · BREAK · Bass A · Bass B'],
  ['TAB / ARROWS:', 'move across every control on screen'],
  ['+ / −:', 'nudge · ENTER types a value · ESC cancels'],
  ['[ ]  PGUP / PGDN:', 'previous / next section'],
  ['CMD/CTRL + Z:', 'undo · Shift + Cmd/Ctrl + Z redo · Cmd/Ctrl + C / V copy and paste notes'],
  ['HELP', 'Open Help with / or temporarily show it by holding H.']
]);
export function helpHtml() { return '<dl class="help-rows">' + HELP_ROWS.map(([k, v]) => '<dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd>').join('') + '</dl>'; }
// Spatial focus move across every visible control in a root.
export function moveFocus(root, from, key) {
  const items = [...root.querySelectorAll('button:not([disabled]),select:not([disabled]),input:not([disabled]):not([type=hidden]),[tabindex="0"]')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest('[hidden]'); });
  const a = from.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, score = Infinity;
  for (const e of items) {
    if (e === from) continue;
    const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, dx = x - ax, dy = y - ay;
    const along = key === 'ArrowRight' ? dx : key === 'ArrowLeft' ? -dx : key === 'ArrowDown' ? dy : -dy;
    const across = key === 'ArrowRight' || key === 'ArrowLeft' ? Math.abs(dy) : Math.abs(dx);
    if (along <= 2) continue;
    const s = along + across * 3;
    if (s < score) { score = s; best = e; }
  }
  best?.focus({preventScroll: false});
  return best;
}
// The shared role glyph for a firmware label: FILTER ATTACK and AMP ATTACK draw the same ATTACK
// glyph where the native renderer shares a role. Contextual TUNE routing distinguishes steady pitch from the 909 KICK sweep.
export function roleGlyph(label) {
  const l = String(label ?? '').toUpperCase().trim();
  if (/ATTACK$/.test(l)) return 'ATTACK';
  if (/DECAY$/.test(l)) return 'DECAY';
  if (/SUSTAIN$/.test(l)) return 'SUSTAIN';
  if (/RELEASE$/.test(l)) return 'RELEASE';
  if (/^(TUNE|TRANSPOSE)$/.test(l)) return 'TUNE';
  if (/BALANCE$/.test(l)) return 'PAN';
  if (/LEVEL$/.test(l)) return 'LEVEL';
  if (l === 'PITCH') return 'PITCH';
  if (/^(RESONANCE|RESO|PEAK)$/.test(l)) return 'PEAK';
  if (/CUTOFF$/.test(l)) return 'CUTOFF';
  if (/^(HIGH PASS|LOW CUT|REV LOW CUT)$/.test(l)) return 'LOW CUT';
  if (/^(FILTER ENV|ENV DEPTH|ENV)$/.test(l)) return 'ENV';
  if (/^(LFO RATE|CHORUS RATE|WOBBLE|RATE)$/.test(l)) return 'WOBBLE';
  if (/^(PWM DEPTH|WIDTH)$/.test(l)) return 'WIDTH';
  if (/^WAVE( MIX)?$/.test(l)) return 'WAVE';
  if (/^(CRUSH|CRUSH RATE|BITE|GNAW|DIST|DRIVE)$/.test(l)) return 'DRIVE';
  if (/^(REV|DLY|TIME|FEEDBACK|PING-PONG)$/.test(l)) return 'ECHO';
  if (/RETURN$/.test(l)) return 'LEVEL';
  return l;
}
// The firmware's own picture for a control that has no shared R22 role (fw-ux ui.c orig_strip_glyph,
// juno_strip_glyph, draw_s1_control, matrix_glyph, control_glyph, knob-strip pips; ui_drum_voice.inc dv_glyph).
// Returns null when the shared role glyph applies. Never the LEVEL tent for a mode, a switch or an unmapped row.
const BASS = /^(chicago|synth ?one|juno|superj6|miami)$/i;
export function firmwareGlyph(label, {engine = '', ref = ''} = {}) {
  const l = String(label ?? '').toUpperCase().trim(), e = String(engine).toLowerCase().replace(/\s+/g, ' ');
  const p = ref ? firmwareParam(ref, BASS.test(e) ? e : undefined) : null, table = p?.values ? tableArg(p.values, p.max) : '';
  if (/^drum(909|808)$/.test(e)) {
    // Native dv_glyph: only the 909 KICK TUNE at R_ENG,T_909,DR_BD,0 uses its sweep.
    if (l === 'TUNE') return e==='drum909'&&String(ref).split('@')[0]==='1:0:0:0'?'TUNE':'STEADYTUNE';
    if (l === 'TAIL') return 'DECAY';                    // dv_glyph: Decay or Tail -> DG_DECAY
    if (l === 'ACCENT') return 'ACCENT';                 // DG_ACCENT: four ticks
    if (l === 'DIST' && table) return 'STRIPPIPS:' + table; // a mode: knob-strip pips, never the DRIVE ramp
    return null;
  }
  if (e === 'mixer') return l === 'DIST' && table ? 'STRIPPIPS:' + table : null;
  if (e === 'breaks') {
    if (/^[AB] SLICES$/.test(l) && table) return 'STRIPPIPS:' + table; // R_BRKSLICE: named switch -> pips
    if (l === 'B CHANCE') return 'SCALE';                // R_BRKSET: neutral value scale
    // R_BRKSET GROOVE (ui_break_layout_controls.h break_groove_pips): COMPLEXITY, ANCHOR, FILL step pips.
    if (l === 'COMPLEXITY') return 'BRKCOMPLEX';
    if (l === 'ANCHOR') return 'BRKANCHOR';
    if (l === 'FILL') return 'BRKFILL';
    // ROLL and RETRIG 2X..8X are chances like B CHANCE beside them: the same scale.
    if (/^(ROLL|RETRIG [2348]X)$/.test(l)) return 'SCALE';
    // PHRASE, A LENGTH, B LENGTH: named switches under 12 positions -> knob-strip pips (draw_knobs).
    if (/^(PHRASE|[AB] LENGTH)$/.test(l) && table) return 'KNOBPIPS:' + table;
    return null;
  }
  if (!BASS.test(e)) return null;
  if (/^(LEVEL|OUTPUT|OSC 1 LEVEL)$/.test(l)) return 'METER';
  if (e === 'chicago') {
    if (l === 'ON') return 'POWER';
    if (l === 'MODE' && table) return 'ARROW:' + table;
    if (l === 'SPEED') return 'CLOCK';
    if (l === 'RANGE' && table) return 'STAIRS:' + table;
    if (l === 'TYPE' && table) return 'FXTYPE:' + table;
    if (/^EDIT [12]$/.test(l)) return 'BAR';
    if (l === 'ENV/GATE') return 'ENVGATE';
    if (l === 'ENV') return 'ENVKNEE';
    return null;
  }
  if (/^synth ?one$/.test(e)) {
    if (l === 'ON') return 'POWER';
    if (/^(RANGE|MODE|SPEED|STEPS|INTERVAL|GATE|FILTER ENV)$/.test(l)) return 'RAIL';
    if (l === 'CRUSH RATE') { const hz = (p?.values ?? []).map(v => parseFloat(v)); return hz.length > 1 ? 'RATEHOLD:' + hz[0] + '>' + hz[hz.length - 1] : 'RATEHOLD'; }
    return null;
  }
  if (/^(juno|superj6)$/.test(e)) {
    if (/^(ON|RANGE|MODE|SPEED|STEPS|INTERVAL|GATE)$/.test(l)) return 'BAR';
    if (l === 'SUB') return 'SUB';
    if (l === 'HIGH PASS') return 'JHPF';
    if (l === 'ENV DEPTH') return 'ENVKNEE';
    if (l === 'CHORUS MIX') return 'CHORUSMIX';
    return null;
  }
  if (e === 'miami') {
    // Native orig_strip_glyph c==7: XMOD TUNE sets a steady pitch offset.
    if(l==='TUNE'&&/^1:2:[01]:7$/.test(String(ref).split('@')[0]))return 'STEADYTUNE';
    if (l === 'SUB') return 'SUB';
    if (l === 'STEREO') return 'STEREO';
    if (l === 'DEPTH') return 'FM';
    if (l === 'CRUSH') return 'CRUSHWAVE';
    if (l === 'SHAPE' && table) return 'SHAPE:' + table;
  }
  return null;
}
