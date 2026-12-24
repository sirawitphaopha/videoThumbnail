/* ข้อความสรุปจำนวนไฟล์ไว้คัดลอกไปคุยต่อ แบบเดียวกับหน้าบรรทัด (BUGS ข้อ 166 1178) ฟังก์ชันล้วน ไม่เกี่ยวหน้าจอ */
import { fmt, versionRows } from "../lineCalc";
import { shownVer, type LineStats } from "../lineData";
import { thFull } from "../lineText";
import type { CopyPart } from "../LineCopyDialog";
import { fmtSize, kindRows, picked, sumAt, valueOf, type FileFilter, type FileStats } from "./fileCalc";
import type { View } from "./fileKinds";

type PartId = "total" | "role" | "lang" | "ext" | "versions" | "ratio";
export const FILE_PARTS: readonly CopyPart<PartId>[] = [
  { id: "total", label: "รวมทั้งโปรเจกต์" },
  { id: "role", label: "แยกตามหน้าที่" },
  { id: "lang", label: "แยกตามภาษา" },
  { id: "ext", label: "แยกตามนามสกุล" },
  { id: "versions", label: "ทุกรุ่น" },
  { id: "ratio", label: "บรรทัดต่อไฟล์ของทุกรุ่น", title: "ใส่บรรทัดเฉลี่ยต่อไฟล์ต่อท้ายแต่ละรุ่น" },
];
export const FILE_PICKS: Record<PartId, boolean> = {
  total: true,
  role: true,
  lang: false,
  ext: true,
  versions: true,
  ratio: true,
};

const ALL: FileFilter = { preset: "all", view: "role", metric: "files", off: { role: [], lang: [], ext: [] } };
const TITLE: Record<View, string> = { role: "หน้าที่", lang: "ภาษา", ext: "นามสกุล" };

export function fileText(st: LineStats, fs: FileStats, pick: Record<PartId, boolean>): string {
  const last = st.points.length;
  const ids = picked(fs, ALL),
    code = picked(fs, ALL, "ratio");
  const ratio = (at: number) => Math.round(valueOf(sumAt(fs, at, code), "ratio") ?? 0);
  const out = [`จำนวนไฟล์ของโปรเจกต์ Medikammer (นับเมื่อ ${thFull(st.now?.d ?? st.points[last - 1].d)})`];
  if (pick.total) {
    const [files, bytes] = sumAt(fs, last, ids),
      c = sumAt(fs, last, code);
    out.push("", `รวม ${fmt(files)} ไฟล์ ขนาด ${fmtSize(bytes)}`);
    out.push(`เป็นไฟล์โค้ด ${fmt(c[0])} ไฟล์ เฉลี่ยไฟล์ละ ${fmt(ratio(last))} บรรทัด`);
  }
  for (const view of ["role", "lang", "ext"] as const) {
    if (!pick[view]) continue;
    out.push("", `แยกตาม${TITLE[view]}`);
    kindRows(fs, { ...ALL, view }, last, false).forEach((r, i) =>
      out.push(`${i + 1}. ${r.name} ${fmt(r.now[0])} ไฟล์ ขนาด ${fmtSize(r.now[1])}`),
    );
  }
  if (pick.versions) {
    out.push("", "จำนวนไฟล์ในแต่ละรุ่น");
    for (const r of versionRows(st).reverse()) {
      if (r.now) continue;
      const at = r.i ?? 0,
        start = r.first ? " เริ่มโปรเจกต์" : "";
      const tail = pick.ratio ? ` เฉลี่ย ${fmt(ratio(at))} บรรทัดต่อไฟล์` : "";
      out.push(`${shownVer(r.label)} (${thFull(r.date)}${start}) ${fmt(sumAt(fs, at, ids)[0])} ไฟล์${tail}`);
    }
  }
  return out.join("\n");
}
