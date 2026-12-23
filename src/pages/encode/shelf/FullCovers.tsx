/* แถวปกขนาดเต็มที่เก็บไว้ ในหน้าตั้งค่า (BUGS ข้อ 1105 · รายงานข้อ 14.11.5 14.13.8)
   ลบหนังแล้วปกของไฟล์ที่แปลงยังอยู่เพราะโปรแกรมเก็บภาพเต็มไว้อีกชุด · อ่านไม่ได้บอกตรง ๆ ไม่เขียนว่าศูนย์ */
import { useCallback, useEffect, useState } from "react";
import Dialog from "../../../components/Dialog";
import { IbEraser, IbTick, IbTrash, IcFolder } from "../../../components/icons";
import InfoTip from "../../../components/InfoTip";
import { useToast } from "../../../components/Toasts";
import { Phr, Switch } from "../../../components/ui";
import { api, vencShelfApi, type FullCovers } from "../../../lib/api";
import { fmtSize } from "../../../lib/format";
import { tip } from "../../../lib/tips";
import { problemOf } from "../problem";
import { titled } from "../marks";
import "../../../styles/encode/shelf.css";

type Kept = FullCovers | "failed" | null;

function says(kept: Kept): string {
  if (kept === "failed") return "อ่านจำนวนปกที่เก็บไว้ไม่ได้";
  if (!kept) return "กำลังดูปกที่เก็บไว้";
  const have = kept.count ? `เก็บไว้ ${kept.count} ภาพ ใช้พื้นที่ ${fmtSize(kept.bytes)}` : "ยังไม่มีปกที่เก็บไว้";
  return kept.left ? `${have} ยังเหลืออีก ${kept.left} เรื่องที่ยังไม่ได้เก็บ` : have;
}

/** shown หัวข้อนี้เปิดอยู่ เปิดเมื่อไหร่นับใหม่ */
export default function FullCoversRow({ shown }: { shown: boolean }) {
  const toast = useToast(),
    [kept, setKept] = useState<Kept>(null),
    [ask, setAsk] = useState<"unused" | "all" | null>(null),
    [busy, setBusy] = useState(false);
  const read = useCallback(() => vencShelfApi.covers().then(setKept, () => setKept("failed")), []);
  useEffect(() => {
    if (shown) void read();
  }, [shown, read]);

  const run = async (title: string, job: () => Promise<unknown>) => {
    if (busy) return false;
    setBusy(true);
    let ok = true;
    try {
      await job();
    } catch (e) {
      const p = problemOf(e, title);
      toast({ kind: "bad", title: p.title, detail: p.detail.join("  ") });
      ok = false;
    }
    await read();
    setBusy(false);
    return ok;
  };
  const clear = async () => {
    const unused = ask === "unused";
    if (await run("ลบปกที่เก็บไว้ไม่ได้", () => vencShelfApi.coversClear(unused)))
      toast({ kind: "ok", ms: 3000, title: unused ? "ลบปกที่ไม่ใช้แล้ว" : "ลบปกที่เก็บไว้ทั้งหมดแล้ว" });
    setAsk(null);
  };

  const known = kept && kept !== "failed" ? kept : null,
    none = !known ? says(kept) : known.count ? null : "ยังไม่มีปกที่เก็บไว้";
  const button = (mark: string, icon: React.ReactNode, label: string, onClick: () => void) => (
    <button
      type="button"
      className={"btn btn-sm " + (none ? "btn-wait" : "btn-ghost")}
      aria-disabled={!!none || undefined}
      title={none ?? undefined}
      onClick={() => {
        if (!none) onClick();
      }}
      {...{ [mark]: "" }}
    >
      {icon}
      {label}
    </button>
  );
  return (
    <div className="setrow" data-fullcover>
      <div className="lbl">
        <span>
          ปกขนาดเต็มที่เก็บไว้ <InfoTip title="ปกขนาดเต็มที่เก็บไว้" tip={tip("encode.shelf.covers")} />
        </span>
        <span className="small" data-fullcover-stat>
          <Phr>{says(kept)}</Phr>
        </span>
        {known?.trouble && (
          <span className="small es-coverbad" data-fullcover-trouble>
            <Phr>{known.trouble}</Phr>
          </span>
        )}
      </div>
      <span className="es-setbtns">
        {button("data-fullcover-open", <IcFolder size={15} />, "เปิดโฟลเดอร์", () => {
          if (known) void run("เปิดโฟลเดอร์ไม่ได้", () => api.revealMovie(known.dir));
        })}
        {button("data-fullcover-unused", <IbEraser size={15} />, "ลบที่ไม่ใช้", () => setAsk("unused"))}
        {button("data-fullcover-all", <IbTrash size={15} />, "ลบทั้งหมด", () => setAsk("all"))}
        <Switch
          on={!!known?.on}
          disabled={!known || busy}
          onChange={(on) => void run("เปลี่ยนการเก็บปกไม่ได้", () => vencShelfApi.coversRun(on))}
          label="เก็บปกขนาดเต็มของหนังในคลังให้เอง"
        />
      </span>
      {ask && known && <ClearAsk all={ask === "all"} kept={known} busy={busy} go={clear} close={() => setAsk(null)} />}
    </div>
  );
}

type AskProps = { all: boolean; kept: FullCovers; busy: boolean; go: () => Promise<void>; close: () => void };
function ClearAsk({ all, kept, busy, go, close }: AskProps) {
  const leave = () => {
    if (!busy) close();
  };
  return (
    <Dialog
      open
      confirm
      splitActions
      width={500}
      onClose={leave}
      title={titled(all ? <IbTrash size={17} /> : <IbEraser size={17} />, all ? "ลบปกที่เก็บไว้ทั้งหมด" : "ลบปกที่ไม่ใช้แล้ว")}
      actions={
        <>
          <button
            type="button"
            className="btn btn-danger"
            aria-disabled={busy || undefined}
            onClick={() => void go()}
            data-fullcover-go
          >
            <IbTrash size={15} />
            {busy ? "กำลังลบ…" : all ? `ลบทั้ง ${kept.count} ภาพ` : "ลบที่ไม่ใช้"}
          </button>
          <button type="button" className="btn btn-ghost" aria-disabled={busy || undefined} onClick={leave}>
            <IbTick size={14} />
            เก็บไว้
          </button>
        </>
      }
    >
      <div className="enc-dlg" data-enc-dlg="es-covers">
        <p>
          <Phr>
            {all
              ? `ปก ${kept.count} ภาพ ขนาด ${fmtSize(kept.bytes)} จะลงถังขยะของ Windows และโปรแกรมหยุดเก็บจนกว่าจะเปิดสวิตช์อีกครั้ง ไฟล์ที่แปลงซึ่งเรื่องต้นทางไม่อยู่แล้วอาจไม่มีปกให้เห็น`
              : "ลบเฉพาะปกที่ไม่มีทั้งหนังในคลังและไฟล์ที่แปลงใช้อยู่ ปกที่ลบลงถังขยะของ Windows กู้คืนได้"}
          </Phr>
        </p>
        <p className="small">ไฟล์หนังกับปกที่ฝังอยู่ในหนังไม่ถูกแตะ</p>
      </div>
    </Dialog>
  );
}
