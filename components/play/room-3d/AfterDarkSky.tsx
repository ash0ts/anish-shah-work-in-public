import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import {
  Color, DataTexture, LinearFilter, MathUtils, RedFormat, RepeatWrapping, Vector2, Vector3, Vector4,
  type Mesh, type ShaderMaterial, type WebGLRenderTarget,
} from "three";
import { frequencies } from "../room-platform/SideProjects";
import { useAfterDark } from "./AfterDarkContext";
import { rooftopCity, type SkylineStartup } from "./after-dark-city";
import { fragmentShader, vertexShader } from "./after-dark-mist";
import { ROOM_CAMERA_FRAMING, ROOM_FISHEYE_LENS, type RoomViewProjection } from "./room-camera-framing";

const TUNE_MS = 740;

function noiseTexture() {
  let seed = 238;
  const pixels = new Uint8Array(256 * 256);
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels[i] = seed >>> 24;
  }
  const noise = new DataTexture(pixels, 256, 256, RedFormat);
  noise.wrapS = noise.wrapT = RepeatWrapping;
  noise.magFilter = noise.minFilter = LinearFilter;
  noise.needsUpdate = true;
  return noise;
}

// Reuse one view-aligned backdrop across the perspective scene and all cube
// faces. The camera and the pointer still belong to the original room.
export function AfterDarkSky({ projection, startup }: { projection: RoomViewProjection; startup?: SkylineStartup }) {
  const { gl, size: { width, height }, invalidate } = useThree();
  const { hand, levels, target, frequency, cue, visited, tuned, mastHovered } = useAfterDark();
  // During a retune only, the expanding wave separates the two city passes.
  const current = useRef<{ texture: WebGLRenderTarget; frequency: number } | null>(null);
  const outgoing = useRef<WebGLRenderTarget | null>(null);
  const start = useRef(0);
  const sent = useRef(0);
  useLayoutEffect(() => () => {
    current.current?.texture.dispose();
    current.current = null;
    outgoing.current?.dispose();
    outgoing.current = null;
  }, []);
  const plane = useRef<Mesh>(null);
  const shader = useRef<ShaderMaterial>(null);
  useLayoutEffect(() => {
    const material = shader.current;
    if (!material || width <= 0 || height <= 0) return;
    const { signs } = frequencies[frequency];
    const { W, H, points, mast, windows, target: skyline } = rooftopCity(gl, width / height < 1.12,
      width, height, signs, current.current ? undefined : startup);
    outgoing.current?.dispose();
    const old = current.current;
    outgoing.current = old && old.frequency !== frequency ? old.texture : null;
    if (!outgoing.current) old?.texture.dispose();
    current.current = { texture: skyline, frequency };
    start.current = performance.now();
    const noise = noiseTexture();
    const pattern = new DataTexture(new Uint8Array(72), 12, 6, RedFormat);
    pattern.needsUpdate = true;
    const fisheye = projection === "fisheye";
    const lens = ROOM_CAMERA_FRAMING[projection === "pocket-perspective" ? "pocket" : "desktop"];
    const scale = fisheye ? Math.hypot(width, height) * (.5 + ROOM_FISHEYE_LENS / 2)
      : height / (2 * Math.tan(MathUtils.degToRad(lens.fov / 2)));
    // Three caches this dictionary with the linked program. Keep its identity
    // across resizes so the GPU never samples the previous, disposed texture.
    Object.assign(material.uniforms, {
      town: { value: skyline.texture }, paper: { value: noise },
      previousTown: { value: outgoing.current?.texture ?? skyline.texture },
      // xy is the tower tip, z is the wave progress, w is the hover glow.
      radio: { value: new Vector4(mast.x, mast.tip, -1, 0) },
      inks: { value: points.map((_, i) => new Color(signs[i]?.light ?? "#000000").convertLinearToSRGB()) },
      windows: { value: windows }, pattern: { value: pattern },
      message: { value: new Vector3(-1, 1, 0) }, visited: { value: new Vector3() },
      measure: { value: new Vector2(W, H) }, hand: { value: new Vector3() },
      wake: { value: new Vector3() },
      spots: { value: points.map((point) => new Vector3(...point)) },
      projectionScale: { value: new Vector2(scale / width, scale / height) },
      fisheye: { value: fisheye },
    });
    material.uniformsNeedUpdate = true;
    invalidate();
    // Navigation must recover even when the demand renderer stops drawing.
    // This effect owns the outgoing texture until the wave ends or a resize
    // replaces it. A superseded wave must never unlock the next one.
    const previous = outgoing.current;
    const timer = previous && window.setTimeout(() => {
      material.uniforms.radio.value.setZ(-1);
      material.uniforms.previousTown.value = skyline.texture;
      previous.dispose();
      outgoing.current = null;
      tuned();
      invalidate();
    }, TUNE_MS);
    if (!previous) tuned();
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      if (startup?.current) {
        startup.current.return();
        startup.current = null;
      }
      noise.dispose();
      pattern.dispose();
    };
  }, [gl, width, height, projection, frequency, invalidate, tuned, startup]);

  useLayoutEffect(() => {
    const u = shader.current?.uniforms;
    if (!u?.pattern) return;
    u.visited.value.set(visited[0] ? 1 : 0, visited[1] ? 1 : 0, visited[2] ? 1 : 0);
    if (cue) {
      const pattern: DataTexture = u.pattern.value;
      pattern.image.data!.set(cue.lights.map(light => light < 0 ? 1 : light ? Math.max(2, Math.round(light * 255)) : 0));
      Object.assign(pattern, { needsUpdate: true });
      sent.current = performance.now();
    }
    u.message.value.set(cue?.slot ?? -1, 0, cue?.effect === "train" ? 1 : cue?.effect === "rain" ? 2 : 0);
    invalidate();
  }, [cue, visited, width, height, projection, frequency, gl, invalidate]);

  useLayoutEffect(() => { invalidate(); }, [target, invalidate, mastHovered]);

  useFrame((_, delta) => {
    const u = shader.current?.uniforms;
    if (!u?.measure) return;
    const dt = Math.min(.032, delta);
    const approach = (now: number, end: number, rate: number) => {
      if (Math.abs(end - now) < .002) return end;
      invalidate();
      return MathUtils.damp(now, end, rate, dt);
    };
    if (cue) {
      const phase = Math.min(1, (performance.now() - sent.current) / 2100);
      u.message.value.setY(phase);
      if (phase < 1) invalidate();
    }
    const radio: Vector4 = u.radio.value;
    radio.setW(approach(radio.w, mastHovered ? 1 : 0, 12));
    if (outgoing.current) {
      const t = Math.min(1, (performance.now() - start.current) / TUNE_MS);
      radio.setZ(t);
      if (t < 1) invalidate();
    }
    for (let i = 0; i < levels.length; i++) {
      const lit = i < visited.length && (target === "all" || target === i);
      u.wake.value.setComponent(i, approach(levels[i], lit ? 1 : 0, lit ? 10.4 : 7));
    }
    const light: Vector3 = u.hand.value;
    const size: Vector2 = u.measure.value;
    const x = hand.current.x * size.x, y = hand.current.y * size.y;
    light.set(
      light.z < .02 ? x : approach(light.x, x, 28),
      light.z < .02 ? y : approach(light.y, y, 28),
      approach(light.z, hand.current.active && target === null ? 1 : 0, 15),
    );
    u.wake.value.toArray(levels);
  }, -4);

  useFrame(({ camera }) => {
    const mesh = plane.current;
    if (!mesh) return;
    mesh.quaternion.copy(camera.quaternion);
    mesh.position.copy(camera.position);
    mesh.translateZ(-60);
  }, -2.5);

  return (
    <mesh ref={plane} scale={60} frustumCulled={false} renderOrder={100}>
      <planeGeometry args={[8, 8]} />
      <shaderMaterial ref={shader} vertexShader={vertexShader} fragmentShader={fragmentShader}
        depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
