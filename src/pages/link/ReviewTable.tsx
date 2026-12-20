/* ตารางตรวจผลของหน้าจับคู่ปก ที่เดียวที่เปลี่ยนรูป ครอป ยืนยัน (แยกจาก LinkPage.tsx BUGS ข้อ 161 ชุด 3) */
import { cropStart } from "../../lib/cropStart";
import { useEffect, useMemo, useState } from "react";
import { Keep } from "../../components/ui";
import SearchBox from "../../components/SearchBox";
import { useSettings } from "../../lib/settings";
import { useToast } from "../../components/Toasts";
import { useLibrary } from "../../lib/library";
import { linkApi, pickFile, posterApi, type LinkRow } from "../../lib/api/index";
import { searchByName } from "../../lib/thaiSearch";
import { getLinkJob, reloadImages, runConfirm, setLinkJob, setReply, useLinkJob } from "../../lib/linkJob";
import { IcPlus } from "../../components/icons";
import { COUNT, baseName, inTab, type Tab } from "./linkUtil";
import { RowView } from "./RowView";
import { useCtx } from "../../components/CtxMenu";
import { LinkRowMenu } from "./linkMenu";
import ReviewCrop, { type CropJob } from "./ReviewCrop";
import ReviewFoot from "./ReviewFoot";
import UnsaveDialog from "./UnsaveDialog";

