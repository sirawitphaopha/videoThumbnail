/* ชุดงานวางกรอบภาพของ mpv ในหน้าดูหนัง (BUGS ข้อ 170 ขั้น 3 ข้อ ②) แยกจาก useWatch.ts ตามตัวเฝ้าขนาดไฟล์ (ก้อนยาว 232 บรรทัด BUGS ข้อ 177.5) เนื้อโค้ดเดิมทุกบรรทัด
   ทุก 80 ms วางกรอบภาพให้ตรงกล่อง ถามเวลาที่เล่นถึง ส่งความดัง · ของลอยทับกรอบเจาะช่องในภาพ mpv หรือขึ้นภาพนิ่งแทน (mpvView.ts) */
import { useEffect, type MutableRefObject } from "react";
import { thumbUrl, vidApi, type MpvRect } from "../../lib/api";
import { mpvGeomOf, mpvStill, onNudgeMpv, sameGeom } from "../../lib/mpvView";
import { coverScan } from "../../lib/coverScan";
import { holeSender, leaveGhost, type Hole } from "../../lib/mpvHoles";
import { getWatch, setWatch } from "../../lib/watchJob";
import { readClock } from "./playerClock";

/** โหลดภาพให้ถอดเสร็จก่อนขึ้นจอ · โหลดไม่ได้ก็ไปต่อ */
const loadImg = (src: string) =>
  new Promise<void>((res) => {
    const i = new Image();
    i.onload = () => {
      void i.decode().then(
        () => res(),
        () => res(),
      );
    };
    i.onerror = () => res();
    i.src = src;
  });

/** เฟรมที่รอให้ของลอยขึ้นจอจริงก่อนเจาะ · วัดในโปรแกรมจริง รอหนึ่งเฟรมเห็นพื้นดำทุกครั้ง รอสองเฟรมยังเห็นบางรอบ (BUGS ข้อ 1250) */
const PAINTED = 3;

