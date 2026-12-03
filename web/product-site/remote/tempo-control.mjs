// SPDX-License-Identifier: GPL-3.0-only
// BPM: offline Draft is local; the device setting is shown only after native readback.
import {NOTIFY_KIND} from './dnr3.mjs';
export const TAP_WINDOW_MS = 2000;
// BPM from tap timestamps (ms): the mean interval of the last taps inside the window.
export function bpmFromTaps(times, {min = 20, max = 300} = {}) {
  const recent = [];
  for (let i = times.length - 1; i >= 0; i--) { if (recent.length && recent[0] - times[i] > TAP_WINDOW_MS) break; recent.unshift(times[i]); if (recent.length === 8) break; }
  if (recent.length < 2) return null;
  const mean = (recent[recent.length - 1] - recent[0]) / (recent.length - 1);
  return Math.max(min, Math.min(max, Math.round(60000 / mean)));
}
export function mountTempoControl({root, display, badge, link, initial, defaultBpm, min = 20, max = 300, now = () => performance.now(), onOpen = () => {}}) {
  let draft = initial, device = null, generation = 0, state = 'Draft';
  let queued = null, sent = null, reading = false, readTicket = 0, message = '', taps = [], armed = 0;
  let drag = null, settling = null;
  const bpm = () => link?.connected() ? device : draft;
  const ready = () => bpm() !== null && !settling;
  const valid = x => Number.isInteger(x) && x >= min * 10 && x <= max * 10;
  const clamp = value => Math.max(min,Math.min(max,Math.round(value*10)/10));
  const buttons = [...root.querySelectorAll('[data-tempo]')];
  const tap = buttons.find(b => b.dataset.tempo === 'tap');
  function clearTaps() {
    taps = []; clearTimeout(armed);
    tap?.classList.remove('armed'); tap?.setAttribute('aria-pressed', 'false');
  }
  function paint() {
    const preview = drag?.value ?? settling?.value;
    const value = preview ?? bpm(), pending = preview !== undefined && link?.connected();
    display.textContent = value === null ? '— BPM' : value + ' BPM';
    if (value === null) display.removeAttribute('aria-valuenow');
    else display.setAttribute('aria-valuenow', String(value));
    display.setAttribute('aria-valuetext',value === null ? 'BPM unavailable' : value + ' BPM' + (pending?' · pending':''));
    display.setAttribute('aria-disabled', String(!ready()));
    for (const b of buttons) b.disabled = !ready() || drag?.value !== undefined;
    if (badge) {
      const label = pending ? 'Updating' : state;
      if (badge.textContent !== label) badge.textContent = label;
      badge.title = message || (link?.connected()
        ? 'DnBOX tempo setting. External clock can control playback speed.'
        : 'Browser draft tempo. Nothing is sent to DnBOX.');
    }
  }
  async function refresh(g) {
    if (!link?.connected() || reading) return;
    reading = true;
    const ticket = ++readTicket;
    const current = () => g === generation && ticket === readTicket;
    try {
      const x = await link.readTempo();
      if (!current()) return;
      if (!valid(x)) throw Error('Invalid BPM readback');
      device = x / 10; state = message ? 'Not confirmed' : 'Device'; paint();
    } catch {
      if (!current()) return;
      device = null; state = 'Unavailable'; paint();
    } finally { if (current()) reading = false; }
  }
  async function flush(g) {
    if (!link?.connected() || sent !== null || queued === null) return;
    const requested = sent = queued; queued = null;
    ++readTicket; reading = false;
    state = 'Updating'; paint();
    try {
      const x = await link.writeTempo(requested,Math.round(device*10));
      if (g !== generation) return;
      if (!valid(x) || x !== Math.round(requested * 10)) throw Error('BPM not confirmed');
      device = x / 10; state = 'Device'; message = '';
    } catch {
      if (g !== generation) return;
      queued = null; device = null; state = 'Reading'; message = 'Tempo change not confirmed.';
      await refresh(g);
    } finally {
      if (g === generation) {
        sent = null; paint();
        if (queued !== null) void flush(g);
      }
    }
  }
  function set(v) {
    if (!ready() || drag?.value !== undefined || !Number.isFinite(v)) return;
    const next = clamp(v);
    if (!link?.connected()) { draft = next; paint(); return; }
    if ((queued ?? sent ?? device) === next) return;
    queued = next; void flush(generation);
  }
  function sync() {
    const g = ++generation;
    device = null; queued = sent = null; reading = false; message = '';
    clearTaps(); drag = settling = null;
    state = link?.connected() ? 'Reading' : 'Draft'; paint();
    if (link?.connected()) void refresh(g);
  }
  display.setAttribute('role', 'slider'); display.setAttribute('aria-label', 'BPM'); display.tabIndex = 0;
  display.setAttribute('aria-valuemin', String(min)); display.setAttribute('aria-valuemax', String(max));
  const basis = () => queued ?? sent ?? bpm();
  root.addEventListener('click', e => {
    const b = e.target.closest?.('[data-tempo]'); if (!b || !ready()) return;
    if (b.dataset.tempo === 'tap') {
      const t = now(); taps = taps.filter(x => t - x <= TAP_WINDOW_MS); taps.push(t);
      b.classList.add('armed'); b.setAttribute('aria-pressed', 'true'); clearTimeout(armed);
      armed = setTimeout(clearTaps, TAP_WINDOW_MS);
      const v = bpmFromTaps(taps, {min, max}); if (v) set(v);
    }
    if (b.dataset.tempo === 'down') set(basis() - 1);
    if (b.dataset.tempo === 'up') set(basis() + 1);
    if (b.dataset.tempo === 'reset') set(defaultBpm);
  });
  display.addEventListener('keydown', e => {
    if (e.key==='Escape' && drag) { e.preventDefault(); finishDrag(true); return; }
    const d = {ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10}[e.key];
    if (d) { e.preventDefault(); set(basis() + d); }
    if (e.key === 'Enter' && ready()) { e.preventDefault(); onOpen(basis()); }
    if (e.key.toLowerCase() === 'r') { e.preventDefault(); set(defaultBpm); }
  });
  function moveDrag(e) {
    if (!drag || e.pointerId!==drag.id) return;
    const delta=drag.y-e.clientY;
    if (!Number.isFinite(delta) || (drag.value===undefined && Math.abs(delta)<=3)) return;
    if (drag.value===undefined) {
      drag.edit=link?.beginTempoGesture?.(Math.round(drag.start*10));
      ++readTicket; reading=false;
    }
    drag.value=clamp(drag.start+Math.round(delta/4));
    drag.edit?.update(Math.round(drag.value*10));
    paint();
  }
  function finishDrag(cancel) {
    const current=drag;
    if (!current) return;
    drag=null;
    if (!current.edit) {
      if (!cancel && current.value!==undefined) set(current.value);
      else if (!cancel) onOpen(basis());
      paint();
      return;
    }
    settling=current;
    if (cancel) current.value=current.start;
    paint();
    void current.edit.finish(cancel).then(result=>{
      if (settling!==current || generation!==current.generation) return;
      if (!valid(result.value)) throw Error('Invalid tempo readback');
      settling=null; device=result.value/10;
      state=result.confirmed?'Device':'Not confirmed';
      message=result.confirmed?'':'Tempo change not confirmed.';
      paint();
    }).catch(()=>{
      if (settling!==current || generation!==current.generation) return;
      settling=null; device=null; state='Reading'; message='Tempo change not confirmed.';
      paint(); void refresh(generation);
    });
  }
  display.addEventListener('pointerdown', e => {
    if (e.button!==0 || !ready() || sent!==null) return;
    if (drag) { finishDrag(true); return; }
    drag = {id: e.pointerId, y: e.clientY, start: basis(), generation};
    display.setPointerCapture?.(e.pointerId);
  });
  display.addEventListener('pointermove',moveDrag);
  for (const event of ['pointercancel','lostpointercapture']) display.addEventListener(event,e=>{
    if (e.pointerId===drag?.id) finishDrag(true);
  });
  display.addEventListener('pointerup', e => {
    if (!drag || e.pointerId!==drag.id) return;
    moveDrag(e);
    finishDrag(false);
  });
  const document=display.ownerDocument;
  document?.defaultView?.addEventListener('blur',()=>finishDrag(true));
  document?.addEventListener('visibilitychange',()=>{if(document.hidden)finishDrag(true);});
  link?.onState(sync);
  link?.onNotify(e => {
    if (!link.connected() || sent!==null || drag?.value!==undefined || settling) return;
    if (e.type==='resync' || e.gap) void refresh(generation);
    else if (e.kind===NOTIFY_KIND.TRANSPORT && valid(e.fields?.bpm_x10)) {
      ++readTicket; reading=false; device=e.fields.bpm_x10/10; state='Device'; message=''; paint();
    }
  });
  sync();
  return {
    value: bpm,
    set,
    draftValue: () => draft,
    restoreDraftValue(value) {
      if (typeof value !== 'number' || !valid(value * 10)) throw Error('Invalid local tempo');
      draft = value;
      if (!link?.connected()) {
        finishDrag(true);
        clearTaps();
        paint();
      }
    },
  };
}
