/* หน้าข้อมูลไฟล์ (สเปกข้อ 6 · ต้นแบบบรรทัด 606–722 · แผนขั้น 5) เปิดจากปุ่ม ข้อมูลไฟล์ ในแผงขวาของชั้นวาง
   ข้อความ MediaInfo ภาษาอังกฤษ ตัวอักษรความกว้างคงที่ สามคอลัมน์ ดูข้อมูลอย่างเดียว · ค่า hash 5 แบบ อ่านไฟล์รอบเดียว หยุดได้ เทียบค่าที่วาง บันทึก .sha256
   แยกแทร็กออกจากหนังย้ายไปหน้าเสียงและซับแล้ว ที่เดียวกับงานรวม (BUGS ข้อ 35 พี่กันเคาะ 10 พ.ย. 2569 "ปุ่มเเยก กับรวม เอาที่เดียวกันในหน้นี้เลย") */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useToast } from "../../components/Toasts";
import { CardIcon, Phr, Skel } from "../../components/ui";
import { infoApi, thumbUrl, type MiSection, type Movie } from "../../lib/api/index";
import { useColStart } from "../../lib/colStart";
import { glideBox } from "../../lib/glide";
import { hasLight } from "../../lib/light";
import { copyFail } from "./copyFail";
import HashCard from "./HashCard";
import Kinds from "./Kinds";
import LightCard from "./LightCard";
import MiHead from "./MiHead";
import MiSections from "./MiSections";
import MiSide from "./MiSide";
import MkvTree from "./MkvTree";
import { miCheck, miPeek, miPut } from "./miKeep";

/** backLabel ปุ่มกลับ · มาจากชั้นวางเป็น กลับไปชั้นวาง · มาจากเมนู MediaInfo เป็น เลือกไฟล์อื่น (BUGS ข้อ 54)
    cover ปกที่ฝังในไฟล์ (เพลง MP4) ใช้เมื่อไม่มีปกจากคลัง เป็นรูปตามสัดส่วนจริง ไม่ตัดเป็นกรอบ 2:3 (BUGS ข้อ 54 ต่อ) */
