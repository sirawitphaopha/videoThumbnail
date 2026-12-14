/* หน้า "ดึงล่าสุด" แบบใหม่ รายการหนังออกใหม่จากเว็บ ไว้ไล่ดูว่าอยากตามเรื่องไหน หรือนักแสดงคนไหนน่าสนใจ (BUGS ข้อ 369.8)
   พี่กันสั่ง "จริงๆปุ่มนี้ ที่เราต้องการคือดึงข้อมูลล่าสุดนะ แบบเป็นรายการเอาไว้ดุว่าอยากไปตาม หรือหานักแสดงที่สนใจคนไหน" แล้ว "ทับไปเลย" แทนหน้าเดิมของ Gemini (เรื่องในเครื่องที่เพิ่งดึงข้อมูล)
   แหล่งคือหน้าแรกของ JavBus หน้าละ 30 เรื่อง (app/javmeta/latest.rs) · กดเรื่องแล้วดึงรายละเอียด นักแสดง ค่าย ด้วยตัวดึงเดิม กดหัวใจนักแสดงเก็บเป็นนักแสดงที่ชอบ */
import { useEffect, useMemo, useState } from "react";
import { IbBack, IbNext, IcLike, IcRefresh, IcSettings, LIKE_PINK } from "../../components/icons";
import OnlineOffHint from "./OnlineOffHint";
import { useToast } from "../../components/Toasts";
import ImageViewer from "../../components/ImageViewer";
import { javApi, thumbUrl, type JavMeta, type LatestItem } from "../../lib/api";
import { actressLabel, isFavActress, toggleFavActress, useJavMeta } from "../../lib/javMeta";
import { useLibrary } from "../../lib/library";
import { useSettings } from "../../lib/settings";

const today = () => new Date().toISOString().slice(0, 10);

function Thumb(p: { it: LatestItem }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (p.it.thumbUrl) void javApi.latestThumb(p.it.thumbUrl, p.it.code).then((f) => { if (live) setSrc(thumbUrl(f)); }, () => {});
    return () => { live = false; };
  }, [p.it.thumbUrl, p.it.code]);
  return <div className="jl-thumb">{src ? <img src={src} alt="" loading="lazy" draggable={false} /> : <span className="small">{p.it.code}</span>}</div>;
}

