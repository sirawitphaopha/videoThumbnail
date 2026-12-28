/* หุ่นสามมิติของหน้าแดชบอร์ดนักแสดง (BUGS ข้อ 944 944.4 944.10 · three.js)
   หุ่นจาก dressForm.ts ยืดหดตามส่วนสูง อก เอว สะโพก แสงสตูดิโอ สะท้อนห้องจำลอง เงาสัมผัสพื้น
   วงวัดรอบอก เอว สะโพก วัดจากผิวจริงของหุ่น ลอยรอบตัวพร้อมป้ายตัวเลข
   หุ่นแรกคือค่าเฉลี่ย หุ่นที่สองคือนักแสดงที่เลือก ยืนข้างกัน · ลากหมุนได้ ปล่อยแล้วหมุนช้า ๆ เอง */
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { DashActress } from "../../lib/actressStats";
import { formFor, loadForm, type Meta, ringAt } from "./dressForm";

function cssColor(el: Element, name: string, fallback: string) {
  return getComputedStyle(el).getPropertyValue(name).trim() || fallback;
}

/** วงวัดรอบตัวกับจุดปลายที่ใช้วางป้าย วัดขนาดจากผิวหุ่น */
function rings(fig: THREE.Group, a: DashActress, H: number, levels: Meta["levels"], color: THREE.Color) {
  const g = new THREE.Group();
  const anchors: { key: string; text: string; at: THREE.Vector3 }[] = [];
  const rows = [
    ["bust", "อก", a.bust],
    ["waist", "เอว", a.waist],
    ["hip", "สะโพก", a.hip],
  ] as const;
  for (const [key, label, cm] of rows) {
    if (!cm) continue;
    const y = levels[key] * H;
    const r = ringAt(fig, y, cm);
    const m = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.022, 8, 120),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }),
    );
    m.rotation.x = Math.PI / 2;
    // วงลอยห่างผิว 3 cm ไม่จมในตัวหรือในชุด
    m.scale.set(r.rx + 3, r.rz + 3, r.rx + 3);
    m.position.set(0, y, r.cz);
    m.userData.own = true;
    g.add(m);
    anchors.push({ key, text: `${label} ${cm}`, at: new THREE.Vector3(r.rx + 3, y, r.cz) });
  }
  return { g, anchors };
}