export default function FileInfoPage({
  m,
  onBack,
  onAv,
  backLabel = "กลับไปชั้นวาง",
  cover = null,
  onGuide,
}: {
  m: Movie;
  onBack: () => void;
  onGuide?: () => void;
  onAv?: (path: string) => void;
  backLabel?: string;
  cover?: string | null;
}) {
  const pic = m.thumb
    ? { url: thumbUrl(m.thumb) ?? undefined, free: false }
    : cover
      ? { url: cover, free: true }
      : null;
  const toast = useToast();
  const [info, setInfo] = useState<{ text: string; sections: MiSection[] } | null>(() => miPeek(m.path)?.info ?? null);
  const [err, setErr] = useState<string | null>(null);
  /* แผงสรุปด้านขวา (BUGS ข้อ 29 · พี่กันเลือก 12 พ.ย. 2569 จอเล็กแบบ 2.1 จอขยายแบบ 3.2 ย่อแผงแล้วเหลือรายชื่อหมวด เป็นแบบ 1.1 กับ 1.2)
     ข้อความแบ่งสองคอลัมน์เองเมื่อช่องข้อความกว้างพอ (container query ใน app.css) · จำว่าย่อหรือกางไว้ในเครื่อง */
  const [side, setSide] = useState(() => {
    try {
      return localStorage.getItem("mi-side") !== "off";
    } catch {
      return true;
    }
  });
  const toggleSide = () =>
    setSide((v) => {
      try {
        localStorage.setItem("mi-side", v ? "off" : "on");
      } catch {
        /* เก็บไม่ได้ก็ใช้ค่าในหน้าไป */
      }
      return !v;
    });
  const pageRef = useRef<HTMLDivElement>(null);
  const secRefs = useRef<(HTMLDivElement | null)[]>([]);
  /* แถบหัวหน้า (ชื่อไฟล์กับปุ่ม) ตรึงอยู่บนสุดตอนเลื่อน สูงไม่คงที่ตามความยาวชื่อไฟล์ · วัดจริงแล้วส่งให้แผงสรุปตรึงใต้แถบ
     ไม่ให้แถบบังรูปปก และสูงไม่เกินที่เหลือบนจอ · ตัวกระโดดไปหมวดก็หักความสูงนี้ หัวหมวดจะได้ไม่มุดใต้แถบ (BUGS ข้อ 29 พี่กันทัก 12 พ.ย. 2569) */
  const headH = () => pageRef.current?.querySelector<HTMLElement>(".wrapin > :first-child")?.offsetHeight ?? 0;
  useLayoutEffect(() => {
    const pg = pageRef.current,
      hd = pg?.querySelector<HTMLElement>(".wrapin > :first-child");
    if (!pg || !hd) return;
    const fit = () => {
      pg.style.setProperty("--mi-top", `${hd.offsetHeight + 12}px`);
      pg.style.setProperty("--mi-max", `${Math.max(200, pg.clientHeight - hd.offsetHeight - 24)}px`);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(hd);
    ro.observe(pg);
    return () => ro.disconnect();
  }, []);
  // หมวดที่ขึ้นต้นคอลัมน์ขวาซ่อนเส้นแบ่ง
  const miRef = useRef<HTMLDivElement>(null);
  useColStart(miRef, info);
  const goSec = (i: number) => {
    const sc = pageRef.current,
      el = secRefs.current[i];
    if (!sc || !el) return;
    /* ถึงแล้วหมวดนั้นสว่างวาบหนึ่งครั้ง ตาจะได้รู้ว่าหมวดที่กดอยู่ตรงไหน (พี่กันสั่ง 12 พ.ย. 2569 "กดไปแล้ว จุดนั้นจะสว่างวาบแวบนึงที") */
    const flash = () => {
      el.removeAttribute("data-flash");
      void el.offsetWidth;
      el.setAttribute("data-flash", "");
      el.addEventListener("animationend", () => el.removeAttribute("data-flash"), { once: true });
    };
    glideBox(sc, el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - headH() - 12, flash);
  };

  // กลับมาไฟล์เดิม ข้อความ MediaInfo ที่จำไว้ขึ้นทันที แล้วเช็กขนาดกับเวลาแก้ไฟล์ตาม ตรงกันไม่อ่านใหม่ (BUGS ข้อ 359.5 miKeep.ts)
  const [gen, setGen] = useState(0);
  useEffect(() => {
    let live = true;
    void (async () => {
      const before = miPeek(m.path);
      const ok = await miCheck(m.path);
      if (!live) return;
      if (before && ok !== before) {
        setGen((g) => g + 1);
        setInfo(null);
      }
      if (ok?.info) {
        setInfo(ok.info);
        return;
      }
      infoApi
        .mediaInfo(m.path)
        .then((r) => {
          miPut(m.path, { info: r });
          if (live) setInfo(r);
        })
        .catch((e) => {
          if (live) setErr(String(e));
        });
    })();
    return () => {
      live = false;
    };
  }, [m.path]);

  const copyAll = async () => {
    if (!info) return;
    // คัดลอกไม่สำเร็จต้องบอก ไม่เงียบ (Windows ไม่ให้คัดลอกถ้าหน้าต่างไม่ได้โฟกัสอยู่)
    try {
      await navigator.clipboard.writeText(info.text);
      toast({ kind: "ok", title: "คัดลอกข้อมูลไฟล์แล้ว", detail: "วางในแชทหรือโน้ตได้เลย และแถบนี้จะหายเองใน 1.5 วินาที" });
    } catch (e) {
      toast({ kind: "bad", title: "คัดลอกไม่สำเร็จ", detail: copyFail(e) });
    }
  };

  return (
    <div className="pagewrap" data-info-page ref={pageRef}>
      <div className="wrapin">
        <MiHead m={m} pic={pic} ready={!!info} backLabel={backLabel} onBack={onBack} onAv={onAv} onCopy={copyAll} />

        {err ? (
          <div className="stat bad">
            <CardIcon kind="bad" />
            <div>
              <b>อ่านข้อมูลไฟล์ไม่ได้</b>
              <Phr>{err}</Phr>
            </div>
          </div>
        ) : !info ? (
          <div className="mi" aria-busy="true">
            {Array.from({ length: 12 }, (_, i) => (
              <Skel key={i} w={`${40 + ((i * 37) % 50)}%`} h={12} style={{ margin: "8px 0" }} />
            ))}
          </div>
        ) : (
          <div className={"miwrap" + (side ? "" : " side-off")} data-mi-wrap={side ? "open" : "closed"}>
            <div className="micol">
              <div className="mi" data-mi ref={miRef}>
                <MiSections
                  sections={info.sections}
                  file={`${m.name}.${m.ext}`}
                  onGuide={onGuide}
                  secRef={(i, el) => {
                    secRefs.current[i] = el;
                  }}
                />
              </div>
            </div>
            <MiSide cov={pic} sections={info.sections} open={side} onToggle={toggleSide} onGo={goSec} />
          </div>
        )}

        {info?.sections.some((s) => s.kind === "video" && hasLight(s.rows)) && (
          <LightCard key={`${m.path}|${gen}`} path={m.path} />
        )}

        {/* โครงสร้างไฟล์ MKV แบบ mkvinfo ต่อจากข้อมูลไฟล์ (BUGS ข้อ 131 · ตำแหน่งแคลร์ตั้ง) */}
        {/* gen เปลี่ยนเมื่อเช็กแล้วไฟล์ถูกแก้หลังจำไว้ การ์ดสร้างใหม่จากชุดว่าง ไม่ค้างค่าของไฟล์ก่อนแก้ (BUGS ข้อ 359.5) */}
        {!m.missing && ["mkv", "mka", "mks", "webm"].includes(m.ext.toLowerCase()) && (
          <MkvTree key={`${m.path}|${gen}`} path={m.path} />
        )}
        <HashCard key={gen} m={m} />
        <Kinds />
      </div>
    </div>
  );
}
