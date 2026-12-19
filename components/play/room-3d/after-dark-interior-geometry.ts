import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import { ROOM_SCENE_OBJECTS } from "./room-scene-layout.ts";

// The two CRTs, seven pedalboard LEDs and amp lamp have fixed mounting
// positions. Batch the quads by material, in room coordinates. The existing
// rig and room hit targets remain entirely independent of these effects.
type Quad = [x: number, y: number, z: number, width: number, height: number, yaw: number];
type Channel = 0 | 1 | 2;
const mounts = ["watch", "rig", "play"] as const;

function mounted(channel: Channel, x: number, y: number, z: number, width: number, height: number): Quad {
  const { position, rotation: yaw } = ROOM_SCENE_OBJECTS[mounts[channel]].layout;
  return [
    position[0] + x * Math.cos(yaw) + z * Math.sin(yaw),
    position[1] + y,
    position[2] + z * Math.cos(yaw) - x * Math.sin(yaw),
    width, height, yaw,
  ];
}

function batch(plates: Quad[]) {
  const xyz: number[] = [], uv: number[] = [], indices: number[] = [];
  plates.forEach(([x, y, z, width, height, yaw], index) => {
    const dx = width / 2 * Math.cos(yaw), dz = -width / 2 * Math.sin(yaw);
    for (const side of [-1, 1]) {
      xyz.push(x - dx, y + side * height / 2, z - dz, x + dx, y + side * height / 2, z + dz);
    }
    uv.push(0, 0, 1, 0, 0, 1, 1, 1);
    const i = index * 4;
    indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(xyz, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  return geometry;
}

export function interiorGeometry() {
  const walls = batch([
    [0, -2.15, 3.62, 9.47, 4.3, 0],
    [4.735, -2.15, 0, 7.24, 4.3, Math.PI / 2],
  ]);
  // Front and right facades occupy consecutive halves of the same map.
  walls.setAttribute("uv", new Float32BufferAttribute([
    0, .5, 1, .5, 0, 1, 1, 1, 0, 0, 1, 0, 0, .5, 1, .5,
  ], 2));

  const tubes = batch([
    mounted(0, -.105, 1.14, .531, .8, .62),
    mounted(2, -.3, 2.035, .375, 1.08, .72),
  ]);
  tubes.setAttribute("channel", new Float32BufferAttribute([0, 0, 0, 0, 2, 2, 2, 2], 1));

  const lamps: Quad[] = [], tints: number[] = [], channels: number[] = [];
  function lamp(channel: Channel, x: number, y: number, z: number, width: number, height: number, hex: number, gain: number) {
    lamps.push(mounted(channel, x, y, z, width, height));
    const { r, g, b } = new Color(hex);
    for (let corner = 0; corner < 4; corner++) {
      tints.push(r, g, b, gain);
      channels.push(channel);
    }
  }
  lamp(0, -.105, 1.14, .56, 2.5, 2.2, 0xff836b, .42);
  lamp(2, -.3, 2.035, .4, 3.2, 2.5, 0x65ffe9, .37);
  for (let k = 0; k < 7; k++) lamp(1, -.68 + k * .15, .242, .506, .34, .28, 0xff9234, 1.7);
  lamp(1, .76, .494, .18, 1, .98, 0xff7422, .92);
  const spill = batch(lamps);
  spill.setAttribute("tint", new Float32BufferAttribute(tints, 4));
  spill.setAttribute("channel", new Float32BufferAttribute(channels, 1));
  return { walls, tubes, spill };
}
