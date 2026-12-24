// แบบที่ทำพังของการใช้ตัวที่เพิ่มไว้ ช่องเลือกตัว ค่าที่ใช้ไม่ได้ คิวตอนไฟล์หาย และผลที่เสร็จ (red.mjs) · run รันในหน้าเว็บ ห้ามอ้างของข้างนอก
export const USE_CASES = [
  {
    name: "ไฟล์หายแต่แถวบอกว่าใช้ได้",
    run: ({ around }) => {
      around.venc_exe_list = async (args, go) =>
        (await go()).map((x) => (x.exe.id ? { ...x, state: "ready", why: "" } : x));
    },
    scene: "ไฟล์หายกับรุ่นเปลี่ยน",
    want: "สภาพตรงกับ Rust",
  },
  {
    name: "ไฟล์หายแล้วคิวไม่บอกก่อนกดเริ่ม",
    run: ({ around }) => {
      around.venc_check = async (args, go) => (await go()).filter((p) => p.field !== "video.exe");
    },
    scene: "ไฟล์หายกับรุ่นเปลี่ยน",
    want: "คิวบอกเหตุก่อนกดเริ่ม",
  },
  {
    name: "ไฟล์หายแล้วสลับไปใช้ตัวที่แนบเงียบ ๆ",
    run: ({ S }) => {
      setInterval(() => {
        for (const i of S.queue.items)
          if (i.state === "wait" && i.job.spec.video.exe && S.problems(i.job, i.source).length) {
            i.job.spec.video.exe = "";
            S.changed();
          }
      }, 50);
    },
    scene: "ไฟล์หายกับรุ่นเปลี่ยน",
    want: "กดแล้วไม่เริ่ม และยังเป็นตัวที่เลือกไว้",
  },
  {
    name: "สลับเป็นตัวที่แนบแล้วค่าที่ใช้ไม่ได้ยังไปกับงาน",
    run: ({ around }) => {
      let kept = {};
      around.venc_command_parts = ({ job }, go) => {
        kept = { ...kept, ...job.spec.video.params };
        const video = { ...job.spec.video, params: kept };
        return go({ job: { ...job, spec: { ...job.spec, video } } });
      };
    },
    scene: "สลับตัวในหน้าต่าง",
    want: "ไม่ลงงาน",
  },
  {
    name: "สลับกลับแล้วค่าที่ตั้งไว้หาย",
    run: ({ around }) => {
      let left = false;
      around.venc_command_parts = ({ job }, go) => {
        const { exe, params } = job.spec.video;
        left ||= !exe && "bframes" in params;
        const { qpfile: _, "aq-bias-strength": __, ...rest } = params,
          video = { ...job.spec.video, params: left ? rest : params };
        return go({ job: { ...job, spec: { ...job.spec, video } } });
      };
    },
    scene: "สลับตัวในหน้าต่าง",
    want: "ค่าที่ตั้งไว้กลับมาครบ",
  },
  {
    name: "คำสั่งบนจอเป็นของ ffmpeg ทั้งที่เลือก exe",
    run: ({ around }) => {
      around.venc_command_parts = async (args, go) => {
        const { runs } = await go();
        return {
          runs: runs.map((r) =>
            r.slice(
              0,
              Math.max(
                1,
                r.findIndex((p) => p.text === " | "),
              ),
            ),
          ),
        };
      };
    },
    scene: "สลับตัวในหน้าต่าง",
    want: "คำสั่งเป็นท่อไปที่ exe นี้",
  },
  {
    name: "ค่าที่ใช้ไม่ได้ไม่บอกเหตุผล",
    css: "[data-adv-f] [data-adv-why] { display: none !important; }",
    scene: "สลับตัวในหน้าต่าง",
    want: "กดไม่ได้และบอกเหตุผล",
  },
  {
    name: "ไม่เคยเพิ่มแต่ขึ้นช่องเลือกตัว",
    run: () =>
      new MutationObserver(() => {
        const top = document.querySelector("[data-adv-codec]");
        if (top && !document.querySelector("[data-adv-exe]"))
          top.after(Object.assign(document.createElement("span"), { innerHTML: "<b data-adv-exe>ffmpeg 9.1</b>" }));
      }).observe(document, { childList: true, subtree: true }),
    scene: "ไม่เคยเพิ่ม",
    want: "ไม่มีช่องเลือกตัว",
  },
  {
    name: "ค่าของการ์ดจอขึ้นปุ่มสลับทั้งที่ไม่มีตัวให้สลับ",
    run: () =>
      setInterval(() => {
        const row = document.querySelector('[data-codec="hevc_nvenc"] [data-adv-f="temporal-layers"]');
        if (!row || row.querySelector("[data-adv-switch]")) return;
        const button = Object.assign(document.createElement("button"), { textContent: "สลับ" });
        button.setAttribute("data-adv-switch", "");
        row.append(button);
      }, 20),
    scene: "ไม่เคยเพิ่ม",
    want: "ไม่มีปุ่มสลับ เพราะไม่มีตัวให้สลับ",
  },
  {
    name: "ผลที่เสร็จไม่บอกรุ่น",
    run: () => {
      const emit = window.__emit;
      window.__emit = (name, payload) => {
        const items = name === "venc-queue" && payload.items;
        for (const i of items || []) if (i.result) i.result.encoder = i.result.encoder.split(" ")[0];
        return emit(name, payload);
      };
    },
    scene: "ผลบอกตัวและรุ่น",
    want: "บอกชื่อกับรุ่น",
  },
];
