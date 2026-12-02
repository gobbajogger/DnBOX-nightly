import assert from 'node:assert/strict';
import test from 'node:test';
import {mountTempoControl} from '../../web/product-site/remote/tempo-control.mjs';
import {createLiveScalarGesture} from '../../web/product-site/remote/live-scalar-gesture.mjs';

const tick = () => new Promise(resolve=>setImmediate(resolve));
function fixture(guarded) {
  function target() {
    const listeners = new Map();
    return {
      querySelectorAll:()=>[], setAttribute(){}, removeAttribute(){},
      addEventListener(name,fn){listeners.set(name,fn);},
      fire(name,clientY){listeners.get(name)?.({pointerId:1,button:0,clientY});},
    };
  }
  const display=target(), badge={};
  let actual=1240, connected=true, onState, onNotify, opened;
  const acceptedWrites=[];
  const link={
    connected:()=>connected,
    readTempo:async()=>actual,
    writeTempo:async value=>{acceptedWrites.push(Math.round(value*10));return actual=Math.round(value*10);},
    onState(fn){onState=fn;},onNotify(fn){onNotify=fn;},
    beginTempoGesture(initial) {
      if (!guarded) return null;
      return createLiveScalarGesture({
        initial, intervalMs:0, current:()=>connected, read:()=>actual,
        async send(value,expected){assert.equal(expected,actual);acceptedWrites.push(value);return actual=value;},
      });
    },
  };
  const api=mountTempoControl({root:target(),display,badge,link,initial:120,defaultBpm:120,onOpen:value=>{opened=value;}});
  return {api,display,badge,acceptedWrites,opened:()=>opened,
    disconnect(){connected=false;onState();},notify:event=>onNotify(event)};
}

test('guarded tempo changes while held and pointer release flushes its coordinate', async () => {
  const {api,display,badge,acceptedWrites}=fixture(true);
  await tick();
  display.fire('pointerdown',100);
  display.fire('pointermove',92);
  assert.deepEqual(acceptedWrites,[1260]);
  assert.match(display.textContent,/^126 BPM/);
  assert.equal(badge.textContent,'Updating');
  assert.equal(api.value(),124);
  display.fire('pointerup',88);
  await tick();
  assert.deepEqual(acceptedWrites,[1260,1270]);
  assert.equal(api.value(),127);
  assert.equal(badge.textContent,'Device');
});

test('cancel restores guard-confirmed tempo and a tap still opens the number editor', async () => {
  const {api,display,acceptedWrites,opened}=fixture(true);
  await tick();
  display.fire('pointerdown',100);
  display.fire('pointermove',92);
  display.fire('pointercancel',92);
  await tick();
  assert.deepEqual(acceptedWrites,[1260,1240]);
  assert.equal(api.value(),124);
  display.fire('pointerdown',100);
  display.fire('pointerup',100);
  assert.equal(opened(),124);
});

test('legacy tempo sends a single edit on release and remains usable in Draft after disconnect', async () => {
  const {api,display,acceptedWrites,disconnect}=fixture(false);
  await tick();
  display.fire('pointerdown',100);
  display.fire('pointermove',92);
  assert.deepEqual(acceptedWrites,[]);
  display.fire('pointerup',88);
  await tick();
  assert.deepEqual(acceptedWrites,[1270]);
  disconnect();
  assert.equal(api.value(),120);
  display.fire('pointerdown',100);
  display.fire('pointermove',92);
  display.fire('pointerup',88);
  assert.equal(api.value(),123);
  assert.deepEqual(acceptedWrites,[1270]);
});

test('restoring a draft tempo during a live session leaves the device tempo and edits intact', async () => {
  const {api,display,acceptedWrites,disconnect}=fixture(true);
  await tick();
  api.restoreDraftValue(138.7);
  assert.equal(api.draftValue(),138.7);
  assert.equal(display.textContent,'124 BPM');
  assert.deepEqual(acceptedWrites,[]);
  api.set(123);
  await tick();
  assert.deepEqual(acceptedWrites,[1230]);
  disconnect();
  assert.equal(display.textContent,'138.7 BPM');
});
