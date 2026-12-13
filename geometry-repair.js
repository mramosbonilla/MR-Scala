/* MR Scala — geometric repair prototype. Coordinates and tolerance use the same units. */
(function(root){
"use strict";
function propose(segments,tolerance){
 if(!Number.isFinite(tolerance)||tolerance<=0) throw new Error("Tolerancia inválida");
 const ends=[];
 for(const s of segments){
  if(!s.id||!s.layer||s.locked||s.protected||!s.a||!s.b) continue;
  for(const k of ["a","b"]){const p=s[k];if(Number.isFinite(p.x)&&Number.isFinite(p.y))ends.push({id:s.id,layer:s.layer,k,p});}
 }
 const proposals=[], neighbors=ends.map(()=>[]);
 for(let i=0;i<ends.length;i++)for(let j=i+1;j<ends.length;j++){
 const a=ends[i],b=ends[j];if(a.id===b.id||a.layer!==b.layer)continue;
 const d=Math.hypot(a.p.x-b.p.x,a.p.y-b.p.y);
 if(d<=tolerance){neighbors[i].push(j);neighbors[j].push(i);}
 }
 for(let i=0;i<ends.length;i++){
 if(neighbors[i].length!==1)continue;
 const j=neighbors[i][0];if(j<=i||neighbors[j].length!==1)continue;
 const a=ends[i],b=ends[j],distance=Math.hypot(a.p.x-b.p.x,a.p.y-b.p.y);
 if(distance===0)continue;
 proposals.push({from:{id:a.id,end:a.k},to:{id:b.id,end:b.k},distance,point:{x:(a.p.x+b.p.x)/2,y:(a.p.y+b.p.y)/2},status:"pending"});
 }
 return proposals;
}
root.MRScalaRepair=Object.freeze({propose});
})(globalThis);
