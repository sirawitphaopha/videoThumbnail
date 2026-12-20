/* แถวเครื่องมือของเรื่องในหน้าต่างเว็บ ใต้ช่องลิงก์ อ่านทั้งหน้า ลากกรอบเลือกส่วน แล้วเลือกว่าข้อความในกรอบเป็นช่องไหน
   (BUGS ข้อ 584.12 พี่กัน "เราต้องเลื่อนเว็บไปทางนึงเพื่อกดปุ่มอ่านทั้งเว็บ … ปุ่มเครื่องมือมันควรอยุ่ในเว็บ")
   สูง 42 จุด รวมอยู่ใน BAR_H 120 ของ BrowserBar.tsx กับ browser.rs · ส่งคำสั่งด้วยเหตุการณ์ หน้าต่างโปรแกรมทำงานจริง (src/lib/webTools.ts) */
import JavCode from "../components/JavCode";
import { useEffect, useState } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import { IbCrop, IbTick, IcClose } from "../components/icons";
import { EV_BULK_SCAN, EV_BULK_SCAN_HELLO, EV_PROFILE_READ, type BulkScan } from "../lib/profileReview";
import {
  EV_TOOLS_DO,
  EV_TOOLS_HELLO,
  EV_TOOLS_STATE,
  type PickKind,
  type WebToolsDo,
  type WebToolsState,
} from "../lib/webTools";

const send = (d: WebToolsDo) => {
  void emit(EV_TOOLS_DO, d);
};
const KINDS: [PickKind, string][] = [
  ["actresses", "ใส่เป็นนักแสดง"],
  ["title", "ใส่เป็นชื่อเรื่อง"],
  ["studio", "ใส่เป็นค่าย"],
  ["cover", "ใส่เป็นลิงก์ปก"],
];

// แท็บที่เปิดหน้า minnano-av มีปุ่มอ่านประวัตินักแสดง ส่งไปหน้าต่างโปรแกรมขึ้นหน้าต่างให้อ่านและเลือกก่อนบันทึก
// (BUGS ข้อ 584.122 พี่กัน "เอาปุ่มอ่านชข้อมูลจากเว็บ ไปไว้ที่เว็บด้วยสิ" · 584.123)
function ProfileBtn() {
  return (
    <button
      type="button"
      className="btn btn-sm btn-main"
      title="อ่านประวัตินักแสดงจากหน้านี้ ขึ้นหน้าต่างในโปรแกรมให้อ่านและเลือกช่องก่อนบันทึก"
      onClick={() => {
        void emit(EV_PROFILE_READ, {});
      }}
      data-web-profile-read
    >
      <IbTick size={13} />
      อ่านประวัตินักแสดง
    </button>
  );
}

/** แถวสแกนระหว่างดึงประวัติหลายคน แสงชมพูกวาดผ่านแถบ กับแถบความคืบหน้า (BUGS ข้อ 584.201 พี่กัน "จะทำแบบเเสกนก็ได้นะ สวยๆ") */
function ScanRow({ s }: { s: NonNullable<BulkScan> }) {
  return (
    <div className="bbar-tools bbar-scan" role="status" data-web-scan={s.step}>
      <span className="bbar-scan-sweep" aria-hidden />
      <span className="bbar-scan-dot" aria-hidden />
      <span className="bbar-scan-t">
        {s.step === "open" ? "กำลังเปิดหน้าของ" : "กำลังอ่านประวัติ"} <b>{s.name}</b>
      </span>
      <span className="bbar-scan-n">
        {s.i} จาก {s.n}
      </span>
      <span className="bbar-scan-bar" aria-hidden>
        <span style={{ width: `${Math.round(((s.i - (s.step === "open" ? 1 : 0.5)) / Math.max(1, s.n)) * 100)}%` }} />
      </span>
    </div>
  );
}

