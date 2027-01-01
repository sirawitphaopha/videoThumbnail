/* แถวที่เก็บข้อมูล ล้างแคช ล้างคุกกี้หน้าต่างเว็บ ของหน้าตั้งค่าคลังหนังผู้ใหญ่ · แยกจาก SetAdult.tsx ก้อนเกิน 200 บรรทัด เนื้อเดิมไม่แก้ */
import { useEffect, useState } from "react";
import { IbTrash } from "../../components/icons";
import { Keep } from "../../components/ui";
import { javApi } from "../../lib/api";
import type { SetOpen } from "./setCtx";
import SetJavHome from "./SetJavHome";

// ช่องฝั่งขวาสี่ช่อง (ชื่อนักแสดง ตัวสะกด พร็อกซี รูปแบบชื่อไฟล์) กว้างเท่ากัน ขอบซ้ายตรงกัน (BUGS ข้อ 571.1.3)
export const FIELD_W = 240;
// ปุ่มล้างแคชกับล้างคุกกี้กว้างอย่างน้อยเท่าช่องด้านบน ขอบซ้ายตรงแนวเดียวกัน ข้อความยาวกว่ายังขยายได้ ไม่โดนตัด (BUGS ข้อ 571.1.4)
const BTN_W = { minWidth: FIELD_W, justifyContent: "center" } as const;

export default function SetAdultStore({ on, toast }: { on: boolean; toast: SetOpen["toast"] }) {
  // ปุ่มล้างคุกกี้รอโปรแกรมเว็บปล่อยไฟล์ได้ถึง 6 วินาที ระหว่างรอปุ่มบอกว่ากำลังล้าง กดซ้ำไม่ได้ (BUGS ข้อ 365.4)
  const [clearing, setClearing] = useState(false);
  // ปุ่มล้างแคชบอกจำนวนไฟล์กับขนาด (BUGS ข้อ 370.12 พี่กันสั่ง "เติมเลย")
  const [cache, setCache] = useState<{ files: number; bytes: number } | null>(null);
  useEffect(() => {
    if (on) void javApi.cacheInfo().then(setCache, () => setCache(null));
  }, [on]);
  // เว็บที่ผ่านด่าน Cloudflare ในหน้าต่างเว็บแล้ว ตัวดึงใช้คุกกี้นั้นต่อ (AUDIT-2026-12-12 ข้อ 71 · BUGS ข้อ 464.2)
  // คำตอบที่ไม่ใช่รายการ (ระบบจำลองตอบว่าง) ถือว่ายังไม่มีเว็บ เดิมหน้าตั้งค่าคลังหนังผู้ใหญ่ล้มทั้งหน้า (BUGS ข้อ 473.1)
  const [cfSites, setCfSites] = useState<[string, string][]>([]);
  useEffect(() => {
    if (on)
      void javApi.webCookieSites().then(
        (x) => setCfSites(Array.isArray(x) ? x : []),
        () => setCfSites([]),
      );
  }, [on, clearing]);

  return (
    <>
      <SetJavHome on={on} toast={toast} />
      <div className="setrow">
        <div className="lbl">
          <span>แคชข้อมูลและรูปปกในเครื่อง</span>
          <span className="small">เก็บไว้ใน AppData/cache/javmeta ไม่ยิงซ้ำเรื่องเดิม</span>
        </div>
        <button
          type="button"
          style={BTN_W}
          className={"btn btn-sm " + (cache && cache.files === 0 ? "btn-wait" : "btn-ghost")}
          aria-disabled={(cache && cache.files === 0) || undefined}
          title={
            cache && cache.files === 0
              ? "แคชว่างอยู่"
              : "ลบข้อมูลที่จำไว้ ดึงครั้งหน้าจะถามเว็บใหม่ ปกที่จับคู่แล้ว รูปสันกล่อง และประวัตินักแสดงไม่หาย"
          }
          data-jav-cache
          onClick={() => {
            if (cache && cache.files === 0) return;
            void javApi.cacheClear().then(
              (n) => {
                toast({ kind: "ok", title: `ล้างแคชแล้ว ${n} ไฟล์` });
                setCache({ files: 0, bytes: 0 });
              },
              (e) => toast({ kind: "bad", title: "ล้างแคชไม่สำเร็จ", detail: String(e) }),
            );
          }}
        >
          <IbTrash size={14} />
          ล้างแคช
          {cache ? ` (${cache.files.toLocaleString("en-US")} ไฟล์ ${(cache.bytes / 1048576).toFixed(1)} MB)` : ""}
        </button>
      </div>
      <div className="setrow">
        <div className="lbl">
          <span>เซสชันหน้าต่างเว็บ (WebView2)</span>
          <span className="small">ล้างคุกกี้ยืนยันอายุ / Cloudflare ของ JavBus, JavLibrary, JavDB</span>
          <span className="small" data-jav-cf-sites>
            {cfSites.length
              ? `ตัวดึงอัตโนมัติใช้คุกกี้ที่ผ่านด่าน Cloudflare แล้วของ ${cfSites.map(([h]) => h).join(", ")}`
              : "ยังไม่มีเว็บที่ผ่านด่าน Cloudflare ในหน้าต่างเว็บ เปิดเว็บที่ติดด่านแล้วผ่านครั้งหนึ่ง ตัวดึงอัตโนมัติจะใช้คุกกี้นั้นต่อ"}
          </span>
        </div>
        <button
          type="button"
          style={BTN_W}
          className={"btn btn-sm " + (clearing ? "btn-wait" : "btn-ghost")}
          aria-disabled={clearing || undefined}
          title={clearing ? "กำลังรอหน้าต่างเว็บปิดแล้วลบคุกกี้" : undefined}
          onClick={() => {
            if (clearing) return;
            setClearing(true);
            void javApi
              .webClearProfile()
              .then(
                () => toast({ kind: "ok", title: "ล้างเซสชันหน้าต่างเว็บแล้ว" }),
                (e) => toast({ kind: "bad", title: "ล้างเซสชันไม่สำเร็จ", detail: String(e) }),
              )
              .finally(() => setClearing(false));
          }}
          data-jav-clearweb
        >
          <Keep icon={<IbTrash size={14} />} all={["ล้างคุกกี้เว็บ", "กำลังล้าง…"]}>
            {clearing ? "กำลังล้าง…" : "ล้างคุกกี้เว็บ"}
          </Keep>
        </button>
      </div>
    </>
  );
}
