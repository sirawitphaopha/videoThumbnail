// แบบที่ทำพังตอนเลือกวิธีตั้งคะแนน ในคิว และหน้าตา (red.mjs) · run รันในหน้าเว็บ ห้ามอ้างของข้างนอก
import { always } from "./red-kit.mjs";

const SET = "เลือกวิธีตั้งคะแนน",
  CANNOT = "ตัวที่ตั้งคะแนนไม่ได้",
  QUEUE = "หาในคิว",
  LOOK = "หน้าตา 1280 สว่าง";

/** เปลี่ยน rate ทุกครั้งที่หน้าจอส่งค่าใหม่ · fix คือฟังก์ชันในหน้าเว็บ */
const everyRate = (fix) => `({ around }) => {
  const fix = ${fix};
  around.venc_queue_set = (args, go) => {
    const changed = structuredClone(args);
    if (changed.spec) fix(changed.spec.video.rate);
    return go(changed);
  };
}`;

export const SET_CASES = [
  {
    name: "ตั้งต้นด้วยเลขอื่น",
    run: everyRate(`(r) => { if (r.score?.value === 85) r.score.value = 95; }`),
    scene: SET,
    want: "ตั้งต้นเป็น SSIMULACRA2 85",
  },
  {
    name: "เปลี่ยนวิธีแล้วเลข crf เดิมหาย",
    run: everyRate(`(r) => { if (r.mode === "score") r.crf = 0; }`),
    scene: SET,
    want: "ค่าอื่นของการคุมคุณภาพเท่าเดิม",
  },
  {
    name: "ตั้งเรื่องเดียวแต่แก้ทุกเรื่องในคิว",
    run: ({ S, around }) => {
      around.venc_queue_set = (args, go) => go({ ...args, ids: S.queue.items.map((i) => i.id) });
    },
    scene: SET,
    want: "แก้เฉพาะเรื่องที่เลือก",
  },
  {
    name: "เปลี่ยนวิธีแล้วหาเองทันที",
    run: () => {
      const timer = setInterval(() => {
        const go = document.querySelector('[data-enc-findcrf]:not([aria-disabled="true"])');
        if (!go) return;
        clearInterval(timer);
        go.click();
      }, 5);
    },
    scene: SET,
    want: "ยังไม่ได้กด ไม่หาเอง",
  },
  {
    name: "ความหมายข้างเลขไม่เปลี่ยนตาม",
    run: always(() => {
      const e = document.querySelector("[data-enc-score-word]");
      if (e && e.textContent !== "ดีมาก") e.textContent = "ดีมาก";
    }),
    scene: SET,
    want: "SSIMULACRA2 70 แปลว่า ดี",
  },
  {
    name: "สลับแบบวัดแล้วเลขเดิมค้าง",
    run: everyRate(`(r) => { if (r.score?.kind === "vmaf") r.score.value = 85; }`),
    scene: SET,
    want: "สลับเป็น VMAF แล้วเลขเป็น 95",
  },
  {
    name: "เลขที่พิมพ์ไม่ลงขั้น",
    run: everyRate(`(r) => { if (r.score?.value === 84.5) r.score.value = 84.7; }`),
    scene: SET,
    want: "ใส่ 84.7 ได้ 84.5",
  },
  {
    name: "ตัวที่ไม่มี crf ปุ่มหายไปเฉย ๆ",
    css: '[data-enc-by="score"][aria-disabled="true"] { display: none !important; }',
    scene: CANNOT,
    want: "ProRes ยังเห็นปุ่มตั้งคะแนน",
  },
  {
    name: "กดไม่ได้แต่ไม่บอกเหตุผล",
    run: always(() => {
      for (const e of document.querySelectorAll("[data-enc-by]")) {
        e.removeAttribute("title");
        e.removeAttribute("data-htitle");
      }
    }),
    scene: CANNOT,
    want: "กดไม่ได้และบอกเหตุผล",
  },
  {
    name: "เลือกสองเรื่องแต่ตั้งได้เรื่องเดียว",
    run: ({ S, around }) => {
      around.venc_queue_set = (args, go) => {
        const ids = args.ids.filter((id) => id === S.queue.items[1].id);
        return ids.length ? go({ ...args, ids }) : null;
      };
    },
    scene: "ตั้งหลายเรื่อง",
    want: "สองเรื่องที่เลือกเปลี่ยนวิธีพร้อมกัน",
  },
  {
    name: "เลือกสองเรื่องแล้วยังให้กดหา",
    run: always(() => document.querySelector("[data-enc-findcrf]")?.removeAttribute("aria-disabled")),
    scene: "ตั้งหลายเรื่อง",
    want: "ลองหาได้ทีละเรื่อง",
  },
  {
    name: "คิวกำลังหาแต่แถวไม่บอก",
    run: ({ hear }) => {
      hear["venc-progress"] = (p) => ({ ...p, step: { ...p.step, phase: "กำลังเข้ารหัสภาพ" } });
    },
    scene: QUEUE,
    want: "แถวบอกว่ากำลังหา crf",
  },
  {
    name: "คิวกำลังหาแต่ไม่บอกคะแนน",
    run: ({ hear }) => {
      hear["crf-round"] = () => null;
    },
    scene: QUEUE,
    want: "แถวบอกคะแนนของรอบล่าสุด",
  },
  {
    name: "เรื่องที่เสร็จบอก crf ที่ตั้งไว้เดิม ไม่ใช่ที่ใช้จริง",
    run: ({ hear }) => {
      hear["venc-queue"] = (q) => {
        for (const i of q.items) if (i.result?.found) i.result.found.crf = 20;
        return q;
      };
    },
    scene: QUEUE,
    want: "แถวเรื่องแรก บอก crf ที่ใช้",
  },
  {
    name: "ทำคะแนนไม่ได้แล้วแถวไม่บอกว่าได้เท่าไหร่",
    css: "[data-enc-row] [data-enc-why] { display: none !important; }",
    scene: "ทำไม่ได้ในคิว",
    want: "แถวบอกคะแนนสูงสุดที่ทำได้",
  },
  {
    name: "รายละเอียดไฟล์ที่แปลงไม่มี crf กับคะแนน",
    css: "[data-es-aimed] { display: none !important; }",
    scene: "ผลในชั้นไฟล์ที่แปลง",
    want: "รายละเอียด บอก crf ที่ใช้",
  },
  {
    name: "ความหมายข้างเลขกลืนกับพื้น",
    css: "[data-enc-score-word], [data-enc-score-word] * { color: #888 !important; background: #808080 !important; }",
    scene: LOOK,
    want: "ตัวหนังสืออ่านออก",
  },
  {
    name: "เลขศูนย์หลุดมาลอยใต้ช่องคะแนน",
    run: always(() => {
      const box = document.querySelector("[data-enc-score]");
      if (box && ![...box.childNodes].some((n) => n.data === "0")) box.append("0");
    }),
    scene: LOOK,
    want: "ไม่มีค่าหลุดลอยอยู่",
  },
];
