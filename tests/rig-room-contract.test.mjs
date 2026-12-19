import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial, Ray, Vector3 } from "three";
import { ROOM_OBJECT_CONTRACT, ROOM_OBJECT_IDS, roomObjectContract } from "../components/play/room-platform/room-object-contract.ts";
import { routeObject } from "../components/play/room-platform/room-history.ts";
import { ROOM_APPROACH_POSES } from "../components/play/room-3d/room-approach.ts";
import { BAKED_ROOM_OBJECT_IDS, ROOM_SCENE_OBJECTS } from "../components/play/room-3d/room-scene-layout.ts";
import { ROOM_RENDER_METRICS, ROOM_RENDER_BUDGET } from "../components/play/room-3d/room-render-metrics.ts";
import { buildRigRoomMesh } from "../components/play/room-3d/rig-room-model.ts";
import { resolveRoomRayHit } from "../components/play/room-3d/room-hit-resolution.ts";
import { RIG_OBJECT_CONTRACT, rigObject } from "../lib/rig-object-contract.ts";
import { rigObjectHref, selectRigScene } from "../lib/rig-scene.ts";
import { selectRigView } from "../lib/gear-model.ts";
import { objectFixtures } from "./browser/helpers/object-fixtures.mjs";

const source = path => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("all eight room destinations have navigation, focus, scene ownership and an approach pose", () => {
  assert.equal(ROOM_OBJECT_IDS.length, 8);
  assert.deepEqual(Object.keys(ROOM_SCENE_OBJECTS).sort(), [...ROOM_OBJECT_IDS].sort());
  assert.deepEqual(objectFixtures.map(o=>o.id), [...ROOM_OBJECT_IDS]);
  assert.deepEqual(Object.keys(ROOM_APPROACH_POSES).sort(), ROOM_OBJECT_CONTRACT.map(o=>o.approachPoseId).sort());
  for(const object of ROOM_OBJECT_CONTRACT) {
    assert.equal(routeObject(object.route), object.id);
    assert.equal(object.focusTarget, `[data-room-object-link="${object.id}"]`);
    assert.equal(object.meshRoot, `OBJ__${object.id}`);
  }
  assert.deepEqual(roomObjectContract("rig").contentSource, {kind:"gear-collection"});
  assert.equal(ROOM_OBJECT_CONTRACT.filter(o=>o.contentSource.kind==="connector").length,6);
  assert.equal(BAKED_ROOM_OBJECT_IDS.includes("rig"),false);
  assert.equal(ROOM_SCENE_OBJECTS.rig.kind,"code");
  for(const value of ["unknown","__proto__","constructor",null,{},["rig"]]) assert.equal(roomObjectContract(value),null);
});

test("music objects reference accepted gear without inventing ownership or duplicating pickup purchases", async () => {
  const manifest=JSON.parse(await source("content/play/gear.v1.json"));
  assert.equal(new Set(RIG_OBJECT_CONTRACT.map(o=>o.id)).size,7);
  assert.equal(new Set(RIG_OBJECT_CONTRACT.map(o=>o.gearId)).size,7);
  for(const object of RIG_OBJECT_CONTRACT) {
    assert.equal(manifest.items.filter(i=>i.id===object.gearId).length,1);
    assert.equal(rigObject(object.id),object);
    assert.equal("status" in object,false);
    assert.equal("catalogUrl" in object,false);
  }
  assert.equal(rigObject("ep127").kind,"controller");
  assert.equal(rigObject("fgn").gearId,"fgn-dark-odyssey");
  for(const value of ["__proto__","constructor",null,[],"pickups"]) assert.equal(rigObject(value),null);
  const exported=JSON.parse(await source("public/data/gear.v1.json"));
  assert.deepEqual(exported.objects,{schemaVersion:1,items:RIG_OBJECT_CONTRACT});
});

test("object actions preserve valid selections and resolve only to known local destinations", async () => {
  const manifest=JSON.parse(await source("content/play/gear.v1.json"));
  for(const scene of ["home","tape","portable"]) for(const guitar of ["fgn","duo"])
  for(const bank of [1,2]) for(const deck of ["upper","lower"]) for(let preset=1;preset<=(bank===1?14:7);preset++) {
    const view={bank,deck,preset}, state={scene,guitar};
    for(const object of RIG_OBJECT_CONTRACT) {
      const href=rigObjectHref(object,view,state);
      const url=new URL(href,"https://example.com");
      assert.equal(url.pathname,"/play/rig");
      const query=Object.fromEntries(url.searchParams);
      assert.deepEqual(selectRigView(query),view);
      assert.deepEqual(selectRigScene(query,manifest),{...state,guitar:object.action.kind==="select-guitar"?object.action.guitar:guitar,inspect:object.gearId});
      assert.equal(url.hash,object.action.kind==="inspect-board"?"#workbench":"#rig-readout");
    }
  }
});

