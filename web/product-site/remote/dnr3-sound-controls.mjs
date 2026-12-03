// SPDX-License-Identifier: GPL-3.0-only
import {CAP, NOTIFY_KIND, STATUS} from './dnr3.mjs';
import {firmwareParam, identityOf} from './firmware-labels.mjs';
import {createLiveScalarGesture} from './live-scalar-gesture.mjs';

const targets = {drum909: 0, drum808: 1, breaks: 3};
const same = (a, b) => ['kind', 'a', 'b', 'c'].every(key => a[key] === b[key]);

export function partSoundBinding(id, part) {
  const ref = identityOf(String(id).replace(/^fwd\//, ''));
  if (!ref) return null;
  const [kind, a, b, c] = ref.split(':').map(Number);
  if (kind !== 1 || a !== targets[part]) return null;
  const descriptor = firmwareParam(ref);
  if (!descriptor || descriptor.max < 1) return null;
  const continuous = descriptor.max >= 16 && Array.isArray(descriptor.values) && descriptor.values.filter(value =>
    /^[-+]?\s*\d+(?:\.\d+)?\s*(?:%|st|ms|s|Hz|dB|ct|x)?$/i.test(value))
    .length >= descriptor.values.length / 2;
  return {ref, address: {kind, a, b, c}, max: descriptor.max, continuous};
}

export function createPartSoundControls(onChange) {
  let session;
  let drag;
  const history = [];

  function valid(own, binding, row) {
    return session === own && row && same(binding.address, row) &&
      row.max === binding.max && Number.isInteger(row.value) && row.value >= 0 && row.value <= binding.max;
  }

  async function refresh(own) {
    if (session !== own) return;
    if (own.reading || drag) {
      own.refreshPending = true;
      return;
    }
    own.refreshPending = false;
    own.reading = true;
    try {
      const pending = [...own.bindings.values()];
      for (let i = 0; i < pending.length && session === own; i += 8) {
        const batch = pending.slice(i, i + 8);
        const rows = await own.client.paramGet(batch.map(binding => binding.address));
        for (const binding of batch) {
          const row = rows.find(row => same(binding.address, row));
          if (valid(own, binding, row)) own.values.set(binding.ref, row.value);
          else own.values.delete(binding.ref);
        }
      }
    } catch {
      own.values.clear();
    } finally {
      own.reading = false;
      if (session === own && !drag) {
        if (own.refreshPending) void refresh(own);
        else onChange();
      }
    }
  }

  function sync(client, part, ids = []) {
    const bindings = new Map(ids.map(id => partSoundBinding(id, part)).filter(Boolean)
      .map(binding => [binding.ref, binding]));
    const key = [...bindings.keys()].join(',');
    if (session && session.client === client && session.key === key && !session.retiring) return;
    if (drag && session.client === client) {
      session.retiring = {client, part, ids};
      void finish(true);
      return;
    }
    session?.unsubscribe?.();
    session = drag = undefined;
    history.length = 0;
    if (!client?.has(CAP.PARAM) || !key) return;
    const own = session = {client, key, part, bindings, values: new Map()};
    own.unsubscribe = client.onNotify(event => {
      if (event.type !== 'resync' && event.kind !== NOTIFY_KIND.PARAM) return;
      const wildcard = event.type === 'resync' || event.fields?.kind === 127;
      const binding = wildcard ? null : [...bindings.values()].find(item => same(item.address, event.fields));
      if (!wildcard && !binding) return;
      if (drag) {
        own.refreshPending = true;
        if (wildcard) {
          drag.invalidated = true;
        } else if (binding.ref === drag.binding.ref &&
            event.fields.value !== drag.value && event.fields.value !== drag.intent) {
          drag.invalidated = true;
        }
        return;
      }
      void refresh(own);
    });
    void refresh(own);
  }

  function bindingFor(id) {
    const binding = partSoundBinding(id, session?.part);
    return !session?.retiring && session?.bindings.has(binding?.ref) ? binding : null;
  }

  async function read(own, binding) {
    const [row] = await own.client.paramGet([binding.address], {priority: 'interactive'});
    if (!valid(own, binding, row)) throw Error('Sound readback unavailable');
    own.values.set(binding.ref, row.value);
    return row.value;
  }

  function start(binding) {
    const own = session;
    const initial = own.values.get(binding.ref);
    if (drag || !Number.isInteger(initial)) return null;
    const gesture = {binding, value: initial, original: initial, invalidated: false};
    const current = () => session === own && !gesture.invalidated;
    gesture.operation = createLiveScalarGesture({
      initial, current,
      onApplied(value) { gesture.value = value; },
      read: () => read(own, binding),
      async send(value, expected, canSend, priority) {
        gesture.intent = value;
        const reply = await own.client.paramSet(binding.address, value, expected, {
          canSend, priority, retry: false,
        });
        if (reply.status !== STATUS.OK || !same(binding.address, reply.fields)) {
          throw Error('Sound write was not acknowledged');
        }
        return reply.fields.value;
      },
    });
    return drag = gesture;
  }

  async function finish(cancel = false, remember = true) {
    const gesture = drag, own = session;
    if (!gesture) return true;
    if (gesture.done) return gesture.done;
    gesture.done = (async () => {
      try {
        const result = await gesture.operation.finish(cancel);
        if (result.changed && remember) {
          history.push({binding: gesture.binding, expected: result.value, original: gesture.original});
          if (history.length > 16) history.shift();
        }
        return result.confirmed;
      } catch {
        if (session === own) await refresh(own);
        return false;
      } finally {
        if (drag === gesture) {
          drag = undefined;
          if (own.retiring) {
            const next = own.retiring;
            sync(next.client, next.part, next.ids);
          } else if (own.refreshPending) {
            void refresh(own);
          }
          onChange();
        }
      }
    })();
    return gesture.done;
  }

  return {
    sync,
    bindingFor,
    value(id) { return session?.values.get(bindingFor(id)?.ref); },
    current(id) { return drag?.binding.ref === bindingFor(id)?.ref && !!drag; },
    busy() { return !!drag; },
    loading(id) { return !!session?.reading && !!bindingFor(id); },
    canUndo() { return history.length > 0 && !drag; },
    async undo() {
      const entry = history.at(-1);
      if (!entry || drag) return false;
      history.pop();
      if (session?.values.get(entry.binding.ref) !== entry.expected) {
        onChange();
        return false;
      }
      const gesture = start(entry.binding);
      if (!gesture) {
        onChange();
        return false;
      }
      gesture.operation.update(entry.original);
      return finish(false, false);
    },
    preview(id, value, ending = false) {
      const binding = bindingFor(id);
      if (!binding || (!binding.continuous && !ending)) return false;
      if (!Number.isInteger(value) || value < 0 || value > binding.max) return false;
      const gesture = drag ?? start(binding);
      if (!gesture || gesture.binding.ref !== binding.ref) return false;
      gesture.operation.update(value);
      return true;
    },
    finish,
  };
}
