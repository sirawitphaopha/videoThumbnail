// คำสั่งของชั้นไฟล์ที่แปลงใน Rust จำลอง venc_shelf_* กับ venc_covers_full_* และเหตุการณ์ venc-shelf (BUGS ข้อ 1105 · ข้อตกลง 1.5 หัวข้อ 1)
// รันในหน้าเว็บหลัง simShelfItems ห้ามอ้างของข้างนอก · จดลง sessionStorage แทน encodes.json โหลดหน้าใหม่จึงเท่ากับปิดแล้วเปิดโปรแกรม
export function simShelf(S) {
  const KEPT = "enc-sim-shelf";
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let list = [],
    covers = { ...S.coversFull },
    told = false;

  const keep = () => sessionStorage.setItem(KEPT, JSON.stringify({ list, inside: [...S.shelfInside], covers }));
  /** บอกหน้าจอหนึ่งครั้งต่อหนึ่งรอบ แม้เปลี่ยนหลายเรื่องพร้อมกัน */
  const changed = () => {
    keep();
    if (told) return;
    told = true;
    queueMicrotask(() => {
      told = false;
      window.__emit("venc-shelf", null);
    });
  };
  /** วางรายการใหม่ทั้งก้อนโดยไม่โหลดหน้า เช่น S.shelfLoad(S.shelfMany(1000)) */
  S.shelfLoad = (seeds) => {
    S.shelfInside.clear();
    list = seeds.map(S.shelfItem);
    changed();
    readShelf();
    wake();
  };
  /** ไดรฟ์ที่ตอบช้าตอบแล้ว ไฟล์อยู่ครบ บอกหน้าจอให้อ่านใหม่ · ปกติเกิดเองหลัง wakeMs */
  S.shelfWake = () => {
    const slow = list.filter((x) => x.away === "slow");
    for (const x of slow) Object.assign(x, { here: true, away: "" });
    if (slow.length) changed();
  };
  const wake = () => setTimeout(S.shelfWake, S.wakeMs);
  S.shelfList = () => list;

  const byId = (id) => {
    const item = list.find((x) => x.id === id);
    if (!item) throw S.fail("missing", "ไม่เจอรายการนี้แล้ว", ["รายการอาจถูกเอาออกไปก่อนหน้านี้"]);
    return item;
  };
  /** ทำทีละเรื่อง คืนเรื่องที่ไม่ได้ทำพร้อมเหตุผล ว่างคือทำครบ */
  const each = (ids, refuse, run) => {
    const left = [];
    for (const item of ids.map(byId)) {
      const why = S.shelfRefuse[item.id] ?? refuse(item);
      if (why) left.push({ id: item.id, title: item.title, why });
      else run(item);
    }
    return left;
  };
  const absent = (x) =>
    x.here
      ? null
      : x.away === "gone"
        ? "หาไฟล์ที่แปลงไม่เจอ อาจถูกย้าย เปลี่ยนชื่อ หรือลบไปแล้ว"
        : "หาไฟล์ที่แปลงไม่เจอ ไดรฟ์อาจไม่ได้ต่ออยู่";

  // ---------- ชั้นหนัง
  /** เรื่องบนชั้นหนังที่มาจากไฟล์ที่แปลง ป้าย encode ตรงกับ EncodeTag ใน app/library/encoded.rs */
  const onShelf = (x, like) => ({
    ...structuredClone(like),
    id: `lib-${x.id}`,
    path: x.path,
    root: x.adult ? "D:\\ผู้ใหญ่" : "D:\\หนัง",
    name: x.title,
    ext: x.path.split(".").pop(),
    size: x.size,
    videoShort: S.table.codecs.find((c) => c.id === S.shelfInside.get(x.id).spec.video.encoder).format,
    duration: x.duration,
    hasCover: !!x.cover,
    thumb: x.cover,
    coverAspect: x.coverAspect,
    linked: [],
    missing: !x.here,
    encode: { id: x.id, again: x.times, line: x.line, adult: x.adult },
  });
  const library = async () => {
    const was = await S.base("get_library", {});
    return { ...was, movies: [...was.movies, ...list.filter((x) => x.onShelf).map((x) => onShelf(x, was.movies[0]))] };
  };
  /** สั่งอ่านชั้น หนังขึ้นหรือลงหลังอ่านเสร็จ ไม่ใช่ทันที */
  async function readShelf() {
    window.__emit("scan-started", null);
    await wait(S.scanMs);
    window.__emit("scan-finished", structuredClone(await library()));
  }

  /** เอารายการออก อยู่บนชั้นก็เอาลงให้ด้วย */
  const remove = (ids, refuse, before) => {
    const gone = [],
      left = each(ids, refuse, (x) => {
        before(x);
        gone.push(x);
      });
    list = list.filter((x) => !gone.includes(x));
    changed();
    if (gone.some((x) => x.onShelf)) void readShelf();
    return left;
  };
  const commands = {
    venc_shelf: async ({ adult }) => {
      await wait(S.shelfMs);
      while (S.shelfHold) await wait(20);
      if (S.shelfBroken) return { items: [], broken: S.shelfBroken };
      return { items: list.filter((x) => x.adult === !!adult).toSorted((a, b) => b.at - a.at), broken: null };
    },
    venc_shelf_more: async ({ id }) => {
      await wait(S.moreWaits.shift() ?? S.moreMs);
      return S.shelfMoreOf(byId(id));
    },
    venc_shelf_put: ({ ids, on }) => {
      const left = each(
        ids,
        (x) => (on ? absent(x) : null),
        (x) => (x.onShelf = !!on),
      );
      changed();
      void readShelf();
      return left;
    },
    venc_shelf_forget: ({ ids }) =>
      remove(
        ids,
        () => null,
        () => {},
      ),
    venc_shelf_trash: ({ ids }) => remove(ids, absent, (x) => S.trash.push(x.path)),
    venc_covers_full: () => covers,
    // ลบทั้งหมดแล้วปิดตัวเก็บด้วย ไม่งั้นเปิดครั้งหน้าเก็บกลับมาเต็ม
    venc_covers_full_clear: ({ unused }) => {
      const gone = unused ? S.coversUnused : covers;
      covers = {
        ...covers,
        count: covers.count - gone.count,
        bytes: covers.bytes - gone.bytes,
        left: covers.left + (unused ? 0 : covers.count - S.coversUnused.count),
        on: covers.on && !!unused,
      };
      S.coversUnused = { count: 0, bytes: 0 };
      keep();
      return covers;
    },
    venc_covers_full_run: ({ on }) => {
      covers = { ...covers, on: !!on };
      keep();
      return covers;
    },
  };
  for (const [name, run] of Object.entries(commands))
    S.commands[name] = async (a = {}) => {
      if (S.fails[name]) throw S.fails[name];
      return run(a);
    };
  S.commands.get_library = library;

  const kept = JSON.parse(sessionStorage.getItem(KEPT) ?? "null");
  if (kept) {
    list = kept.list;
    covers = kept.covers;
    for (const [id, more] of kept.inside) S.shelfInside.set(id, more);
  } else list = (S.shelf ?? S.shelfKinds()).map(S.shelfItem);
  wake();
}
