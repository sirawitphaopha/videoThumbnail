/* ประวัตินักแสดงในแผงนักแสดง อายุ ส่วนสูง สัดส่วน คัพ จาก minnano-av (BUGS ข้อ 584.94 พี่กันสั่ง "ทำเลย" ต่อจากข้อ 584.80)
   เว็บที่ดึงเรื่องอยู่ไม่มีค่าพวกนี้ · minnano-av กันบอตด้วย Cloudflare ติดด่านแล้วมีปุ่มเปิดเว็บในหน้าต่างเว็บให้ผ่านด่านครั้งหนึ่ง แล้วกดดึงใหม่ */
import { englishReading, judgeName, type NameVerdict } from "../../lib/kana";
import { aliasRomans } from "./JavProfileReview";
import { IbTick, IbTrash, IcClose } from "../../components/icons";
import Dialog from "../../components/Dialog";
import { useEffect, useState } from "react";
import { IcDownload } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import { javApi, type JavMeta } from "../../lib/api";
import { actressIs } from "../../lib/actressAlias";
import { ageOf, fmtBirth, PROFILES_CHANGED, useActressProfiles } from "../../lib/actressProfiles";
import { openProfileReview } from "../../lib/profileReview";
import { readProfile, sendScan } from "../../lib/profileFetch";
import JavMainNames from "./JavMainNames";
import { bloodLabel, periodLabel, periodsOf, zodiacLabel, zodiacOf } from "../../lib/zodiac";


/** ชื่อทุกชื่อของคนนี้ ชื่อญี่ปุ่นก่อน (ค้นแม่นกว่า) แล้วชื่อโรมัน */
export function namesOf(name: string, javMap: Record<string, JavMeta>): string[] {
  const kanji: string[] = [], roman: string[] = [];
  for (const m of Object.values(javMap)) for (const a of m.actresses ?? []) {
    if (!actressIs(a, name)) continue;
    const k = a.kanji?.trim(), r = (a.romaji || a.name || "").trim();
    if (k && !kanji.includes(k)) kanji.push(k);
    if (r && !roman.includes(r)) roman.push(r);
  }
  return [...kanji, ...roman, name].filter((x, i, all) => all.indexOf(x) === i);
}

