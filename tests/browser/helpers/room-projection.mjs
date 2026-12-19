import { expect } from "@playwright/test";
import { Box3, Float32BufferAttribute, Object3D, PerspectiveCamera, Vector3 } from "three";
import { ROOM_SCENE_OBJECTS } from "../../../components/play/room-3d/room-scene-layout.ts";
import { fitRoomCamera, roomCameraPosition, ROOM_FISHEYE_LENS } from "../../../components/play/room-3d/room-camera-framing.ts";
import { buildRigRoomMesh } from "../../../components/play/room-3d/rig-room-model.ts";
import { objectFixtures as objects } from "./object-fixtures.mjs";

const ROOM_HIT_TARGET_GEOMETRY = Object.fromEntries(
  Object.entries(ROOM_SCENE_OBJECTS).map(([id, object]) => [id, object.layout]),
);

function rigAmpCenter() {
  const mesh = buildRigRoomMesh();
  const amp = mesh.objects.find(({ id }) => id === "orange");
  if (!amp) throw new Error("The amp is missing from the rig silhouette.");
  const positions = mesh.positions.slice(amp.firstVertex * 3, (amp.firstVertex + amp.vertexCount) * 3);
  return new Box3().setFromBufferAttribute(new Float32BufferAttribute(positions, 3)).getCenter(new Vector3());
}

export async function projectedRoomPoints(page) {
  const stage = page.locator("[data-room-poster-stage]");
  const bounds = await stage.locator("canvas").boundingBox();
  if (!bounds) throw new Error("The Room has no visible canvas.");
  const projection = await stage.getAttribute("data-projection");
  const pocket = projection === "pocket-perspective";
  const roomView = page.locator("[data-room-runtime]");
  const zoom = Number(await roomView.getAttribute("data-room-zoom"));
  const turn = Number(await roomView.getAttribute("data-room-turn"));
  const tilt = Number(await roomView.getAttribute("data-room-tilt"));
  const fit = fitRoomCamera(projection, bounds.width, bounds.height);
  const camera = new PerspectiveCamera(fit.fov, bounds.width / bounds.height, 0.1, 110);
  camera.position.copy(roomCameraPosition(fit, zoom, { x: tilt, y: turn }));
  camera.lookAt(fit.target);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  const points = new Map();
  expect(Object.keys(ROOM_HIT_TARGET_GEOMETRY).sort()).toEqual(
    objects.map(({ id }) => id).sort(),
  );
  for (const object of objects) {
    const geometry = ROOM_HIT_TARGET_GEOMETRY[object.id];
    const room = new Object3D();
    room.position.set(0, pocket ? -0.8 : -0.55, 0);
    room.scale.setScalar(pocket ? 0.92 : 1);
    const objectRoot = new Object3D();
    objectRoot.position.fromArray(geometry.position);
    objectRoot.rotation.y = geometry.rotation;
    objectRoot.scale.setScalar(geometry.scale);
    room.add(objectRoot);
    const hit = new Object3D();
    hit.position.fromArray(geometry.hit);
    // Aim at the visible right reel beside the globe, not the center of the stand.
    if (object.id === "listen") hit.position.set(.15, 1.08, .29);
    if (object.id === "travel") hit.position.fromArray(ROOM_SCENE_OBJECTS.travel.layout.motionPivot);
    // Aim at a physical piece of rig hardware, not at its empty layout center.
    if (object.id === "rig") hit.position.copy(rigAmpCenter());
    objectRoot.add(hit);
    room.updateMatrixWorld(true);

    const projected = new Vector3();
    hit.getWorldPosition(projected);
    if (projection === "fisheye") {
      projected.applyMatrix4(camera.matrixWorldInverse);
      const lateral = Math.hypot(projected.x, projected.y);
      const radius = Math.hypot(bounds.width, bounds.height) * (0.5 + ROOM_FISHEYE_LENS / 2);
      const scale = lateral > 0 ? radius * Math.sin(Math.atan2(lateral, -projected.z) / 2) / lateral : 0;
      projected.set(2 * projected.x * scale / bounds.width, 2 * projected.y * scale / bounds.height, 0);
    } else projected.project(camera);
    points.set(object.id, {
      id: object.id,
      x: Math.min(
        bounds.x + bounds.width - 8,
        Math.max(bounds.x + 8, bounds.x + ((projected.x + 1) * bounds.width) / 2),
      ),
      y: Math.min(
        bounds.y + bounds.height - 8,
        Math.max(bounds.y + 8, bounds.y + ((1 - projected.y) * bounds.height) / 2),
      ),
    });
  }

  return points;
}
