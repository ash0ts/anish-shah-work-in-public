import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, SRGBColorSpace, Texture, Vector3, type Mesh } from "three";
import { FREQUENCIES } from "@/lib/play-side-projects";
import { useAfterDark } from "./AfterDarkContext";
import { paintMarquee } from "./after-dark-city";
import { interiorGeometry } from "./after-dark-interior-geometry";
import { usePocketPreparation } from "./room-preparation";

function masonry() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) throw new Error("Room facade texture unavailable");
  g.scale(canvas.width / 1050, canvas.height / 1024);
  for (const side of [0, 1]) {
    let seed = side + 29;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    g.save();
    g.translate(0, side * 512);
    g.beginPath();
    g.rect(0, 0, 1050, 512);
    g.clip();
    const rect = (x: number, y: number, w: number, h: number, color: string | CanvasGradient) => {
      g.fillStyle = color;
      g.fillRect(x, y, w, h);
    };
    rect(0, 0, 1050, 512, side ? "#0e1124" : "#151528");
    for (let row = 0; row < 35; row++) {
      for (let j = 0; j < 32; j++) {
        rect(j * 36 - row % 2 * 17, row * 15, 33, 12, random() > .4 ? "#19182a40" : "#0b0c2340");
      }
    }
    const count = side ? 6 : 8;
    for (let i = 0; i < count; i++) {
      const x = (i + .49) * 1050 / count;
      rect(x - 53, 8, 9, 380, "#070e1c");
      rect(x - 52, 8, 2, 380, "#1c1c2f");
      rect(x - 31, 60, 67, 145, "#090c1c");
      rect(x - 34, 204, 73, 8, "#2c2432");
      rect(x - 34, 66, 73, 7, "#373048");
      for (let k = 0; k < 2; k++) for (let j = 0; j < 3; j++) {
        const glass = random() > .65 ? (random() > .38 ? "#bb7753" : "#34547a") : "#161b32";
        rect(x - 26 + k * 30, 79 + 40 * j, 23, 34, glass);
      }
    }
    rect(0, 0, 1050, 11, "#171a2d");
    rect(0, 11, 1050, 8, "#060819");
    rect(0, 24, 1050, 5, "#262339");
    const fade = g.createLinearGradient(0, 0, 0, 390);
    fade.addColorStop(0, "#fff");
    fade.addColorStop(.225, "#fffe");
    fade.addColorStop(.52, "#ffffff96");
    fade.addColorStop(.79, "#ffffff10");
    fade.addColorStop(1, "#ffffff00");
    g.globalCompositeOperation = "destination-in";
    rect(0, 0, 1050, 512, fade);
    g.restore();
  }
  return canvas;
}

const vertexShader = /* glsl */ `
  attribute float channel;
  uniform vec3 levels;
  varying vec2 tc;
  varying float gain;
  #ifdef LAMPS
    attribute vec4 tint;
    varying vec4 lamp;
  #else
    varying float computer;
  #endif
  void main() {
    tc = uv;
    gain = levels[int(channel)];
    #ifdef LAMPS
      lamp = tint;
    #else
      computer = step(1., channel);
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

const pictureTube = /* glsl */ `
  uniform sampler2D train, cameraMark;
  varying float computer, gain;
  varying vec2 tc;
  void main() {
    vec2 q = abs(tc * 2. - 1.) - vec2(.84, .79);
    float edge = 1. - smoothstep(.117, .165, length(max(q, 0.)));
    vec3 ink = computer < .5
      ? texture2D(train, vec2(.43,.46) + tc * vec2(.53,.54)).rgb
      : texture2D(cameraMark, vec2(.3,.53) + tc * vec2(.39,.46)).rgb;
    ink *= .95 + .11 * sin(tc.y * 104.);
    gl_FragColor = vec4(ink, edge * gain);
    #include <colorspace_fragment>
  }
`;

const localSpill = /* glsl */ `
  varying vec2 tc;
  varying float gain;
  varying vec4 lamp;
  void main() {
    float f = max(0., 1. - length(tc * 2. - 1.));
    gl_FragColor = vec4(lamp.rgb, gain * lamp.a * f * f);
  }
`;

function prepareInterior() {
  const geometry = interiorGeometry();
  const wall = new Texture();
  const train = new Texture();
  const cameraMark = new Texture();
  wall.colorSpace = train.colorSpace = cameraMark.colorSpace = SRGBColorSpace;
  function* paintInterior() {
    // The facade is visible on the first draw. The two dark CRTs can finish
    // their artwork over subsequent demand frames.
    wall.image = masonry();
    wall.needsUpdate = true;
    yield;
    yield* paintMarquee(train, 0);
    yield;
    yield* paintMarquee(cameraMark, 2);
  }
  return {
    ...geometry, wall, train, cameraMark, panels: paintInterior(),
    dispose() {
      for (const resource of [...Object.values(geometry), wall, train, cameraMark]) resource.dispose();
    },
  };
}

// These quads belong to the scenery. Never extend a prop's hit silhouette.
const ignoreRay = () => {};
export function AfterDarkInterior() {
  const mobile = useThree(({ size }) => size.width / size.height < 1.12);
  const { levels, frequency } = useAfterDark();
  // The physical TV, pedalboard and CRT stay put when the tower retunes.
  const mountedLevels = useMemo(() => new Vector3(), []);
  const signs = FREQUENCIES[frequency].signs;
  const tv = signs.findIndex(sign => sign.id === "quizumi");
  const rig = signs.findIndex(sign => sign.id === "tab-to-pitch");
  const camera = signs.findIndex(sign => sign.study === "hero-hold");
  const orbit = signs.findIndex(sign => sign.study === "orbit");
  const interior = useMemo(() => prepareInterior(), []);
  const staged = usePocketPreparation(interior.panels);
  useEffect(() => () => interior.dispose(), [interior]);
  const tubes = useRef<Mesh>(null);
  const spill = useRef<Mesh>(null);
  useFrame(({ invalidate }) => {
    // Both tubes are dark on entry. Paint the artwork and grain in short
    // batches before the first gesture, outside the scene's React commit.
    if (!staged && !interior.panels.next().done) invalidate();
    mountedLevels.set(levels[tv] ?? 0, levels[rig] ?? 0, Math.max(levels[camera] ?? 0, levels[orbit] ?? 0));
    const screensOn = mountedLevels.x > .005 || mountedLevels.z > .005;
    if (tubes.current) tubes.current.visible = screensOn;
    if (spill.current) spill.current.visible = screensOn || mountedLevels.y > .005;
  }, -2);

  return <>
    <mesh geometry={interior.walls} raycast={ignoreRay} position-y={-.395} scale-y={mobile ? .61 : 1} renderOrder={-2}>
      <meshBasicMaterial map={interior.wall} transparent opacity={.995} depthWrite={false} toneMapped={false} />
    </mesh>
    <mesh ref={tubes} geometry={interior.tubes} raycast={ignoreRay} renderOrder={3}>
      <shaderMaterial transparent depthWrite={false} vertexShader={vertexShader} fragmentShader={pictureTube}
        uniforms={{ levels: { value: mountedLevels }, train: { value: interior.train }, cameraMark: { value: interior.cameraMark } }} />
    </mesh>
    <mesh ref={spill} geometry={interior.spill} raycast={ignoreRay} renderOrder={5}>
      <shaderMaterial transparent depthWrite={false} blending={AdditiveBlending} defines={{ LAMPS: 1 }}
        uniforms={{ levels: { value: mountedLevels } }} vertexShader={vertexShader} fragmentShader={localSpill} />
    </mesh>
  </>;
}
