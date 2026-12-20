/* สถานะกับคำสั่งของหน้าต่างเปิดเว็บหาข้อมูล เปิดเว็บ อ่านทั้งหน้า ลากกรอบ บันทึก (แยกจาก JavWebDialog.tsx BUGS ข้อ 856) */
import { useEffect, useRef, useState } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import {
  EV_TOOLS_DO,
  EV_TOOLS_HELLO,
  EV_TOOLS_STATE,
  EV_WEB_CLOSED,
  type WebToolsDo,
  type WebToolsState,
} from "../../lib/webTools";
import { useToast } from "../../components/Toasts";
import { javApi, type JavMeta, type Movie } from "../../lib/api";
import { isNetOffline, useJavMeta } from "../../lib/javMeta";
import { isRoman } from "../../lib/roman";
import {
  GRAB_FIELDS,
  blankMeta,
  grabText,
  mergeActresses,
  overFieldsOf,
  withFields,
  type RegionPick,
  type Site,
  type WebPreview,
} from "./javWebFields";

export type JavWebProps = {
  open: boolean;
  onClose: () => void;
  m: Movie;
  initialCode: string;
  /** เว็บที่เลือกไว้ตอนเปิด เช่นกดหาชื่อนักแสดงจากหน้าต่างดึงข้อมูล เปิดที่ JavLibrary (BUGS ข้อ 584.7) */
  initialSite?: Site;
  /** อ่านทั้งหน้าแล้วได้ข้อมูล ส่งกลับให้หน้าที่เปิดมาอัปเดตแถวของตัวเอง (BUGS ข้อ 584.7) */
  onSaved?: (m: JavMeta) => void;
  /** เปิดจากปุ่มหาชื่อนักแสดง อ่านหน้าแล้วเอาเฉพาะชื่อนักแสดง ไม่แตะช่องอื่น (BUGS ข้อ 634) */
  castOnly?: boolean;
};

/** แถวเครื่องมือในหน้าต่างเว็บ ส่งคำสั่งมาทำที่นี่ สถานะส่งกลับไปแสดงที่นั่น (BUGS ข้อ 584.12 · src/lib/webTools.ts) */
function useWebToolsLink(state: WebToolsState, onDo: (d: WebToolsDo) => void, onClosed: () => void) {
  const last = useRef({ state, onDo, onClosed });
  useEffect(() => {
    last.current = { state, onDo, onClosed };
  });
  useEffect(() => {
    void emit(EV_TOOLS_STATE, state);
  }, [JSON.stringify(state)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const all = [
      listen(EV_TOOLS_HELLO, () => void emit(EV_TOOLS_STATE, last.current.state)),
      listen<WebToolsDo>(EV_TOOLS_DO, (e) => last.current.onDo(e.payload)),
      listen(EV_WEB_CLOSED, () => last.current.onClosed()),
    ];
    return () => {
      void emit(EV_TOOLS_STATE, null);
      all.forEach((a) => void a.then((stop) => stop()));
    };
  }, []);
}