/** เงานุ่มใต้เท้า วาดเป็นวงไล่สีบนผืนผ้า */
function contactShadow(): THREE.Mesh {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const x = cv.getContext("2d");
  if (x) {
    const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(20,6,12,0.6)");
    gr.addColorStop(1, "rgba(20,6,12,0)");
    x.fillStyle = gr;
    x.fillRect(0, 0, 128, 128);
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.05;
  m.userData.own = true;
  return m;
}

/** วาดหุ่นค่าเฉลี่ยกับนักแสดงที่เลือก (ถ้ามี) ในกล่องสี่เหลี่ยม · height เป็นศูนย์ใช้ความสูงที่กล่องได้จากการจัดหน้า */
export default function Mannequin3D({
  avg,
  pick,
  height = 320,
}: {
  avg: DashActress;
  pick?: DashActress | null;
  height?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (height) el.style.height = `${height}px`;
    let w = el.clientWidth || 300;
    let h = height || el.clientHeight || 420;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.55;
    const accent = new THREE.Color(cssColor(el, "--accent", "#c8406f"));
    // ไฟหลักอุ่นจากหน้าซ้ายบน ไฟขอบสีธีมจากด้านหลัง ไฟเติมเบา
    const key = new THREE.DirectionalLight(0xfff1ea, 2.2);
    key.position.set(-120, 220, 220);
    const rim = new THREE.DirectionalLight(accent, 2.6);
    rim.position.set(160, 160, -220);
    scene.add(key, rim, new THREE.HemisphereLight(0xffffff, 0x2a1420, 0.5));
    const people = [avg, ...(pick ? [pick] : [])];
    // หุ่นค่าเฉลี่ยสวมเสื้อสีธีม หุ่นของนักแสดงที่เลือกสวมเสื้อสีงาช้าง แยกจากหุ่นค่าเฉลี่ยได้ด้วยตา
    const fabric = [accent.clone(), new THREE.Color("#cdbfae")];
    const gap = 74;
    const top = Math.max(...people.map((a) => a.height || 158));
    const fov = 26;
    const camera = new THREE.PerspectiveCamera(fov, w / h, 1, 4000);
    // ระยะกล้องให้หุ่นสูงราว 80% ของกล่อง เหลือที่ด้านบนให้หัวการ์ด กล่องแคบถอยกล้องตามความกว้าง
    const fit = () => {
      // หุ่นมีหัว เผื่อที่ด้านบนให้หัวการ์ด
      const fitH = (top * 1.24) / 2 / Math.tan((fov * Math.PI) / 360);
      const fitW = ((people.length - 1) * gap + 105) / 2 / Math.tan((fov * Math.PI) / 360) / (w / h);
      const dir = camera.position
        .clone()
        .sub(new THREE.Vector3(0, top * 0.5, 0))
        .setY(0);
      const d = Math.max(fitH, fitW);
      if (dir.lengthSq() < 1) camera.position.set(0, top * 0.52, d);
      else camera.position.copy(dir.setLength(d).add(new THREE.Vector3(0, top * 0.52, 0)));
    };
    fit();
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, top * 0.5, 0);
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.enableDamping = true;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.1;
    controls.minPolarAngle = Math.PI * 0.32;
    controls.maxPolarAngle = Math.PI * 0.55;
    controls.update();
    const labels: { node: HTMLSpanElement; at: THREE.Vector3 }[] = [];
    let ringFig: THREE.Object3D | null = null;
    let gone = false;
    // โหลดหุ่นครั้งเดียว ระหว่างรอฉากว่างพร้อมแสง
    void loadForm().then((src) => {
      if (gone) return;
      people.forEach((a, i) => {
        const fig = formFor(a, src, fabric[i] ?? fabric[0] ?? new THREE.Color("#e8dccb"));
        const H = a.height || src.meta.got.height;
        fig.add(contactShadow());
        // วงวัดของหุ่นตัวท้ายสุด คือค่าเฉลี่ยในหน้าแรก หรือคนที่เลือกในหน้าต่างนักแสดง
        if (i === people.length - 1) {
          const r = rings(fig, a, H, src.meta.levels, accent.clone().lerp(new THREE.Color("#ffffff"), 0.35));
          fig.add(r.g);
          for (const t of r.anchors) {
            const node = document.createElement("span");
            node.className = "adash-ring-tag";
            node.textContent = t.text;
            node.dataset.ring = t.key;
            el.appendChild(node);
            labels.push({ node, at: t.at });
          }
          ringFig = fig;
        }
        fig.position.x = (i - (people.length - 1) / 2) * gap;
        scene.add(fig);
      });
    });
    // กล่องเปลี่ยนขนาดหลังวาด (การ์ดหุ่นยืดตามแถวกราฟข้าง ๆ) ปรับฉากตาม หุ่นไม่ล้นกรอบ
    const ro = new ResizeObserver(() => {
      const nw = el.clientWidth;
      const nh = height || el.clientHeight;
      if (!nw || !nh || (nw === w && nh === h)) return;
      w = nw;
      h = nh;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      fit();
    });
    ro.observe(el);
    // หันหน้าตรงแล้วหยุดหมุน ส่งเหตุการณ์ adash-front มาที่กล่อง (หน้ามอคอัปเทียบชุดใช้ถ่ายภาพหน้าหุ่น)
    const front = () => {
      controls.autoRotate = false;
      camera.position.set(0, top * 0.52, camera.position.length());
      fit();
    };
    el.addEventListener("adash-front", front);
    const v = new THREE.Vector3();
    let raf = 0;
    const tick = () => {
      controls.update();
      renderer.render(scene, camera);
      // ป้ายวงวัดตามจุดขวาสุดของวงในหุ่นที่มีวง
      const fig = ringFig;
      if (fig) {
        for (const l of labels) {
          v.copy(l.at).applyMatrix4(fig.matrixWorld).project(camera);
          // ป้ายไม่ล้นขอบขวาของกล่อง
          const x = Math.min(((v.x + 1) / 2) * w + 6, w - l.node.offsetWidth - 8);
          l.node.style.transform = `translate(${x}px, ${((1 - v.y) / 2) * h - 10}px)`;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    // วาดเฉพาะตอนหุ่นอยู่บนจอ · เดิมไปหน้าอื่นหรือเลื่อนพ้นแล้วยังหมุนและย้ายป้ายทุกเฟรม ชั้นวางช้าตาม (BUGS ข้อ 997)
    const eye = new IntersectionObserver((seen) => {
      cancelAnimationFrame(raf);
      if (seen.at(-1)?.isIntersecting) tick();
    });
    eye.observe(el);
    return () => {
      gone = true;
      eye.disconnect();
      ro.disconnect();
      el.removeEventListener("adash-front", front);
      cancelAnimationFrame(raf);
      controls.dispose();
      for (const l of labels) l.node.remove();
      // รูปร่างของหุ่นเป็นสำเนาของแต่ละหุ่น ทิ้งได้ · วัสดุกับภาพผิวใช้ร่วมกับหุ่นต้นแบบ ทิ้งเฉพาะของที่ฉากนี้สร้างเอง
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        if (o.userData.own) {
          const m = o.material as THREE.MeshBasicMaterial;
          m.map?.dispose();
          m.dispose();
        }
      });
      env.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [avg, pick, height]);
  return <div ref={box} className="adash-model" data-adash-model />;
}
