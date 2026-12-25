/* ค่ากับงานของหน้าแปลงเสียง (แยกจาก ConvertPane.tsx BUGS ข้อ 1194) */
import { useEffect, useMemo, useState } from "react";
import { useCtx } from "../../../components/CtxMenu";
import { addFiles, type QItem, setOutDir, useConvQueue } from "../../../lib/convertJob";
import { useToast } from "../../../components/Toasts";
import { checkApi, encodeApi, type EncoderInfo, type EncodeSpec, pickAudioFiles, pickFolder } from "../../../lib/api";
import { CODECS } from "../../../lib/codecs";
import { presetSpec } from "../../../components/CodecPanel";
import { dirOf, specLabel } from "./convText";
import { spaceShort, useFree } from "../../../lib/drives";

/** วงเล็บท้ายตัวเลือกในดรอปดาวน์ชนิดเสียง · ชื่อแบบบอกช่องเสียงอยู่แล้ว (หนัง 5.1 ch ดี) ไม่บอกซ้ำในวงเล็บ ตัวอื่นเหลือ 2.0 ch
    ทั้งรายการเป็นชนิดเสียง และ ch บอกว่าเป็นช่องเสียงแล้ว (เติม ch แล้วตัวเลือกยาวเกินปุ่มตั้งค่า เจอตอนรันตัวตรวจ 11 พ.ย. 2569) */
const ddDetail = (label: string, detail: string) => {
  const ch = label.match(/\d\.\d ch/)?.[0];
  return ch ? detail.replace(` เสียง ${ch}`, "") : detail.replace(/ เสียง (\d\.\d ch)/, " $1");
};

export type ConvProps = {
  onCompare: (a: string, b: string, note: string, track: number) => void;
  onTags: (path: string) => void;
  onOpen?: (path: string) => void;
};
/** คิว ตัวเข้ารหัส รายการชนิดเสียง และแผงตั้งค่า */
export function useConvBase() {
  // เมนูคลิกขวาของแถวในคิว (BUGS ข้อ 164.5)
  const qm = useCtx<QItem>();
  const q = useConvQueue();
  const toast = useToast();
  // กดเล่นจากคิวได้เลย แปลงเสร็จเปิดไฟล์ใหม่ ยังไม่แปลงเปิดไฟล์เดิม เริ่มจากต้นไฟล์ (พี่กันสั่ง 9 พ.ย. 2569 "อยากให้กดเล่นจากคิวนี้ได้เลย ทำเป็น icon มา")
  const playFile = async (p: string) => {
    try {
      const r = await checkApi.playAt(p, 0);
      toast({ kind: "ok", title: r.player ? `เปิดด้วย ${r.player}` : "เปิดด้วยโปรแกรมหลักของ Windows แล้ว" });
    } catch (e) {
      toast({ kind: "bad", title: "เปิดเล่นไม่ได้", detail: String(e) });
    }
  };
  const [encs, setEncs] = useState<EncoderInfo[] | null>(null);
  /** แผงตั้งค่าที่เปิดอยู่ · all = ตั้งทีเดียวทั้งคิว · เลขแถว = ตั้งไฟล์นั้น */
  const [panel, setPanel] = useState<string | null>(null);
  const openPanel = (k: string) => setPanel(k);
  useEffect(() => {
    encodeApi.status().then(setEncs, () => setEncs([]));
  }, []);
  /** ชุดค่าทุกชนิดเสียงในดรอปดาวน์ · ค่าที่ตั้งเองในแผงไม่ตรงชุดไหน ก็ยังขึ้นชื่อค่าที่ใช้อยู่ */
  // แบ่งสองกลุ่มใหญ่ เสียคุณภาพ กับ ไม่เสียคุณภาพ หัวย่อยตามชนิด (BUGS ข้อ 27 พี่กันหา ALAC ไม่เจอ)
  const presets = useMemo(
    () =>
      [false, true].flatMap((ll) =>
        CODECS.filter((c) => !!c.lossless === ll).flatMap((c) =>
          c.presets.map((pr, i) => ({
            value: c.id + ":" + i,
            label: c.name + " " + pr.label + " (" + ddDetail(pr.label, pr.detail) + ")",
            group: ll ? "ไม่เสียคุณภาพ (Lossless)" : "เสียคุณภาพ (Lossy)",
            sub: c.name,
            spec: presetSpec(c, i, encs),
          })),
        ),
      ),
    [encs],
  );
  const presetOf = (sp: EncodeSpec) =>
    presets.find((x) => x.spec.codec === sp.codec && specLabel(x.spec) === specLabel(sp))?.value ?? "";
  const specOf = (v: string) => presets.find((x) => x.value === v)?.spec ?? null;
  return { qm, q, toast, playFile, encs, panel, setPanel, openPanel, presets, presetOf, specOf };
}
export type C1 = ConvProps & ReturnType<typeof useConvBase>;