export function useJavWeb(p: JavWebProps) {
  const { map, save } = useJavMeta();
  const toast = useToast();
  const [site, setSite] = useState<Site>(p.initialSite ?? "javbus");
  const [code, setCode] = useState(p.initialCode || p.m.name);
  const [busy, setBusy] = useState(false);
  const [sniping, setSniping] = useState(false);
  const [pick, setPick] = useState<RegionPick | null>(null);
  /** เปิดหน้าต่างเว็บแล้วหรือยัง · ยังไม่เปิด ปุ่มอ่านทั้งหน้ากับลากกรอบจางพร้อมเหตุผล
   *  (BUGS ข้อ 584.11 พี่กันทัก "คนใช้จะรู้เหรอว่าต้องเปิดน้าเว็บก่อน ปุ่มไหนยังไม่ได้ใช้ก็ทำให้กดไม่ได้สิ")
   *  เปลี่ยนเว็บหรือรหัสต้องเปิดใหม่ เพราะหน้าต่างเว็บยังเป็นหน้าเดิม */
  const [opened, setOpened] = useState(false);
  /** ข้อความผลล่าสุดที่แสดงในแถวเครื่องมือของหน้าต่างเว็บ (BUGS ข้อ 584.12) */
  const [msg, setMsg] = useState<NonNullable<WebToolsState>["msg"]>(null);
  /** ข้อมูลที่อ่านจากเว็บ รอให้ผู้ใช้ตรวจแล้วเลือกช่องก่อนบันทึก (BUGS ข้อ 625) */
  const [preview, setPreview] = useState<WebPreview | null>(null);
  /** ยืนยันเขียนทับข้อมูลเดิมก่อนบันทึก (BUGS ข้อ 638) */
  const [askOver, setAskOver] = useState(false);
  /** ข้อความสรุปเรื่องชื่อนักแสดงจาก R18 */
  const [r18Note, setR18Note] = useState("");

  useEffect(() => {
    if (!sniping) return;
    const t = window.setInterval(async () => {
      try {
        const res: RegionPick | null = await javApi.webRegionPoll();
        // กด Esc หรือลากกรอบเล็กเกิน หยุดรอ ปุ่มไม่ค้าง (AUDIT-2026-12-12 ข้อ 31 · BUGS ข้อ 450.4)
        if (res?.cancel) {
          setSniping(false);
          return;
        }
        if (res) {
          setSniping(false);
          setPick(res);
          toast({ kind: "ok", title: "จับข้อมูลในกรอบที่ลากแล้ว", key: "jav-web-pick" });
        }
      } catch {
        /* รอรอบถัดไป */
      }
    }, 300);
    return () => window.clearInterval(t);
  }, [sniping, toast]);

  const openWeb = async () => {
    if (isNetOffline()) {
      toast({
        kind: "warn",
        title: "คอมพิวเตอร์ไม่ได้เชื่อมต่ออินเทอร์เน็ต",
        detail: "กรุณาเชื่อมต่อ Wi-Fi หรือสาย LAN ก่อนเปิดเว็บ",
        key: "jav-web-offline",
      });
      return;
    }
    setBusy(true);
    try {
      await javApi.webOpen(site, code.trim(), p.m.id);
      setOpened(true);
    } catch (e) {
      toast({ kind: "bad", title: "เปิดหน้าต่างเว็บไม่ได้", detail: String(e), key: "jav-web-open" });
    } finally {
      setBusy(false);
    }
  };

  const grab = async () => {
    setBusy(true);
    setR18Note("");
    try {
      // อ่านทั้งหน้า แล้วขึ้นหน้าต่างให้เลือกช่องก่อนบันทึก (BUGS ข้อ 625)
      let got = await javApi.webGrab(p.m.id, code.trim());
      const old = map[p.m.id];
      // ปุ่มหาชื่อนักแสดง: ถาม R18 อีกทาง ระบบเก็บชื่อแบบนามสกุลก่อน · R18 ส่ง name_romaji มาแบบนั้น (BUGS ข้อ 638)
      if (code.trim()) {
        try {
          const r18 = await javApi.fetchOne(p.m.id, code.trim(), false, true);
          got = { ...got, actresses: mergeActresses(r18.actresses, got.actresses) };
          setR18Note(
            r18.actresses.length
              ? "ชื่อนักแสดงใช้ข้อมูลจาก R18 ร่วมกับหน้าเว็บ เรียงนามสกุลก่อนชื่อ"
              : "R18 ไม่มีรายชื่อนักแสดง ใช้ชื่อจากหน้าเว็บ",
          );
        } catch (e) {
          setR18Note("ดึงชื่อจาก R18 ไม่ได้: " + String(e));
        }
      }
      const fields = GRAB_FIELDS.filter((f) => {
        if (p.castOnly && f !== "actresses") return false;
        return !!grabText(got, f).trim();
      });
      if (!fields.length) {
        const none = p.castOnly ? "ไม่พบชื่อนักแสดงจาก R18 หรือหน้าเว็บ" : "ไม่พบข้อมูลใหม่จากหน้านี้";
        toast({ kind: "info", title: none, key: "jav-web-grab", ms: 4000 });
        setMsg({ kind: "info", text: none });
        return;
      }
      setMsg(null);
      setPreview({ got, old, fields, on: fields });
    } catch (e) {
      toast({ kind: "warn", title: "ยังอ่านข้อมูลไม่ได้", detail: String(e), key: "jav-web-grab", ms: 6000 });
      setMsg({ kind: "warn", text: "ยังอ่านข้อมูลไม่ได้ " + String(e) });
    } finally {
      setBusy(false);
    }
  };

  /** ไม่บันทึก แค่ปิดหน้าตรวจ · ตัวอ่านหน้าเว็บยังไม่ได้บันทึกอะไร ไม่มีอะไรต้องถอยคืน เดิมเขียนข้อมูลเก่าทับของที่ดึงมาใหม่ทางอื่น (BUGS ข้อ 709) */
  const cancelPreview = () => {
    if (!preview) return;
    setAskOver(false);
    setR18Note("");
    setPreview(null);
  };

  const doSavePreview = async () => {
    const pv = preview;
    if (!pv || pv.on.length === 0) return;
    setBusy(true);
    try {
      // ยังไม่มีข้อมูลเดิม ใส่รหัสเรื่องไว้เสมอ เดิมหาเฉพาะชื่อนักแสดงแล้วได้ข้อมูลที่ไม่มีรหัส (BUGS ข้อ 856)
      const base = pv.old ?? {
        ...blankMeta(pv.got.movieId, pv.got.code || code.trim().toUpperCase()),
        covers: pv.got.covers,
      };
      const next = withFields(base, pv.got, pv.on);
      next.source = p.castOnly ? pv.old?.source || pv.got.source || "WebView" : pv.got.source || "WebView";
      next.updatedAt = new Date().toISOString();
      const saved = await save(next);
      toast({
        kind: "ok",
        title: p.castOnly ? "บันทึกชื่อนักแสดงแล้ว" : `บันทึก ${saved.code} แล้ว`,
        detail: p.castOnly ? `${saved.actresses.length} คน` : `ดึงจาก ${saved.source}`,
        key: "jav-web-grab",
      });
      setAskOver(false);
      setR18Note("");
      setPreview(null);
      p.onSaved?.(saved);
      void javApi.webClose();
      p.onClose();
    } catch (e) {
      toast({ kind: "bad", title: "บันทึกข้อมูลไม่สำเร็จ", detail: String(e), key: "jav-web-grab" });
    } finally {
      setBusy(false);
    }
  };

  const savePreview = async () => {
    const pv = preview;
    if (!pv || pv.on.length === 0) return;
    if (overFieldsOf(pv).length > 0) {
      setAskOver(true);
      return;
    }
    await doSavePreview();
  };

  const startRegion = async () => {
    try {
      await javApi.webRegionStart();
      setSniping(true);
      toast({
        kind: "info",
        title: "ลากกรอบบนหน้าต่างเว็บได้เลย",
        detail: "ลากคลุมส่วนที่ต้องการดึงข้อมูลแล้วปล่อยเมาส์",
        key: "jav-web-region",
      });
    } catch (e) {
      toast({ kind: "bad", title: "เริ่มลากกรอบไม่ได้", detail: String(e), key: "jav-web-region" });
    }
  };

  const applyRegion = async (kind: "title" | "actresses" | "studio" | "cover") => {
    if (!pick) return;
    const cur = map[p.m.id] ?? { ...blankMeta(p.m.id, code.trim().toUpperCase()), source: "WebView" };
    const next = { ...cur, updatedAt: new Date().toISOString() };
    if (kind === "title") next.titleOrig = pick.text;
    else if (kind === "studio") next.studio = pick.links[0] || pick.text;
    else if (kind === "cover") next.coverUrl = pick.imageUrl;
    else if (kind === "actresses") {
      const list = (pick.links.length ? pick.links : pick.text.split(/[,\s]+/)).map((s) => s.trim()).filter(Boolean);
      next.actresses = list.map((name) => ({
        name,
        romaji: isRoman(name) ? name : "",
        kanji: isRoman(name) ? "" : name,
        aliases: [],
      }));
    }
    await save(next);
    p.onSaved?.(next);
    setPick(null);
    setMsg({ kind: "ok", text: "บันทึกส่วนที่เลือกแล้ว" });
    toast({ kind: "ok", title: "บันทึกส่วนที่เลือกแล้ว", key: "jav-web-apply" });
  };

  const state: WebToolsState = opened ? { code: code.trim().toUpperCase(), busy, sniping, msg, pick } : null;
  useWebToolsLink(
    state,
    (d) => {
      if (busy) return;
      if (d.action === "grab") void grab();
      else if (d.action === "region") {
        if (sniping) setSniping(false);
        else {
          setMsg(null);
          void startRegion();
        }
      } else if (d.action === "apply") void applyRegion(d.kind);
      else if (d.action === "dropPick") setPick(null);
    },
    // หน้าต่างเว็บถูกปิดแล้ว ต้องกลับเป็นยังไม่เปิด ปุ่มลากกรอบกับอ่านทั้งหน้าจึงกดไม่ได้ (BUGS ข้อ 621)
    () => {
      setOpened(false);
      setSniping(false);
      setPick(null);
      setMsg(null);
    },
  );

  const close = () => {
    setSniping(false);
    void javApi.webClose();
    p.onClose();
  };
  return {
    p,
    site,
    setSite,
    code,
    setCode,
    busy,
    sniping,
    setSniping,
    pick,
    opened,
    setOpened,
    preview,
    setPreview,
    askOver,
    setAskOver,
    r18Note,
    openWeb,
    grab,
    cancelPreview,
    savePreview,
    doSavePreview,
    startRegion,
    applyRegion,
    close,
  };
}
export type JavWebCtx = ReturnType<typeof useJavWeb>;
