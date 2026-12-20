/* ปุ่มดึงปกใหม่ บนหัวหน้าตรวจทานปก กับมุมขวาบนของแต่ละการ์ด และแผ่นบอกความคืบหน้าบนรูปของการ์ดที่กำลังดึง (BUGS ข้อ 759 762) */
import Elapsed from "../../components/Elapsed";
import { IcDownload } from "../../components/icons";
import { Keep } from "../../components/ui";
import type { CoverRec } from "../../lib/api";
import type { CoverRefetch, FetchStep } from "./useCoverRefetch";

/** กำลังทำอะไรกับเรื่องนี้ สองบรรทัดเสมอ เช่น กำลังถาม JavDB กับ เว็บที่ 5 จาก 20 (BUGS ข้อ 784) */
export function stepLines(s: FetchStep | null): [string, string] {
  if (s?.source) return [`กำลังถาม ${s.source}`, `เว็บที่ ${s.n} จาก ${s.total}`];
  return s?.total ? ["ถามครบทุกเว็บแล้ว", "กำลังโหลดรูป"] : ["กำลังเริ่ม", "ถามเว็บ"];
}
export const stepText = (s: FetchStep | null): string => stepLines(s).join(" ");

/** ถามจบไปแล้วกี่เว็บ · เว็บที่กำลังถามยังไม่นับ เส้นจึงเต็มเมื่อถามครบจริง */
export const asked = (s: FetchStep | null): number => (s ? (s.source ? s.n - 1 : s.n) : 0);

/** วินาทีต่อเรื่อง คิดจากเวลาจริงครั้งล่าสุดของเรื่องที่เลือก เรื่องที่ยังไม่เคยจดใช้ 30 */
const needText = (recs: CoverRec[]): string => {
  const min = Math.round(recs.reduce((n, r) => n + (r.tookMs || 30000), 0) / 60000);
  if (min < 1) return "ใช้ไม่ถึงนาที";
  return min < 60 ? `ใช้ราว ${min} นาที` : `ใช้ราว ${Math.floor(min / 60)} ชั่วโมง ${min % 60} นาที`;
};

/** ดึงเฉพาะเรื่องที่เลือกไว้ (BUGS ข้อ 783) · ระหว่างดึงกดแล้วเปิดหน้าต่างบอกความคืบหน้า กันที่เท่าข้อความยาวสุด ปุ่มข้าง ๆ ไม่ขยับ */
export function RefetchAll({ recs, r, onStart }: { recs: CoverRec[]; r: CoverRefetch; onStart: () => void }) {
  const at = r.items.filter((x) => x.state !== "wait").length;
  const why = r.running ? undefined : (r.why ?? (recs.length ? undefined : "กดที่การ์ดเพื่อเลือกเรื่องก่อน"));
  return (
    <button
      type="button"
      className={"btn btn-sm " + (why ? "btn-wait" : "btn-ghost")}
      aria-disabled={!!why || undefined}
      title={
        why ??
        (r.running
          ? "เปิดหน้าต่างดูว่าดึงถึงไหน หยุดได้ในนั้น"
          : `ดึงเฉพาะรูปปกของ ${recs.length} เรื่องที่เลือกไว้ ${needText(recs)} ไม่แตะข้อมูลเรื่อง กรอบที่ครอปไว้ไม่หาย`)
      }
      onClick={() => {
        if (why) return;
        if (r.running) r.setOpen(true);
        else {
          void r.start(recs);
          onStart();
        }
      }}
      data-jcov-refetch-all
    >
      <Keep all={["กำลังดึง เรื่องที่ 000 จาก 000", "ดึงปกใหม่ (000) ใช้ราว 0 ชั่วโมง 00 นาที"]} icon={<IcDownload size={14} />}>
        {r.running
          ? `กำลังดึง เรื่องที่ ${at} จาก ${r.items.length}`
          : recs.length
            ? `ดึงปกใหม่ (${recs.length}) ${needText(recs)}`
            : "ดึงปกใหม่"}
      </Keep>
    </button>
  );
}

/** ดึงเรื่องเดียว อยู่แถวเดียวกับรหัส ชิดขวา */
export function RefetchOne({ rec, r }: { rec: CoverRec; r: CoverRefetch }) {
  const mine = r.step?.code === rec.code;
  const why = mine ? undefined : r.running ? `กำลังดึงปก ${r.step?.code ?? ""} อยู่` : r.why;
  return (
    <button
      type="button"
      className={"btn btn-sm jcov-refetch " + (why ? "btn-wait" : "btn-ghost")}
      aria-disabled={!!why || undefined}
      title={why ?? (mine ? "เปิดหน้าต่างดูความคืบหน้า" : "ดึงรูปปกเรื่องนี้ใหม่จากทุกเว็บ ไม่แตะข้อมูลเรื่อง กรอบที่ครอปไว้ไม่หาย")}
      onClick={() => {
        if (why) return;
        if (mine) r.setOpen(true);
        else void r.start([rec]);
      }}
      data-jcov-refetch
    >
      <Keep all={["กำลังดึง…"]} icon={<IcDownload size={13} />}>
        {mine ? "กำลังดึง…" : "ดึงปกใหม่"}
      </Keep>
    </button>
  );
}

/** แผ่นทับรูปของการ์ดที่กำลังดึง บอกเว็บ ลำดับ และเวลา · ทับ ไม่แทรก การ์ดไม่ขยับ */
export function FetchVeil({ code, r }: { code: string; r: CoverRefetch }) {
  const s = r.step;
  if (s?.code !== code) return null;
  return (
    <span className="jcov-veil" role="status" data-jcov-veil>
      <b>{stepText(s)}</b>
      <FetchBar n={asked(s)} total={s.total} />
      <span className="small">
        ผ่านไป <Elapsed t0={s.t0} /> วินาที
      </span>
    </span>
  );
}

/** เส้นเข้มคือที่เสร็จแล้ว รางจางคือทั้งหมด (BUGS ข้อ 765) */
export function FetchBar({ n, total }: { n: number; total: number }) {
  return (
    <span className="cfetch-bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={n}>
      <i style={{ width: `${total ? Math.min(100, (n / total) * 100) : 0}%` }} />
    </span>
  );
}
