import test from 'node:test';
import assert from 'node:assert/strict';
import {refreshClock} from '../schedule.js';

function setup(){
  const state={enabled:true,pending:new Map(),calls:0};
  const clock=refreshClock({
    enabled:()=>state.enabled,refresh:()=>state.calls++,
    setTimer(fn,ms){const run=()=>{state.pending.delete(run);fn();};state.pending.set(run,ms);return run;},
    cancelTimer(fn){state.pending.delete(fn);}
  });
  const delays=()=>[...state.pending.values()];
  return {state,clock,delays};
}

test('one timer, with fast reconnect fallback and bounded error backoff',()=>{
  const {clock,delays}=setup();
  clock.completed(true);
  assert.deepEqual(delays(),[10000]);
  clock.status(true);
  assert.deepEqual(delays(),[60000]);
  clock.status(false);
  assert.deepEqual(delays(),[10000]);
  for(const ms of [5000,10000,20000,40000,60000,60000]){
    clock.completed(false);
    assert.deepEqual(delays(),[ms]);
  }
  clock.completed(true);
  assert.deepEqual(delays(),[10000]);
  clock.reset();
  assert.deepEqual(delays(),[]);
});

test('hidden and offline tabs skip queued checks, resume immediately',()=>{
  const {clock,state,delays}=setup();
  clock.status(true);
  state.enabled=false;
  [...state.pending.keys()][0]();
  clock.wake();
  clock.completed(false);
  assert.equal(state.calls,0);
  assert.deepEqual(delays(),[]);
  state.enabled=true;
  clock.wake();
  assert.equal(state.calls,1);
});