/* ---------- ตารางตรวจผล ---------- */
export default function ReviewTable() {
  const job = useLinkJob();
  const toast = useToast();
  const { movies } = useLibrary();
  // เลขหนังไปภาพปกที่มีอยู่ ทำครั้งเดียวต่อคลัง เดิมทุกแถวค้นทั้งคลังทุกครั้งที่วาด หนังพันเรื่องกับภาพเล็กทยอยเสร็จช้ามาก (AUDIT ข้อ 69)
  const coverOf = useMemo(
    () =>
      new Map(
        movies.map((m) => [
          m.id,
          m.thumb ?? m.linked?.find((c) => c.orient === "tall")?.thumb ?? m.linked?.[0]?.thumb ?? null,
        ]),
      ),
    [movies],
  );
  const { reply } = job;
  const working = job.run.state === "working";
  // กำลังอ่านรูปเพื่อจับคู่ แถวแก้ไม่ได้จนอ่านเสร็จ (AUDIT 12 พ.ย. 2569 ข้อ 10)
  const reading = job.reading && !working;
  const busyWhy = working ? "กำลังยืนยันอยู่ รอให้เสร็จก่อน" : reading ? "กำลังอ่านรูปเพื่อจับคู่อยู่ รอให้เสร็จก่อน" : "";
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const { settings } = useSettings();
  const [crop, setCrop] = useState<CropJob | null>(null);
  /** เปิดหน้าครอปของช่องนั้น · ช่องยังไม่มีรูป ใช้รูปของอีกช่อง รูปเดียวทำได้ทั้งปกตั้งและปกนอน */
  // เมนูคลิกขวาของแถว (BUGS ข้อ 164.5)
  const lm = useCtx<string>();
  const openCrop = async (id: string, orient: "tall" | "wide") => {
    const r = getLinkJob().reply.rows.find((x) => x.id === id);
    if (!r) return;
    const pick = (orient === "wide" ? r.wide : r.tall) ?? r.tall ?? r.wide;
    if (!pick) return;
    try {
      const info = await posterApi.open(pick.path, "link");
      const own = orient === "wide" ? r.wide : r.tall;
      setCrop({ id, orient, info, start: cropStart(own, settings), pending: null });
    } catch (e) {
      toast({ kind: "bad", title: "เปิดรูปไม่ได้", detail: String(e) });
    }
  };
  const openPickedCrop = async (id: string, orient: "tall" | "wide", path: string) => {
    try {
      const info = await posterApi.open(path, "link");
      setCrop({ id, orient, info, start: null, pending: path });
    } catch (e) {
      toast({ kind: "bad", title: "ใช้รูปนี้ไม่ได้", detail: String(e) });
    }
  };

  const rows = reply.rows;
  const counts = useMemo(() => {
    const c = { all: rows.length, sure: 0, manual: 0, unsure: 0, none: 0, saved: 0 };
    for (const r of rows) c[r.status]++;
    return c;
  }, [rows]);
  // แถวจากชั้นวางที่ยังไม่แตะไม่นับ เหมือนฝั่ง Rust (is_waiting)
  const waitingRows = rows.filter(
    (r) => r.status !== "saved" && (r.tall || r.wide) && !(r.via === "shelf" && !r.touched),
  );
  const ticked = waitingRows.filter((r) => r.ticked).length;
  const left = rows.filter((r) => r.status !== "saved" && !r.tall && !r.wide).length;
  // คู่ที่มีรูปแล้วขึ้นก่อน แถวไม่แน่ใจกับหาไม่เจอตามหลัง แบบในมอคอัป · ในกลุ่มเรียงชื่อ ยืนยันแล้วแถวไม่กระโดดที่
  const shown = useMemo(() => {
    const rank = (r: LinkRow) => (r.status === "unsure" ? 1 : r.status === "none" ? 2 : 0);
    const sorted = rows
      .filter((r) => inTab(r, tab))
      .sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title, "th"));
    return searchByName(
      sorted,
      query,
      (r) => `${r.title} ${baseName(r.movie)} ${r.tall?.name ?? ""} ${r.wide?.name ?? ""}`,
    );
  }, [rows, tab, query]);

  // มาจากปุ่มบนชั้นวาง เลื่อนไปแถวนั้น
  useEffect(() => {
    if (!job.focus) return;
    const clear = setTimeout(() => {
      setTab("all");
      setQuery("");
    });
    const t = setTimeout(() => {
      const id = job.focus!;
      document.querySelector(`[data-link-row="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "center" });
      if (job.focusCrop) {
        const r = getLinkJob().reply.rows.find((x) => x.id === id);
        if (r?.tall || r?.wide) void openCrop(id, r.tall ? "tall" : "wide");
      }
      setLinkJob({ focus: null, focusCrop: false });
    }, 60);
    return () => {
      clearTimeout(clear);
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.focus]);

  // ปุ่มเอาปกออกในแถวที่บันทึกแล้ว ถามก่อนเสมอ (AUDIT 12 พ.ย. 2569 ข้อ 13 · เดิมปุ่มชื่อยกเลิก กดแล้วเอาปกออกทันทีโดยไม่ถาม)
  const [askOut, setAskOut] = useState<{ id: string; title: string } | null>(null);
  /** แถวที่กำลังจำค่าครอป (AUDIT ข้อ 9) */
  const [cropping, setCropping] = useState<string[]>([]);
  const [outBusy, setOutBusy] = useState(false);
  const doOut = async () => {
    if (!askOut || outBusy) return;
    setOutBusy(true);
    await act(async () => {
      const x = await linkApi.unsave(askOut.id);
      x.notes.forEach((n) => toast({ kind: "warn", title: "มีไฟล์ที่ไม่ได้ลบ", detail: n }));
      return x.reply;
    }, "เอาปกออกไม่สำเร็จ");
    setOutBusy(false);
    setAskOut(null);
  };
  /** คืน false เมื่อไม่สำเร็จ งานที่ต้องทำต่อจะได้หยุดตรงนั้น (BUGS ข้อ 709) */
  const act = async (fn: () => Promise<{ rows: LinkRow[] } | unknown>, title: string) => {
    try {
      const r = await fn();
      if (r && typeof r === "object" && "rows" in r) setReply(r as never);
      return true;
    } catch (e) {
      toast({ kind: "bad", title, detail: String(e) });
      return false;
    }
  };
  const confirm = async (which: string) => {
    if (cropping.length) {
      toast({ kind: "warn", ms: 6000, key: "link-busy", title: "กำลังจำค่าครอป", detail: "รอให้เสร็จก่อน แล้วค่อยกดยืนยัน" });
      return;
    }
    const r = await runConfirm(which);
    if (!r) {
      // ล้มทั้งงาน เช่น ดิสก์เต็ม · เดิมแถบหายเงียบ ไม่มีอะไรบอก (ผู้ช่วยตรวจขั้น 8)
      const st = getLinkJob().run;
      toast({ kind: "bad", title: "ยืนยันไม่สำเร็จ", detail: st.state === "failed" ? st.error : "ลองใหม่อีกครั้ง" });
      setReply(await linkApi.state().catch(() => getLinkJob().reply));
      return;
    }
    await reloadImages();
    if (r.failed)
      toast({
        kind: "warn",
        title: `ยืนยันแล้ว ${COUNT(r.done)} คู่ และไม่สำเร็จ ${COUNT(r.failed)} คู่`,
        detail: "แถวที่ไม่สำเร็จยังอยู่ในตารางพร้อมเหตุผล",
      });
    else if (r.stopped)
      toast({ kind: "info", ms: 6000, title: `หยุดแล้ว ยืนยันไป ${COUNT(r.done)} คู่`, detail: "คู่ที่เหลือยังรอยืนยันอยู่" });
    else if (r.done) toast({ kind: "ok", title: `ยืนยันแล้ว ${COUNT(r.done)} คู่ และปกขึ้นชั้นวางแล้ว` });
    r.notes.forEach((n) => toast({ kind: "warn", title: "มีไฟล์ที่ไม่ได้ลบ", detail: n }));
  };

  const tabs: { id: Tab; label: string; n: number }[] = [
    { id: "all", label: "ทั้งหมด", n: counts.all },
    { id: "sure", label: "จับคู่ได้แน่", n: counts.sure },
    { id: "manual", label: "จับคู่เอง", n: counts.manual },
    { id: "unsure", label: "ไม่แน่ใจ", n: counts.unsure },
    { id: "none", label: "หาคู่ไม่เจอ", n: counts.none },
    ...(counts.saved ? [{ id: "saved" as Tab, label: "บันทึกแล้ว", n: counts.saved }] : []),
  ];

  return (
    <div className="linktable" data-link-table>
      <div className="linkbar">
        <div className="tabs" role="tablist" aria-label="กรองแถว">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={"tabchip" + (tab === t.id ? " on" : "")}
              data-link-tab={t.id}
              onClick={() => setTab(t.id)}
            >
              <Keep all={[`${t.label} 000`]}>
                {t.label} {COUNT(t.n)}
              </Keep>
            </button>
          ))}
        </div>
        <span style={{ flex: 1 }} />
        <SearchBox
          value={query}
          onChange={setQuery}
          placeholder="ค้นชื่อหนังหรือชื่อไฟล์"
          label="ค้นชื่อหนังหรือชื่อไฟล์"
          swapLabel={shown.swapped ? shown.used : ""}
          width={240}
        />
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          data-link-addmore
          onClick={() => setLinkJob({ view: "start" })}
        >
          <IcPlus size={15} />
          เพิ่มรูป
        </button>
      </div>
      <div className="linkhead" aria-hidden="true">
        <span />
        <span>หนังบนชั้นวาง</span>
        <span />
        <span>รูปที่เลือกให้</span>
        <span>เหตุที่จับคู่</span>
        <span />
      </div>
      <div
        className="linkrows"
        data-link-rows
        onContextMenu={(e) => {
          const id = (e.target as HTMLElement).closest<HTMLElement>("[data-link-row]")?.dataset.linkRow;
          if (id) lm.open(e, id);
        }}
      >
        {lm.at &&
          (() => {
            const r = rows.find((x) => x.id === lm.at!.v);
            if (!r) return null;
            return (
              <LinkRowMenu
                r={r}
                x={lm.at.x}
                y={lm.at.y}
                busyWhy={working || reading ? busyWhy : null}
                onClose={lm.close}
                confirm={() => confirm(r.id)}
                crop={() => openCrop(r.id, r.tall ? "tall" : "wide")}
                skip={() => act(() => linkApi.update(r.id, { skip: true }), "ข้ามไม่สำเร็จ")}
                change={async () => {
                  const f = await pickFile("image");
                  if (f) await openPickedCrop(r.id, r.tall ? "tall" : "wide", f);
                }}
              />
            );
          })()}
        {shown.items.length === 0 ? (
          <div className="empty-search">
            <div style={{ fontSize: 14 }}>
              {rows.length === 0 ? "ยังไม่มีคู่ให้ตรวจ ลากโฟลเดอร์รูปมาวางก่อน" : "ไม่มีแถวตามที่เลือก"}
            </div>
          </div>
        ) : (
          shown.items.map((r) => (
            <RowView
              key={r.id}
              r={r}
              coverThumb={coverOf.get(r.id) ?? null}
              busy={working || reading}
              busyWhy={busyWhy}
              cropping={cropping.includes(r.id)}
              over={job.overRow?.id === r.id ? job.overRow : null}
              onBoard={() => setLinkJob({ view: "board" })}
              onTick={(v) => act(() => linkApi.update(r.id, { ticked: v }), "ติ๊กไม่สำเร็จ")}
              onChoose={(p) => act(() => linkApi.update(r.id, { choose: p }), "เลือกรูปไม่สำเร็จ")}
              onCrop={() => openCrop(r.id, r.tall ? "tall" : "wide")}
              onChange={async () => {
                const f = await pickFile("image");
                if (f) await openPickedCrop(r.id, r.tall ? "tall" : "wide", f);
              }}
              onConfirm={() => confirm(r.id)}
              onSkip={() => act(() => linkApi.update(r.id, { skip: true }), "ข้ามไม่สำเร็จ")}
              onUndo={() => act(() => linkApi.undo(r.id), "ย้อนไม่สำเร็จ")}
              onUnsave={() => setAskOut({ id: r.id, title: r.title })}
              onResolve={(how) => act(() => linkApi.resolve(r.id, how), "แก้ไม่สำเร็จ")}
            />
          ))
        )}
      </div>
      <ReviewFoot
        saved={counts.saved}
        waiting={waitingRows.length}
        ticked={ticked}
        left={left}
        busyWhy={busyWhy}
        onConfirm={(which) => void confirm(which)}
      />
      {crop && (
        <ReviewCrop
          crop={crop}
          setCrop={setCrop}
          title={rows.find((r) => r.id === crop.id)?.title ?? ""}
          act={act}
          reopen={openCrop}
          onPick={openPickedCrop}
          setCropping={setCropping}
        />
      )}
      <UnsaveDialog
        title={askOut?.title ?? null}
        busy={outBusy}
        onClose={() => setAskOut(null)}
        onOk={() => void doOut()}
      />
    </div>
  );
}
