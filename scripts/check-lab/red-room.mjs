// แบบที่ทำพังตอนลองค่า ผลทีละแถว ระดับที่ล้ม หยุดกลางทาง (red.mjs) · run รันในหน้าเว็บ ห้ามอ้างของข้างนอก
const RUN = "ลองจากหัวข้อคุณภาพ",
  STOP = "หยุดกลางทาง",
  FAIL = "ล้มบางระดับ",
  RIGHT = "ตรงกับผลของ Rust";

/** เปลี่ยนช่องทุกก้อนที่หน้าจอได้ ทั้งที่มาทีละช่องและก้อนสุดท้าย · fix คือฟังก์ชันในหน้าเว็บ */
const everyCell = (fix) => `({ around, hear }) => {
  const fix = ${fix};
  hear["lab-cell"] = (p) => ({ ...p, cell: fix(p.cell) });
  around.lab_run = async (args, go) => (await go()).map(fix);
}`;

export const ROOM_CASES = [
  {
    name: "เปิดห้องแล้วลองเองทันที",
    run: () => {
      const timer = setInterval(() => {
        const go = document.querySelector('[data-lab-go]:not([aria-disabled="true"])');
        if (!go) return;
        clearInterval(timer);
        go.click();
      }, 5);
    },
    scene: RUN,
    want: "ยังไม่ลองเอง",
  },
  {
    name: "ลองค่าอื่นที่ไม่ใช่ค่าที่ใส่",
    run: ({ around }) => {
      around.lab_run = (args, go) => go({ ...args, vary: { ...args.vary, values: ["20", "21", "22", "23", "24"] } });
    },
    scene: RUN,
    want: "ส่งช่องกับห้าค่าที่ใส่",
  },
  {
    name: "ผลขึ้นทีเดียวตอนจบ",
    run: ({ hear }) => {
      hear["lab-cell"] = () => null;
    },
    scene: RUN,
    want: "ค้างที่ระดับที่สาม",
  },
  {
    name: "ขนาดของแถวเป็นของช่วงต่ำสุด",
    run: everyCell("(c) => (c.whole ? { ...c, whole: { ...c.whole, bytes: c.whole.low } } : c)"),
    scene: RUN,
    want: RIGHT,
  },
  {
    name: "ไม่บอกช่วงของขนาดที่คาด",
    run: () =>
      setInterval(() => {
        for (const e of document.querySelectorAll("[data-lab-size], [data-lab-size] *")) {
          e.removeAttribute("title");
          e.removeAttribute("data-htitle");
          // ช่วงที่เขียนเป็นตัวหนังสือบนจอด้วย ลบแค่ข้อความตอนชี้แล้วช่วงยังอยู่ให้เห็น
          if (!e.children.length && e.textContent.includes(" ถึง ")) e.textContent = "";
        }
      }, 5),
    scene: RUN,
    want: RIGHT,
  },
  {
    name: "ภาพของแถวเป็นของอีกแถว",
    run: ({ around, hear }) => {
      let first = null;
      const fix = (c) => {
        if (c.shots.length) first ??= c.shots;
        return c.shots.length ? { ...c, shots: first } : c;
      };
      hear["lab-cell"] = (p) => ({ ...p, cell: fix(p.cell) });
      around.lab_run = async (args, go) => (await go()).map(fix);
    },
    scene: RUN,
    want: RIGHT,
  },
  {
    name: "คำตอบของรอบก่อนทับรอบใหม่",
    run: ({ around, hear }) => {
      let now = "";
      const last = new Map();
      around.lab_run = async (args, go) => {
        now = args.id;
        return (await go()).map((c) => last.get(`${args.id} ${c.value}`) ?? c);
      };
      hear["lab-cell"] = ({ cell }) => {
        last.set(`${now} ${cell.value}`, cell);
        return { id: now, cell };
      };
    },
    scene: RUN,
    want: "คำตอบของรอบก่อนไม่ทับรอบใหม่",
  },
  {
    name: "เลขศูนย์หลุดมาลอยในห้อง",
    run: () =>
      setInterval(() => {
        const room = document.querySelector("[data-lab]");
        if (room && ![...room.childNodes].some((n) => n.data === "0")) room.append("0");
      }, 5),
    scene: RUN,
    want: "ไม่มีค่าหลุดลอยอยู่",
  },
  {
    name: "ช่องขนาดเยื้องกันคนละแถว",
    css: '[data-lab-row="18"] [data-lab-size] { position: relative; left: 14px; }',
    scene: RUN,
    want: "อยู่แนวเดียวกันทุกแถว",
  },
  {
    name: "ระดับที่ล้มไม่บอกเหตุผล",
    css: "[data-lab-row] [data-lab-why] { display: none !important; }",
    scene: FAIL,
    want: "ระดับที่ล้มบอกเหตุผลในแถว",
  },
  {
    name: "ล้มระดับเดียวแล้วทั้งงานหาย",
    run: ({ around }) => {
      around.lab_run = async (args, go) => {
        const cells = await go();
        if (cells.some((c) => c.state === "fail")) throw { kind: "other", title: "ลองไม่สำเร็จ", detail: [] };
        return cells;
      };
    },
    scene: FAIL,
    want: "ระดับอื่นทำต่อจนครบ",
  },
  {
    name: "วัดไม่ได้แล้วขึ้นเลขศูนย์",
    run: everyCell(
      `(c) => ({ ...c, scores: c.scores.map((s) => (s.mean === null ? { ...s, mean: 0, low1: 0, min: 0, why: "" } : s)) })`,
    ),
    scene: FAIL,
    want: "แบบที่วัดไม่ได้บอกเหตุผล",
  },
  {
    name: "เริ่มไม่ได้แล้วเงียบ",
    run: ({ around }) => {
      around.lab_run = (args, go) => go().catch(() => []);
    },
    scene: FAIL,
    want: "บอกว่าเริ่มไม่ได้เพราะอะไร",
  },
  {
    name: "หยุดแล้วสั่งลบไฟล์ลองไปด้วย",
    run: ({ around }) => {
      around.lab_stop = (args, go) => go({ ...args, clear: true });
    },
    scene: STOP,
    want: "ไม่ลบผล",
  },
  {
    name: "หยุดแล้วผลที่ได้หายไป",
    run: ({ around }) => {
      around.lab_stop = (args, go) => {
        document.head.append(
          Object.assign(document.createElement("style"), {
            textContent: "[data-lab-row] { display: none !important; }",
          }),
        );
        return go();
      };
    },
    scene: STOP,
    want: "ผลที่ได้แล้วยังอยู่",
  },
];
