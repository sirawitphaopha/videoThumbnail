/* ภาพนิ่งของชั้น ใช้ระหว่างกล่องที่ชี้กำลังขยับ (BUGS ข้อ 1399.5)
   ชั้นเต็มจอ 2K วาดหนึ่งเฟรมราว 12 ms คิดเงาด้วย 15 ms เกือบเต็มเวลาของเฟรม โปรแกรมอื่นใช้การ์ดจอนิดเดียวก็กระตุก
   จึงวาดชั้นครั้งเดียว เก็บทั้งสีและความลึกไว้ เฟรมถัดไปวางภาพนั้นแล้ววาดเฉพาะกล่องที่ขยับ กล่องข้าง ๆ ยังบังกันถูกเพราะมีความลึก
   สีคัดลอกจากผืนบนจอตรง ๆ สลับระหว่างภาพนิ่งกับวาดเต็มแล้วสีไม่กระพริบ */
import * as THREE from "three";

export type Still = {
  /** วาดหนึ่งเฟรม · fresh ชั้นเปลี่ยนไปแล้ว ถ่ายใหม่ก่อน */
  paint(fresh: boolean): void;
  dispose(): void;
};

/** fixed ของที่นิ่ง · moving ของที่ขยับ อยู่ในฉากเดียวกัน ใช้แสงกับเงาชุดเดียวกัน */
export function makeStill(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  fixed: THREE.Object3D,
  moving: THREE.Object3D,
): Still {
  const flat = new THREE.MeshBasicMaterial({ colorWrite: false }),
    size = new THREE.Vector2(),
    lens = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    sheet = new THREE.ShaderMaterial({
      uniforms: { color: { value: null }, depth: { value: null } },
      vertexShader: "varying vec2 at;\nvoid main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader:
        "uniform sampler2D color;\nuniform sampler2D depth;\nvarying vec2 at;\n" +
        "void main() { gl_FragColor = texture2D(color, at); gl_FragDepth = texture2D(depth, at).r; }",
      blending: THREE.NoBlending,
      depthFunc: THREE.AlwaysDepth,
      toneMapped: false,
    }),
    quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), sheet),
    back = new THREE.Scene();
  quad.frustumCulled = false;
  back.add(quad);
  let color: THREE.FramebufferTexture | null = null,
    deep: THREE.WebGLRenderTarget | null = null;
  const drop = () => {
    color?.dispose();
    deep?.depthTexture?.dispose();
    deep?.dispose();
  };
  function room() {
    renderer.getDrawingBufferSize(size);
    if (color?.image.width === size.x && color.image.height === size.y) return;
    drop();
    color = new THREE.FramebufferTexture(size.x, size.y);
    deep = new THREE.WebGLRenderTarget(size.x, size.y, { depthTexture: new THREE.DepthTexture(size.x, size.y) });
    sheet.uniforms.color!.value = color;
    sheet.uniforms.depth!.value = deep.depthTexture;
  }
  function take() {
    room();
    moving.visible = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    renderer.copyFramebufferToTexture(color!);
    scene.overrideMaterial = flat;
    renderer.setRenderTarget(deep);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    scene.overrideMaterial = null;
    moving.visible = true;
  }
  return {
    paint(fresh) {
      if (fresh || !color) take();
      renderer.render(back, lens);
      fixed.visible = false;
      renderer.autoClear = false;
      renderer.render(scene, camera);
      renderer.autoClear = true;
      fixed.visible = true;
    },
    dispose() {
      drop();
      flat.dispose();
      sheet.dispose();
      quad.geometry.dispose();
    },
  };
}
