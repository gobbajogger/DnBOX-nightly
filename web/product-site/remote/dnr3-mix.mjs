// SPDX-License-Identifier: GPL-3.0-only
import {CAP, NOTIFY_KIND, STATUS} from './dnr3.mjs';

const address = g => ({kind: 1, a: g.target, b: g.voice, c: g.parameter});
const same = (a,b) => ['kind','a','b','c'].every(key => a[key] === b[key]);

export function createDnr3MixProvider(session, bindings) {
  const client = session.client;
  if (!client?.has(CAP.PARAM)) throw Error('The firmware does not offer Mix controls');
  const groups = [...bindings.values()], undoStack = new Map();
  let closed = false, serial = 0;
  const canSend = () => !closed && session.current();
  function checkOpen() { if (!canSend()) throw Error('Firmware source changed'); }
  async function lookup(groupList) {
    checkOpen();
    const controls = [];
    for (let i = 0; i < groupList.length; i += 16) {
      const keys = groupList.slice(i, i + 16), addrs = keys.map(address);
      const vals = await client.paramGet(addrs);
      checkOpen();
      if (vals.length !== keys.length) throw Error('Incomplete Mix response');
      for (const [idx, g] of keys.entries()) {
        const matches = vals.filter(v => same(v, addrs[idx]));
        if (matches.length !== 1 || matches[0].max !== g.max || matches[0].value > g.max)
          throw Error('Unsupported Mix control range');
        controls.push({...g, kind:'u32', value:matches[0].value});
      }
    }
    return controls;
  }
  const read = async () => ({controls:await lookup(groups)});
  async function send(group, expected, value, options) {
    if (!Number.isInteger(value) || value < group.min || value > group.max) throw Error('Invalid Mix intent');
    checkOpen();
    const addr = address(group), reply = await client.paramSet(addr, value, expected, options);
    checkOpen();
    if (!same(reply.fields, addr) || !Number.isInteger(reply.fields.value) || reply.fields.value > group.max)
      throw Error('Wrong Mix acknowledgement');
    return reply;
  }
  async function confirm(group, value) {
    for (let attempt = 0; attempt < 4; attempt++) {
      if (attempt) await new Promise(resolve => setTimeout(resolve, 30));
      const [live] = await lookup([group]);
      if (live.value === value) return live.value;
    }
    throw Error('Mix readback did not confirm the edit');
  }
  async function write(group, expected, value) {
    const reply = await send(group, expected, value);
    return confirm(group, reply.fields.value);
  }
  function remember(group, expected, applied, snap) {
    const token = String(++serial);
    undoStack.set(token, {group, applied, expected});
    if (undoStack.size > 16) undoStack.delete(undoStack.keys().next().value);
    return {...snap, undoToken:token};
  }
  return {
    read,
    async set({target,voice,parameter,expected,value}) {
      const group = bindings.get(`${target}:${voice}:${parameter}`);
      if (!group) throw Error('Unknown Mix control');
      const applied = await write(group, expected, value);
      const snap = await read();
      return remember(group, expected, applied, snap);
    },
    drag({target,voice,parameter,expected}) {
      const group = bindings.get(`${target}:${voice}:${parameter}`);
      if (!group || target !== 5 || parameter !== 0) throw Error('Not a live level control');
      checkOpen();
      let applied = expected, attempted = expected, pending, running, failure;
      let finished = false, cancelled = false;
      async function pump() {
        while (pending !== undefined) {
          const value = pending;
          pending = undefined;
          if (value === applied) continue;
          attempted = value;
          let skipped = false;
          const stillWanted = () => {
            skipped = cancelled && value !== expected || pending !== undefined && pending !== value;
            return !skipped && canSend();
          };
          try {
            const reply = await send(group, applied, value, {retry:false,canSend:stillWanted});
            applied = reply.status === STATUS.QUEUED
              ? await confirm(group, reply.fields.value) : reply.fields.value;
          } catch (error) {
            if (!skipped || !canSend()) throw error;
          }
        }
      }
      function queue(value) {
        if (failure) return;
        pending = value;
        // Keep only the newest unsent value while one guarded write is in flight.
        running ??= pump().catch(error => { failure = error; }).finally(() => {
          running = undefined;
          // An update can arrive between pump returning and its cleanup.
          if (pending !== undefined && !failure) queue(pending);
        });
      }
      const readLevel = snap => snap.controls.find(control => control.target === target &&
        control.voice === voice && control.parameter === parameter)?.value;
      return {
        update(value) {
          if (finished) throw Error('Level drag already ended');
          if (!Number.isInteger(value) || value < group.min || value > group.max)
            throw Error('Invalid level drag value');
          queue(value);
        },
        async finish(cancel) {
          finished = true;
          cancelled = cancel;
          if (cancel) queue(expected);
          while (running) await running;
          let snap = await read();
          const live = readLevel(snap);
          if (failure || live !== applied) {
            // Read back uncertainty once. Never replay a failed intent or override an external value.
            if (cancel && failure?.code === 'timeout' && (live === attempted || live === applied) && live !== expected) {
              try {
                const reply = await send(group, live, expected, {retry:false,canSend});
                if (reply.status === STATUS.QUEUED) await confirm(group, expected);
              } catch {
                // A failed rollback is also reconciled by reading the current value.
              }
              snap = await read();
              return {...snap, undoToken:null, confirmed:readLevel(snap) === expected};
            }
            if (cancel && live === expected) return {...snap, undoToken:null};
            if (!cancel && failure?.code === 'timeout' &&
                live !== expected && (live === attempted || live === applied)) {
              return {...remember(group, expected, live, snap), confirmed:false};
            }
            return {...snap, undoToken:null, confirmed:false};
          }
          return applied === expected ? {...snap, undoToken:null} : remember(group, expected, applied, snap);
        },
      };
    },
    async undo({token}) {
      const op = undoStack.get(token);
      if (!op || token !== [...undoStack.keys()].at(-1)) throw Error('Stale Mix Undo');
      await write(op.group, op.applied, op.expected);
      const snap = await read();
      undoStack.delete(token);
      return {...snap, undoToken:null};
    },
    onChange(listener) {
      return session.onNotify(event => {
        if (event.type === 'resync' || event.kind === NOTIFY_KIND.PARAM &&
            groups.some(group => same(event.fields, address(group)))) listener();
      });
    },
    close() { closed = true; undoStack.clear(); },
  };
}
