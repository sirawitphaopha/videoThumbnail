/* ตัวดูรูปเต็มจอของทุกหน้า ห่อ ImageViewer ซึ่งเป็นไฟล์กลางของทุกเว็บ ไม่แก้ไฟล์นั้น (BUGS ข้อ 805.1 806)
   ① ขนาดไฟล์ ฟอร์แมต ชื่อไฟล์ ที่หน้าเรียกไม่ได้ส่งมา อ่านจากรูปที่แสดงเอง แผงข้อมูลจึงไม่ขึ้นขีด
   ② เปลี่ยนรูปแล้วรูปเดิมเลื่อนออก รูปใหม่เลื่อนเข้าตามทิศที่กด
   หน้าใหม่ที่กดขยายรูปได้ ใช้ตัวนี้ ไม่เรียก ImageViewer ตรง */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import ImageViewer, { type ImageInfo } from "./ImageViewer";

type Props = ComponentProps<typeof ImageViewer> & { /** ลำดับของรูปในชุด ใช้รู้ทิศตอนกดปุ่มสลับด้านบน */ at?: number };

const EASE = { duration: 300, easing: "cubic-bezier(0.22, 0.8, 0.24, 1)" };
/** รูปใหม่โหลดช้ากว่านี้ไม่รอแล้ว เลื่อนเลย */
const WAIT_MS = 700;

