const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = name => readFileSync(path.join(__dirname,"..",name),"utf8");

test("DXF repair preview, project round trip, undo and protection", () => {
  const controls = new Map();
  const html = read("index.html");
  for (const [,id] of html.matchAll(/\bid="([^"]+)"/g)) {
    controls.set(id,{getContext:()=>({}),append(){},add(){},addEventListener(){}});
  }
  const context = vm.createContext({
    Option: class {},
    document:{getElementById:id=>controls.get(id),querySelectorAll:()=>[],createElement:()=>({append(){}})}
  });
  vm.runInContext(read("geometry-repair.js"),context);
  const app = read("scala.js").split("let previousCanvasSize=size();")[0];
  const result = vm.runInContext(app + `
    (() => {
      // Stand in for rendering and IndexedDB while exercising the app's real handlers.
      refresh = () => updateCadRepair(true);
      let saved;
      saveLocal = () => {saved=JSON.stringify(project);};
      const legacy = validProject(project);
      project = blank();
      const l = current();
      const point = (x,y=0) => ({x,y});
      const line = (layer,x1,x2,y=0) => [
        0,"LINE",8,layer,10,x1,20,y,11,x2,21,y
      ];
      l.elements=parseDXF([
        0,"SECTION",2,"ENTITIES",
        ...line("A-WALL",0,100),...line("A-WALL",100.001,200),
        ...line("A-WALL",0,100,30),...line("A-WALL",100.001,200,30),
        ...line("A-DOOR",100,180,30),
        ...line("A-WALL",0,100,60),...line("A-WALL",100.001,200,60),
        0,"ENDSEC",0,"EOF"
      ].join("\\n"));
      l.elements[6].status="confirmed";
      const original=JSON.stringify(l.elements);
      $("repairTolerance").value="0.02";$("repairTolerance").valueAsNumber=0.02;
      $("repairScan").onclick();
      const asksForScale=$("state").textContent.includes("calibrar");
      l.measures=[[point(0),point(100),1],[point(0,100),point(100,100),1]];
      $("repairScan").onclick();
      const candidates=cadRepairPreview.items.length;
      const previewUntouched=JSON.stringify(l.elements)===original;
      $("repairApply").onclick();
      const joined=samePoint(l.elements[0].points[1], l.elements[1].points[0]);
      const protectedUntouched=JSON.stringify(l.elements.slice(2))===JSON.stringify(JSON.parse(original).slice(2));
      project=JSON.parse(saved);
      const valid=validProject(project);
      $("repairUndo").onclick();
      const restored=JSON.stringify(current().elements)===original;
      const audited=Boolean(current().geometryRepairs[0].undoneAt);
      const reopened=current();
      reopened.elements.push(...parseDXF([
        0,"SECTION",2,"ENTITIES",...line("A-WALL",300,400,200),...line("A-WALL",300,400,300),
        0,"LINE",8,"A-WALL",10,300,20,200,11,300,21,300,
        0,"LINE",8,"A-WALL",10,400,20,200,11,400,21,300,
        0,"ENDSEC",0,"EOF"
      ].join("\\n")));
      const beforeContour=JSON.stringify(reopened.elements);
      $("contourScan").onclick();
      const contourCount=cadContourPreview.items.length;
      const contourUntouched=JSON.stringify(reopened.elements)===beforeContour;
      return JSON.stringify({legacy,asksForScale,candidates,previewUntouched,joined,protectedUntouched,
        valid,restored,audited,contourCount,contourUntouched});
    })()
  `,context);
  assert.deepEqual(JSON.parse(result),{
    legacy:true,asksForScale:true,candidates:1,previewUntouched:true,joined:true,
    protectedUntouched:true,valid:true,restored:true,audited:true,contourCount:1,contourUntouched:true
  });
});
