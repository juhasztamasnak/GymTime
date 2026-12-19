import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

test("All direct UI references have a matching unique HTML id and retired controls are gone",async()=>{
  const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  for(const file of ["app.js","cloud-ui.js","push-ui.js"]){
    const js=await readFile(new URL("../"+file,import.meta.url),"utf8");
    for(const [,id] of js.matchAll(/\$\("([^"]+)"\)/g))assert.ok(ids.includes(id),`${file}: missing ${id}`);
    assert.doesNotMatch(js,/Sprint [235]|Tesztértesítés|Helyi időpontdemó/);
  }
  assert.doesNotMatch(html,/Sprint \d|[Tt]esztértesítés|[Dd]emó|push-test/);
  assert.match(html,/GymTime · 1\.0\.0/);
  assert.ok(ids.includes("training-choices")&&ids.includes("training-people"));
  assert.ok(html.indexOf('id="week-panel"')<html.indexOf('id="training-panel"'));
  assert.ok(html.indexOf('id="training-panel"')<html.indexOf('id="day-section"'));
  assert.ok(ids.includes("training-date"));
});
test("Main schedule, history and group sections are initially folded while sign-in stays visible",async()=>{
  const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
  const app=await readFile(new URL("../app.js",import.meta.url),"utf8");
  for(const id of ["week-panel","training-panel","day-panel","cloud-invite"]){
    assert.match(html,new RegExp(`<details id="${id}"[^>]*>`));
  }
  assert.ok([...html.matchAll(/<details\b[^>]*>/g)].length>=12);
  assert.doesNotMatch(html,/<details\b[^>]*\sopen(?:\s|=|>)/);
  assert.ok(html.indexOf('id="cloud-auth"')<html.indexOf('id="cloud-account"'));
  assert.match(app,/\$\("day-panel"\)\.open=true/);
  assert.match(app,/new Set\(\["morning","daytime","evening"\]\)/);
});
