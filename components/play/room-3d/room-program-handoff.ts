import { Group, Mesh, MeshBasicMaterial, type Camera, type Material, type Scene, type Texture, type WebGLRenderer } from "three";

/** Start linking the authored Pocket materials before the first full draw. */
export function linkPocketRoomPrograms(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
  const samples = new Group();
  const sampled = new Set<Material>();
  const maps = new Set<Texture>();
  scene.traverseVisible((object) => {
    // The authored atlas meshes share one material and attribute layout. The
    // Rig uses its own vertex-color material. Invisible hit proxies must not
    // compile an extra program. Share the real geometry; no extra GPU upload.
    if (!(object instanceof Mesh) || Array.isArray(object.material) || sampled.has(object.material)) return;
    sampled.add(object.material);
    if (object.material instanceof MeshBasicMaterial && object.material.map) {
      maps.add(object.material.map);
    }
    samples.add(new Mesh(object.geometry, object.material));
  });
  renderer.compile(samples, camera, scene);
  const context = renderer.getContext();
  const extension = context.getExtension("KHR_parallel_shader_compile");
  const programs = [...(renderer.info.programs ?? [])];
  const pendingMaps = maps.values();
  let next = 0;
  return () => {
    // Upload the shared atlas while shaders link. Keep texture upload and
    // mipmap generation off the first frame that draws the full diorama.
    const map = pendingMaps.next();
    if (!map.done) {
      renderer.initTexture(map.value);
      return false;
    }
    const program = programs[next];
    if (!program) return true;
    // The completion query is nonblocking. On the first use Three reads
    // diagnostics and reflects uniforms even for an already-linked program.
    // Do that for one program per frame, before issuing any scene draw calls.
    if (extension && !context.getProgramParameter(
      program.program as WebGLProgram, extension.COMPLETION_STATUS_KHR,
    )) return false;
    program.getUniforms();
    next += 1;
    return false;
  };
}

/** Check submitted frames without a synchronous readback or another room draw. */
export function pocketDrawFence(context: WebGLRenderingContext | WebGL2RenderingContext) {
  if (!("fenceSync" in context)) return null;
  const fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) return null;
  context.flush();
  return {
    ready() {
      const result = context.clientWaitSync(fence, 0, 0);
      if (result === context.WAIT_FAILED) throw new Error("Room draw failed");
      return result !== context.TIMEOUT_EXPIRED;
    },
    dispose() { context.deleteSync(fence); },
  };
}
