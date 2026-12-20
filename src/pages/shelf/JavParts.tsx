/* การ์ดข้อมูลหนังผู้ใหญ่ในแผงรายละเอียดขวา (Detail.tsx · ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 2)
   แถบกรอง JavFilterBar.tsx · ชิปนักแสดง JavActressChips.tsx · หน้าต่างแก้ข้อมูลรายเรื่อง JavEditDialog.tsx */
import JavCode from "../../components/JavCode";
import { useState } from "react";
import { IbPencil, IcDownload, IcFile, IcLink, IcRefresh } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import type { JavMeta, Movie } from "../../lib/api";
import { useJavMeta } from "../../lib/javMeta";
import JavActressChips from "./JavActressChips";
import JavEditDialog from "./JavEditDialog";
import JavTagChips from "./JavTagChips";
import JavWebDialog from "./JavWebDialog";

type CardProps = {
  m: Movie;
  onFilterActress?: (name: string) => void;
  /** ตัวกรองที่ใช้อยู่ ชิปที่ตรงไฮไลต์ บอกว่ากดซ้ำเพื่อเลิกกรอง (BUGS ข้อ 584.36) */
  active?: { actress: string; studio: string; label: string; series: string; tag: string };
  onFilterStudio?: (name: string) => void;
  /** กดป้ายหรือซีรีส์เพื่อกรอง (BUGS ข้อ 584.143) */
  onFilterLabel?: (name: string) => void;
  onFilterSeries?: (name: string) => void;
  onFilterTag?: (tag: string) => void;
  onOpenBatch?: () => void;
  onOpenRename?: () => void;
  onOpenActress?: (name: string) => void;
};

