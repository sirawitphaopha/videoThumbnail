/* ข้อความสรุปจำนวนบรรทัดไว้คัดลอกไปคุยต่อ (BUGS ข้อ 166) ฟังก์ชันล้วน ไม่เกี่ยวหน้าจอ
   พี่กันสั่ง 29 พ.ย. 2569 ให้หัวข้อบรรทัดโค้ดมีหน้าต่างข้อความแบบ MediaInfo พร้อมช่องติ๊กเลือกว่าจะคัดลอกส่วนไหน
   รูปแบบเดียวกับที่แคลร์เขียนให้ในแชท ทุกบรรทัดเป็นประโยคอ่านจบในตัว ไม่มีจุดกลางคั่นวลี */
import { KIND_NAMES, shownVer, type Group, type LineStats, type Point } from "./lineData";
import { cntOf, filesOf, fmt, kindsOf, totalOf, versionRows, type Filter } from "./lineCalc";

/** ส่วนที่ติ๊กเลือกได้ เรียงตามลำดับในข้อความ */
export const PARTS = [
  { id: "total", label: "รวมทั้งโปรเจกต์" },
  { id: "live", label: "ตัวโปรแกรมจริงแยกกลุ่ม" },
  { id: "dev", label: "งานเบื้องหลังแยกกลุ่ม" },
  { id: "kinds", label: "แยกชนิดบรรทัด", title: "บอก Code, Comment และบรรทัดว่างแยกกัน" },
  { id: "versions", label: "ทุกรุ่น" },
  { id: "growth", label: "เพิ่มจากรุ่นก่อน" },
  { id: "commits", label: "จำนวน commit กับจำนวนวัน" },
] as const;
export type PartId = (typeof PARTS)[number]["id"];
export type Picks = Record<PartId, boolean>;
export const ALL_PICKS: Picks = {
  total: true,
  live: true,
  dev: true,
  kinds: true,
  versions: true,
  growth: false,
  commits: true,
};

const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
/** วันที่แบบไทยเต็ม 29 พ.ย. 2569 */
export const thFull = (d: string) => {
  const [y, m, day] = d.slice(0, 10).split("-").map(Number);
  return `${day} ${MONTHS[m - 1] ?? ""} ${y + 543}`;
};
const ALL_KINDS: Filter["kinds"] = [true, true, true];

/** หนึ่งบรรทัดของกลุ่ม · บอกจำนวน Code เฉพาะกลุ่มที่เป็นโค้ด */
function groupLine(i: number, g: Group, n: Point["n"], kinds: boolean) {
  const c = n[g.id];
  if (!c) return null;
  const tot = c[0] + c[1] + c[2];
  return `${i}. ${g.name} ${fmt(tot)} บรรทัด ${fmt(c[3])} ไฟล์${kinds && g.code ? ` (${KIND_NAMES[0]} ${fmt(c[0])})` : ""}`;
}

export function lineText(st: LineStats, pick: Picks): string {
  const rows = versionRows(st);
  const cur = rows[0];
  if (!cur) return "";
  const all = st.groups.map((g) => g.id);
  const live = st.groups.filter((g) => g.live && g.code),
    text = st.groups.filter((g) => g.live && !g.code),
    dev = st.groups.filter((g) => !g.live);
  const sum = (ids: Group[]) => totalOf(cur.n, { groups: ids.map((g) => g.id), kinds: ALL_KINDS });
  const kindsTxt = (ids: Group[]) => {
    const k = kindsOf(
      cur.n,
      ids.map((g) => g.id),
    );
    return `${KIND_NAMES[0]} ${fmt(k[0])} ${KIND_NAMES[1]} ${fmt(k[1])} ${KIND_NAMES[2]} ${fmt(k[2])}`;
  };
  const vers = rows.filter((r) => !r.now && !r.first);
  const head = cur.now
    ? vers[0]
      ? `รุ่น ${shownVer(vers[0].label)} กับงานที่ยังไม่ขึ้นรุ่น`
      : "งานในเครื่องตอนนี้"
    : `รุ่น ${shownVer(cur.label)}`;
  const out: string[] = [`จำนวนบรรทัดโค้ดของโปรแกรม Medikammer (นับเมื่อ ${thFull(cur.date)} ที่${head})`];
  const block = (lines: (string | null)[]) => {
    const l = lines.filter((x): x is string => !!x);
    if (l.length) out.push("", ...l);
  };
  let no = 0;
  if (pick.total)
    block([
      `รวมทั้งโปรเจกต์ ${fmt(sum(st.groups))} บรรทัด ใน ${fmt(filesOf(cur.n, all))} ไฟล์`,
      pick.kinds
        ? (() => {
            const k = kindsOf(cur.n, all);
            return `แบ่งเป็น ${KIND_NAMES[0]} ${fmt(k[0])} บรรทัด ${KIND_NAMES[1]} ${fmt(k[1])} บรรทัด และ${KIND_NAMES[2]} ${fmt(k[2])} บรรทัด`;
          })()
        : null,
    ]);
  if (pick.live)
    block([
      `ส่วนที่เป็นตัวโปรแกรมจริง ${fmt(sum(live))} บรรทัด ใน ${fmt(
        filesOf(
          cur.n,
          live.map((g) => g.id),
        ),
      )} ไฟล์${pick.kinds ? ` (${kindsTxt(live)})` : ""}`,
      ...live.map((g) => groupLine(++no, g, cur.n, pick.kinds)),
    ]);
  if (pick.live && text.length)
    block(["ส่วนที่เป็นข้อความในโปรแกรม ไม่นับเป็นโค้ด", ...text.map((g) => groupLine(++no, g, cur.n, false))]);
  if (pick.dev)
    block([
      `ส่วนที่ไม่ได้ติดไปกับตัวโปรแกรม ${fmt(sum(dev))} บรรทัด ใน ${fmt(
        filesOf(
          cur.n,
          dev.map((g) => g.id),
        ),
      )} ไฟล์`,
      ...dev.map((g) => groupLine(++no, g, cur.n, pick.kinds)),
    ]);
  if (pick.versions) {
    const liveF: Filter = { groups: live.map((g) => g.id), kinds: [true, false, false] };
    const list = rows.filter((r) => !r.now).reverse();
    block([
      `บรรทัดรวมทั้งโปรเจกต์${pick.kinds ? " กับ Code ของตัวโปรแกรม" : ""} ในแต่ละรุ่น`,
      ...list.map((r, i) => {
        const t = totalOf(r.n, { groups: all, kinds: ALL_KINDS });
        const prev = list[i - 1] ? totalOf(list[i - 1].n, { groups: all, kinds: ALL_KINDS }) : null;
        const g = pick.growth && prev != null ? ` เพิ่ม ${fmt(t - prev)}` : "";
        return `${shownVer(r.label)} (${thFull(r.date)}${r.first ? " เริ่มโปรเจกต์" : ""}) รวม ${fmt(t)}${g}${pick.kinds ? ` Code ${fmt(liveF.groups.reduce((s, id) => s + cntOf(r.n[id], liveF), 0))}` : ""}`;
      }),
    ]);
  }
  if (pick.commits && st.points.length) {
    const first = st.points[0].d.slice(0, 10),
      last = cur.date;
    const days = Math.round((Date.parse(last) - Date.parse(first)) / 86400000) + 1;
    block([`ทั้งหมด ${fmt(st.points.length)} commit ใน ${fmt(days)} วัน (${thFull(first)} ถึง ${thFull(last)})`]);
  }
  return out.join("\n");
}