export default function JavActressProfile(p: { name: string; javMap: Record<string, JavMeta> }) {
  const toast = useToast();
  // ประวัติที่บันทึกไว้ อ่านจากตัวกลาง บันทึกจากหน้าต่างตรวจแล้วขึ้นใหม่เอง (BUGS ข้อ 584.123)
  const all = useActressProfiles();
  const prof = all[p.name.trim()] ?? null;
  // ปุ่มดึงของคนเดียว ขั้นตอนเดียวกับดึงรวม (สแกน ข้ามผลค้นหา) แล้วขึ้นหน้าต่างตรวจทีละคน ไม่เปิดหน้าต่างรวม
  // (BUGS ข้อ 584.210 พี่กัน "ก็ทำให้มันเหมือนกันสิวะ" · 584.210.2 "จะขึ้นหน้าต่างรวใทำไม มันดึงคนเดียว") · เดิมเปิดหน้าเว็บแล้วรอผู้ใช้กดอ่านเอง (ข้อ 584.128)
  const [busy, setBusy] = useState(false);
  const names = namesOf(p.name, p.javMap);
  // ผลตรวจชื่อในคลังเทียบตัวอ่านกับชื่อโรมันของเว็บ ตัวเดียวกับหน้าต่างดึง (ข้อ 584.225 พี่กัน "ใส่เครื่องหมายที่ยืนยันชื่อถูกไหม")
  const verdict = prof?.kana ? judgeName(p.name, prof.kana, prof.roman, aliasRomans(prof)).verdict : null;
  const fetchNow = async () => {
    if (busy) return;
    setBusy(true);
    let keepWeb = false;
    try {
      const s = await readProfile(names[0] ?? p.name, p.name, { i: 1, n: 1 });
      if (s.kind === "profile" && s.profile) openProfileReview(p.name, s.profile);
      else if (s.kind === "many") { keepWeb = true; toast({ kind: "info", title: "เจอหลายคนชื่อคล้ายกัน", detail: `${s.candidates.slice(0, 5).map((c) => c.name).join(", ")} เลือกคนในหน้าต่างเว็บ แล้วกดอ่านประวัตินักแสดงที่แถบบน`, ms: 9000 }); }
      else { keepWeb = true; toast({ kind: "info", title: "ไม่เจอคนนี้บน minnano-av", detail: "ลองค้นชื่ออื่นในหน้าต่างเว็บ แล้วกดอ่านประวัตินักแสดงที่แถบบน", ms: 8000 }); }
    } catch (e) {
      keepWeb = true;
      toast({ kind: "info", title: /Cloudflare|ไม่ใช่หน้า minnano/.test(String(e)) ? "ติดด่านของ minnano-av" : "ดึงประวัติไม่สำเร็จ", detail: /Cloudflare|ไม่ใช่หน้า minnano/.test(String(e)) ? "ผ่านด่านในหน้าต่างเว็บก่อน แล้วกดดึงประวัติอีกครั้ง" : String(e), ms: 8000 });
    } finally {
      sendScan(null);
      // ได้ประวัติแล้วปิดหน้าต่างเว็บเหมือนดึงรวม · ต้องใช้หน้าต่างต่อไม่ปิด (ข้อ 584.195)
      if (!keepWeb) void javApi.webClose().catch(() => {});
      setBusy(false);
    }
  };
  // รูปโปรไฟล์จาก minnano-av เก็บเพิ่มเป็นรูปหนึ่งของคนนี้ ป้ายเว็บ รูปที่ใช้อยู่ไม่เปลี่ยน (BUGS ข้อ 584.103 584.104)
  // เก็บรูปนี้ไปแล้วหรือยัง นับจากไฟล์ในเครื่อง ขึ้นปุ่มเฉพาะตอนยังไม่ได้เก็บ (BUGS ข้อ 584.217 พี่กัน "ถ้าเก็บมาเเล้ว ต้องมีปุ่มนี้ไหม" "ทำมา")
  const [photoTodo, setPhotoTodo] = useState(false);
  useEffect(() => {
    let live = true;
    const url = prof?.photo;
    const check = () => { if (!url) { setPhotoTodo(false); return; } void javApi.actressPhotoPending(p.name, [url]).then((n) => { if (live) setPhotoTodo(n > 0); }).catch(() => { if (live) setPhotoTodo(true); }); };
    check();
    window.addEventListener("jav-actress-photos-changed", check);
    return () => { live = false; window.removeEventListener("jav-actress-photos-changed", check); };
  }, [p.name, prof?.photo]);
  const takePhoto = async () => {
    if (!prof?.photo) return;
    try {
      const got = (await javApi.actressPhotoFetch(p.name, [prof.photo])).all;
      toast({ kind: got.length ? "ok" : "info", title: got.length ? "เก็บรูปจาก minnano-av แล้ว" : "มีรูปนี้อยู่แล้ว", detail: "ดูได้ที่แถบรูปทั้งหมด" });
      window.dispatchEvent(new Event("jav-actress-photos-changed"));
    } catch (e) {
      toast({ kind: "bad", title: "เก็บรูปไม่สำเร็จ", detail: String(e) });
    }
  };

  // ลบประวัติที่บันทึกไว้ ถามก่อนลบ รูปไม่แตะ ดึงใหม่ได้ (BUGS ข้อ 584.235 พี่กัน "ขอปุ่มลบข้อมูลได้")
  const [askDel, setAskDel] = useState(false);
  const removeProf = async () => {
    try {
      await javApi.actressProfileRemove(p.name);
      window.dispatchEvent(new Event(PROFILES_CHANGED));
      toast({ kind: "ok", title: `ลบประวัติของ ${p.name} แล้ว`, detail: "รูปยังอยู่ กดดึงประวัติเพื่อดึงใหม่" });
    } catch (e) {
      toast({ kind: "bad", title: "ลบประวัติไม่สำเร็จ", detail: String(e) });
    }
  };

  const age = prof ? ageOf(prof.birth) : null;
  const size = prof && (prof.bust || prof.waist || prof.hip) ? `B${prof.bust || "-"} W${prof.waist || "-"} H${prof.hip || "-"}` : "";
  // ชื่อเล่น ราศี ช่วงที่เล่นทุกช่วง วันเดบิวต์ ชื่ออื่นพร้อมป้าย (BUGS ข้อ 584.185) · ประวัติเก่าไม่มีช่องเหล่านี้ ใช้ค่าเดิม
  const rows: [string, string][] = prof ? ([
    // ตัวอ่านคานะคู่ตัวอ่านอังกฤษ นามสกุลก่อน (BUGS ข้อ 584.224 พี่กัน "ตัวอ่านอยู่ไหน")
    ["ตัวอ่าน", prof.kana ? `${prof.kana} (${englishReading(prof.kana, p.name, prof.roman)})` : ""],
    // ป้ายผลตรวจชื่อแสดงต่อท้ายแถวตัวอ่าน ด้านล่าง (ข้อ 584.225)
    ["ชื่อเล่น", (prof.nicknames ?? []).join(", ")],
    ["อายุ", age != null ? `${age} ปี (เกิด ${fmtBirth(prof.birth)})` : ""],
    ["ราศี", (() => { const z = zodiacOf(prof); return z ? zodiacLabel(z) : ""; })()],
    ["ส่วนสูง", prof.height ? `${prof.height} ซม.` : ""],
    ["สัดส่วน", size],
    ["คัพ", prof.cup],
    ["กรุ๊ปเลือด", bloodLabel(prof.blood)],
    ["บ้านเกิด", prof.hometown],
    ["สังกัด", prof.agency],
    ["ช่วงที่เล่น", periodLabel(periodsOf(prof))],
    ["เดบิวต์", [prof.debutDate ? fmtBirth(prof.debutDate) : "", prof.debut.replace(/（[^（]*）\s*$/, "")].filter(Boolean).join("  ")],
  ] as [string, string][]).filter(([, v]) => v) : [];

  return (
    <div className="javact-prof" data-jav-act-prof>
      <div className="javact-photos-h">
        {/* หัวเขียนแค่ประวัติ ชื่ออยู่ในแถวตัวอ่านแล้ว (BUGS ข้อ 584.226 พี่กัน "งั้นตรงนี้ก็เขียนว่าประวัติเฉยๆ" · เดิมใส่ชื่อตามข้อ 584.214) */}
        <span>ประวัติ</span>
        <span style={{ flex: 1 }} />
        <button type="button" className={"btn btn-sm " + (busy ? "btn-wait jav-scan-btn" : "btn-ghost")}
          title={busy ? "กำลังดึงประวัติ รอให้เสร็จก่อน" : `ดึงประวัติของคนนี้จาก minnano-av ค้นด้วย ${names[0] ?? p.name} ขึ้นให้เลือกก่อนบันทึก`} onClick={() => void fetchNow()} aria-disabled={busy || undefined} data-jav-act-prof-fetch>
          <IcDownload size={13} />{busy ? "กำลังดึง" : prof ? "ดึงใหม่" : "ดึงประวัติ"}
        </button>
        {prof && (
          <button type="button" className={"btn btn-sm " + (busy ? "btn-wait" : "btn-ghost")} aria-disabled={busy || undefined}
            title={busy ? "กำลังดึงประวัติ รอให้เสร็จก่อน" : "ลบประวัติที่บันทึกไว้ของคนนี้ รูปไม่หาย ดึงใหม่ได้"} onClick={() => { if (!busy) setAskDel(true); }} data-jav-act-prof-del>
            <IbTrash size={13} />ลบข้อมูล
          </button>
        )}
      </div>
      <Dialog open={askDel} onClose={() => setAskDel(false)} title="ลบประวัติของนักแสดงคนนี้ไหม" splitActions width={380}
        actions={<><button type="button" className="btn btn-danger btn-sm" onClick={() => { setAskDel(false); void removeProf(); }} data-jav-act-prof-del-yes><IbTrash size={13} />ลบประวัติ</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setAskDel(false)}><IcClose size={12} />ยกเลิก</button></>}>
        <div style={{ fontSize: 13.5, textAlign: "left" }}>ประวัติที่บันทึกไว้ของ {p.name} จะหายทั้งหมด รูปที่เก็บไว้ไม่หาย กดดึงประวัติเพื่อดึงใหม่ได้</div>
      </Dialog>
      {prof ? (
        <div className="javact-prof-grid">
          {/* แถวประวัติอยู่ในกรอบ ปุ่มเก็บรูปอยู่นอกกรอบ (BUGS ข้อ 584.215 พี่กัน "ใส่กรอบ") */}
          {rows.length > 0 && <div className="javact-prof-box" data-jav-act-prof-box>{rows.map(([k, v]) => <div key={k} className="javact-prof-row"><span>{k}</span><b>{v}{k === "ตัวอ่าน" && verdict && <NameMark v={verdict} />}</b></div>)}</div>}
          {prof.photo && photoTodo && (
            <button type="button" className="btn btn-ghost btn-sm" style={{ justifySelf: "start", marginTop: 4 }} title="เก็บรูปโปรไฟล์จาก minnano-av เป็นรูปหนึ่งของนักแสดงคนนี้" onClick={() => void takePhoto()} data-jav-act-prof-photo>
              <IcDownload size={13} />เก็บรูปจาก minnano-av
            </button>
          )}
          {!rows.length && <div className="small" style={{ color: "var(--txt3)" }}>หน้าเว็บของคนนี้ยังไม่มีข้อมูลรูปร่าง</div>}
        </div>
      ) : (
        <div className="small" style={{ color: "var(--txt3)" }}>ยังไม่ได้ดึง กดดึงประวัติเพื่อดูอายุ ส่วนสูง สัดส่วน คัพ</div>
      )}
      {/* ชื่ออื่นทุกชื่อ แต่ละชื่อตั้งเป็นชื่อหลักได้ (BUGS ข้อ 584.188) */}
      <JavMainNames name={p.name} prof={prof} javMap={p.javMap} />
    </div>
  );
}

/** ป้ายผลตรวจชื่อต่อท้ายตัวอ่าน เขียวมีเครื่องหมายถูกเมื่อตรง ส้มเมื่อต้องดู (BUGS ข้อ 584.225) */
const MARK: Record<NameVerdict, string> = { ok: "ชื่อถูก", alias: "ชื่อเก่าของคนนี้", swapped: "ลำดับชื่อสลับ", spelling: "สะกดต่างจากตัวอ่าน", unsplit: "ชื่อติดกัน", unknown: "" };
function NameMark({ v }: { v: NameVerdict }) {
  if (!MARK[v]) return null;
  const sure = v === "ok" || v === "alias";
  return <span className={"jav-namemark " + (sure ? "sure" : "check")} data-jav-namemark={v}>{sure && <IbTick size={11} />}{MARK[v]}</span>;
}
