import test from "node:test";
import assert from "node:assert/strict";
import { example } from "./student-guide.js";

test("training respects countdown, tap cap, and distance multipliers", () => {
  const clock = example("ready",100);
  assert.equal(clock(3099,true).distance,20);
  assert.equal(clock(3100,true).distance,21);
  for (let i=0;i<15;i++) clock(3100+i,true);
  assert.equal(clock(3500).distance,30);
  assert.equal(clock(4100,true).distance,31);
  assert.equal(example("turbo",0)(1,true).distance,22);
  assert.equal(example("storm",0)(1,true).distance,20.5);
  for (const mode of ["warn","paused"]) {
    const s=example(mode,0)(100,true);
    assert.equal(s.distance,20);assert.equal(s.disabled,true);
  }
});

test("training STOP shows a two-second freeze after red, never credits the wrong tap", () => {
  const sim=example("red",0);
  assert.equal(sim(10,true).light,"red");
  assert.equal(sim(510,true).light,"freeze");
  assert.equal(sim(2509,true).distance,20);
  assert.equal(sim(2510,true).distance,21);
  const fresh=example("freeze",0);
  assert.equal(fresh(1999,true).light,"freeze");
  assert.equal(fresh(2000,true).light,"go");
});

test("practice gift grants one 30 m bonus and stops at the finish",()=>{
  const sim=example("gift",0);
  assert.match(sim(0).note,/47 \/ 50/);
  assert.equal(sim(10,true).distance,21);
  assert.equal(sim(110,true).distance,22);
  assert.equal(sim(210,true).distance,53);
  assert.equal(sim(310,true).distance,54);
  for(let i=1;i<=70;i++) sim(310+i*110,true);
  assert.equal(sim(10000).distance,100);
  assert.equal(sim(10000).disabled,true);
  assert.equal(sim(10000).light,"done");
});
