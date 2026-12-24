// แบบที่ทำพังของรายการเรื่องที่คุ้ม เปิดช้า เรียงผิด วาดเกิน สองคลัง และหน้าตา (red.mjs) · run รันในหน้าเว็บ ห้ามอ้างของข้างนอก
import { always } from "../check-encode-score/red-kit.mjs";

const OPEN = "เปิดรายการ",
  GLIDE = "เลื่อนรายการ",
  LIBS = "สองคลัง",
  STATES = "สภาพของหน้าต่าง",
  LOOK = "หน้าตา 1280 สว่าง",
  RIGHT = "แถวที่เห็นตรงกับที่ Rust ส่ง";

/** เปลี่ยนคำตอบของ venc_worth ก่อนถึงหน้าจอ */
const everyAnswer = (fix) => `({ S, around }) => {
  const fix = ${fix};
  around.venc_worth = async (args, go) => fix(await go(), S, args);
}`;

export const LIST_CASES = [
  {
    name: "เปิดช้าเกินหนึ่งวินาที",
    run: ({ around }) => {
      around.venc_worth = async (_args, go) => {
        await new Promise((done) => setTimeout(done, 1200));
        return go();
      };
    },
    scene: OPEN,
    want: "ขึ้นภายในหนึ่งวินาที",
  },
  {
    name: "เรียงจากคืนน้อยสุด",
    run: everyAnswer("(a) => ({ ...a, rows: a.rows.toReversed() })"),
    scene: OPEN,
    want: `เปิดมา ${RIGHT}`,
  },
  {
    name: "เรื่องที่เป็น H.265 อยู่แล้วขึ้นมาด้วย",
    run: everyAnswer(`(a, S) => {
      const m = S.worthFilms(false).find((x) => x.video?.endsWith("H.265"));
      const row = { ...a.rows[0], movie: m.id, path: m.path, title: m.name, why: "H.265 1080p 12 Mbps" };
      return { ...a, rows: [a.rows[0], row, ...a.rows.slice(1)] };
    }`),
    scene: OPEN,
    want: `เปิดมา ${RIGHT}`,
  },
  {
    name: "ที่คืนขึ้นเป็นเลขเดียว ไม่เป็นช่วง",
    run: everyAnswer(
      "(a) => ({ ...a, rows: a.rows.map((r) => ({ ...r, gain: { low: r.gain.high, high: r.gain.high } })) })",
    ),
    scene: OPEN,
    want: `เปิดมา ${RIGHT}`,
  },
  {
    name: "เหตุผลของแถวหาย",
    run: everyAnswer(`(a) => ({ ...a, rows: a.rows.map((r) => ({ ...r, why: "" })) })`),
    scene: OPEN,
    want: `เปิดมา ${RIGHT}`,
  },
  {
    name: "ติ๊กเรื่องแรกให้เอง",
    run: () => {
      const timer = setInterval(() => {
        const tick = document.querySelector("[data-worth-tick]");
        if (!tick) return;
        clearInterval(timer);
        tick.click();
      }, 5);
    },
    scene: OPEN,
    want: "ไม่มีเรื่องไหนถูกติ๊กไว้ให้",
  },
  {
    name: "ปุ่มใส่คิวกดไม่ได้แต่ไม่บอกเหตุผล",
    run: always(() => {
      const e = document.querySelector("[data-worth-add]");
      e?.removeAttribute("title");
      e?.removeAttribute("data-htitle");
    }),
    scene: OPEN,
    want: "ใส่คิวไม่ได้และบอกเหตุผล",
  },
  {
    name: "เปิดรายการแล้วไล่อ่านไฟล์หนัง",
    run: ({ around, inner }) => {
      around.venc_worth = async (_args, go) => {
        const answer = await go();
        for (const { path } of answer.rows.slice(0, 3)) await inner("venc_source", { path });
        return answer;
      };
    },
    scene: OPEN,
    want: "ไม่ได้สั่งอ่านไฟล์หนังสักไฟล์",
  },
  {
    name: "ไม่บอกว่าข้ามเพราะเล็กอยู่แล้วกี่เรื่อง",
    css: '[data-worth-skip="small"] { display: none !important; }',
    scene: OPEN,
    want: "บอกว่าข้ามเพราะอะไรกี่เรื่อง small",
  },
  {
    name: "วาดแถวเกินที่จอเห็นหลายเท่า",
    run: () => {
      const timer = setInterval(() => {
        const row = document.querySelector("[data-worth-row]");
        if (!row) return;
        clearInterval(timer);
        const far = document.createElement("div");
        far.style.display = "none";
        for (let i = 0; i < 300; i++) far.append(row.cloneNode(true));
        document.body.append(far);
      }, 5);
    },
    scene: GLIDE,
    want: "วาดเฉพาะแถวใกล้จอ",
  },
  {
    name: "เลื่อนแล้วเห็นแถวว่างแวบหนึ่ง",
    run: () =>
      new MutationObserver((list) => {
        for (const { addedNodes } of list)
          for (const n of addedNodes)
            if (n.dataset?.worthRow && Number(n.dataset.worthRow.slice(2)) % 13 === 0) n.replaceChildren();
      }).observe(document, { childList: true, subtree: true }),
    scene: GLIDE,
    want: "ไม่มีเฟรมไหนเห็นแถวว่าง",
  },
  {
    name: "รายการขาดท้าย",
    run: everyAnswer("(a) => ({ ...a, rows: a.rows.slice(0, 500) })"),
    scene: GLIDE,
    want: "เลื่อนถึงแถวสุดท้าย",
  },
  {
    name: "คลังผู้ใหญ่ได้รายการของคลังทั่วไป",
    run: everyAnswer("(a, S, args) => (args.adult ? S.worthAnswer(false) : a)"),
    scene: LIBS,
    want: `คลังผู้ใหญ่ ${RIGHT}`,
  },
  {
    name: "คำตอบที่มาช้าทับคลังที่เลือกใหม่",
    run: `({ S, around }) => {
      let asked = 0;
      around.venc_worth = async (args, go) => {
        const answer = await go();
        return args.adult && ++asked === 2 ? S.worthAnswer(false) : answer;
      };
    }`,
    scene: LIBS,
    want: "หลังคำตอบช้ามาถึง",
  },
  {
    name: "ยังอ่านไม่จบก็บอกว่าไม่มีเรื่องที่คุ้ม",
    run: always(() => {
      const box = document.querySelector('[data-worth][data-state="load"]');
      if (!box || box.querySelector("[data-worth-none]")) return;
      const none = document.createElement("p");
      none.dataset.worthNone = "";
      none.textContent = "ไม่มีเรื่องที่แปลงแล้วคุ้ม";
      box.append(none);
    }),
    scene: STATES,
    want: "ไม่บอกว่าไม่มีเรื่องที่คุ้มทั้งที่ยังอ่านไม่จบ",
  },
  {
    name: "อ่านคลังไม่ได้แล้วขึ้นว่าไม่มีเรื่องที่คุ้ม",
    run: ({ around }) => {
      around.venc_worth = (_args, go) => go().catch(() => ({ rows: [], skipped: [], to: "H.265", real: 0 }));
    },
    scene: STATES,
    want: "บอกว่าอ่านไม่ได้เพราะอะไร",
  },
  {
    name: "ชื่อยาวโดนตัดแล้วชี้ไม่เห็นเต็ม",
    run: always(() => {
      for (const e of document.querySelectorAll("[data-worth-row] *")) {
        e.removeAttribute("title");
        e.removeAttribute("data-htitle");
        e.removeAttribute("data-elip");
      }
    }),
    scene: LOOK,
    want: "ข้อความไม่โดนตัด",
  },
  {
    name: "ช่วงที่คืนไม่มีไอคอน",
    css: "[data-worth-gain] svg { display: none !important; }",
    scene: LOOK,
    want: "ไอคอนครบทุกจุด",
  },
];
