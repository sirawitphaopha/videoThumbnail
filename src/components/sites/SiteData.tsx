/* รายการข้อมูลที่เว็บส่งมา แสดงเป็นชื่อช่องกับค่า (BUGS ข้อ 987.5)
   ลิงก์กดเปิดในเบราว์เซอร์ของเครื่อง (BUGS ข้อ 999.1) · ลิงก์รูปขึ้นเป็นรูป กดดูเต็มจอเลื่อนได้ทุกรูปของหน้านั้น (BUGS ข้อ 999.2) */
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { browserApi, thumbUrl } from "../../lib/api";
import { fileInfo } from "../../lib/imgText";
import { byKey, imageLinks, isEmpty, isImage, isLink } from "../../lib/siteData";
import ImagesViewer from "../ImagesViewer";
import { useToast } from "../Toasts";
import { Skel } from "../ui";
import { usePageImages, type PageImage } from "./usePageImages";

type Tools = {
  files: Record<string, PageImage>;
  want: (url: string) => void;
  view: (url: string) => void;
  go: (url: string) => void;
};
const Ctx = createContext<Tools | null>(null);

export default function SiteData({ data, code }: { data: unknown; code: string }) {
  const toast = useToast();
  const { files, want } = usePageImages(code);
  const [at, setAt] = useState<string | null>(null);
  const urls = useMemo(() => imageLinks(data), [data]);
  const ready = urls.flatMap((u) => {
    const path = files[u]?.path;
    return path ? [{ u, path }] : [];
  });
  const tools: Tools = {
    files,
    want,
    view: (u) => {
      // เปิดดูเต็มจอแล้วโหลดที่เหลือตามมา เลื่อนไปถึงรูปที่ยังไม่ได้เลื่อนหน้าไปเห็น
      urls.forEach(want);
      setAt(u);
    },
    go: (u) =>
      void browserApi.openExternal(u).catch((e) => toast({ kind: "bad", title: "เปิดลิงก์ไม่ได้", detail: String(e) })),
  };
  const i = ready.findIndex((x) => x.u === at);
  return (
    <Ctx.Provider value={tools}>
      <Value v={data} />
      {i >= 0 &&
        createPortal(
          <ImagesViewer
            counter
            view={{
              i,
              imgs: ready.map(({ u, path }) => ({
                label: u,
                src: thumbUrl(path) ?? "",
                info: { ...fileInfo(path), name: u.split("/").at(-1) ?? u, note: u },
              })),
            }}
            onChange={(v) => setAt(v ? (ready[v.i]?.u ?? null) : null)}
          />,
          document.body,
        )}
    </Ctx.Provider>
  );
}

/** ชื่อช่องกับค่าตามที่เว็บส่งมา ช่องว่างไม่แสดง · ชุดที่ซ้อนอยู่ย่อหน้าเข้าไป */
function Value({ v }: { v: unknown }) {
  if (typeof v !== "object" || v === null) {
    const text = String(v);
    if (!isLink(text)) return <>{text}</>;
    return (
      <>
        {isImage(text) && <Pic url={text} />}
        <Link url={text} />
      </>
    );
  }
  const list = Array.isArray(v);
  if (list && v.length && v.every(isImage))
    return (
      <div className="jcmp-pics">
        {[...new Set(v)].map((u) => (
          <Pic key={u} url={u} />
        ))}
      </div>
    );
  const grouped = list ? byKey(v) : null;
  if (grouped) return <Value v={grouped} />;
  return (
    <dl className={list ? "arr" : undefined}>
      {Object.entries(v)
        .filter(([, x]) => !isEmpty(x))
        .map(([k, x]) => (
          <div key={k} className={typeof x === "object" ? "deep" : undefined}>
            {!list && <dt>{k}</dt>}
            <dd>
              <Value v={x} />
            </dd>
          </div>
        ))}
    </dl>
  );
}

function Link({ url }: { url: string }) {
  const t = useContext(Ctx);
  return (
    <button
      type="button"
      className="jcmp-a"
      title="เปิดลิงก์นี้ในเบราว์เซอร์ของเครื่อง"
      onClick={() => t?.go(url)}
      data-site-link={url}
    >
      {url}
    </button>
  );
}

function Pic({ url }: { url: string }) {
  const t = useContext(Ctx);
  const box = useRef<HTMLButtonElement>(null);
  const want = t?.want;
  useEffect(() => {
    const el = box.current;
    if (!el || !want) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && want(url), {
      rootMargin: "200px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [url, want]);
  const f = t?.files[url];
  return (
    <button
      ref={box}
      type="button"
      className={"jcmp-pic" + (f?.err ? " bad" : "")}
      aria-busy={!f || undefined}
      title={f?.err ? `${f.err} กดเปิดลิงก์แทน` : url}
      aria-label={f?.err ? "โหลดรูปไม่ได้ กดเปิดลิงก์แทน" : "ดูรูปเต็มจอ"}
      onClick={() => (f?.path ? t?.view(url) : f?.err && t?.go(url))}
      data-site-pic={url}
    >
      {f?.path ? (
        <img src={thumbUrl(f.path) ?? ""} alt="" draggable={false} />
      ) : f?.err ? (
        "โหลดรูปไม่ได้"
      ) : (
        <Skel w="100%" h={84} />
      )}
    </button>
  );
}