export default function WebTools(p: { url: string }) {
  const [scan, setScan] = useState<BulkScan>(null);
  useEffect(() => {
    const un = listen<BulkScan>(EV_BULK_SCAN, (e) => setScan(e.payload));
    // แถบเปิดทีหลังข้อความแรก ถามสถานะ หน้าต่างดึงประวัติตอบกลับ
    void un.then(() => emit(EV_BULK_SCAN_HELLO, {}));
    return () => {
      void un.then((f) => f());
    };
  }, []);
  const isProfile = /minnano-av\.com/i.test(p.url);
  const [st, setSt] = useState<WebToolsState>(null);
  useEffect(() => {
    const un = listen<WebToolsState>(EV_TOOLS_STATE, (e) => setSt(e.payload));
    // ถามสถานะตอนแถบเพิ่งเปิด หน้าต่างโปรแกรมตอบกลับ (หน้าต่างเว็บเปิดทีหลังเหตุการณ์แรก)
    void un.then(() => emit(EV_TOOLS_HELLO, {}));
    return () => {
      void un.then((f) => f());
    };
  }, []);

  if (scan) return <ScanRow s={scan} />;
  if (!st || isProfile) {
    return (
      <div className="bbar-tools" data-web-tools>
        {isProfile ? (
          <ProfileBtn />
        ) : (
          <span className="bbar-tools-idle">
            เปิดจากเรื่องในชั้นวางหรือหน้าต่างดึงข้อมูล ปุ่มอ่านข้อมูลของเรื่องจึงขึ้นตรงนี้ หน้าประวัตินักแสดงของ minnano-av มีปุ่มอ่านประวัติ
          </span>
        )}
      </div>
    );
  }
  const wait = st.busy ? "กำลังทำงาน รอให้เสร็จก่อน" : undefined;
  return (
    <div className="bbar-tools" data-web-tools={st.code}>
      <span className="bbar-tools-code" title="เรื่องที่ข้อมูลจะบันทึกลง">
        <JavCode>{st.code}</JavCode>
      </span>
      {st.pick ? (
        <>
          {/* ลากกรอบแล้ว ข้อความในกรอบกับปุ่มเลือกช่องแทนที่ปุ่มเดิม */}
          <span className="bbar-tools-pick" title={st.pick.text || st.pick.imageUrl} data-web-pick>
            {st.pick.text || st.pick.imageUrl || "ไม่มีข้อความในกรอบ"}
          </span>
          {KINDS.filter(([k]) =>
            k === "cover" ? !!st.pick?.imageUrl : !!(st.pick?.text || st.pick?.links.length),
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              className={"btn btn-sm " + (st.busy ? "btn-wait" : "btn-ghost")}
              aria-disabled={st.busy || undefined}
              title={wait}
              onClick={() => {
                if (!st.busy) send({ action: "apply", kind: k });
              }}
              data-web-apply={k}
            >
              <IbTick size={13} />
              {label}
            </button>
          ))}
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            title="ทิ้งข้อความในกรอบนี้"
            onClick={() => send({ action: "dropPick" })}
            data-web-pick-drop
          >
            <IcClose size={12} />
            ยกเลิก
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            className={"btn btn-sm " + (st.busy ? "btn-wait" : "btn-main")}
            aria-disabled={st.busy || undefined}
            title={wait ?? "อ่านหน้าเว็บที่เปิดอยู่ แล้วให้เลือกช่องก่อนบันทึก"}
            onClick={() => {
              if (!st.busy) send({ action: "grab" });
            }}
            data-web-grab
          >
            <IbTick size={13} />
            {st.busy ? "กำลังอ่าน…" : "อ่านทั้งหน้า"}
          </button>
          <button
            type="button"
            className={"btn btn-sm " + (st.busy ? "btn-wait" : "btn-ghost")}
            aria-disabled={st.busy || undefined}
            title={wait ?? (st.sniping ? "กดอีกครั้งเพื่อเลิกรอ" : "ลากคลุมเฉพาะส่วนบนหน้าเว็บ เช่นชื่อนักแสดง")}
            onClick={() => {
              if (!st.busy) send({ action: "region" });
            }}
            data-web-region
          >
            <IbCrop size={13} />
            {st.sniping ? "ลากกรอบบนหน้าเว็บได้เลย กดเพื่อเลิกรอ" : "ลากกรอบเลือกส่วน"}
          </button>
        </>
      )}
      {st.msg && (
        <span className={"bbar-tools-msg " + st.msg.kind} role="status" title={st.msg.text} data-web-msg>
          {st.msg.text}
        </span>
      )}
    </div>
  );
}
