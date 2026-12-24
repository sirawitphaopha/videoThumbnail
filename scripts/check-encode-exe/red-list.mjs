// แบบที่ทำพังของหัวข้อตัวเข้ารหัสในหน้าตั้งค่า เพิ่ม ลอง ยกเลิก ค่าตั้งต้น และหน้าตา (red.mjs) · run รันในหน้าเว็บ ห้ามอ้างของข้างนอก
export const LIST_CASES = [
  {
    name: "ไม่ผ่านแล้วหน้าจอเงียบ",
    css: "[data-ex-why]:not([data-ex] *) { display: none !important; }",
    scene: "ไม่ผ่านทุกแบบ",
    want: "เหตุผลบนจอตรงกับที่ Rust บอกทุกคำ",
  },
  {
    name: "บอกแค่ว่าเพิ่มไม่สำเร็จ ไม่บอกเหตุผลของ Rust",
    run: ({ around }) => {
      around.venc_exe_add = async (args, go) => {
        const r = await go();
        return r.why ? { ...r, why: "เพิ่มตัวเข้ารหัสไม่สำเร็จ" } : r;
      };
    },
    scene: "ไม่ผ่านทุกแบบ",
    want: "เหตุผลบนจอตรงกับที่ Rust บอกทุกคำ",
  },
  {
    name: "เหตุผลหายเองในสองวินาที",
    run: () => {
      let since = 0;
      setInterval(() => {
        const why = document.querySelector("[data-ex-why]:not([data-ex] *)");
        if (!why) since = 0;
        else if (!since) since = Date.now();
        else if (Date.now() - since > 2000) why.remove();
      }, 100);
    },
    scene: "ไม่ผ่านทุกแบบ",
    want: "ผ่านไปห้าวินาทีเหตุผลยังอยู่",
  },
  {
    name: "ตัวที่ไม่ผ่านเข้าไปอยู่ในรายชื่อ",
    run: ({ around }) => {
      let bad = null;
      around.venc_exe_add = async (args, go) => {
        const r = await go();
        if (r.why) bad = args.path;
        return r;
      };
      around.venc_exe_list = async (args, go) => {
        const list = await go(),
          [first] = list;
        return bad ? [...list, { ...first, exe: { ...first.exe, id: "bad", path: bad }, state: "ready" }] : list;
      };
    },
    scene: "ไม่ผ่านทุกแบบ",
    want: "รายชื่อไม่เพิ่ม",
  },
  {
    name: "กดเพิ่มซ้ำระหว่างลองแล้วส่งซ้อน",
    run: ({ inner }) =>
      addEventListener(
        "click",
        (e) => {
          if (e.target.closest?.("[data-ex-add]") && document.querySelector("[data-ex-trying]"))
            inner("venc_exe_add", { path: window.__pickNext }).catch(() => {});
        },
        true,
      ),
    scene: "เพิ่มแล้วผ่าน",
    want: "กดเพิ่มซ้ำระหว่างลองแล้วไม่ส่งซ้อน",
  },
  {
    name: "ชื่อขั้นค้างอยู่ขั้นแรก",
    run: () => {
      const emit = window.__emit;
      let first = null;
      window.__emit = (name, payload) => {
        if (name !== "venc-progress" || payload.id !== "exe") return emit(name, payload);
        first ??= payload;
        return emit(name, first);
      };
    },
    scene: "เพิ่มแล้วผ่าน",
    want: "ชื่อขั้นเปลี่ยนตามที่ Rust บอก",
  },
  {
    name: "เพิ่มผ่านแล้วแถวไม่ขึ้น",
    run: ({ around }) => {
      around.venc_exe_list = async (args, go) => (await go()).filter((x) => !x.exe.id);
    },
    scene: "เพิ่มแล้วผ่าน",
    want: "อยู่ในกลุ่มของชนิดตัวเอง",
  },
  {
    name: "ที่อยู่ยาวตัดท้ายจนไม่เห็นชื่อไฟล์",
    css: "[data-ex-path] { max-width: 90px !important; overflow: hidden !important; } [data-ex-path] * { flex: none !important; }",
    scene: "เพิ่มแล้วผ่าน",
    want: "ที่อยู่เห็นชื่อไฟล์",
  },
  {
    name: "เปลี่ยนค่าตั้งอื่นแล้วตัวที่เพิ่งเพิ่มหาย",
    run: ({ around }) => {
      around.set_settings = ({ patch }, go) => {
        const { exes: _, ...encode } = patch.encode ?? {};
        return go(patch.encode ? { patch: { ...patch, encode } } : { patch });
      };
    },
    scene: "เพิ่มแล้วผ่าน",
    want: "ตัวที่เพิ่งเพิ่มยังอยู่ครบ",
  },
  {
    name: "ปุ่มยกเลิกไม่ได้สั่งหยุด",
    run: ({ around }) => {
      around.venc_stop = async () => null;
    },
    scene: "ไม่ตอบแล้วยกเลิก",
    want: "ปุ่มยกเลิกสั่งหยุดงานลอง",
  },
  {
    name: "ตั้งค่าตั้งต้นแล้วไม่จด",
    run: ({ around }) => {
      around.set_settings = ({ patch }, go) =>
        go({ patch: patch.encode ? { ...patch, encode: { ...patch.encode, exeDefault: {} } } : patch });
    },
    scene: "ค่าตั้งต้นกับเอาออก",
    want: "จดลงค่าตั้ง",
  },
  {
    name: "ใส่ไฟล์ใหม่ไม่ใช้ค่าตั้งต้น",
    run: ({ around }) => {
      around.venc_queue_add = (args, go) =>
        go({ ...args, spec: { ...args.spec, video: { ...args.spec.video, exe: "" } } });
    },
    scene: "ค่าตั้งต้นกับเอาออก",
    want: "ไฟล์ใหม่ใช้ตัวที่ตั้งไว้",
  },
  {
    name: "ตารางตัวเข้ารหัสไม่มีไอคอน",
    css: "[data-ex-list] svg { display: none !important; }",
    scene: "หน้าตา 1280 สว่าง",
    want: "ไอคอนครบทุกจุด",
  },
  {
    name: "แถวกว้างเกินจอ",
    file: "src/styles/encode/exe.css",
    css: ".ex-table { width: 1500px !important; }",
    scene: "หน้าตา 1280 สว่าง",
    want: "ไม่ล้น",
  },
];