export function useMpvFollow(
  active: boolean,
  box: MutableRefObject<HTMLDivElement | null>,
  opened: MutableRefObject<string | null>,
  geo: MutableRefObject<MpvRect | null>,
) {
  // ② วางกรอบ ถามเวลา ความดัง
  useEffect(() => {
    if (!active) return;
    let busy = false,
      vol = -1;
    // ออกจากหน้าแล้วงานที่ค้าง (ภาพนิ่งที่ยังถ่ายไม่เสร็จ เฟรมจอที่จองไว้) ห้ามสั่งวางกรอบอีก ไม่งั้นภาพของ mpv กลับมาทับหน้าอื่น
    // (BUGS ข้อ 175.69 "พังหมดละ" ภาพหนังขึ้นทับหน้าชั้นวางหลังออกจากหน้าดูหนัง)
    let live = true;
    // หน้าดูหนังเปิดอยู่ ของลอยขึ้นครบทั้งก้อนทันที ไม่ค่อย ๆ ขยายจากบนลงล่าง ช่องที่เจาะในภาพ mpv จึงเจาะครั้งเดียวเต็มกรอบ (BUGS ข้อ 175.80)
    document.documentElement.classList.add("mpv-live");
    // รอบที่มีของทับกรอบ ถ่ายภาพนิ่งแล้วรอโหลดเสร็จก่อนค่อยซ่อนภาพของ mpv ไม่ให้จอดำแวบ
    // (BUGS ข้อ 175.34 เดิมซ่อนทันทีตอนภาพนิ่งยังไม่มา กรอบดำ) ภาพนิ่งไม่มาใน 700 ms ซ่อนเลย ของที่ทับต้องเห็น
    let cover: { since: number; ready: boolean } | null = null;
    // ระหว่างรอภาพนิ่ง ของที่ทับ (เมนูคลิกขวา ภาพตอนชี้เส้นเวลา หน้าต่างซ้อน) ซ่อนไว้ทั้งก้อน แล้วขึ้นพร้อมกันตอนซ่อนภาพของ mpv
    // (BUGS ข้อ 175.48 "ทำไมตอนมันเเสดงขึ้นมาสันขึ้นไม่พร้อมกัน" เดิมส่วนที่พ้นภาพหนังขึ้นก่อน ส่วนบนภาพหนังขึ้นทีหลัง)
    const waitCls = (on: boolean) => document.documentElement.classList.toggle("mpv-cover-wait", on);
    /** วางกรอบภาพของ mpv ให้ตรงกล่อง · คืนจริงถ้าตำแหน่งหรือขนาดเปลี่ยน */
    // ช่องที่เจาะในภาพของ mpv ตรงเมนู ดรอปดาวน์ กล่อง ⓘ ภาพตอนชี้ หนังเล่นต่อรอบ ๆ ไม่ขึ้นภาพนิ่ง (BUGS ข้อ 175.67)
    // ช่องที่เพิ่งมาเจาะหลังหน้าจอวาดของลอยแล้ว ช่องที่กำลังหายปิดทันที ไม่เห็นพื้นดำ (lib/mpvHoles.ts BUGS ข้อ 1250)
    const painted = (then: () => void) => {
      let left = PAINTED;
      const wait = () => {
        if (!live) return;
        if (left-- > 0) requestAnimationFrame(wait);
        else then();
      };
      wait();
    };
    const setHoles = holeSender((hs) => void vidApi.mpvHoles(hs).catch(() => {}), painted);
    const scan = coverScan();
    const place = () => {
      if (!live) return false;
      const hs: Hole[] = [];
      let g = mpvGeomOf(box.current, hs, scan);
      setHoles(g?.show ? hs : []);
      if (g && !g.show) {
        if (!cover) {
          const c: { since: number; ready: boolean } = { since: performance.now(), ready: false };
          cover = c;
          void mpvStill().then(async (p) => {
            const url = p ? thumbUrl(p) : null;
            if (url) await loadImg(url);
            if (cover !== c) return;
            if (p && opened.current) setWatch({ still: p });
            c.ready = true;
            // ภาพนิ่งขึ้นจอก่อนหนึ่งเฟรม แล้วซ่อนภาพของ mpv กับเผยของที่ทับพร้อมกัน
            requestAnimationFrame(() => {
              if (cover === c && ready()) place();
            });
          });
        }
        const wait = !cover.ready && performance.now() - cover.since < 700;
        waitCls(wait);
        if (wait) g = { ...g, show: true };
      } else if (g) {
        cover = null;
        waitCls(false);
        if (getWatch().still) setWatch({ still: null });
      }
      if (!g || sameGeom(g, geo.current)) return false;
      const moved =
        !geo.current ||
        g.x !== geo.current.x ||
        g.y !== geo.current.y ||
        g.w !== geo.current.w ||
        g.h !== geo.current.h;
      geo.current = g;
      void vidApi.mpvRect(g).catch(() => {});
      return moved;
    };
    // กรอบกำลังขยับ (กดย่อขยายเมนูซ้าย หน้าต่างเปลี่ยนขนาด) วางตามทุกเฟรมจอจนนิ่ง 8 เฟรม
    // (BUGS ข้อ 175.36 เดิมวางทุก 80 ms เมนูหดขยาย 0.2 วินาที ภาพหนังขยับได้ราวสามครั้งเป็นจังหวะกระโดด)
    let raf = 0,
      still = 0,
      until = 0;
    // ไม่รอตารางเฟรม หนังเล่นแล้วกรอบภาพ เวลา ความดัง ต้องตามทันที (BUGS ข้อ 682.2)
    const ready = () => !!getWatch().movie && opened.current === getWatch().movie;
    const follow = () => {
      raf = 0;
      if (!ready()) return;
      still = place() ? 0 : still + 1;
      if (still < 8 || performance.now() < until) raf = requestAnimationFrame(follow);
    };
    const startFollow = (ms = 0) => {
      until = Math.max(until, performance.now() + ms);
      still = 0;
      if (!raf) raf = requestAnimationFrame(follow);
    };
    // เมนูซ้ายเริ่มหดขยาย ตามตั้งแต่เฟรมแรก ไม่รอรอบ 80 ms
    // นับเฉพาะการเปลี่ยนที่ขยับตำแหน่งหรือขนาด สีปุ่มที่ค่อย ๆ เปลี่ยนตอนชี้ไม่นับ
    const onTrans = (e: Event) => {
      if (
        e.type === "resize" ||
        /width|height|margin|padding|inset|left|right|top|flex|grid/.test((e as TransitionEvent).propertyName ?? "")
      )
        startFollow(300);
    };
    document.addEventListener("transitionrun", onTrans);
    // ของลอยที่ขยายตอนเปิด (pop-in) ช่องที่เจาะตามกรอบทุกเฟรมจนแอนิเมชันจบ (BUGS ข้อ 175.74)
    const onAnim = () => startFollow(300);
    document.addEventListener("animationstart", onAnim);
    window.addEventListener("resize", onTrans);
    // ของที่ทับเพิ่งขึ้นในหน้า ตรวจทันทีก่อนจอวาด ไม่รอรอบ 80 ms ของที่ทับจึงไม่โผล่ครึ่งเดียวให้เห็น (BUGS ข้อ 175.48)
    // นับทุกชนิดของที่กาง เมนูคลิกขวา ดรอปดาวน์ (เลือกซับ เลือกเสียง) กล่อง ⓘ หน้าต่างซ้อน ภาพตอนชี้เส้นเวลา
    const OVER = ".mm, .menu, .infotip, [data-overmpv], [role=dialog], [role=listbox], [role=menu], [role=tooltip]";
    const mo = new MutationObserver((list) => {
      if (!ready()) return;
      // ของลอยปิดก็ปิดช่องทันที ไม่รอรอบ 80 ms ตรงที่ของลอยเคยอยู่จะได้ไม่เห็นพื้นมืด (BUGS ข้อ 175.77)
      // ไล่ทีละชิ้นโดยไม่สร้างรายการใหม่ทุกครั้ง · ค้นข้างในเฉพาะชิ้นที่มีลูก ตอนเล่นหนังส่วนใหญ่เปลี่ยนแค่ตัวหนังสือเวลากับภาพตอนชี้ (BUGS ข้อ 196.2)
      // ยังเฝ้าทั้งหน้า เพราะของลอยบางชนิด (กล่อง ⓘ data-overmpv) อยู่ในหน้าตรงที่มันเกิด ไม่ได้ลอยที่ body เฝ้าเฉพาะส่วนจะพลาด
      const hit = (n: Node) =>
        n instanceof Element && (n.matches(OVER) || (n.childElementCount > 0 && n.querySelector(OVER) !== null));
      let moved = false;
      // ของที่ขึ้นนอกหน้านี้อาจทับภาพหนัง เช่นหน้าต่างซ้อนหรือแถบแจ้ง ดูครบทุกจุดหนึ่งรอบ เมนูคลิกขวาไม่ต้อง มีช่องของมันเอง
      const outside = (n: Node) =>
        n instanceof Element && !n.matches(".mm") && !document.querySelector("[data-watch]")?.contains(n);
      if (list.some((m) => [...m.addedNodes].some(outside))) {
        scan.refresh();
        moved = true;
      }
      for (const m of list) {
        for (const n of m.removedNodes)
          if (hit(n)) {
            leaveGhost(n);
            moved = true;
          }
        for (const n of m.addedNodes) if (!moved && hit(n)) moved = true;
      }
      if (moved) place();
    });
    mo.observe(document.body, { childList: true, subtree: true });
    onNudgeMpv(() => {
      if (ready()) {
        place();
        startFollow();
      }
    });
    const id = window.setInterval(() => {
      if (!ready() || busy) return;
      if (!raf && place()) startFollow();
      const v = getWatch().volume;
      if (v !== vol) {
        vol = v;
        void vidApi.mpvVolume(v).catch(() => {});
      }
      busy = true;
      readClock(ready)
        .catch(() => {})
        .finally(() => {
          busy = false;
        });
    }, 80);
    return () => {
      live = false;
      onNudgeMpv(null);
      document.documentElement.classList.remove("mpv-live");
      window.clearInterval(id);
      cancelAnimationFrame(raf);
      mo.disconnect();
      waitCls(false);
      void vidApi.mpvHoles([]).catch(() => {});
      document.removeEventListener("transitionrun", onTrans);
      document.removeEventListener("animationstart", onAnim);
      window.removeEventListener("resize", onTrans);
    };
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
}
