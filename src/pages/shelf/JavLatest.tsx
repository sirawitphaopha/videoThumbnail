/* หน้า "ดึงล่าสุด" แบบใหม่ รายการหนังออกใหม่จากเว็บ ไว้ไล่ดูว่าอยากตามเรื่องไหน หรือนักแสดงคนไหนน่าสนใจ (BUGS ข้อ 369.8)
   พี่กันสั่ง "จริงๆปุ่มนี้ ที่เราต้องการคือดึงข้อมูลล่าสุดนะ แบบเป็นรายการเอาไว้ดุว่าอยากไปตาม หรือหานักแสดงที่สนใจคนไหน" แล้ว "ทับไปเลย" แทนหน้าเดิมของ Gemini (เรื่องในเครื่องที่เพิ่งดึงข้อมูล)
   แหล่งคือหน้าแรกของ JavBus หน้าละ 30 เรื่อง (app/javmeta/latest.rs) · กดเรื่องแล้วดึงรายละเอียด นักแสดง ค่าย ด้วยตัวดึงเดิม กดหัวใจนักแสดงเก็บเป็นนักแสดงที่ชอบ */
import { useMemo } from "react";
import { IbBack, IbNext, IcRefresh, IcSettings } from "../../components/icons";
import { useJavMeta } from "../../lib/javMeta";
import { useLibrary } from "../../lib/library";
import { useSettings } from "../../lib/settings";
import JavLatestCard from "./JavLatestCard";
import JavLatestDetail from "./JavLatestDetail";
import { useJavLatest } from "./useJavLatest";

export default function JavLatest(p: { onSettings?: () => void }) {
  const { settings, update } = useSettings();
  const { movies } = useLibrary();
  const jav = useJavMeta();
  const online = !!settings?.javOnlineEnabled;
  const mode = settings?.javNameMode ?? "romaji";
  const { page, items, err, loading, sel, detail, big, load, open, seen } = useJavLatest(online);

  // รหัสที่มีในคลังแล้ว จากข้อมูลที่ดึงไว้กับชื่อไฟล์
  const owned = useMemo(() => {
    const s = new Set(Object.values(jav.map).map((m) => m.code.toUpperCase()));
    for (const m of movies) s.add(m.name.toUpperCase());
    return s;
  }, [jav.map, movies]);

  if (!online) {
    return (
      <div className="empty-search" data-jl-offline>
        <div style={{ fontSize: 14 }}>หน้านี้ดึงรายการหนังออกใหม่จากเว็บ ต้องเปิดการออกเน็ตก่อน</div>
        <span className="jcov-row" style={{ justifyContent: "center" }}>
          <button type="button" className="btn btn-main btn-sm" onClick={() => void update({ javOnlineEnabled: true })}>
            เปิดการออกเน็ต
          </button>
          {p.onSettings && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={p.onSettings} data-online-off-go>
              <IcSettings size={13} />
              ไปตั้งค่า
            </button>
          )}
        </span>
      </div>
    );
  }

  return (
    <div className="jl-page" data-jl>
      <div className="jl-bar">
        <b>เรื่องออกใหม่</b>
        <span className="small jl-dim">จาก JavBus หน้าละ 30 เรื่อง เรียงจากใหม่ รวมเรื่องที่ยังไม่ออก</span>
        <span style={{ marginLeft: "auto" }} />
        <button
          type="button"
          className={"btn btn-sm " + (loading || page <= 1 ? "btn-wait" : "btn-ghost")}
          aria-disabled={loading || page <= 1 || undefined}
          title={page <= 1 ? "หน้าแรกอยู่แล้ว" : undefined}
          onClick={() => {
            if (!loading && page > 1) void load(page - 1);
          }}
        >
          <IbBack size={13} />
          ใหม่กว่า
        </button>
        <span className="small">หน้า {page}</span>
        <button
          type="button"
          className={"btn btn-sm " + (loading ? "btn-wait" : "btn-ghost")}
          aria-disabled={loading || undefined}
          title={loading ? "กำลังโหลด" : undefined}
          onClick={() => {
            if (!loading) void load(page + 1);
          }}
        >
          เก่ากว่า
          <IbNext size={13} />
        </button>
        <button
          type="button"
          className={"btn btn-sm " + (loading ? "btn-wait" : "btn-ghost")}
          aria-disabled={loading || undefined}
          title={loading ? "กำลังโหลด" : "โหลดหน้านี้ใหม่"}
          onClick={() => {
            if (!loading) void load(page);
          }}
          data-jl-refresh
        >
          <IcRefresh size={13} />
          {loading ? "กำลังโหลด…" : "โหลดใหม่"}
        </button>
      </div>
      {err && (
        <div className="toolbad" style={{ margin: "8px 0" }}>
          {err}
        </div>
      )}
      <div className="jl-body">
        <div className="jl-grid">
          {(items ?? []).map((it) => (
            <JavLatestCard
              // JavBus ให้หนังคนละเรื่องใช้รหัสเดียวกันได้ รหัสอย่างเดียวซ้ำ การ์ดหายหรือซ้อน (BUGS ข้อ 1053.1)
              key={it.code + it.thumbUrl}
              it={it}
              on={sel === it.code}
              owned={owned.has(it.code.toUpperCase())}
              detail={detail[it.code]}
              mode={mode}
              onOpen={() => void open(it.code)}
              onSeen={(on) => seen(it.code, on)}
            />
          ))}
          {items === null && loading && <div className="small">กำลังโหลดรายการเรื่องใหม่…</div>}
        </div>
        {sel && <JavLatestDetail key={sel} code={sel} d={detail[sel]} cover={big[sel]} onSettings={p.onSettings} />}
      </div>
    </div>
  );
}