export function JavDetailCard(p: CardProps) {
  const { map, importNfo, exportNfo } = useJavMeta();
  const toast = useToast();
  const meta = map[p.m.id];
  const [editOpen, setEditOpen] = useState(false);
  const [webOpen, setWebOpen] = useState(false);
  const [webCastOnly, setWebCastOnly] = useState(false);
  const [busy, setBusy] = useState(false);

  const doImport = async () => {
    setBusy(true);
    try {
      const got = await importNfo(p.m.id, p.m.path);
      if (got) toast({ kind: "ok", title: "อ่าน .nfo แล้ว", detail: got.code || p.m.name });
      else toast({ kind: "info", title: "ไม่พบไฟล์ .nfo", detail: "ไม่มีไฟล์ .nfo ชื่อเดียวกันข้างไฟล์หนัง" });
    } catch (e) {
      toast({ kind: "bad", title: "อ่าน .nfo ไม่สำเร็จ", detail: String(e) });
    } finally {
      setBusy(false);
    }
  };

  const doExport = async () => {
    setBusy(true);
    try {
      const out = await exportNfo(p.m.id, p.m.path);
      toast({ kind: "ok", title: "ส่งออก .nfo แล้ว", detail: out });
    } catch (e) {
      toast({ kind: "bad", title: "ส่งออก .nfo ไม่สำเร็จ", detail: String(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="javcard" data-jav-card>
        <div className="javcard-head">
          <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
              <span className="javpill code">{meta?.code ? <JavCode>{meta.code}</JavCode> : "ยังไม่มีรหัส"}</span>
              {meta?.source ? (
                <span className="javpill ok">{meta.source}</span>
              ) : (
                <span className="javpill warn">ยังไม่ดึง</span>
              )}
            </div>
            {meta?.releaseDate && (
              <span className="javcard-date">
                วางขาย <span className="nw">{meta.releaseDate}</span>
              </span>
            )}
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ height: 26, padding: "0 8px", fontSize: 12 }}
            onClick={() => setEditOpen(true)}
          >
            <IbPencil size={13} />
            แก้ข้อมูล
          </button>
        </div>
        {meta?.titleOrig ? <div className="javcard-ttl">{meta.titleOrig}</div> : null}
        {meta?.titleEn && meta.titleEn !== meta.titleOrig ? (
          <div className="small" style={{ color: "var(--txt2)", textAlign: "left", textJustify: "auto" }}>
            {meta.titleEn}
          </div>
        ) : null}
        {!meta && (
          <div className="small" style={{ color: "var(--txt3)" }}>
            ยังไม่มีข้อมูลเรื่องนี้ กดแก้ข้อมูลหรืออ่านจากไฟล์ .nfo
          </div>
        )}
        {meta ? (
          <div className="javchips">
            {meta && meta.actresses.length === 0 && (
              // เว็บไม่บอกชื่อนักแสดง กดแล้วเปิดเว็บหาข้อมูล ลากกรอบตรงรายชื่อหรืออ่านทั้งหน้า เติมเฉพาะช่องที่ว่าง (BUGS ข้อ 394.1)
              <button
                type="button"
                className="javchip act"
                title="เว็บที่ดึงข้อมูลไม่บอกชื่อนักแสดง กดเพื่อเปิดเว็บหาชื่อ"
                onClick={() => {
                  setWebCastOnly(true);
                  setWebOpen(true);
                }}
                data-jav-noact
              >
                ไม่ระบุนักแสดง · หาจากเว็บ
              </button>
            )}
            <JavActressChips
              meta={meta}
              active={p.active?.actress}
              onFilter={p.onFilterActress}
              onOpen={p.onOpenActress}
            />
          </div>
        ) : null}
        {meta && <MakerChips meta={meta} p={p} />}
        {/* แท็กในกรอบของตัวเอง (BUGS ข้อ 584.159) รวมกลุ่ม ความหมาย ใส่เอง ซ่อนเฉพาะเรื่อง แนะนำจากชื่อเรื่องญี่ปุ่น คลิกขวาจัดการ (ข้อ 584.145 584.149) */}
        {meta && <JavTagChips meta={meta} active={p.active?.tag} onFilterTag={p.onFilterTag} />}
        <div className="javcard-acts">
          {p.onOpenBatch && (
            <button
              type="button"
              className="btn btn-main btn-sm"
              style={{ gridColumn: "1 / -1" }}
              onClick={p.onOpenBatch}
            >
              <IcDownload size={13} />
              ดึงข้อมูลจากรหัสหนัง
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ gridColumn: "1 / -1" }}
            onClick={() => {
              setWebCastOnly(false);
              setWebOpen(true);
            }}
          >
            <IcLink size={13} />
            เปิดเว็บหาข้อมูล (JavBus / JavLibrary)
          </button>
          {p.onOpenRename && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={p.onOpenRename}>
              <IbPencil size={13} />
              ตั้งชื่อตามรหัส
            </button>
          )}
          {/* ปุ่มที่กดไม่ได้จางและบอกเหตุผล แบบปุ่มทั้งโปรแกรม (BUGS ข้อ 369.6 เดิมใช้ disabled เฉย ๆ) */}
          <button
            type="button"
            className={"btn btn-sm " + (busy ? "btn-wait" : "btn-ghost")}
            aria-disabled={busy || undefined}
            title={busy ? "กำลังทำงาน รอให้เสร็จก่อน" : undefined}
            onClick={() => {
              if (!busy) void doImport();
            }}
          >
            <IcRefresh size={13} />
            อ่าน .nfo
          </button>
          <button
            type="button"
            className={"btn btn-sm " + (busy || !meta ? "btn-wait" : "btn-ghost")}
            aria-disabled={busy || !meta || undefined}
            title={busy ? "กำลังทำงาน รอให้เสร็จก่อน" : !meta ? "ยังไม่มีข้อมูลของเรื่องนี้ ดึงข้อมูลหรือแก้ข้อมูลก่อน" : undefined}
            onClick={() => {
              if (!busy && meta) void doExport();
            }}
          >
            <IcFile size={13} />
            ส่งออก .nfo
          </button>
        </div>
      </div>
      <JavEditDialog open={editOpen} onClose={() => setEditOpen(false)} m={p.m} meta={meta} />
      {webOpen && (
        <JavWebDialog
          open
          onClose={() => setWebOpen(false)}
          m={p.m}
          initialCode={meta?.code || ""}
          castOnly={webCastOnly}
        />
      )}
    </>
  );
}

/** ค่าย ป้าย ซีรีส์ กดกรองได้ กดซ้ำเลิกกรอง */
function MakerChips({ meta, p }: { meta: JavMeta; p: CardProps }) {
  if (!meta.studio && !meta.label && !meta.series) return null;
  return (
    <div className="javmeta">
      {meta.studio && (
        <button
          type="button"
          className={"javchip studio" + (p.active?.studio === meta.studio ? " on" : "")}
          aria-pressed={p.active?.studio === meta.studio}
          title={p.active?.studio === meta.studio ? "กดอีกครั้งเพื่อเลิกกรอง" : "กดเพื่อกรองเฉพาะค่ายนี้"}
          onClick={() => p.onFilterStudio?.(meta.studio)}
          data-jav-chip-studio
        >
          <span className="javchip-k">ค่าย</span>
          {meta.studio}
        </button>
      )}
      {/* ป้ายกับซีรีส์ กดกรองได้แบบค่าย ป้ายชื่อเดียวกับค่ายไม่ขึ้นซ้ำ (BUGS ข้อ 584.143 พี่กัน "กดกรองจากรายละเอียดหนังได้ด้วย") */}
      {meta.label && meta.label.trim().toLowerCase() !== meta.studio.trim().toLowerCase() && (
        <button
          type="button"
          className={"javchip studio" + (p.active?.label === meta.label ? " on" : "")}
          aria-pressed={p.active?.label === meta.label}
          title={p.active?.label === meta.label ? "กดอีกครั้งเพื่อเลิกกรอง" : "กดเพื่อกรองเฉพาะป้ายนี้"}
          onClick={() => p.onFilterLabel?.(meta.label)}
          data-jav-chip-label
        >
          <span className="javchip-k">ป้าย</span>
          {meta.label}
        </button>
      )}
      {meta.series && (
        <button
          type="button"
          className={"javchip studio" + (p.active?.series === meta.series ? " on" : "")}
          aria-pressed={p.active?.series === meta.series}
          title={p.active?.series === meta.series ? "กดอีกครั้งเพื่อเลิกกรอง" : "กดเพื่อกรองเฉพาะซีรีส์นี้"}
          onClick={() => p.onFilterSeries?.(meta.series)}
          data-jav-chip-series
        >
          <span className="javchip-k">ซีรีส์</span>
          {meta.series}
        </button>
      )}
    </div>
  );
}
