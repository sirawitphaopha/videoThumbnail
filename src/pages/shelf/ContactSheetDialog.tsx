/* หน้าต่างปรับแต่งภาพสรุปทั้งเรื่องก่อนส่งออก (AUDIT-2026-12-12 ข้อ 85 · BUGS ข้อ 482.10)
   พี่กันสั่ง "เอาๆๆ คลิกขวาทำได้ เเละมีตัวตั้งค่าด้วยว่าจะเอากี่ภาพ มีหน้าให้ปรับแต่งก่อนส่งออกด้วย"
   เปิดจากคลิกขวาที่หนังบนชั้นวาง ข้อ ภาพสรุปทั้งเรื่อง · จำนวนคอลัมน์กับแถวตั้งต้นมาจากหน้าตั้งค่าหัวข้อเฟรม
   เปลี่ยนจำนวนภาพหรือความกว้าง ถอดภาพใหม่ · เปลี่ยนหัวภาพ เวลา พื้น วาดใหม่ทันที · บันทึกลงโฟลเดอร์ภาพเฟรมของเรื่องนั้น ไม่ทับไฟล์เดิม
   ตัวคิดตำแหน่งกับตัววาด lib/contactSheet.ts · ฝั่ง Rust src-tauri/src/grab/sheet.rs */
import { useEffect, useRef, useState } from "react";
import Dialog from "../../components/Dialog";
import Dropdown from "../../components/Dropdown";
import { Seg, Switch } from "../../components/ui";
import { useToast } from "../../components/Toasts";
import { FRAME_IMG_DEFAULT, grabApi, type Movie } from "../../lib/api";
import { useSettings } from "../../lib/settings";
import { clock, draw, sizeText, tileW, type SheetOpts } from "../../lib/contactSheet";
import { useOnChange } from "../../lib/useOnChange";

const N = Array.from({ length: 10 }, (_, i) => String(i + 1));
const WIDTHS = ["1280", "1920", "2560", "3840"] as const;

