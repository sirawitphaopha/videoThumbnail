// แบบที่ทำพังของคะแนน ชื่อแบบวัด กราฟ หน้าเทียบ และชั้นไฟล์ที่แปลง (red.mjs) · run รันในหน้าเว็บ ห้ามอ้างของข้างนอก
const MANY = "หลายแบบวัด",
  GRAPH = "กราฟคะแนน",
  LOOK = "กดภาพไปหน้าเทียบ";

export const SCORE_CASES = [
  {
    name: "คะแนนไม่มีชื่อแบบวัดกำกับ",
    run: () =>
      setInterval(() => {
        for (const box of document.querySelectorAll("[data-lab-score]")) {
          const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
          while (walk.nextNode()) {
            const { data } = walk.currentNode,
              bare = data.replace(/SSIMULACRA2|VMAF|XPSNR|Butteraugli/gi, "");
            if (bare !== data) walk.currentNode.data = bare;
          }
        }
      }, 5),
    scene: MANY,
    want: "ทุกเลขคะแนนมีชื่อแบบวัดกำกับ",
  },
  {
    name: "คะแนนสองแบบสลับชื่อกัน",
    run: ({ around, hear }) => {
      const OTHER = { ssimulacra2: "xpsnr", xpsnr: "ssimulacra2" },
        fix = (c) => ({ ...c, scores: c.scores.map((s) => ({ ...s, kind: OTHER[s.kind] ?? s.kind })) });
      hear["lab-cell"] = (p) => ({ ...p, cell: fix(p.cell) });
      around.lab_run = async (args, go) => (await go()).map(fix);
    },
    scene: MANY,
    want: "ตรงกับผลของ Rust",
  },
  {
    name: "คะแนนห่างไม่ถึงหนึ่งแล้วไม่บอก",
    css: "[data-lab-near] { display: none !important; }",
    scene: "คะแนนใกล้กัน",
    want: "บอกว่าต่างกันน้อยกว่าที่ตาเห็น",
  },
  {
    name: "กดภาพแล้วได้คนละเฟรม",
    run: ({ around }) => {
      around.cmp_frame = (args, go) => go({ ...args, at: args.at + 0.5 });
    },
    scene: LOOK,
    want: "สลับทุกไฟล์ได้เฟรมเดียวกับภาพที่กด",
  },
  {
    name: "กดภาพแล้วเปิดไฟล์ลองของฉากอื่น",
    run: ({ around }) => {
      around.cmp_open = ({ paths }, go) => go({ paths: paths.map((p) => p.replace("-1.mkv", "-0.mkv")) });
    },
    scene: LOOK,
    want: "ไฟล์ลองของฉากที่กด",
  },
  {
    name: "ไปหน้าเทียบแล้วไฟล์ลองโดนลบ",
    run: ({ S, around, inner }) => {
      around.cmp_open = async (args, go) => {
        const got = await go();
        await inner("lab_stop", { id: S.labRuns.at(-1).ask.id, clear: true });
        return got;
      };
    },
    scene: LOOK,
    want: "ไม่นับว่าปิดห้อง",
  },
  {
    name: "จุดแย่สุดเรียงกลับหัว",
    run: ({ around }) => {
      around.cmp_score = async (args, go) => {
        const got = await go();
        return { ...got, worst: got.worst.toReversed() };
      };
    },
    scene: GRAPH,
    want: "จุดที่แย่สุดเรียงตรงกับที่ Rust บอก",
  },
  {
    name: "กดจุดแย่สุดแล้วไปเลยเฟรม",
    run: ({ around }) => {
      let measured = false;
      around.cmp_score = async (args, go) => {
        const got = await go();
        measured = true;
        return got;
      };
      around.cmp_frame = (args, go) => go(measured ? { ...args, at: args.at + 2 / 24 } : args);
    },
    scene: GRAPH,
    want: "แล้วไปเฟรมนั้น",
  },
  {
    name: "สองแบบวัดในกราฟเดียวกัน",
    run: () =>
      setInterval(() => {
        const graph = document.querySelector('[data-score-graph="butteraugli"]');
        if (graph && !graph.textContent.includes("SSIMULACRA2")) graph.append("SSIMULACRA2 90.1");
      }, 5),
    scene: GRAPH,
    want: "คนละแบบวัดไม่อยู่ในกราฟเดียวกัน",
  },
  {
    name: "วัดโดยไม่ส่งระยะที่จับคู่",
    run: ({ around }) => {
      around.cmp_score = (args, go) => go({ ...args, offset: 0 });
    },
    scene: "กราฟของไฟล์ที่เลื่อน",
    want: "คะแนนจึงไม่ตกฮวบ",
  },
  {
    name: "ระหว่างวัดทั้งไฟล์ไม่มีปุ่มหยุด",
    css: "[data-score-stop] { display: none !important; }",
    scene: "หยุดวัดกับวัดไม่ได้",
    want: "ทำไม่จบ",
  },
  {
    name: "วัดทั้งไฟล์ไม่ได้แล้วเงียบ",
    run: ({ around }) => {
      around.cmp_score = (args, go) =>
        go().catch((e) => {
          throw e?.kind ? e : { kind: "cancelled", title: "หยุดแล้ว", detail: [] };
        });
    },
    scene: "หยุดวัดกับวัดไม่ได้",
    want: "วัดไม่ได้ บอกเหตุผล",
  },
  {
    name: "สั่งวัดจากชั้นส่งไฟล์สลับข้าง",
    run: ({ around }) => {
      around.cmp_score = (args, go) => go({ ...args, a: args.b, b: args.a });
    },
    scene: "วัดจากชั้นไฟล์ที่แปลง",
    want: "ส่งต้นฉบับกับไฟล์ที่แปลงของรายการนี้",
  },
];
