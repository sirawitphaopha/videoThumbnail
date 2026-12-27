/* เปิดแผ่น เลือกเรื่อง แล้วคัดลอกออกมาทีละเรื่อง (แผน encode ชั้น 5.3) · ปิดหน้าต่างระหว่างคัดลอกไม่ได้ ต้องกดหยุดก่อน */
import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef, useState } from "react";
import { inApp, type EncodeProgress } from "../../../lib/api";
import { discApi, type Disc } from "../../../lib/api/disc";
import { discName, namesOf, picksOf } from "../../../lib/encode/disc";
import { problemOf } from "../../../lib/encode/problem";
import type { EncodePg } from "../useEncodePage";

export type DiscState =
  { kind: "ask" } | { kind: "read" } | { kind: "bad"; text: string } | { kind: "list"; disc: Disc };
/** กำลังคัดลอกเรื่องที่ n จาก of */
export type Copying = { n: number; of: number; pct: number };

export function useDisc(pg: EncodePg, first?: string) {
  /** turn เปลี่ยนทุกครั้งที่เลือก เลือกแผ่นเดิมซ้ำคืออ่านใหม่ */
  const [asked, setAsked] = useState({ path: first ?? "", turn: 0 }),
    [state, setState] = useState<DiscState>(first ? { kind: "read" } : { kind: "ask" }),
    [picked, setPicked] = useState<number[]>([]),
    [name, setName] = useState(""),
    [copying, setCopying] = useState<Copying | null>(null),
    [failed, setFailed] = useState<string[] | null>(null),
    [warned, setWarned] = useState<string[]>([]),
    [reading, setReading] = useState("");
  const look = useRef("");
  const job = useRef(""),
    stopped = useRef(false);

  const { path } = asked;
  const insert = (next: string) => {
    setState({ kind: "read" });
    setReading("");
    setFailed(null);
    setWarned([]);
    setAsked(({ turn }) => ({ path: next, turn: turn + 1 }));
  };
  // เปิดแผ่นใหม่ระหว่างอ่านแผ่นเก่า ผลของแผ่นเก่าต้องไม่ทับ
  useEffect(() => {
    if (!asked.path) return;
    let live = true;
    const id = `disc-look-${Date.now()}-${asked.turn}`;
    look.current = id;
    discApi.look(id, asked.path).then(
      (disc) => {
        if (!live) return;
        setPicked(picksOf(disc));
        setName(discName(disc.name));
        setState({ kind: "list", disc });
      },
      (e) => {
        const p = problemOf(e, "เปิดแผ่นนี้ไม่ได้");
        if (live) setState({ kind: "bad", text: [p.title, ...p.detail].join("  ") });
      },
    );
    // เลือกแผ่นใหม่หรือปิดหน้าต่าง แผ่นเดิมเลิกอ่าน
    return () => {
      live = false;
      void discApi.stop(id);
    };
  }, [asked]);

  useEffect(() => {
    if (!inApp) return;
    const off = listen<EncodeProgress>("venc-progress", ({ payload }) => {
      if (payload.id === look.current) setReading(payload.step.phase);
      else if (payload.id === job.current) setCopying((c) => c && { ...c, pct: payload.step.pct });
    });
    return () => void off.then((stop) => stop());
  }, []);

  const go = async () => {
    if (state.kind !== "list" || copying) return;
    const titles = state.disc.titles.filter((t) => picked.includes(t.id)).sort((a, b) => a.id - b.id),
      names = namesOf(
        name.trim(),
        titles.map((t) => t.id),
      ),
      made: string[] = [],
      told: string[] = [];
    stopped.current = false;
    setFailed(null);
    setWarned([]);
    try {
      for (const [i, t] of titles.entries()) {
        job.current = `disc-${Date.now()}-${t.id}`;
        setCopying({ n: i + 1, of: titles.length, pct: 0 });
        const pick = { path, title: t.id, seconds: t.seconds, dir: pg.set.dir, name: names[i]! };
        const { path: file, notes } = await discApi.copy(job.current, pick);
        made.push(file);
        told.push(...notes.map((note) => `${pick.name}  ${note}`));
        if (stopped.current) break;
      }
    } catch (e) {
      const p = problemOf(e, "คัดลอกจากแผ่นไม่สำเร็จ");
      if (p.kind !== "cancelled") setFailed([p.title, ...p.detail]);
    }
    job.current = "";
    setCopying(null);
    setWarned(told);
    // ตอนที่คัดลอกเสร็จก่อนล้มหรือก่อนหยุดยังใช้ได้
    const ok = made.length ? await pg.acts.add(made.map((file) => ({ path: file }))) : false;
    // มีเรื่องที่ควรรู้ เปิดหน้าต่างค้างไว้ให้อ่านก่อน
    if (ok && made.length === titles.length && !told.length) pg.setDlg(null);
  };
  const stop = () => {
    stopped.current = true;
    void discApi.stop(job.current);
  };
  const toggle = (id: number) => setPicked((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));
  return { path, insert, state, reading, picked, toggle, name, setName, copying, failed, warned, go, stop } as const;
}
export type DiscTools = ReturnType<typeof useDisc>;
