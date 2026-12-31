/* ข้อความผลงานที่อยู่ติดปุ่มหรือช่องที่กด แทนแถบแจ้งลอยที่บังจอ (BUGS ข้อ 1441.3)
   สำเร็จจางหายเองใน 1.5 วินาที · ผิดพลาดกับเตือนอยู่จนกดปิดหรือกดทำใหม่ · มีทีละข้อความ อันใหม่แทนอันเดิม
   รับค่าแบบเดียวกับแถบแจ้ง (Toasts.tsx) วาง said ไว้ข้างปุ่มที่กด */
import { useCallback, useEffect, useState } from "react";
import Dialog from "./Dialog";
import { IcClose } from "./icons";
import type { ToastKind } from "./Toasts";
import { Phr, StatIcon } from "./ui";

type Said = { kind: ToastKind; title: string; detail?: string };
const OK_MS = 1500;
/** ให้เห็นผลข้างปุ่มก่อน แล้วค่อยปิดหน้าต่าง */
export const seen = () => new Promise<void>((ok) => window.setTimeout(ok, OK_MS));

export function useSay(): { say: (s: Said) => void; hush: () => void; said: React.ReactNode } {
  const [now, setNow] = useState<Said | null>(null);
  useEffect(() => {
    if (now?.kind !== "ok") return;
    const t = window.setTimeout(() => setNow(null), OK_MS);
    return () => window.clearTimeout(t);
  }, [now]);
  const hush = useCallback(() => setNow(null), []);
  const say = useCallback((s: Said) => setNow({ ...s }), []);
  return {
    say,
    hush,
    said: now && (
      <div className={"say " + now.kind} role={now.kind === "bad" ? "alert" : "status"} data-say={now.kind}>
        <StatIcon kind={now.kind} />
        <div className="say-t">
          <b>{now.title}</b>
          {now.detail?.split(/ · |  /).map((line) => (
            <div key={line}>
              <Phr>{line}</Phr>
            </div>
          ))}
        </div>
        {now.kind !== "ok" && (
          <button type="button" className="x" aria-label="ปิดข้อความนี้" title="ปิดข้อความนี้" onClick={hush}>
            <IcClose size={13} />
          </button>
        )}
      </div>
    ),
  };
}

/** งานพังตอนที่ไม่มีหน้าต่างหรือปุ่มให้ข้อความเกาะ บอกในหน้าต่างเล็ก */
export function SayBox(p: { said: React.ReactNode; title: string; onClose: () => void }) {
  return (
    <Dialog
      open={!!p.said}
      onClose={p.onClose}
      kind="menu"
      title={p.title}
      said={p.said}
      actions={
        <button type="button" className="btn btn-ghost" onClick={p.onClose}>
          <IcClose size={13} />
          ปิด
        </button>
      }
    />
  );
}
