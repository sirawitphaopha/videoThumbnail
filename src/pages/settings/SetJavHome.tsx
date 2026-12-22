/* แถวที่เก็บข้อมูลคลังหนังผู้ใหญ่ ปก ข้อมูลแยกเว็บ แคชรูป · เปิดโฟลเดอร์ ย้ายไปไดรฟ์อื่น ย้ายกลับ (BUGS ข้อ 1000 1000.1)
   ที่อยู่เดิมทุกจุดในโปรแกรมใช้ต่อได้หลังย้าย ไม่ต้องเปิดโปรแกรมใหม่ (app/javmeta/home.rs) */
import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import Dialog from "../../components/Dialog";
import InfoTip from "../../components/InfoTip";
import { IbBack, IcClose, IcFolder } from "../../components/icons";
import { javSiteApi, pickFolder, type JavHome, type JavHomeProgress } from "../../lib/api";
import { fmtSize } from "../../lib/format";
import { tip } from "../../lib/tips";
import type { SetOpen } from "./setCtx";
import "../../styles/jav-home.css";

const STEP: Record<JavHomeProgress["phase"], string> = {
  copy: "กำลังคัดลอกไปที่ใหม่",
  check: "กำลังตรวจว่าครบทุกไฟล์",
  switch: "กำลังเปลี่ยนมาใช้ที่ใหม่",
  clean: "กำลังลบของเดิม",
};

export default function SetJavHome({ on, toast }: { on: boolean; toast: SetOpen["toast"] }) {
  const [home, setHome] = useState<JavHome | null>(null);
  const [err, setErr] = useState("");
  const [moving, setMoving] = useState<JavHomeProgress | null>(null);
  const read = () =>
    javSiteApi.home().then(
      (x) => {
        setHome(x);
        setErr("");
      },
      (e) => setErr(String(e)),
    );
  // เข้าหน้านี้ทีไรดูขนาดใหม่ ดึงปกเพิ่มแล้วตัวเลขไม่ค้าง
  useEffect(() => {
    if (on) void read();
  }, [on]);
  useEffect(() => {
    const off = listen<JavHomeProgress>("jav-home-progress", (e) => setMoving((m) => m && e.payload));
    return () => void off.then((f) => f());
  }, []);

  const move = async (dest: string | null) => {
    setMoving({ phase: "copy", done: 0, total: 0 });
    try {
      const left = await javSiteApi.moveHome(dest);
      toast({ kind: left ? "warn" : "ok", title: "ย้ายที่เก็บข้อมูลเรียบร้อย", detail: left ?? undefined });
    } catch (e) {
      toast({ kind: "bad", title: "ย้ายที่เก็บข้อมูลไม่ได้", detail: String(e) });
    }
    setMoving(null);
    await read();
  };
  const pick = async () => {
    const dest = await pickFolder("เลือกที่เก็บข้อมูลคลังหนังผู้ใหญ่");
    if (dest) await move(dest);
  };
  const open = () =>
    void javSiteApi.openDir().catch((e) => toast({ kind: "bad", title: "เปิดโฟลเดอร์ไม่ได้", detail: String(e) }));

  const pct = moving?.total ? Math.floor((moving.done / moving.total) * 100) : 0;
  // เริ่มสลับที่แล้วหยุดกลางทางไม่ได้
  const canStop = moving?.phase === "copy" || moving?.phase === "check";
  return (
    <div className="setrow" data-jav-home={home?.root}>
      <div className="lbl">
        <span>
          ที่เก็บปกและข้อมูลจากเว็บ <InfoTip title="ที่เก็บปกและข้อมูลจากเว็บ" tip={tip("SetJavHome.what")} />
        </span>
        <span className={"small" + (home?.missing || err ? " jhome-bad" : "")}>
          {err
            ? `อ่านที่เก็บไม่ได้ ${err}`
            : !home
              ? "กำลังดูขนาด…"
              : home.missing
                ? `หา ${home.root} ไม่เจอ ต่อไดรฟ์ ${home.drive} แล้วเปิดหน้านี้ใหม่`
                : `${home.root} ใช้ ${fmtSize(home.bytes)} (${home.files.toLocaleString()} ไฟล์) ไดรฟ์ ${home.drive} ว่าง ${fmtSize(home.free)}`}
        </span>
      </div>
      <span className="jhome-acts">
        <button type="button" className="btn btn-sm btn-ghost" onClick={open} data-jav-home-open>
          <IcFolder size={14} />
          เปิดโฟลเดอร์
        </button>
        {home?.outside && !home.missing && (
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            title="ย้ายกลับไปเก็บในโฟลเดอร์ข้อมูลของโปรแกรมที่ไดรฟ์ C"
            onClick={() => void move(null)}
            data-jav-home-back
          >
            <IbBack size={13} />
            ย้ายกลับที่เดิม
          </button>
        )}
        <button
          type="button"
          className={"btn btn-sm " + (!home || home.missing ? "btn-wait" : "btn-main")}
          aria-disabled={!home || home.missing || undefined}
          title={home?.missing ? "ต่อไดรฟ์ที่เก็บข้อมูลก่อน" : "เลือกโฟลเดอร์ใหม่ โปรแกรมย้ายไฟล์ให้ทั้งหมด"}
          onClick={() => home && !home.missing && void pick()}
          data-jav-home-move
        >
          <IcFolder size={14} />
          ย้ายที่เก็บ
        </button>
      </span>
      <Dialog
        open={!!moving}
        kind="work"
        onClose={() => {}}
        title="ย้ายที่เก็บข้อมูล"
        actions={
          <button
            type="button"
            className={"btn btn-sm " + (canStop ? "btn-ghost" : "btn-wait")}
            aria-disabled={!canStop || undefined}
            title={canStop ? "หยุดแล้วลบสำเนาที่คัดลอกไป ของเดิมอยู่ครบ" : "กำลังเปลี่ยนที่เก็บ รอสักครู่"}
            onClick={() => canStop && void javSiteApi.stopHome()}
            data-jav-home-stop
          >
            <IcClose size={12} />
            ยกเลิก
          </button>
        }
      >
        {moving && (
          <div className="jhome-run" data-jav-home-phase={moving.phase}>
            <span>
              {STEP[moving.phase]}
              {canStop && moving.total > 0 && ` ${pct}% (${fmtSize(moving.done)} จาก ${fmtSize(moving.total)})`}
            </span>
            <progress max={100} value={canStop ? pct : 100} />
            <span className="small">ของเดิมไม่ถูกลบจนกว่าที่ใหม่จะครบทุกไฟล์</span>
          </div>
        )}
      </Dialog>
    </div>
  );
}
