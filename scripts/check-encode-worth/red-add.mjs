// แบบที่ทำพังตอนติ๊กแล้วใส่คิว ขาด เกิน ผิดลำดับ ที่ติ๊กหาย (red.mjs) · run รันในหน้าเว็บ ห้ามอ้างของข้างนอก
import { always } from "../check-encode-score/red-kit.mjs";

const LIBS = "สองคลัง",
  ADD = "ติ๊กแล้วใส่คิว";

/** เปลี่ยนไฟล์ที่ส่งเข้าคิว */
const everyAdd = (fix) => `({ S, around }) => {
  const fix = ${fix};
  around.venc_queue_add = (args, go) => go({ ...args, files: fix(args.files, S) });
}`;

export const ADD_CASES = [
  {
    name: "ใส่คิวแล้วไม่บอกว่าเป็นคลังผู้ใหญ่",
    run: everyAdd("(files) => files.map((f) => ({ ...f, adult: false }))"),
    scene: LIBS,
    want: "บอกว่าเป็นคลังผู้ใหญ่",
  },
  {
    name: "ที่ติ๊กไว้ในคลังทั่วไปติดไปกับการใส่คิว",
    run: everyAdd(`(files, S) => {
      const { path, movie, title } = S.worthAnswer(false).rows[0];
      return [{ path, movie, title, adult: false }, ...files];
    }`),
    scene: LIBS,
    want: "ส่งเฉพาะเรื่องของคลังนี้",
  },
  {
    name: "ใส่คิวขาดไปหนึ่งเรื่อง",
    run: everyAdd("(files) => files.slice(1)"),
    scene: ADD,
    want: "เรื่องที่ส่งตรงกับที่ติ๊กทุกเรื่อง",
  },
  {
    name: "ใส่คิวเกินมาหนึ่งเรื่อง",
    run: everyAdd(`(files, S) => {
      const { path, movie, title, adult } = S.worthAnswer(false).rows[40];
      return [...files, { path, movie, title, adult }];
    }`),
    scene: ADD,
    want: "ในคิวมีครบตามที่ติ๊ก",
  },
  {
    name: "ส่งตามลำดับที่ติ๊ก ไม่ใช่ลำดับในรายการ",
    run: everyAdd("(files) => files.toReversed()"),
    scene: ADD,
    want: "เรื่องที่ส่งตรงกับที่ติ๊กทุกเรื่อง",
  },
  {
    name: "ส่งเข้าคิวทีละเรื่อง",
    run: ({ around, inner }) => {
      around.venc_queue_add = async (args) => {
        const ids = [];
        for (const f of args.files) ids.push(...(await inner("venc_queue_add", { ...args, files: [f] })));
        return ids;
      };
    },
    scene: ADD,
    want: "สั่งใส่คิวครั้งเดียว",
  },
  {
    name: "ใส่คิวแล้วเริ่มแปลงเอง",
    run: ({ around, inner }) => {
      around.venc_queue_add = async (_args, go) => {
        const ids = await go();
        await inner("venc_queue_start", { ids });
        return ids;
      };
    },
    scene: ADD,
    want: "ไม่เริ่มแปลงเอง",
  },
  {
    name: "เลื่อนไปแล้วกลับมาที่ติ๊กไว้หาย",
    run: () => {
      let until = 0,
        last = 0;
      document.addEventListener(
        "scroll",
        ({ target }) => {
          // วาดหน้าใหม่แล้วคืนที่เดิมไม่นับ นับเฉพาะเลื่อนไปไกล
          if (Math.abs((target.scrollTop ?? last) - last) > 300) until = performance.now() + 250;
          last = target.scrollTop ?? last;
        },
        true,
      );
      new MutationObserver((list) => {
        if (performance.now() > until) return;
        for (const { addedNodes } of list)
          for (const n of addedNodes)
            for (const tick of n.querySelectorAll?.("[data-worth-tick]") ?? [])
              tick.setAttribute("aria-checked", "false");
      }).observe(document, { childList: true, subtree: true });
    },
    scene: ADD,
    want: "เลื่อนไปมาแล้วที่ติ๊กไว้ยังอยู่",
  },
  {
    name: "ไม่บอกว่าจะได้คืนรวมเท่าไหร่",
    run: always(() => {
      const e = document.querySelector("[data-worth-sum]");
      if (e && /GB|MB/.test(e.textContent)) e.textContent = "เลือก 5 เรื่อง";
    }),
    scene: ADD,
    want: "บอกจำนวนที่เลือกกับช่วงที่จะได้คืนรวม",
  },
  {
    name: "เรื่องที่อยู่ในคิวแล้วยังติ๊กได้",
    run: ({ around, hear }) => {
      around.venc_queue = async (_args, go) => ({ ...(await go()), items: [] });
      hear["venc-queue"] = (q) => ({ ...q, items: [] });
    },
    scene: "อยู่ในคิวแล้ว",
    want: "บอกว่าอยู่ในคิวแล้ว ติ๊กไม่ได้",
  },
  {
    name: "ติ๊กด้วยแป้นพิมพ์ไม่ได้",
    run: () => {
      for (const type of ["keydown", "keyup"])
        addEventListener(
          type,
          (e) => {
            if (e.key !== " ") return;
            e.preventDefault();
            e.stopImmediatePropagation();
          },
          true,
        );
    },
    scene: "แป้นพิมพ์",
    want: "กดเว้นวรรคแล้วติ๊ก",
  },
  {
    name: "ใส่คิวไม่ได้แล้วเงียบ",
    run: ({ around }) => {
      around.venc_queue_add = (_args, go) => go().catch(() => []);
    },
    scene: "ใส่คิวไม่ได้",
    want: "บอกว่าใส่ไม่ได้เพราะอะไร",
  },
];
