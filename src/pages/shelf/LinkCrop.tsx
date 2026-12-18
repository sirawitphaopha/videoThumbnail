/* ครอปปกจับคู่จากแผงรายละเอียดโดยไม่ต้องพาไปหน้าจับคู่ภาพ (BUGS ข้อ 644) */
import { useEffect, useState } from "react";
import CropDialog, { type CropChoice } from "../../components/CropDialog";
import { useToast } from "../../components/Toasts";
import { useSettings } from "../../lib/settings";
import { linkApi, posterApi, thumbUrl, type Geometry, type LinkRow, type PosterInfo } from "../../lib/api";
import { runConfirm, setReply } from "../../lib/linkJob";
import { baseName } from "./common";
import AdultCropEditor from "../settings/AdultCropEditor";

type Orient = "tall" | "wide";

export default function LinkCrop(p: { movieId: string; orient: Orient; onClose: () => void; onDone: () => void; pick?: string | null }) {
  const toast = useToast();
  const { settings } = useSettings();
  const [crop, setCrop] = useState<{ row: LinkRow; orient: Orient; info: PosterInfo; start: CropChoice | null; pending: string | null } | null>(null);
  const [detail, setDetail] = useState<Geometry | null>(null);

  const openFor = async (row: LinkRow, orient: Orient) => {
    const pick = (orient === "wide" ? row.wide : row.tall) ?? row.tall ?? row.wide;
    if (!pick) throw new Error("ไม่พบรูปต้นฉบับสำหรับครอป");
    const info = await posterApi.open(pick.path, "link");
    const fmt = (settings?.posterFormat ?? "jpg") as "jpg" | "png";
    setCrop({ row, orient, info, start: pick.geo ? { geo: pick.geo, format: fmt, quality: settings?.jpgQuality ?? 90, render: null as never } : null, pending: null });
  };
  const openPicked = async (row: LinkRow, orient: Orient, path: string) => {
    const info = await posterApi.open(path, "link");
    setCrop({ row, orient, info, start: null, pending: path });
  };

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const reply = await linkApi.openRow(p.movieId);
        if (!live) return;
        setReply(reply);
        const row = reply.rows.find((x) => x.id === p.movieId);
        if (!row) throw new Error("ไม่พบแถวของเรื่องนี้ในหน้าจับคู่ปก");
        if (p.pick) await openPicked(row, p.orient, p.pick);
        else await openFor(row, p.orient);
      } catch (e) {
        if (live) { toast({ kind: "bad", title: "เปิดหน้าครอปไม่ได้", detail: String(e) }); p.onClose(); }
      }
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.movieId, p.pick]);

  if (!crop) return null;
  const c = crop;
  if (detail) {
    return (
      <AdultCropEditor code={baseName(c.info.path).replace(/\.[^.]+$/, "")} src={thumbUrl(c.info.path) ?? c.info.path} x={detail.x} w={detail.w} y={detail.y} h={detail.h} turn={detail}
        onClose={() => setDetail(null)}
        onSave={async (x, w, y, h) => {
          try {
            if (c.pending) { const pr = await linkApi.pair(c.row.id, [c.pending], "board"); setReply(pr); }
            // หมุน พลิก เอียง สีขอบ ใช้ค่าที่ตั้งอยู่ในหน้าครอปของรูปนี้ เดิมหยิบจากรูปเก่าของแถว รูปใหม่หมุนผิด (BUGS ข้อ 682.4)
            const geo: Geometry = { rotate: detail.rotate, flip: detail.flip, mode: "free", x, y, w, h, pad: detail.pad, tilt: detail.tilt ?? 0, ...(c.orient === "wide" ? { aspect: "wide" } : {}) };
            const r = await linkApi.setCrop(c.row.id, c.orient, geo);
            setReply(r);
            const res = await runConfirm(c.row.id);
            if (!res) { toast({ kind: "bad", title: "ยืนยันปกไม่สำเร็จ", detail: "กรอบที่ครอปไว้ยังอยู่ กดบันทึกอีกครั้งได้" }); return false; }
            if (res.failed) { toast({ kind: "warn", title: "บันทึกค่าครอปแล้ว แต่ยืนยันบางรายการไม่สำเร็จ" }); return false; }
            toast({ kind: "ok", title: "บันทึก ยืนยัน และจับคู่ปกแล้ว", detail: baseName(c.info.path) });
            setDetail(null);
            p.onClose();
            return true;
          } catch (e) {
            // คืน false หน้าครอปละเอียดยังเปิดอยู่ กรอบที่ลากไว้ไม่หาย (BUGS ข้อ 682.5)
            toast({ kind: "bad", title: "บันทึกค่าครอปไม่สำเร็จ", detail: `${String(e)} กรอบที่ครอปไว้ยังอยู่` });
            return false;
          }
        }} />
    );
  }
  return (
    <CropDialog key={c.info.path} info={c.info} start={c.start} target="link"
      defaultFormat={(settings?.posterFormat ?? "jpg") as "jpg" | "png"} defaultQuality={settings?.jpgQuality ?? 90}
      link={{ movie: c.row.title, orient: c.orient, onOrient: async (o, keep) => {
        if (c.pending) { setCrop({ ...c, orient: o }); return; }
        if (keep) {
          const r = await linkApi.setCrop(c.row.id, c.orient, keep.geo, keep.format, keep.quality);
          setReply(r);
        }
        const pick = (o === "wide" ? c.row.wide : c.row.tall) ?? c.row.tall ?? c.row.wide;
        if (pick && pick.path === c.info.path) {
          setCrop({ ...c, orient: o });
          return;
        }
        await openFor(c.row, o);
      } }}
      onCancel={() => { posterApi.clear("link").catch(() => {}); p.onClose(); }}
      onPickImage={async (f) => {
        await openPicked(c.row, c.orient, f);
      }}
      onUse={async (choice) => {
        if (c.pending) { const pr = await linkApi.pair(c.row.id, [c.pending], "board"); setReply(pr); }
        const r = await linkApi.setCrop(c.row.id, c.orient, choice.geo, choice.format, choice.quality);
        setReply(r);
        posterApi.clear("link").catch(() => {});
        p.onDone();
      }}
      onDetail={(g) => setDetail(g)} />
  );
}