test("the code-authored rig contains every device inside its layout bounds and stays within combined room budgets", () => {
  const mesh=buildRigRoomMesh();
  assert.deepEqual(mesh,buildRigRoomMesh(),"deterministic geometry");
  assert.deepEqual(mesh.objects.map(o=>o.id),RIG_OBJECT_CONTRACT.map(o=>o.id));
  assert.equal(mesh.positions.length,mesh.colors.length);
  assert.ok(mesh.indicators.length > 0);
  for (const vertex of mesh.indicators) {
    const device = mesh.objects.find(o => vertex >= o.firstVertex && vertex < o.firstVertex + o.vertexCount);
    assert.ok(["ep35", "orange", "board"].includes(device?.id), "only amp and board LEDs respond");
  }
  assert.equal(mesh.positions.length%9,0);
  assert.ok(mesh.colors.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
  const {hit,size}=ROOM_SCENE_OBJECTS.rig.layout;
  mesh.positions.forEach((value,i)=>assert.ok(Number.isFinite(value)&&Math.abs(value-hit[i%3])<=size[i%3]/2,`vertex ${i} is enclosed`));
  for(let i=0;i<mesh.positions.length;i+=9) {
    const a=mesh.positions.slice(i,i+3),b=mesh.positions.slice(i+3,i+6),c=mesh.positions.slice(i+6,i+9);
    const u=b.map((n,j)=>n-a[j]),v=c.map((n,j)=>n-a[j]);
    assert.ok(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])>1e-10);
  }
  assert.equal(mesh.objects.reduce((sum,o)=>sum+o.vertexCount,0),mesh.positions.length/3);
  for(const object of mesh.objects) assert.ok(object.vertexCount>0);
  assert.equal(ROOM_RENDER_METRICS.hitTargetCount,8);
  assert.ok(ROOM_RENDER_METRICS.visibleDrawCallUpperBound<=ROOM_RENDER_BUDGET.visibleDrawCalls);
  assert.ok(ROOM_RENDER_METRICS.visibleTriangleUpperBound<=ROOM_RENDER_BUDGET.visibleTriangles);
  assert.ok(ROOM_RENDER_METRICS.materialSlots<=ROOM_RENDER_BUDGET.materialSlots);
});

test("the two guitars rest on open stands, with the shorter Duo behind the FGN", () => {
  const mesh = buildRigRoomMesh();
  function extent(id) {
    const {firstVertex, vertexCount} = mesh.objects.find(o => o.id === id);
    const points = [];
    for (let i = firstVertex; i < firstVertex + vertexCount; i++) {
      points.push(mesh.positions.slice(3*i, 3*i+3));
    }
    const feet = points.filter(([,y]) => y === 0);
    assert.ok(feet.length > 0, "stand touches the floor");
    const front = (bottom, top) => Math.max(...points.filter(([,y]) => y > bottom && y < top).map(([,,z]) => z));
    const bridge = front(.35,.5);
    assert.ok(front(1.42,1.6) < bridge - .05, "neck leans back into the cradle");
    return { height: Math.max(...points.map(([,y]) => y)), bridge };
  }
  const fgn = extent("fgn"), duo = extent("duo");
  assert.ok(fgn.height > duo.height);
  assert.ok(fgn.bridge > duo.bridge);
});

test("pointer rays select real rig hardware and pass through the gaps", () => {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(buildRigRoomMesh().positions, 3));
  const material = new MeshBasicMaterial();
  const rig = new Mesh(geometry, material);
  rig.userData.roomObjectId = "rig";
  const front = (x, y, z = 5) => new Ray(new Vector3(x, y, z), new Vector3(0, 0, -1));
  try {
    assert.equal(resolveRoomRayHit(front(1, .29), [rig], []), "rig");
    assert.equal(resolveRoomRayHit(front(0, .96), [rig], []), null);
    for (const [neck, keyX, keyY] of [[-1.005,-.929,1.635], [-.445,-.358,1.581]]) {
      assert.equal(resolveRoomRayHit(front(neck, 1.4), [rig], []), "rig", "fretboard");
      assert.equal(resolveRoomRayHit(front(keyX, keyY), [rig], []), "rig", "tuning key");
      assert.equal(resolveRoomRayHit(front(neck - .085, .85), [rig], []), null, "open cutaway");
      // Start just behind the pedalboard, which sits in front of the Duo.
      assert.equal(resolveRoomRayHit(front(neck - .135, .025, .1), [rig], []), "rig", "left foot");
      assert.equal(resolveRoomRayHit(front(neck + .135, .025, .1), [rig], []), "rig", "right foot");
      assert.equal(resolveRoomRayHit(front(neck - .02, .025, .1), [rig], []), null, "open stand");
    }
    assert.equal(resolveRoomRayHit(front(-.75, .36), [rig], []), null, "space between the lower bouts");
  } finally {
    geometry.dispose();
    material.dispose();
  }
});

test("rig loads through the literal room screen map and exposes the same return and selection semantics", async () => {
  const screen=await source("components/play/rig/RigScreen.tsx");
  const page=await source("app/play/rig/page.tsx");
  assert.match(page,/ROOM_SCREEN_LOADERS\.rig\(\)/);
  assert.match(screen,/data-room-screen data-object="rig"/);
  assert.match(screen,/<ScreenNavigation object=\{ROOM_OBJECT_BY_ID\.rig\}/);
  assert.match(screen,/<MatchCutSurface\b[^>]*\bobjectId="rig"/);
  const diagram=await source("components/play/rig/RigScene.tsx");
  assert.match(diagram,/RIG_OBJECT_CONTRACT\.find\(entry => entry\.gearId === item\.id\)/);
  assert.match(diagram,/rigObjectHref\(object, view, scene\)/);
  assert.match(diagram,/data-rig-object=\{object\?\.id\}/);
  const three=await source("components/play/room-3d/RigRoomObject.tsx");
  assert.doesNotMatch(three,/fetch\(|gear\.v1\.json|publicGearManifest|setInterval|Date\.now/);
  assert.match(three,/registerHit\("rig", mesh\)/);
  assert.match(three,/<mesh ref=\{connect\} name="body__rig"/);
});