export default function ContactSheetDialog(p: { m: Movie; onClose: () => void }) {
  const toast = useToast();
  const { settings } = useSettings();
  const fi = { ...FRAME_IMG_DEFAULT, ...settings?.frameImg };
  const [o, setO] = useState<SheetOpts>({
    cols: fi.sheetCols ?? 4,
    rows: fi.sheetRows ?? 4,
    width: [1280, 1920, 2560, 3840].includes(fi.sheetWidth ?? 1920) ? (fi.sheetWidth ?? 1920) : 1920,
    gap: 6,
    header: true,
    times: true,
    dark: true,
  });
  const [fmt, setFmt] = useState<"png" | "jpg">("png");
  const [frames, setFrames] = useState<{ t: number; img: HTMLImageElement | null }[] | null>(null);
  const [dur, setDur] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [save, setSave] = useState<"idle" | "busy" | "ok">("idle");
  const cv = useRef<HTMLCanvasElement>(null);
  const count = o.cols * o.rows,
    tw = tileW(o);
  // ถอดภาพใหม่เมื่อจำนวนภาพหรือขนาดช่องเปลี่ยน · รอ 300 ms ให้เลือกค่าเสร็จก่อน
  useOnChange([p.m.path, count, tw], () => {
    setFrames(null);
    setErr(null);
  });
  useEffect(() => {
    let live = true;
    const t = window.setTimeout(() => {
      grabApi
        .sheetFrames(p.m.path, count, tw)
        .then(async (r) => {
          const imgs = await Promise.all(
            r.frames.map(
              (f) =>
                new Promise<HTMLImageElement | null>((ok) => {
                  const im = new Image();
                  im.onload = () => ok(im);
                  im.onerror = () => ok(null);
                  im.src = f.data;
                }),
            ),
          );
          if (!live) return;
          setDur(r.duration);
          setFrames(r.frames.map((f, i) => ({ t: f.t, img: imgs[i] })));
        })
        .catch((e) => {
          if (live) setErr(String(e));
        });
    }, 300);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [p.m.path, count, tw]);
  const ar = frames?.find((f) => f.img)?.img
    ? frames.find((f) => f.img)!.img!.naturalWidth / frames.find((f) => f.img)!.img!.naturalHeight
    : 16 / 9;
  const lines = [
    p.m.name + (p.m.ext ? `.${p.m.ext}` : ""),
    `ขนาด ${sizeText(p.m.size)}   ความยาว ${clock(dur || p.m.duration || 0)}   ภาพ ${p.m.video ?? "ไม่ทราบ"}`,
    `เสียง ${p.m.audio.length ? p.m.audio.map((a) => [a.codec, a.layout, a.lang].filter(Boolean).join(" ")).join("  ") : "ไม่มี"}${p.m.subs.length ? `   ซับ ${p.m.subs.length} แทร็ก` : ""}`,
  ];
  useEffect(() => {
    if (!cv.current || !frames) return;
    const font = getComputedStyle(document.body).fontFamily || "sans-serif";
    draw(
      cv.current,
      o,
      ar,
      lines,
      frames.map((f) => f.img),
      frames.map((f) => f.t),
      font,
    );
  });
  const set = (patch: Partial<SheetOpts>) => {
    setO((x) => ({ ...x, ...patch }));
    setSave("idle");
  };
  const doSave = async () => {
    if (!cv.current || !frames || save === "busy") return;
    setSave("busy");
    try {
      const path = await grabApi.sheetSave(
        p.m.path,
        cv.current.toDataURL(fmt === "jpg" ? "image/jpeg" : "image/png", 0.92),
        o.cols,
        o.rows,
      );
      setSave("ok");
      toast({ kind: "ok", title: "บันทึกภาพสรุปแล้ว", detail: path });
    } catch (e) {
      setSave("idle");
      toast({ kind: "bad", title: "บันทึกภาพสรุปไม่สำเร็จ", detail: String(e) });
    }
  };
  const why = !frames ? (err ? "ถอดภาพไม่สำเร็จ" : "รอถอดภาพให้ครบก่อน") : save === "busy" ? "กำลังบันทึก" : null;
  return (
    <Dialog
      open
      onClose={p.onClose}
      kind="work"
      width={980}
      title={`ภาพสรุปทั้งเรื่อง ${p.m.name}`}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={p.onClose}>
            ปิด
          </button>
          <button
            type="button"
            className={"btn " + (why ? "btn-wait" : "btn-main")}
            aria-disabled={why ? true : undefined}
            title={why ?? `บันทึกลงโฟลเดอร์ภาพเฟรมของเรื่องนี้ เป็น ${fmt.toUpperCase()}`}
            onClick={() => void doSave()}
            data-sheet-save
          >
            {save === "busy" ? "กำลังบันทึก…" : save === "ok" ? "บันทึกแล้ว" : `บันทึกเป็น ${fmt.toUpperCase()}`}
          </button>
        </>
      }
    >
      <div className="sheet-ctl" data-sheet-ctl>
        <label>
          คอลัมน์{" "}
          <Dropdown
            label="จำนวนคอลัมน์"
            value={String(o.cols)}
            onChange={(v) => set({ cols: Number(v) })}
            options={N.map((v) => ({ value: v, label: v }))}
          />
        </label>
        <label>
          แถว{" "}
          <Dropdown
            label="จำนวนแถว"
            value={String(o.rows)}
            onChange={(v) => set({ rows: Number(v) })}
            options={N.map((v) => ({ value: v, label: v }))}
          />
        </label>
        <label>
          กว้าง{" "}
          <Seg
            small
            label="ความกว้างของภาพสรุป"
            value={String(o.width) as (typeof WIDTHS)[number]}
            onChange={(v) => set({ width: Number(v) })}
            options={WIDTHS.map((w) => ({ value: w, label: w }))}
          />
        </label>
        <label>
          พื้น{" "}
          <Seg
            small
            label="สีพื้นของภาพสรุป"
            value={o.dark ? "dark" : "light"}
            onChange={(v) => set({ dark: v === "dark" })}
            options={[
              { value: "dark", label: "มืด" },
              { value: "light", label: "สว่าง" },
            ]}
          />
        </label>
        <label>
          หัวภาพ <Switch on={o.header} onChange={(header) => set({ header })} label="หัวภาพบอกชื่อไฟล์และข้อมูลหนัง" />
        </label>
        <label>
          เวลา <Switch on={o.times} onChange={(times) => set({ times })} label="เวลาบนแต่ละภาพ" />
        </label>
        <label>
          ชนิดไฟล์{" "}
          <Seg
            small
            label="ชนิดไฟล์ภาพสรุป"
            value={fmt}
            onChange={(v) => {
              setFmt(v);
              setSave("idle");
            }}
            options={[
              { value: "png", label: "PNG" },
              { value: "jpg", label: "JPG" },
            ]}
          />
        </label>
      </div>
      <div className="small" style={{ margin: "6px 0 8px" }} data-sheet-info>
        {count} ภาพ กระจายเท่ากันทั้งเรื่อง ภาพละ {tw} จุด แผ่นกว้าง {o.width} จุด
      </div>
      <div className="sheet-view" data-sheet-view>
        {err ? (
          <div className="small" style={{ color: "var(--bad)" }} data-sheet-err>
            ถอดภาพไม่สำเร็จ {err}
          </div>
        ) : !frames ? (
          <div className="skel sheet-skel" aria-busy="true" data-sheet-loading />
        ) : (
          <canvas ref={cv} data-sheet-canvas={count} />
        )}
      </div>
    </Dialog>
  );
}
