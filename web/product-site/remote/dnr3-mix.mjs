// SPDX-License-Identifier: GPL-3.0-only
import {CAP, NOTIFY_KIND, STATUS} from './dnr3.mjs';
import {createLiveScalarGesture} from './live-scalar-gesture.mjs';

const address = g => ({kind: 1, a: g.target, b: g.voice, c: g.parameter});
const same = (a,b) => ['kind','a','b','c'].every(key => a[key] === b[key]);
// Every admitted Mix group in this domain is continuous. The delay division
// selector and future smaller enumerations keep their single commit path.
export const continuousMixGroup = group => group?.min === 0 && group.max === 127;

export function createDnr3MixProvider(session, bindings) {
  const client = session.client;
  if (!client?.has(CAP.PARAM)) throw Error('The firmware does not offer Mix controls');
  const groups = [...bindings.values()], undoStack = new Map();
  let closed = false, serial = 0;
  const canSend = () => !closed && session.current();
  function checkOpen() { if (!canSend()) throw Error('Firmware source changed'); }
  async function lookup(groupList,options) {
    checkOpen();
    const controls = [];
    for (let i = 0; i < groupList.length; i += 16) {
      const keys = groupList.slice(i, i + 16), addrs = keys.map(address);
      const vals = await client.paramGet(addrs,options);
      checkOpen();
      if (vals.length !== keys.length) throw Error('Incomplete Mix response');
      for (const [idx, g] of keys.entries()) {
        const matches = vals.filter(v => same(v, addrs[idx]));
        if (matches.length !== 1 || matches[0].max !== g.max || !Number.isInteger(matches[0].value) || matches[0].value < g.min || matches[0].value > g.max)
          throw Error('Unsupported Mix control range');
        controls.push({...g, kind:'u32', value:matches[0].value});
      }
    }
    return controls;
  }
  const read = async options => ({controls:await lookup(groups,options)});
  async function send(group, expected, value, options) {
    if (!Number.isInteger(value) || value < group.min || value > group.max) throw Error('Invalid Mix intent');
    checkOpen();
    const addr = address(group), reply = await client.paramSet(addr, value, expected, options);
    checkOpen();
    if (!same(reply.fields, addr) || reply.fields.value !== value)
      throw Error('Wrong Mix acknowledgement');
    return reply;
  }
  async function confirm(group, value) {
    for (let attempt = 0; attempt < 4; attempt++) {
      if (attempt) await new Promise(resolve => setTimeout(resolve, 30));
      const [live] = await lookup([group],{priority:'interactive',canSend});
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
      if (!continuousMixGroup(group)) return null;
      checkOpen();
      let actual;
      const gesture = createLiveScalarGesture({
        initial:expected, current:canSend,
        async send(value,previous,stillWanted,priority) {
          const reply = await send(group,previous,value,{retry:false,canSend:stillWanted,priority});
          return reply.status === STATUS.QUEUED ? confirm(group,value) : reply.fields.value;
        },
        async read() {
          [actual] = await lookup([group],{priority:'interactive',canSend});
          return actual.value;
        },
      });
      return {
        update(value) {
          if (!Number.isInteger(value) || value < group.min || value > group.max)
            throw Error('Invalid Mix drag value');
          gesture.update(value);
        },
        async finish(cancel) {
          const result = await gesture.finish(cancel);
          const snap = {controls:[actual],confirmed:result.confirmed};
          return result.changed ? remember(group,expected,result.value,snap) : {...snap,undoToken:null};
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
            (event.fields.kind === 127 || groups.some(group => same(event.fields,address(group))))) listener();
      });
    },
    close() { closed = true; undoStack.clear(); },
  };
}
