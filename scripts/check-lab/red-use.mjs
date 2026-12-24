// แบบที่ทำพังของการกดใช้ค่า เปิดจากหน้าตั้งค่าละเอียด ปิดห้อง และเปลี่ยนฉาก (red.mjs) · run รันในหน้าเว็บ ห้ามอ้างของข้างนอก
const USE = "ใช้ค่านี้ลงคิวจริง",
  ADV = "ใช้ค่านี้จากหน้าตั้งค่าละเอียด";

export const USE_CASES = [
  {
    name: "กดใช้แล้วคิวได้ค่าอื่น",
    run: ({ around }) => {
      around.venc_queue_set = (args, go) => {
        const changed = structuredClone(args);
        changed.spec.video.rate.crf = 20;
        return go(changed);
      };
    },
    scene: USE,
    want: "งานในคิวเปลี่ยนแค่ค่าที่กดใช้",
  },
  {
    name: "กดใช้แล้วช่องอื่นของงานหาย",
    run: ({ around }) => {
      around.venc_queue_set = (args, go) => {
        const changed = structuredClone(args);
        changed.spec.video.params = {};
        return go(changed);
      };
    },
    scene: USE,
    want: "งานในคิวเปลี่ยนแค่ค่าที่กดใช้",
  },
  {
    name: "กดใช้แล้วแก้ทุกเรื่องในคิว",
    run: ({ S, around }) => {
      around.venc_queue_set = (args, go) => go({ ...args, ids: S.queue.items.map((i) => i.id) });
    },
    scene: USE,
    want: "เรื่องอื่นในคิวไม่ถูกแตะ",
  },
  {
    name: "ค่าที่ยังไม่กดใช้ไม่ไปกับการลอง",
    run: ({ around }) => {
      around.lab_run = (args, go) => {
        const changed = structuredClone(args);
        delete changed.spec.video.params.bframes;
        return go(changed);
      };
    },
    scene: ADV,
    want: "ค่าที่ตั้งไว้แต่ยังไม่กดใช้ไปกับการลองด้วย",
  },
  {
    name: "ใช้แล้วคำสั่งจริงไม่เปลี่ยน",
    run: ({ around }) => {
      around.venc_command_parts = (args, go) => {
        const changed = structuredClone(args);
        changed.job.spec.video.params["aq-mode"] = "3";
        return go(changed);
      };
    },
    scene: ADV,
    want: "คำสั่งจริงเปลี่ยนตาม",
  },
  {
    name: "ค่าที่ใช้ไม่ได้มีปุ่มลองค่า",
    run: () =>
      setInterval(() => {
        const row = document.querySelector('[data-adv-f="qpfile"]');
        if (!row || row.querySelector("[data-lab-open]")) return;
        const button = Object.assign(document.createElement("button"), { textContent: "ลองค่า" });
        button.setAttribute("data-lab-open", "params.qpfile");
        row.append(button);
      }, 20),
    scene: ADV,
    want: "ค่าที่ใช้ไม่ได้ไม่มีปุ่มลองค่า",
  },
  {
    name: "แถวของตัวเข้ารหัสไม่บอกรุ่น",
    run: ({ S }) =>
      setInterval(() => {
        const { version } = S.settings.encode.exes[0],
          walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (walk.nextNode())
          if (walk.currentNode.data.includes(version) && walk.currentNode.parentElement.closest("[data-lab-row]"))
            walk.currentNode.data = walk.currentNode.data.replace(version, "");
      }, 5),
    scene: "สองรุ่นของตัวเข้ารหัส",
    want: "แถวบอกชื่อกับรุ่น",
  },
  {
    name: "ปิดห้องแล้วไฟล์ลองค้าง",
    run: ({ around }) => {
      around.lab_stop = ({ id }, go) => go({ id });
    },
    scene: "ปิดห้อง",
    want: "ไฟล์ลองถูกลบเมื่อปิด",
  },
  {
    name: "Esc ปิดหน้าต่างตั้งค่าไปด้วย",
    run: () =>
      addEventListener(
        "keydown",
        (e) => {
          if (e.key === "Escape" && document.querySelector("[data-lab]"))
            setTimeout(() => document.querySelector("[data-adv-cancel]")?.click(), 40);
        },
        true,
      ),
    scene: "ปิดห้อง",
    want: "หน้าต่างตั้งค่าละเอียดยังเปิดอยู่",
  },
  {
    name: "ฉากที่จำไว้ส่งไปทั้งฉาก ไม่ตัดให้สั้น",
    run: ({ S, around }) => {
      around.lab_run = (args, go) =>
        go({ ...args, scenes: args.scenes.map((s) => (s.why === "saved" ? { ...s, to: S.labSaved[0].to } : s)) });
    },
    scene: "ใช้ฉากที่จำไว้",
    want: "ไม่เกินสี่วินาที",
  },
  {
    name: "ยังไม่มีเรื่องแต่ปุ่มกดได้",
    run: () =>
      setInterval(() => {
        for (const e of document.querySelectorAll("[data-lab-open]")) e.removeAttribute("aria-disabled");
      }, 5),
    scene: "ยังไม่มีเรื่อง",
    want: "ปุ่มลองค่ากดไม่ได้และบอกเหตุผล",
  },
];