/** ตัวเลขของคิว ที่ว่างของไดรฟ์ และไฟล์ที่ตั้งค่าอยู่ */
export function useConvCount(pg: C1) {
  const { q, panel } = pg;

  const n = q.items.length;
  const done = q.items.filter((x) => x.state === "done").length;
  const work = q.items.filter((x) => x.state === "work").length;
  const wait = q.items.filter((x) => x.state === "wait").length;
  // ปุ่มท้ายหน้าทำเฉพาะแถวที่ติ๊ก (พี่กันสั่ง 9 พ.ย. 2569 "เราขอปุ่มกดแปลง ทีละไฟล์ และปุ่มติ๊กเลือกด้วย")
  const waiting = q.items.filter((x) => x.state === "wait" && !x.bad),
    ticked = waiting.filter((x) => x.picked).length;
  // ที่ว่างของไดรฟ์ที่จะเก็บไฟล์ใหม่ · สูตรเดียวกับ convert.rs ไม่เสียคุณภาพราวความยาว × อัตราสุ่ม × ช่อง × 3 ไบต์ เสียคุณภาพราว 125 KB ต่อวินาที เผื่อไฟล์ละ 16 MB
  // รวมทุกไฟล์ที่ติ๊กไว้ซึ่งลงไดรฟ์เดียวกับไฟล์แรก ไม่พอเตือนข้างปุ่มแปลงก่อนกด (BUGS ข้อ 94)
  const outOf = (it: QItem) => q.outDir ?? dirOf(it.path);
  const pickedFiles = waiting.filter((x) => x.picked && x.file);
  const firstOut = pickedFiles.length ? outOf(pickedFiles[0]) : null;
  const convFree = useFree(firstOut);
  const convNeed = (it: QItem) => {
    const f = it.file!,
      s = it.spec;
    let ch = s.channels ?? f.channels;
    if (s.codec === "ac3" || s.codec === "eac3") ch = Math.min(ch, 6);
    const rate = Math.max(s.rate ?? f.rate, 8000);
    const lossless = ["flac", "alac", "wv", "ape", "tak"].includes(s.codec);
    return (lossless ? f.duration * rate * ch * 3 : (f.duration * 1_000_000) / 8) + 16 * 1024 * 1024;
  };
  const sameDrive = (a: string, b: string) => a.slice(0, 2).toLowerCase() === b.slice(0, 2).toLowerCase();
  const convShort = firstOut
    ? spaceShort(
        convFree,
        pickedFiles.filter((x) => sameDrive(outOf(x), firstOut)).reduce((s, x) => s + convNeed(x), 0),
      )
    : null;
  const fail = q.items.filter((x) => x.state === "fail" || x.state === "stop").length;
  // ไฟล์ที่ยังไม่เริ่ม ไม่นับไฟล์ที่อ่านไม่ได้ (แปลงไม่ได้อยู่แล้ว · เดิมหัวแผงนับรวม เจอตอนเทส)
  const pending = q.items.filter((x) => x.state !== "done" && x.state !== "work" && !x.bad);
  const allSame =
    pending.length > 0 && pending.every((x) => JSON.stringify(x.spec) === JSON.stringify(pending[0].spec));
  const pick = async () => {
    const f = await pickAudioFiles();
    if (f.length) addFiles(f);
  };
  const pickDir = async () => {
    const d = await pickFolder("เลือกโฟลเดอร์เก็บไฟล์ใหม่");
    if (d) setOutDir(d);
  };

  const panelItem = panel && panel !== "all" ? q.items.find((x) => x.id === panel) : null;
  const ref = panel === "all" ? (pending.find((x) => x.file) ?? q.items.find((x) => x.file)) : panelItem;
  return { n, done, work, wait, waiting, ticked, convShort, fail, pending, allSame, pick, pickDir, panelItem, ref };
}
export type ConvPg = C1 & ReturnType<typeof useConvCount>;
