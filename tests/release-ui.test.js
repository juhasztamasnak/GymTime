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
  assert.match(html,/GymTime · 0\.7\.0/);
  assert.ok(ids.includes("training-choices")&&ids.includes("training-people"));
  assert.ok(html.indexOf('id="week-panel"')<html.indexOf('id="training-panel"'));
  assert.ok(html.indexOf('id="training-panel"')<html.indexOf('id="day-section"'));
  assert.ok(ids.includes("training-date"));
});
