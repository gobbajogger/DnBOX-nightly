// SPDX-License-Identifier: GPL-3.0-only

// Model the accepted parameter separately from the pointer. The transport guard
// is evaluated again when the request actually reaches the head of the queue.
export function createLiveScalarGesture({
  initial, send, read, current, onApplied, intervalMs = 1000 / 60,
  now = () => performance.now(),
}) {
  let applied = initial;
  let desired = initial;
  let sentAt = -Infinity;
  let active;
  let timer;
  let failure = false;
  let ended = false;
  let cancelled = false;
  let result;

  function pump() {
    if (active || failure || desired === applied || !current()) return;
    clearTimeout(timer);
    const delay = intervalMs - (now() - sentAt);
    if (!ended && delay > 0) {
      timer = setTimeout(pump, delay);
      return;
    }

    const value = desired;
    const final = ended;
    let skipped = false;
    const canSend = () => {
      if (!current()) return false;
      skipped = desired !== value || ended !== final;
      return !skipped;
    };
    sentAt = now();
    active = (async () => {
      try {
        const accepted = await send(value, applied, canSend, final ? 'interactive' : 'gesture');
        if (accepted !== value) throw Error('Device applied a different value');
        applied = accepted;
        if (current()) onApplied?.(accepted);
      } catch {
        if (!skipped || !current()) failure = true;
      }
    })().finally(() => {
      active = undefined;
      pump();
    });
  }

  return {
    update(value) {
      if (ended) return;
      desired = value;
      pump();
    },
    finish(cancel = false) {
      if (result) return result;
      cancelled = cancel;
      ended = true;
      clearTimeout(timer);
      if (cancelled) desired = initial;
      pump();
      result = (async () => {
        while (active) await active;
        if (!current()) throw Error('Device edit retired');
        const value = await read();
        if (!current()) throw Error('Device edit retired');
        const confirmed = !failure && value === desired && value === applied;
        return {value, confirmed, changed: confirmed && !cancelled && value !== initial};
      })();
      return result;
    },
  };
}
