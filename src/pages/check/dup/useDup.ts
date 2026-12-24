/* ข้อมูลของแท็บหนังซ้ำ ถาม Rust ใหม่ทุกครั้งที่มีข่าว (แผน encode ชั้น 6.2 · BUGS ข้อ 1186) */
import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useToast } from "../../../components/Toasts";
import { scopeRules } from "../../../lib/adultScope";
import { dupApi, inApp, type DupState } from "../../../lib/api";
import { useLibrary } from "../../../lib/library";
import { usePageActive } from "../../../lib/pageActive";
import { useSettings } from "../../../lib/settings";
import { couples, type Couple } from "./dupCalc";

export function useDup() {
  const active = usePageActive(),
    { movies } = useLibrary(),
    { settings } = useSettings(),
    toast = useToast();
  const { hasAdult } = useMemo(() => scopeRules(settings), [settings]);
  // เปิดที่คลังทั่วไปเสมอ คลังผู้ใหญ่ต้องกดเลือก
  const [adult, setAdult] = useState(false);
  const [got, setGot] = useState<{ adult: boolean; state: DupState } | null>(null);
  const [failed, setFailed] = useState("");
  const [apart, setApart] = useState(false);

  /** ถามอยู่ มีข่าวใหม่ระหว่างนั้นถามอีกรอบเดียว */
  const turn = useRef({ busy: false, again: false, adult });
  const load = useCallback(async () => {
    const t = turn.current;
    t.again = true;
    if (t.busy) return;
    t.busy = true;
    while (t.again) {
      t.again = false;
      const side = t.adult;
      try {
        const state = await dupApi.state(side);
        if (side === turn.current.adult) {
          setGot({ adult: side, state });
          setFailed("");
        }
      } catch (e) {
        setFailed(String(e));
      }
    }
    t.busy = false;
  }, []);
  useEffect(() => {
    if (!active || !inApp) return;
    turn.current.adult = adult;
    const ear = listen("lookalike", () => void load());
    void ear.then(load);
    return () => void ear.then((off) => off());
  }, [active, adult, load, movies]);

  const state = got?.adult === adult ? got.state : null,
    all = useMemo(() => couples(state?.pairs ?? [], movies), [state, movies]),
    shown = all.filter((c) => c.pair.apart === apart);

  const tell = (title: string) => (e: unknown) => toast({ kind: "bad", title, detail: String(e) });
  const say = async ({ pair: { ids } }: Couple, on: boolean) => {
    try {
      await dupApi.not(...ids, on);
      await load();
      toast({
        kind: "ok",
        ms: 4000,
        key: "dup-not",
        title: on ? "จำแล้วว่าไม่ใช่เรื่องเดียวกัน" : "คู่นี้กลับไปอยู่ในรายการแล้ว",
        detail: on ? "เปลี่ยนใจได้ที่ปุ่มคู่ที่ไม่ใช่เรื่องเดียวกันด้านบน" : undefined,
      });
    } catch (e) {
      tell("จำไม่สำเร็จ")(e);
    }
  };
  return {
    adult,
    setAdult: (on: boolean) => {
      setAdult(on);
      setApart(false);
    },
    hasAdult,
    state,
    failed,
    load: () => void load(),
    shown,
    /** กำลังดูคู่ที่บอกว่าไม่ใช่เรื่องเดียวกัน */
    apart,
    setApart,
    hidden: all.filter((c) => c.pair.apart).length,
    movies,
    say,
    start: () => void dupApi.start(adult).then(load).catch(tell("เริ่มหาหนังซ้ำไม่ได้")),
    stop: () => void dupApi.stop().then(load).catch(tell("หยุดไม่สำเร็จ")),
  };
}
export type DupDesk = ReturnType<typeof useDup>;
