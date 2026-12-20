/* ทดสอบเว็บดึงข้อมูลวันละครั้ง ผลวันนี้กับย้อนหลังหนึ่งเดือน (BUGS ข้อ 584.130 พี่กัน "มีหน้าเเสดงเรื่องนี้ว่า วันีนนี้ดุงเเล้วเป้นยังไง 1 เดือนย้อนหลังเป็นยังไง เอาไว้ที่หน้าตั้งค่า")
   ตัวลองอยู่ฝั่ง Rust site_health.rs ลองทีละเว็บด้วยรหัสตัวอย่างที่เว็บนั้นควรมี · เปิดโปรแกรมแล้วยังไม่ได้ลองวันนี้ ลองให้เองเบื้องหลัง (useDailySiteHealth)
   สถานะสี่แบบ ได้ข้อมูล ไม่มีเรื่องนี้ เว็บกันเครื่องเรา เว็บล่มหรือเน็ตมีปัญหา · กับ ข้าม (เว็บที่ต้องใส่กุญแจ) */
import JavCode from "../../components/JavCode";
import { memo, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { IcRefresh } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import { javApi, type SiteHealthLog, type SiteResult } from "../../lib/api";
import { SITE_HEALTH_DONE, STATUS_LABEL } from "../../lib/siteHealth";

export default memo(SetSiteHealth);
function SetSiteHealth() {
  const toast = useToast();
  const [log, setLog] = useState<SiteHealthLog | null>(null);
  const [busy, setBusy] = useState<{ site: string; n: number; total: number } | null>(null);
  const load = () =>
    void javApi
      .siteHealthGet()
      .then(setLog)
      .catch(() => setLog({ days: {} }));
  useEffect(() => {
    load();
    const un = listen<{ site: string; n: number; total: number }>("jav-site-health", (e) => setBusy(e.payload));
    const done = () => {
      setBusy(null);
      load();
    };
    window.addEventListener(SITE_HEALTH_DONE, done);
    return () => {
      void un.then((f) => f());
      window.removeEventListener(SITE_HEALTH_DONE, done);
    };
  }, []);
  const run = async () => {
    if (busy) return;
    setBusy({ site: "", n: 0, total: 0 });
    try {
      const r = await javApi.siteHealthRun();
      const ok = r.filter((x) => x.status === "ok").length;
      toast({
        kind: ok === r.filter((x) => x.status !== "skip").length ? "ok" : "warn",
        title: `ทดสอบเว็บเสร็จ ได้ข้อมูล ${ok} จาก ${r.length} เว็บ`,
      });
    } catch (e) {
      toast({ kind: "bad", title: "ทดสอบเว็บไม่สำเร็จ", detail: String(e) });
    } finally {
      setBusy(null);
      load();
    }
  };

  const days = Object.keys(log?.days ?? {}).sort();
  const last = days[days.length - 1];
  const today: SiteResult[] = last ? (log?.days[last] ?? []) : [];
  const sites = [...new Set(days.flatMap((d) => (log?.days[d] ?? []).map((r) => r.site)))];
  const recent = days.slice(-30);
  const cell = (d: string, s: string) => (log?.days[d] ?? []).find((r) => r.site === s);

  return (
    <div className="setcard" data-site-health>
      <h3>ทดสอบเว็บดึงข้อมูล</h3>
      <div className="small" style={{ marginBottom: 10 }}>
        ลองดึงทุกเว็บวันละครั้งด้วยรหัสตัวอย่างที่เว็บนั้นควรมี รู้ทันทีเมื่อเว็บเปลี่ยนหน้าตาจนตัวดึงพัง หรือเว็บเริ่มกันเครื่องเรา ·
        เปิดโปรแกรมแล้วยังไม่ได้ลองวันนี้ โปรแกรมลองให้เองเบื้องหลัง
      </div>
      <div className="sitehealth-bar">
        <button
          type="button"
          className={"btn btn-sm " + (busy ? "btn-wait" : "btn-main")}
          aria-disabled={!!busy || undefined}
          title={busy ? "กำลังลอง" : "ลองทุกเว็บตอนนี้ ใช้เวลาราวหนึ่งถึงสองนาที"}
          onClick={() => void run()}
          data-site-health-run
        >
          <IcRefresh size={13} />
          {busy ? (busy.total ? `กำลังลอง ${busy.site} (${busy.n} จาก ${busy.total})` : "กำลังลอง…") : "ทดสอบตอนนี้"}
        </button>
        <span className="small" style={{ color: "var(--txt3)" }}>
          {last ? `ผลล่าสุด ${last.split("-").reverse().join("-")}` : "ยังไม่เคยทดสอบ"}
        </span>
        <span style={{ flex: 1 }} />
        {(["ok", "broken", "notfound", "blocked", "down", "skip"] as const).map((k) => (
          <span key={k} className={"sh-legend sh-" + k}>
            {STATUS_LABEL[k]}
          </span>
        ))}
      </div>
      {today.length > 0 && (
        <table className="sitehealth-table" data-site-health-today>
          <thead>
            <tr>
              <th>เว็บ</th>
              <th>ผลวันนี้</th>
              <th>ช่องที่ได้</th>
              <th>เวลา</th>
              <th>รายละเอียด</th>
            </tr>
          </thead>
          <tbody>
            {today.map((r) => (
              <tr key={r.site} data-site-row={r.site}>
                <td>
                  {r.site}
                  <span className="small" style={{ color: "var(--txt3)" }}>
                    {" "}
                    <JavCode>{r.code}</JavCode>
                  </span>
                </td>
                <td>
                  <span className={"sh-chip sh-" + r.status}>
                    {STATUS_LABEL[r.status as keyof typeof STATUS_LABEL] ?? r.status}
                  </span>
                </td>
                <td className="num">{r.status === "ok" ? `${r.fields} จาก 5` : ""}</td>
                <td className="num">{(r.ms / 1000).toFixed(1)} วิ</td>
                <td className="sh-msg" title={r.msg}>
                  {r.msg}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {recent.length > 1 && (
        <div className="sitehealth-grid" data-site-health-month>
          <div className="small" style={{ color: "var(--txt2)", margin: "12px 0 6px" }}>
            ย้อนหลัง {recent.length} วัน
          </div>
          <table>
            <thead>
              <tr>
                <th />
                {recent.map((d) => (
                  <th key={d} title={d}>
                    {Number(d.slice(8))}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sites.map((s) => (
                <tr key={s}>
                  <td>{s}</td>
                  {recent.map((d) => {
                    const c = cell(d, s);
                    return (
                      <td key={d}>
                        <span
                          className={"sh-dot sh-" + (c?.status ?? "none")}
                          title={
                            c
                              ? `${d} ${STATUS_LABEL[c.status as keyof typeof STATUS_LABEL] ?? c.status}${c.msg ? " · " + c.msg : ""}`
                              : `${d} ไม่ได้ลอง`
                          }
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