/** ชื่อไฟล์จากที่อยู่รูปในเครื่อง · รูปที่ทำขึ้นในหน้าจอไม่มีชื่อ */
function nameOf(src: string): string | undefined {
  if (!/^(https?|asset):/.test(src)) return undefined;
  const path = decodeURIComponent(src.split(/[?#]/)[0] ?? "");
  return path.split(/[\\/]/).pop() || undefined;
}

/** ข้อมูลที่หน้าเรียกส่งมา เติมช่องที่ขาดจากรูปจริง */
function useFacts(src: string, info: ImageInfo | null | undefined): ImageInfo {
  const [seen, setSeen] = useState<{ src: string; bytes: number; type: string } | null>(null);
  const full = info?.sizeBytes != null && !!info.format;
  useEffect(() => {
    if (!src || full) return;
    let live = true;
    fetch(src)
      .then((r) => r.blob())
      .then(
        (b) => {
          if (live) setSeen({ src, bytes: b.size, type: b.type });
        },
        () => {},
      );
    return () => {
      live = false;
    };
  }, [src, full]);
  const now = seen?.src === src ? seen : null;
  const format = now?.type.startsWith("image/")
    ? now.type.slice(6).replace("jpeg", "jpg").replace(/\+.*/, "").toUpperCase()
    : undefined;
  return {
    ...info,
    name: info?.name ?? nameOf(src),
    sizeBytes: info?.sizeBytes ?? now?.bytes,
    format: info?.format ?? format,
  };
}

/** กล่องของตัวดูรูปที่เปิดอยู่ */
const rootOf = () =>
  [...document.querySelectorAll<HTMLElement>("body > div")].reverse().find((e) => e.style.zIndex === "var(--z-viewer)");
/** รูปของตัวดูรูป ใบเบลอระหว่างรอ (ถ้ามี) กับใบเต็มซึ่งอยู่ท้ายสุดเสมอ */
const picsOf = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLImageElement>(":scope > img")].filter((x) => !x.dataset.slideOut);

/** รูปเดิมเลื่อนออก รูปใหม่เลื่อนเข้า · ใช้ translate แยกจาก transform ที่ตัวดูรูปใช้ซูมกับลาก จึงไม่ทับกัน
    ตอนที่ทำงานตัวดูรูปยังแสดงใบเดิมอยู่ มันเปลี่ยนใบหลังจากนี้ จึงลอกใบเดิมไว้ทัน */
function useSlide(src: string, at: number | undefined) {
  const turn = useRef(0);
  const last = useRef({ src, at });
  useLayoutEffect(() => {
    const was = last.current;
    last.current = { src, at };
    const dir = turn.current || Math.sign((at ?? 0) - (was.at ?? 0));
    turn.current = 0;
    if (was.src === src || !was.src || !src || !dir) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = rootOf(),
      old = root && picsOf(root).at(-1);
    if (!root || !old?.naturalWidth) return;
    const r = old.getBoundingClientRect();
    const ghost = old.cloneNode() as HTMLImageElement;
    ghost.dataset.slideOut = "1";
    Object.assign(ghost.style, {
      position: "fixed",
      left: `${r.left}px`,
      top: `${r.top}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
      maxWidth: "none",
      maxHeight: "none",
      transform: "none",
      transition: "none",
      opacity: "1",
      pointerEvents: "none",
    });
    root.append(ghost);
    let done = false;
    const run = () => {
      if (done) return;
      done = true;
      for (const x of picsOf(root)) x.animate([{ translate: `${dir * 100}vw` }, { translate: "0" }], EASE);
      ghost.animate([{ translate: "0" }, { translate: `${-dir * 100}vw` }], { ...EASE, fill: "forwards" }).onfinish =
        () => ghost.remove();
    };
    old.addEventListener("load", run, { once: true });
    // มีใบเบลอให้ดูก่อน ไม่ต้องรอใบเต็ม
    const soon = requestAnimationFrame(() => {
      if (picsOf(root).length > 1) run();
    });
    const late = setTimeout(run, WAIT_MS);
    return () => {
      old.removeEventListener("load", run);
      cancelAnimationFrame(soon);
      clearTimeout(late);
      ghost.remove();
    };
  }, [src, at]);
  /** จำทิศไว้ก่อนเปลี่ยนรูป */
  return (dir: number, go?: () => void) =>
    go &&
    (() => {
      turn.current = dir;
      go();
    });
}

/** แผงข้อมูลรูปกางอยู่ ติดป้ายที่กล่องตัวดูรูป ปุ่มถัดไปหลบมาทางซ้ายตามสไตล์ใน image-compare.css (BUGS ข้อ 807.1)
    ดูจากตรงนี้ ไม่ใช้ :has ในสไตล์ เบราว์เซอร์ต้องคิดสไตล์ใหม่ทั้งหน้าทุกครั้งที่สไตล์ของกล่องไหนเปลี่ยน ชั้นวางช้าลง (BUGS ข้อ 818) */
function useFactsOpen() {
  useEffect(() => {
    const root = rootOf();
    const panel = root && [...root.children].find((e) => e instanceof HTMLElement && e.style.width === "312px");
    if (!root || !(panel instanceof HTMLElement)) return;
    const read = () => root.toggleAttribute("data-facts-open", panel.style.transform.startsWith("translateX(0"));
    read();
    const watch = new MutationObserver(read);
    watch.observe(panel, { attributes: true, attributeFilter: ["style"] });
    return () => watch.disconnect();
  }, []);
}

/** ตัวดูรูปผูกคีย์ลูกศรครั้งเดียวตอนเปิด ให้เรียกตัวล่าสุดเสมอ ไม่งั้นกดซ้ำแล้วค้างอยู่ใบเดิม (BUGS ข้อ 998.3) */
function useLatestGo(onPrev?: () => void, onNext?: () => void) {
  const last = useRef({ onPrev, onNext });
  useLayoutEffect(() => {
    last.current = { onPrev, onNext };
  });
  const prev = useCallback(() => last.current.onPrev?.(), []);
  const next = useCallback(() => last.current.onNext?.(), []);
  return { prev, next };
}

export default function FullView({ at, info, onPrev, onNext, ...rest }: Props) {
  const facts = useFacts(rest.src, info);
  const turn = useSlide(rest.src, at);
  useFactsOpen();
  const go = useLatestGo(onPrev, onNext);
  return (
    <ImageViewer {...rest} info={facts} onPrev={turn(-1, onPrev && go.prev)} onNext={turn(1, onNext && go.next)} />
  );
}
