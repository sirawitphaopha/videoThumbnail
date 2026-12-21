// ที่เก็บผลของต้นแบบข้อ 720 · เว็บละไฟล์ เรื่องละบรรทัด ใช้กับคลังพันเรื่องได้โดยไม่ต้องสร้างโฟลเดอร์ทีละเรื่อง (BUGS ข้อ 931.5)
//   ข้อมูล/<เว็บ>.jsonl  บรรทัดละเรื่อง { code, ...ข้อมูลหนังแบบโปรแกรม }
//   ดิบ/<เว็บ>.jsonl     บรรทัดละเรื่อง { code, ext, raw } ที่เว็บตอบมาตรงตัว
//   วิธีดึง/<เว็บ>.jsonl  บรรทัดละเรื่อง { code, ok, via, id, tried:[{ url, sent, status }], at } ส่งรหัสแบบไหนไปที่ไหน ได้ด้วยวิธีไหน
//   รูป/<เว็บ>/<รหัส>.<ชนิด>  ปกตามที่เว็บส่งมา นามสกุลตามชนิดที่อ่านจากหัวไฟล์ ไม่แปลง
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** ชนิดรูปจากหัวไฟล์ · ไม่รู้จักคืน bin */
export const imageExt = (buf) => {
  if (buf[0] === 0xff && buf[1] === 0xd8) return "jpg";
  if (buf[0] === 0x89 && buf.toString("latin1", 1, 4) === "PNG") return "png";
  if (buf.toString("latin1", 0, 4) === "RIFF" && buf.toString("latin1", 8, 12) === "WEBP") return "webp";
  if (buf.toString("latin1", 0, 3) === "GIF") return "gif";
  if (buf.toString("latin1", 4, 8) === "ftyp") return "avif";
  return "bin";
};

/** เปิดที่เก็บของโฟลเดอร์ผลหนึ่งโฟลเดอร์ · อ่านไฟล์ของเว็บเข้าหน่วยความจำครั้งแรกที่ใช้ เขียนกลับทั้งไฟล์ทุกครั้งที่เปลี่ยน */
export function openStore(dir) {
  const cache = new Map();
  const load = (layer, site) => {
    const key = `${layer}/${site}`;
    if (!cache.has(key)) {
      const f = join(dir, layer, `${site}.jsonl`);
      const rows = new Map();
      if (existsSync(f))
        for (const line of readFileSync(f, "utf8").split("\n"))
          if (line.trim()) {
            const o = JSON.parse(line);
            rows.set(o.code, o);
          }
      cache.set(key, rows);
    }
    return cache.get(key);
  };
  const save = (layer, site) => {
    mkdirSync(join(dir, layer), { recursive: true });
    const rows = [...load(layer, site).values()].sort((a, b) => a.code.localeCompare(b.code));
    writeFileSync(join(dir, layer, `${site}.jsonl`), rows.map((o) => JSON.stringify(o)).join("\n") + "\n");
  };
  const coverDir = (site) => join(dir, "รูป", site);
  return {
    /** ข้อมูลของเรื่องจากเว็บนั้น ไม่มีคืน null */
    meta(site, code) {
      return load("ข้อมูล", site).get(code) ?? null;
    },
    putMeta(site, code, meta) {
      load("ข้อมูล", site).set(code, { ...meta, code });
      save("ข้อมูล", site);
    },
    putRaw(site, code, ext, raw) {
      load("ดิบ", site).set(code, { code, ext, raw: String(raw) });
      save("ดิบ", site);
    },
    /** วิธีดึงของเรื่องนั้นจากเว็บนั้น ทั้งที่ได้และไม่ได้ · วิธีดึง/<เว็บ>.jsonl (BUGS ข้อ 931.6) */
    putHow(site, code, how) {
      load("วิธีดึง", site).set(code, { code, ...how });
      save("วิธีดึง", site);
    },
    how(site, code) {
      return load("วิธีดึง", site).get(code) ?? null;
    },
    raw(site, code) {
      return load("ดิบ", site).get(code) ?? null;
    },
    /** เว็บที่มีข้อมูลอยู่แล้ว */
    sites() {
      const d = join(dir, "ข้อมูล");
      return existsSync(d)
        ? readdirSync(d)
            .filter((f) => f.endsWith(".jsonl"))
            .map((f) => f.slice(0, -6))
        : [];
    },
    /** รหัสทุกเรื่องที่มีในเว็บไหนก็ได้ */
    codes() {
      const s = new Set();
      for (const site of this.sites()) for (const c of load("ข้อมูล", site).keys()) s.add(c);
      return [...s].sort();
    },
    /** เก็บปกตามที่เว็บส่งมา คืนที่อยู่ไฟล์ */
    putCover(site, code, buf) {
      mkdirSync(coverDir(site), { recursive: true });
      const f = join(coverDir(site), `${code}.${imageExt(buf)}`);
      writeFileSync(f, buf);
      return f;
    },
    /** ปกที่เก็บไว้ ไม่มีคืน null */
    cover(site, code) {
      const d = coverDir(site);
      if (!existsSync(d)) return null;
      const f = readdirSync(d).find((x) => x.startsWith(`${code}.`));
      return f ? join(d, f) : null;
    },
  };
}
