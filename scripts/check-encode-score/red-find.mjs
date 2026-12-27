// แบบที่ทำพังตอนลองหา crf ผลทีละรอบ ผลเก่า สลับเรื่อง หยุด ทำไม่ได้ และใช้ค่าที่ได้ (red.mjs) · run รันในหน้าเว็บ ห้ามอ้างของข้างนอก
import { always } from "./red-kit.mjs";

const ONE = "ลองหาหนึ่งเรื่อง",
  OLD = "ผลเก่าหลังแก้ค่า",
  STOP = "หยุดหา",
  HIGH = "คะแนนสูงเกิน",
  USE = "ใช้ crf ที่ได้",
  RIGHT = "กล่องผลตรงกับที่ Rust ส่ง";

/** เปลี่ยนคำตอบก่อนถึงหน้าจอ · fix คือฟังก์ชันในหน้าเว็บ */
const everyAnswer = (fix) => `({ around, hear }) => {
  const fix = ${fix};
  around.venc_find_crf = async (args, go) => fix(await go());
  hear["venc-queue"] = (q) => {
    for (const i of q.items) if (i.found) i.found = fix(i.found);
    return q;
  };
}`;

export const FIND_CASES = [
  {
    name: "ผลขึ้นทีเดียวตอนจบ",
    run: ({ hear }) => {
      hear["crf-round"] = () => null;
    },
    scene: ONE,
    want: "รอบแรกขึ้นก่อนหาจบ",
  },
  {
    name: "ส่งงานไปหาไม่ครบก้อน",
    run: ({ around }) => {
      around.venc_find_crf = (args, go) => go({ ...args, job: { ...args.job, tracks: [{ stream: 9, keep: true }] } });
    },
    scene: ONE,
    want: "ส่งงานของเรื่องนี้ทั้งก้อน",
  },
  {
    name: "ขนาดในกล่องเป็นของช่วงต่ำสุด",
    run: everyAnswer("(a) => ({ ...a, estimate: a.estimate && { ...a.estimate, bytes: a.estimate.low } })"),
    scene: ONE,
    want: RIGHT,
  },
  {
    name: "ไม่บอกช่วงของขนาดที่คาด",
    run: always(() => {
      for (const e of document.querySelectorAll("[data-enc-aim-size], [data-enc-aim-size] *")) {
        e.removeAttribute("title");
        e.removeAttribute("data-htitle");
      }
    }),
    scene: ONE,
    want: RIGHT,
  },
  {
    name: "crf ในกล่องเป็นของรอบแรก ไม่ใช่ที่เลือก",
    run: everyAnswer("(a) => ({ ...a, crf: a.rounds[0].crf })"),
    scene: ONE,
    want: RIGHT,
  },
  {
    name: "คะแนนที่บอกเป็นของเฟรมที่แย่สุด ไม่ใช่ที่เทียบกับที่ตั้ง",
    run: everyAnswer("(a) => ({ ...a, got: a.low1 })"),
    scene: ONE,
    want: RIGHT,
  },
  {
    name: "จบแล้วเหลือแค่รอบสุดท้าย",
    run: everyAnswer("(a) => ({ ...a, rounds: a.rounds.slice(-1) })"),
    scene: ONE,
    want: "หาจบ ครบทุกรอบ",
  },
  {
    name: "เลขคะแนนไม่มีชื่อแบบวัด",
    run: always(() => {
      const walk = document.createTreeWalker(
        document.querySelector("[data-enc-aim]") ?? document.head,
        NodeFilter.SHOW_TEXT,
      );
      while (walk.nextNode()) {
        const { currentNode: n } = walk;
        if (n.data.includes("SSIMULACRA2")) n.data = n.data.replace("SSIMULACRA2", "คะแนน");
      }
    }),
    scene: ONE,
    want: "มีชื่อแบบวัดกำกับ",
  },
  {
    name: "แถวของแต่ละรอบไม่มีไอคอน",
    css: "[data-enc-aim-round] svg { display: none !important; }",
    scene: ONE,
    want: "ไอคอนครบทุกจุด",
  },
  {
    name: "แก้ค่าแล้วผลเก่ายังขึ้นว่าเสร็จ",
    run: ({ around, hear }) => {
      const first = new Map(),
        stuck = (q) => {
          for (const i of q.items) {
            if (i.found && !first.has(i.id)) first.set(i.id, structuredClone({ job: i.job, found: i.found }));
            Object.assign(i, first.get(i.id));
          }
          return q;
        };
      hear["venc-queue"] = stuck;
      // หน้าจริงแก้ค่าแล้วขอคิวใหม่เอง ไม่ได้รอเหตุการณ์อย่างเดียว
      around.venc_queue = async (args, go) => stuck(structuredClone(await go()));
    },
    scene: OLD,
    want: "แก้ bframes กล่องบอกว่าผลเดิมใช้ไม่ได้แล้ว",
  },
  {
    name: "ผลเก่ายังกดใช้ได้",
    run: always(() => {
      const box = document.querySelector('[data-enc-aim][data-state="old"]');
      if (!box || box.querySelector("[data-enc-aim-use]")) return;
      const use = document.createElement("button");
      use.dataset.encAimUse = "";
      use.textContent = "ใช้ crf นี้";
      box.append(use);
    }),
    scene: OLD,
    want: "กดใช้ค่าเก่าไม่ได้",
  },
  {
    name: "ผลของเรื่องแรกขึ้นที่เรื่องที่สอง",
    run: ({ around, hear }) => {
      let first = null;
      around.venc_find_crf = async (args, go) => {
        const answer = await go();
        return (first ??= answer);
      };
      hear["venc-queue"] = (q) => {
        for (const i of q.items) if (i.found && first) i.found = first;
        return q;
      };
    },
    scene: "สลับเรื่อง",
    want: `เรื่องที่สอง ${RIGHT}`,
  },
  {
    name: "กดหยุดแล้วสั่งผิดงาน",
    run: ({ around }) => {
      around.venc_stop = (_args, go) => go({ id: "งานอื่น" });
    },
    scene: STOP,
    want: "สั่งหยุดงานที่กำลังหา",
  },
  {
    name: "หยุดเองแล้วขึ้นเป็นข้อผิดพลาด",
    run: ({ around }) => {
      around.venc_find_crf = (_args, go) =>
        go().catch((e) => {
          throw { ...e, kind: "other" };
        });
    },
    scene: STOP,
    want: "กล่องบอกว่าหยุดแล้ว",
  },
  {
    name: "เริ่มไม่ได้แล้วเงียบ",
    run: ({ around }) => {
      around.venc_find_crf = (_args, go) =>
        go().catch((e) => {
          if (e.kind === "cancelled") throw e;
          return new Promise(() => {});
        });
    },
    scene: STOP,
    want: "บอกว่าเริ่มไม่ได้เพราะอะไร",
  },
  {
    name: "ทำคะแนนไม่ได้แต่ขึ้นว่าเสร็จ",
    run: everyAnswer(
      `(a) => (a.crf === null ? { ...a, crf: 0, why: "", estimate: { bytes: 9e8, low: 8e8, high: 1e9, fps: 30, seconds: 60 } } : a)`,
    ),
    scene: HIGH,
    want: "บอกคะแนนสูงสุดที่ทำได้",
  },
  {
    name: "ทำไม่ได้แล้วไม่บอกว่าได้สูงสุดเท่าไหร่",
    run: everyAnswer(`(a) => (a.crf === null ? { ...a, why: "ทำคะแนนที่ตั้งไว้ไม่ได้" } : a)`),
    scene: HIGH,
    want: "บอกคะแนนสูงสุดที่ทำได้",
  },
  {
    name: "กดใช้แล้วคิวได้ crf อื่น",
    run: ({ around }) => {
      around.venc_queue_set = (args, go) => {
        const changed = structuredClone(args);
        if (changed.spec.video.rate.mode === "crf") changed.spec.video.rate.crf = 20;
        return go(changed);
      };
    },
    scene: USE,
    want: "เปลี่ยนเป็นคุมด้วย crf ค่าที่หาได้",
  },
  {
    name: "กดใช้แล้วค่าอื่นของงานหาย",
    run: ({ around }) => {
      around.venc_queue_set = (args, go) => {
        const changed = structuredClone(args);
        if (changed.spec.video.rate.mode === "crf") changed.spec.video.params = {};
        return go(changed);
      };
    },
    scene: USE,
    want: "ค่าอื่นของงานเท่าเดิม",
  },
];
