import { Group, Mesh, type Camera, type Material, type Scene, type WebGLRenderer } from "three";

/** Start linking the authored Pocket materials before the first full draw. */
export function linkPocketRoomPrograms(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
  const samples = new Group();
  const sampled = new Set<Material>();
  scene.traverseVisible((object) => {
    // The authored atlas meshes share one material and attribute layout. The
    // Rig uses its own vertex-color material. Invisible hit proxies must not
    // compile an extra program. Share the real geometry; no extra GPU upload.
    if (!(object instanceof Mesh) || Array.isArray(object.material) || sampled.has(object.material)) return;
    sampled.add(object.material);
    samples.add(new Mesh(object.geometry, object.material));
  });
  renderer.compile(samples, camera, scene);
  const context = renderer.getContext();
  const extension = context.getExtension("KHR_parallel_shader_compile");
  const programs = renderer.info.programs?.map(({ program }) => program as WebGLProgram) ?? [];
  // The extension's completion query is nonblocking. Without it the next
  // frame draws normally, still giving links a head start over first use.
  return () => !extension || programs.every(
    program => context.getProgramParameter(program, extension.COMPLETION_STATUS_KHR),
  );
}
