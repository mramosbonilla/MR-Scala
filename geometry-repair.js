/* MR Scala. Coordinates and tolerance use the same units. */
(function (root) {
  "use strict";

  const subtract = (a, b) => ({x: a.x - b.x, y: a.y - b.y});
  const cross = (a, b) => a.x * b.y - a.y * b.x;
  const dot = (a, b) => a.x * b.x + a.y * b.y;
  const length = p => Math.hypot(p.x, p.y);
  const finitePoint = p => p && Number.isFinite(p.x) && Number.isFinite(p.y);

  function joint(a, b, gap, tolerance) {
    const angle = cross(a.direction, b.direction);
    if (Math.abs(angle) < 0.05) {
      if (dot(a.direction, b.direction) > -0.998 ||
          dot(a.direction, gap) <= 0 || dot(b.direction, gap) >= 0 ||
          Math.abs(cross(gap, a.direction)) > length(gap) * 0.05 ||
          Math.abs(cross(gap, b.direction)) > length(gap) * 0.05) return null;
      return {x: a.p.x + gap.x / 2, y: a.p.y + gap.y / 2};
    }
    const extensionA = cross(gap, b.direction) / angle;
    const extensionB = cross(gap, a.direction) / angle;
    // An inward intersection may be an intentional overlap.
    if (extensionA < 0 || extensionB < 0 ||
        extensionA > tolerance || extensionB > tolerance) return null;
    return {
      x: a.p.x + a.direction.x * extensionA,
      y: a.p.y + a.direction.y * extensionA
    };
  }

  function propose(segments, tolerance) {
    if (!Number.isFinite(tolerance) || tolerance <= 0) throw Error("Tolerancia inválida");
    const layers = new Map();
    for (const segment of segments) {
      if (!segment.id || !segment.layer || !finitePoint(segment.a) || !finitePoint(segment.b)) continue;
      const vector = subtract(segment.b, segment.a);
      const size = length(vector);
      if (!Number.isFinite(size) || size === 0) continue;
      if (!layers.has(segment.layer)) layers.set(segment.layer, new Map());
      const cells = layers.get(segment.layer);
      for (const end of ["a", "b"]) {
        const p = segment[end];
        const x = Math.floor(p.x / tolerance), y = Math.floor(p.y / tolerance);
        if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) continue;
        const sign = end === "a" ? -1 : 1;
        const entry = {
          segment, end, p, x, y,
          blocked: segment.locked || segment.protected || segment.confirmed || size <= tolerance * 2,
          direction: {x: sign * vector.x / size, y: sign * vector.y / size}
        };
        const key = x + "," + y;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(entry);
      }
    }
    const proposals = [];
    for (const cells of layers.values()) {
      function uniqueNeighbor(a) {
        let neighbor = null;
        for (const dx of [-1, 0, 1]) {
          for (const dy of [-1, 0, 1]) {
            for (const b of cells.get((a.x + dx) + "," + (a.y + dy)) || []) {
              if (a.segment.id === b.segment.id || length(subtract(b.p, a.p)) > tolerance) continue;
              if (neighbor) return null;
              neighbor = b;
            }
          }
        }
        return neighbor;
      }
      for (const cell of cells.values()) {
        for (const a of cell) {
          if (a.blocked) continue;
          const b = uniqueNeighbor(a);
          if (!b || b.blocked || a.segment.id >= b.segment.id || uniqueNeighbor(b) !== a) continue;
          const gap = subtract(b.p, a.p), distance = length(gap);
          const precision = Number.EPSILON * Math.max(1,Math.abs(a.p.x),Math.abs(a.p.y),
            Math.abs(b.p.x),Math.abs(b.p.y)) * 8;
          if (distance <= precision) continue;
          const point = joint(a, b, gap, tolerance);
          if (!point) continue;
          proposals.push({
            from: {id: a.segment.id, end: a.end},
            to: {id: b.segment.id, end: b.end},
            distance, point, status: "pending"
          });
        }
      }
    }
    return proposals;
  }

  const pointKey = p => p.x + "," + p.y;
  const turn = (a,b,c) => cross(subtract(b,a),subtract(c,a));

  function simpleRing(points) {
    const edges = points.map((a,i)=>{
      const b = points[(i+1)%points.length];
      return {a,b,i,left:Math.min(a.x,b.x),right:Math.max(a.x,b.x),
        top:Math.min(a.y,b.y),bottom:Math.max(a.y,b.y)};
    }).sort((a,b)=>a.left-b.left);
    for (let i=0;i<edges.length;i++) {
      const a=edges[i];
      for (let j=i+1;j<edges.length && edges[j].left<=a.right;j++) {
        const b=edges[j];
        const separation=Math.abs(a.i-b.i);
        if (separation===1 || separation===points.length-1 || a.bottom<b.top || b.bottom<a.top) continue;
        if (Math.sign(turn(a.a,a.b,b.a))*Math.sign(turn(a.a,a.b,b.b))<=0 &&
            Math.sign(turn(b.a,b.b,a.a))*Math.sign(turn(b.a,b.b,a.b))<=0) return false;
      }
    }
    const origin=points[0];
    return edges.reduce((sum,{a,b})=>sum+turn(origin,a,b),0)!==0;
  }

  function closedContours(segments) {
    const layers = new Map(), contours = [];
    for (const segment of segments) {
      const {a,b,layer,id} = segment;
      if (!id || !layer || !finitePoint(a) || !finitePoint(b) || pointKey(a)===pointKey(b)) continue;
      if (!layers.has(layer)) layers.set(layer,{segments:[],vertices:new Map()});
      const group=layers.get(layer);
      const edge={...segment,keys:[pointKey(a),pointKey(b)]};
      group.segments.push(edge);
      for (const key of edge.keys) {
        if (!group.vertices.has(key)) group.vertices.set(key,[]);
        group.vertices.get(key).push(edge);
      }
    }
    for (const [layer,{segments:edges,vertices}] of layers) {
      const visited=new Set();
      for (const start of edges) {
        if (visited.has(start)) continue;
        const component=[start];
        visited.add(start);
        const searched=new Set();
        for (const edge of component) {
          for (const key of edge.keys) {
            if (searched.has(key)) continue;
            searched.add(key);
            for (const next of vertices.get(key)) {
              if (visited.has(next)) continue;
              component.push(next);visited.add(next);
            }
          }
        }
        if (component.length<3 || component.some(edge=>edge.protected || edge.locked || edge.confirmed ||
            edge.keys.some(key=>vertices.get(key).length!==2))) continue;
        const points=[], ids=[];
        let edge=start, key=start.keys[0];
        do {
          const forward=edge.keys[0]===key;
          points.push({...edge[forward?"a":"b"]});
          ids.push(edge.id);
          key=edge.keys[forward?1:0];
          edge=vertices.get(key).find(candidate=>candidate!==edge);
        } while (edge!==start);
        if (simpleRing(points)) contours.push({layer,points,ids});
      }
    }
    return contours;
  }

  root.MRScalaRepair = Object.freeze({propose,closedContours});
})(globalThis);
