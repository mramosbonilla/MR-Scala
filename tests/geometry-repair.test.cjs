const {test} = require("node:test");
const assert = require("node:assert/strict");
require("../geometry-repair.js");

const {propose} = globalThis.MRScalaRepair;
const segment = (id, ax, ay, bx, by, properties={}) =>
  ({id,layer:"A-WALL",a:{x:ax,y:ay},b:{x:bx,y:by},...properties});

test("a 0.001 cm gap can be repaired without changing the input", () => {
  const lines = [segment("a",-5,0,0,0), segment("b",0.001,0,5,0)];
  const before = structuredClone(lines);
  const [repair] = propose(lines,0.0011);
  assert.deepEqual(repair.point,{x:0.0005,y:0});
  assert.deepEqual(lines,before);
});

test("an open contour joins at the actual corner", () => {
  const lines = [segment("a",0,-5,0,-0.001),segment("b",0.001,0,5,0),
    segment("c",5,0,5,-5),segment("d",5,-5,0,-5)];
  const repairs = propose(lines,0.002);
  assert.equal(repairs.length,1);
  assert.deepEqual(repairs[0].point,{x:0,y:0});
});

test("ambiguities, duplicates, exact intersections and intentional gaps are left alone", () => {
  const left = segment("a",-5,0,0,0);
  const right = segment("b",0.001,0,5,0);
  const cases = [
    [right,segment("copy",0.001,0,5,0)],
    [right,segment("branch",0,0,0,5)],
    [segment("cross",0,0,0,5)],
    [segment("opening",80,0,100,0)],
    [segment("overlap",-0.001,0,5,0)],
    [segment("parallel",0.001,0.001,5,0.001)],
    [segment("other-layer",0.001,0,5,0,{layer:"A-FURN"})],
    [segment("locked",0.001,0,5,0,{locked:true})],
    [segment("confirmed",0.001,0,5,0,{confirmed:true})],
    [segment("protected",0.001,0,5,0,{protected:true})]
  ];
  for (const lines of cases) assert.deepEqual(propose([left,...lines],0.002),[],lines[0].id);
});

test("scans 50,000 CAD segments with results across spatial cell boundaries", () => {
  const lines = Array.from({length:50_000},(_,i)=>{
    const x = 10*Math.floor(i/2);
    return i%2 ? segment(String(i),x+2.0001,0,x+4,0) : segment(String(i),x,0,x+1.9999,0);
  });
  const start = performance.now();
  assert.equal(propose(lines,0.001).length,25_000);
  console.log("50,000 segments in",Math.round(performance.now()-start),"ms");
});

test("only isolated simple closed rings are proposed as contour candidates", () => {
  const {closedContours} = globalThis.MRScalaRepair;
  const ring = [segment("a",0,0,4,0),segment("b",4,4,4,0),
    segment("c",0,4,4,4),segment("d",0,0,0,4)];
  const otherLayer = ring.map(edge=>({...edge,id:"other-"+edge.id,layer:"A-WALL-DETAIL"}));
  assert.deepEqual(closedContours([...ring,...otherLayer]).map(c=>c.ids.length),[4,4]);
  assert.deepEqual(closedContours(ring.slice(1)),[]);
  assert.deepEqual(closedContours([...ring,segment("branch",4,4,8,4)]),[]);
  assert.deepEqual(closedContours([...ring,segment("duplicate",0,0,4,0)]),[]);
  assert.deepEqual(closedContours([...ring.slice(1),{...ring[0],confirmed:true}]),[]);
  const crossed = [segment("a",0,0,3,4),segment("b",3,4,0,4),
    segment("c",0,4,4,0),segment("d",4,0,0,0)];
  assert.deepEqual(closedContours(crossed),[]);
});