export default function JavLatest(p: { onSettings?: () => void }) {
  const { settings, update } = useSettings();
  const { movies } = useLibrary();
  const jav = useJavMeta();
  const toast = useToast();
  const online = !!settings?.javOnlineEnabled;
  const mode = settings?.javNameMode ?? "romaji";
  const favs = settings?.javFavActresses ?? [];
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<LatestItem[] | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [detail, setDetail] = useState<Record<string, JavMeta | string>>({});

  // รหัสที่มีในคลังแล้ว จากข้อมูลที่ดึงไว้กับชื่อไฟล์
  const owned = useMemo(() => {
    const s = new Set(Object.values(jav.map).map((m) => m.code.toUpperCase()));
    for (const m of movies) s.add(m.name.toUpperCase());
    return s;
  }, [jav.map, movies]);

  const load = async (pg: number) => {
    setLoading(true);
    setErr("");
    try { setItems(await javApi.latest(pg)); setPage(pg); }
    catch (e) { setErr(String(e)); }
    finally { setLoading(false); }
  };
  useEffect(() => { if (online && items === null && !loading) void load(1); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [online]);
  // ใต้รูปมีชื่อนักแสดงกับค่าย ดึงรายละเอียดทีละเรื่องเบื้องหลัง ตัวดึงฝั่ง Rust หน่วงแยกตามเว็บและจำไว้ เปลี่ยนหน้าแล้วหยุด (BUGS ข้อ 396)
  useEffect(() => {
    if (!items) return;
    let live = true;
    void (async () => {
      for (const it of items) {
        if (!live) return;
        if (detail[it.code]) continue;
        // ถาม r18.dev เว็บเดียว ไม่ไล่ทุกเว็บ 30 เรื่องต่อหน้า ไม่แย่งคิวงานที่สั่งเอง (AUDIT-2026-12-12 ข้อ 37 · BUGS ข้อ 450.10)
        try { const m = await javApi.fetchOne("latest-" + it.code, it.code, false, true); if (live) setDetail((d) => ({ ...d, [it.code]: m })); }
        catch (e) { if (live) setDetail((d) => ({ ...d, [it.code]: String(e) })); }
      }
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);
  // รูปปกใหญ่ของเรื่องที่เลือก โหลดลงเครื่องก่อน หน้าจอเปิดรูปจากเว็บตรงไม่ได้
  const [big, setBig] = useState<Record<string, string>>({});
  const [view, setView] = useState<string | null>(null);
  useEffect(() => {
    const d = sel ? detail[sel] : undefined;
    if (!sel || !d || typeof d === "string" || !d.coverUrl || big[sel]) return;
    let live = true;
    void javApi.downloadCover(d.coverUrl, sel).then((f) => { const u = thumbUrl(f); if (live && u) setBig((b) => ({ ...b, [sel]: u })); }, () => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, detail]);

  const open = async (code: string) => {
    setSel(code);
    // ดึงแบบเร็วไม่เจอ กดแล้วลองทุกเว็บ
    if (detail[code] && typeof detail[code] !== "string") return;
    try { const m = await javApi.fetchOne("latest-" + code, code, false); setDetail((d) => ({ ...d, [code]: m })); }
    catch (e) { setDetail((d) => ({ ...d, [code]: String(e) })); }
  };

  if (!online) {
    return (
      <div className="empty-search" data-jl-offline>
        <div style={{ fontSize: 14 }}>หน้านี้ดึงรายการหนังออกใหม่จากเว็บ ต้องเปิดการออกเน็ตก่อน</div>
        <span className="jcov-row" style={{ justifyContent: "center" }}>
          <button type="button" className="btn btn-main btn-sm" onClick={() => void update({ javOnlineEnabled: true })}>เปิดการออกเน็ต</button>
          {p.onSettings && <button type="button" className="btn btn-ghost btn-sm" onClick={p.onSettings} data-online-off-go><IcSettings size={13} />ไปตั้งค่า</button>}
        </span>
      </div>
    );
  }

  const d = sel ? detail[sel] : undefined;
  return (
    <div className="jl-page" data-jl>
      <div className="jl-bar">
        <b>เรื่องออกใหม่</b>
        <span className="small" style={{ color: "var(--txt2)" }}>จาก JavBus หน้าละ 30 เรื่อง เรียงจากใหม่ รวมเรื่องที่ยังไม่ออก</span>
        <span style={{ marginLeft: "auto" }} />
        <button type="button" className={"btn btn-sm " + (loading || page <= 1 ? "btn-wait" : "btn-ghost")} aria-disabled={loading || page <= 1 || undefined} title={page <= 1 ? "หน้าแรกอยู่แล้ว" : undefined} onClick={() => { if (!loading && page > 1) void load(page - 1); }}><IbBack size={13} />ใหม่กว่า</button>
        <span className="small">หน้า {page}</span>
        <button type="button" className={"btn btn-sm " + (loading ? "btn-wait" : "btn-ghost")} aria-disabled={loading || undefined} title={loading ? "กำลังโหลด" : undefined} onClick={() => { if (!loading) void load(page + 1); }}>เก่ากว่า<IbNext size={13} /></button>
        <button type="button" className={"btn btn-sm " + (loading ? "btn-wait" : "btn-ghost")} aria-disabled={loading || undefined} title={loading ? "กำลังโหลด" : "โหลดหน้านี้ใหม่"} onClick={() => { if (!loading) void load(page); }} data-jl-refresh><IcRefresh size={13} />{loading ? "กำลังโหลด…" : "โหลดใหม่"}</button>
      </div>
      {err && <div className="toolbad" style={{ margin: "8px 0" }}>{err}</div>}
      <div className="jl-body">
        <div className="jl-grid">
          {(items ?? []).map((it) => (
            <button key={it.code} type="button" className={"jl-card" + (sel === it.code ? " on" : "")} onClick={() => void open(it.code)} data-jl-item={it.code} title={it.title}>
              <Thumb it={it} />
              <div className="jl-code">{it.code}{owned.has(it.code.toUpperCase()) && <span className="javpill ok">มีในคลัง</span>}{it.date > today() && <span className="javpill warn">ยังไม่ออก</span>}</div>
              {(() => { const dd = detail[it.code]; if (!dd) return <div className="small jl-meta" style={{ color: "var(--txt3)" }}>กำลังดึงรายละเอียด…</div>; if (typeof dd === "string") return null;
                return (<>
                  <div className="small jl-act" data-jl-act>{dd.actresses.length ? dd.actresses.map((a) => actressLabel(a, mode)).join(", ") : "ไม่ระบุนักแสดง"}</div>
                  {dd.studio && <div className="small jl-meta" data-jl-studio>{dd.studio}</div>}
                </>); })()}
              <div className="small jl-date">{it.date}</div>
              <div className="small jl-title">{it.title}</div>
            </button>
          ))}
          {items === null && loading && <div className="small">กำลังโหลดรายการเรื่องใหม่…</div>}
        </div>
        {sel && (
          <aside className="jl-side" data-jl-detail>
            <div className="jl-code">{sel}</div>
            {!d ? <div className="small">กำลังดึงรายละเอียด…</div> : typeof d === "string" ? <div><OnlineOffHint err={d} onSettings={p.onSettings} /></div> : (
              <>
                {big[sel] ? <img className="jl-cover" src={big[sel]} alt="" draggable={false} onClick={() => setView(big[sel])} title="กดดูรูปเต็ม" data-jl-cover />
                  : d.coverUrl ? <div className="jl-cover small" style={{ color: "var(--txt3)" }}>กำลังโหลดรูปปก…</div> : null}
                <div style={{ fontWeight: 600 }}>{d.titleEn || d.titleOrig}</div>
                {d.titleEn && d.titleOrig && <div className="small" style={{ color: "var(--txt2)" }}>{d.titleOrig}</div>}
                <div className="small">{d.studio}{d.label ? ` ป้าย ${d.label}` : ""}{d.releaseDate ? ` วางขาย ${d.releaseDate}` : ""}</div>
                <div className="jl-acts">
                  {d.actresses.length === 0 && <span className="small" style={{ color: "var(--txt3)" }}>ไม่ระบุนักแสดง</span>}
                  {d.actresses.map((a) => {
                    const name = a.name;
                    const fav = isFavActress(favs, name);
                    return (
                      <button key={name} type="button" className={"btn btn-sm " + (fav ? "btn-main" : "btn-ghost")} title={fav ? "เอาออกจากนักแสดงที่ชอบ" : "เพิ่มเป็นนักแสดงที่ชอบ"} data-jl-fav={name}
                        onClick={() => void update({ javFavActresses: toggleFavActress(favs, name) }).then(() => toast({ kind: "ok", title: fav ? `เอา ${actressLabel(a, mode)} ออกจากนักแสดงที่ชอบ` : `เพิ่ม ${actressLabel(a, mode)} เป็นนักแสดงที่ชอบ` }))}>
                        <IcLike size={13} stroke={fav ? "#fff" : LIKE_PINK} fill={fav} />{actressLabel(a, mode)}
                      </button>
                    );
                  })}
                </div>
                {d.tags.length > 0 && <div className="small" style={{ color: "var(--txt2)" }}>{d.tags.slice(0, 12).map((t) => `#${t}`).join(" ")}</div>}
              </>
            )}
          </aside>
        )}
        {view && <ImageViewer src={view} onClose={() => setView(null)} />}
      </div>
    </div>
  );
}
