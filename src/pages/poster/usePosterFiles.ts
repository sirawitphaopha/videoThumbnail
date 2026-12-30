/* เปิดไฟล์หนัง เปิดรูป รูปที่เลือกมาจากหน้าอื่น และลากไฟล์จาก Explorer มาวาง
   แยกจาก PosterPage.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 8) เนื้อโค้ดยกมาทั้งก้อน */
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { usePageActiveRef } from "../../lib/pageActive";
import { type CropChoice } from "../../components/CropDialog";
import { CONVERT_FIRST, IMAGE_EXT, MOVIE_EXT, inApp, pickFile, posterApi } from "../../lib/api/index";
import { getPosterJob, setPosterJob } from "../../lib/posterJob";
import { extOf } from "./parts";
import { type PosterStart } from "./PosterPage";
import type { Po0 } from "./posterCtx";

export function usePosterFiles(c: Po0) {
  const {
    p,
    setAck,
    setChoice,
    setCropOpen,
    setDrop,
    setLoading,
    setListOpen,
    setMovie,
    setMovieErr,
    setMoviePath,
    setOnce,
    setOver,
    setPoster,
    setPosterErr,
    setTyped,
    setUserCrop,
    setPaired,
    setGiven,
    fromMovie,
    settings,
    toast,
  } = c;
  // รูปที่กดใช้ไว้ก่อนเปิดรูปใหม่ ยกเลิกหน้าครอปของรูปใหม่แล้วคืน (AUDIT ข้อ 42 · เดิมยกเลิกแล้วการ์ดรูปว่าง ต้องหาและครอปรูปเดิมใหม่)
  const cur = useRef({ poster: c.poster, choice: c.choice, userCrop: c.userCrop });
  useLayoutEffect(() => {
    cur.current = { poster: c.poster, choice: c.choice, userCrop: c.userCrop };
  });
  const prev = useRef<typeof cur.current | null>(null);
  // เลขรอบของการโหลดรูป รอบที่เก่ากว่าทิ้งผลและข้อผิดพลาด ไม่ทับรูปของรอบล่าสุด
  // (BUGS ข้อ 174.14 · โหลดรูปจากปกจับคู่ซ้อนสองรอบ รอบแรกล้มแล้วข้อความยังไม่ได้เลือกรูปโปสเตอร์ค้างทับรูปที่โหลดสำเร็จ)
  const imgSeq = useRef(0);
  useEffect(() => {
    if (c.choice) prev.current = null;
  }, [c.choice]);
  // ---------- ไฟล์หนัง ----------
  const loadMovie = useCallback(
    async (path: string) => {
      setTyped(null);
      setMovieErr(null);
      // ล้างไฟล์หนังเรื่องก่อนทันที เปิดไฟล์ใหม่ไม่สำเร็จแล้วปุ่มเริ่มกดไม่ได้ ไม่ไปแก้ไฟล์เรื่องก่อน
      // เดิมไฟล์ใหม่ใช้ไม่ได้แต่โปรแกรมยังจำไฟล์เก่า กดเริ่มแล้วโปสเตอร์ไปลงไฟล์เก่า (AUDIT 12 พ.ย. 2569 ข้อ 6)
      setMovie(null);
      setMoviePath(null);
      // ไม่ทับสถานะงานที่กำลังวิ่ง (AUDIT ข้อ 5)
      if (getPosterJob().run.state !== "working") setPosterJob({ run: { state: "idle" } });
      setDrop([]);
      setAck([]);
      const ext = extOf(path);
      // WMV ต้องแปลงก่อน · ISO ต้องแตกไฟล์ก่อน (สเปกข้อ 10) · เดิมบอกแค่ใช้ไม่ได้ ไม่บอกทางไปต่อ (ผู้ช่วยตรวจสเปกเจอ)
      // ไม่มีคำว่าใช้ไม่ได้ในกรณีที่บอกทางไปต่อ หัวการ์ดสั้นพอไม่ตัดกลางวลี (เดิม "ไฟล์ .wmv ใช้ไม่ได้ ต้องแปลงเป็น MKV หรือ ⏎ MP4 ก่อน" เจอ 15 พ.ย. 2569)
      if (!MOVIE_EXT.includes(ext) || CONVERT_FIRST.includes(ext)) {
        const n = ext ? "ไฟล์ ." + ext : "ไฟล์ที่ไม่มีนามสกุล";
        setMovieErr(
          CONVERT_FIRST.includes(ext)
            ? `${n} ต้องแปลงเป็น MKV หรือ MP4 ก่อน`
            : ext === "iso"
              ? `${n} ต้องแตกไฟล์หนังออกจากอิมเมจแผ่นก่อน`
              : `${n} ใช้ไม่ได้`,
        );
        return;
      }
      setLoading("movie");
      try {
        const m = await posterApi.inspect(path);
        setMoviePath(path);
        setMovie(m);
      } catch (e) {
        setMovieErr(String(e));
      } finally {
        setLoading(null);
      }
    },
    [setTyped, setMovieErr, setMovie, setMoviePath, setDrop, setAck, setLoading],
  );

  // ---------- รูป ----------
  const opening = useRef<string | null>(null);
  const loadPoster = useCallback(
    async (path: string) => {
      // รูปเดียวกันกำลังเปิดอยู่ ไม่เปิดซ้อน ฝั่ง Rust ลบภาพตัวอย่างของรอบก่อนทุกครั้งที่เปิดรูป รอบที่เสร็จทีหลังลบภาพที่หน้าต่างครอปแสดงอยู่ ภาพเสียแต่ขนาดยังขึ้น
      // (BUGS ข้อ 187 "กดมาเป็นปกเเล้วภาพไม่ขึ้นอ่ะ" โหมดพัฒนาเรียกโค้ดตอนเปิดหน้าสองรอบ รูปที่ส่งมาจากหน้าเฟรมจึงถูกเปิดซ้อน)
      if (opening.current === path) return;
      opening.current = path;
      const seq = ++imgSeq.current;
      setPosterErr(null);
      if (getPosterJob().run.state !== "working") setPosterJob({ run: { state: "idle" } });
      const ext = extOf(path);
      if (!IMAGE_EXT.includes(ext)) {
        setPosterErr(ext ? `ไฟล์ .${ext} ใช้ไม่ได้` : "ไฟล์ที่ไม่มีนามสกุลใช้ไม่ได้");
        return;
      }
      setLoading("poster");
      const before = cur.current;
      try {
        const info = await posterApi.open(path);
        if (seq !== imgSeq.current) return;
        // จำเฉพาะตอนมีรูปที่กดใช้ เปิดรูปใหม่ซ้อนจากหน้าครอปที่ยังไม่กดใช้ คงของที่จำไว้เดิม (ฝั่ง Rust จำแบบเดียวกัน stash_for_open)
        if (before.choice) prev.current = before;
        setPoster(info);
        setChoice(null);
        setCropOpen(true); // วางรูปแล้วหน้าต่างครอปขึ้นเองทุกครั้ง (สเปกข้อ 7)
      } catch (e) {
        if (seq !== imgSeq.current) return;
        setCropOpen(false); // เลือกรูปใหม่จากหน้าต่างครอปแล้วเปิดไม่ได้ ปิดให้เห็นเหตุผลบนการ์ดรูป
        setPosterErr(String(e));
      } finally {
        if (seq === imgSeq.current) setLoading(null);
        if (opening.current === path) opening.current = null;
      }
    },
    [setPosterErr, setLoading, setPoster, setChoice, setCropOpen],
  );

  /** เลือกรูปใหม่ · โฟลเดอร์ของหนังมีรูปขึ้นรายการให้กด ไม่มีเปิดหน้าต่างเลือกไฟล์เลย ไม่ขึ้นหน้าเปล่าที่มีแต่ช่องค้นหา (BUGS ข้อ 894)
      folderOnly กดปุ่มรูปในโฟลเดอร์หนังโดยตรง ไม่มีรูปก็บอกเฉย ๆ */
  const chooseImage = async (folderOnly = false) => {
    const none = c.moviePath
      ? await posterApi.folderImages(c.moviePath).then(
          (r) => r.total === 0,
          () => false,
        )
      : true;
    if (!none) {
      setListOpen(true);
      return;
    }
    if (folderOnly) {
      toast({ kind: "info", title: "ในโฟลเดอร์ของหนังเรื่องนี้ไม่มีรูป", detail: "กดเลือกจากเครื่อง หรือลากรูปมาวางแทน" });
      return;
    }
    const f = await pickFile("image");
    if (f) void loadPoster(f);
  };

  /** ยกเลิกหน้าครอปของรูปที่ยังไม่กดใช้ · มีรูปเดิมให้คืนก็คืน ไม่มีล้างรูป */
  const cancelCrop = async () => {
    setCropOpen(false);
    const back = prev.current;
    prev.current = null;
    if (back && (await posterApi.restore().catch(() => false))) {
      setPoster(back.poster);
      setChoice(back.choice);
      setUserCrop(back.userCrop);
      return;
    }
    setPoster(null);
    posterApi.clear().catch(() => {});
  };

  /** รูปที่ครอปไว้แล้วจากปกจับคู่ · ทำรูปด้วยค่าเดิม ไม่เปิดหน้าครอป */
  const loadChosen = async (img: PosterStart) => {
    const seq = ++imgSeq.current;
    setPosterErr(null);
    setLoading("poster");
    try {
      const format = (settings?.posterFormat ?? "jpg") as "jpg" | "png",
        quality = settings?.jpgQuality ?? 90;
      const info = await posterApi.open(img.path);
      if (seq !== imgSeq.current) return;
      const render = await posterApi.render(img.geo!, format, quality, { choose: true });
      if (seq !== imgSeq.current) return;
      setPoster(info);
      const made = { geo: img.geo!, format, quality, render };
      setChoice(made);
      setPaired(made);
      setUserCrop(false);
      setCropOpen(false);
    } catch (e) {
      if (seq === imgSeq.current) setPosterErr(String(e));
    } finally {
      if (seq === imgSeq.current) setLoading(null);
    }
  };

  // มาจากปุ่มเปลี่ยนโปสเตอร์บนชั้นวาง · ไฟล์หนังใส่ให้แล้ว
  const took = useRef<unknown>(null);
  useEffect(() => {
    if (!p.initialPath) return;
    // คำขอเดียวกันรับครั้งเดียว โหมดพัฒนาเรียกโค้ดตอนเปิดหน้าสองรอบ (BUGS ข้อ 187)
    if (took.current === p.initialImage && p.initialImage) return;
    took.current = p.initialImage ?? null;
    setGiven(p.initialPath);
    if (getPosterJob().run.state === "working") {
      toast({
        kind: "warn",
        ms: 6000,
        key: "poster-busy",
        title: "กำลังใส่โปสเตอร์อีกเรื่องอยู่",
        detail: "รอให้เสร็จก่อน แล้วค่อยกดใหม่",
      });
      p.onConsumed();
      return;
    }
    // ส่งเฟรมหรือรูปใหม่มาให้เรื่องที่เปิดอยู่แล้ว ปกที่ใช้อยู่ยังอยู่จนกว่าจะกดใช้รูปใหม่ ยกเลิกแล้วได้ปกเดิมคืน
    // (BUGS ข้อ 890 เดิมล้างทิ้งก่อน กดยกเลิกหน้าครอปแล้วปกที่จับคู่ไว้หายจากหน้านี้)
    const keep =
      !!p.initialImage &&
      !p.initialImage.geo &&
      !!cur.current.choice &&
      c.moviePath?.toLowerCase() === p.initialPath.toLowerCase();
    if (!keep) {
      // เริ่มเรื่องใหม่เหมือนเปิดหน้าครั้งแรก ล้างรูปกับค่าเฉพาะครั้งของงานก่อน · ตั้งแต่ชุด 2 หน้านี้ไม่ถูกสร้างใหม่ตอนเปลี่ยนเมนู
      // รูปของเรื่องก่อนค้างอยู่ กดเริ่มแล้วรูปผิดเรื่องถูกแนบ (เจอตอนรันตัวตรวจ 11 พ.ย. 2569)
      setPoster(null);
      setChoice(null);
      setPosterErr(null);
      setUserCrop(false);
      setCropOpen(false);
      setOnce({});
      loadMovie(p.initialPath);
    }
    const img = p.initialImage;
    if (img?.pending) {
      // ภาพยังถอดไม่เสร็จ การ์ดรูปขึ้นกำลังเปิดทันที ได้ไฟล์แล้วเปิดต่อ · ระหว่างรอผู้ใช้เลือกรูปอื่น ทิ้งภาพนี้ (BUGS ข้อ 203.61)
      const seq = imgSeq.current;
      setLoading("poster");
      img.pending.then(
        (path) => {
          if (seq === imgSeq.current) void loadPoster(path);
        },
        (e) => {
          if (seq === imgSeq.current) {
            setLoading(null);
            if (keep) toast({ kind: "bad", title: "เตรียมภาพเต็มไม่สำเร็จ", detail: `${String(e)} ปกเดิมยังอยู่` });
            else setPosterErr(`เตรียมภาพเต็มไม่สำเร็จ ${String(e)}`);
          }
        },
      );
    } else if (img) void (img.geo ? loadChosen(img) : loadPoster(img.path));
    p.onConsumed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.initialPath, loadMovie, p]);

  // ---------- ลากไฟล์จาก Explorer มาวาง ----------
  // ตำแหน่งเมาส์ที่ได้เป็นพิกเซลจริงของจอ หารด้วยอัตราขยายของจอก่อนหาช่องใต้เมาส์ (TECH-REVIEW ข้อ 11)
  const zoneAt = (x: number, y: number, paths: string[]): "movie" | "poster" | null => {
    const el = document
      .elementFromPoint(x / devicePixelRatio, y / devicePixelRatio)
      ?.closest<HTMLElement>("[data-drop]");
    if (el) return el.dataset.drop as "movie" | "poster";
    const e = extOf(paths[0] ?? "");
    return IMAGE_EXT.includes(e) ? "poster" : MOVIE_EXT.includes(e) ? "movie" : null;
  };
  // ระหว่างใส่โปสเตอร์ลากไฟล์มาวางไม่ได้ ช่องลากไม่ขึ้นสีรับไฟล์ และวางแล้วบอกให้รอ
  // เดิมรับไฟล์แล้วตั้งสถานะงานเป็นยังไม่เริ่ม ปุ่มหยุดหาย ทั้งที่งานยังวิ่งอยู่ (AUDIT 12 พ.ย. 2569 ข้อ 5 · พี่กันสั่ง "ตอนทำงานอยู่ ทำให้มันลากมาไม่ได้")
  const busyNow = () => getPosterJob().run.state === "working";
  const handleDrop = useCallback(
    (paths: string[], x: number, y: number) => {
      setOver(null);
      const f = paths[0];
      if (!f) return;
      if (busyNow()) {
        toast({
          kind: "warn",
          ms: 6000,
          key: "poster-busy",
          title: "กำลังใส่โปสเตอร์อยู่",
          detail: "รอให้งานนี้เสร็จก่อน แล้วค่อยลากไฟล์มาใหม่",
        });
        return;
      }
      const zone = zoneAt(x, y, paths) ?? "movie";
      if (zone === "poster") loadPoster(f);
      // เปิดมาจากหนังเรื่องหนึ่ง ลากไฟล์หนังอื่นมาทับไม่ได้ (BUGS ข้อ 893)
      else if (fromMovie)
        toast({
          kind: "warn",
          ms: 6000,
          key: "poster-from",
          title: "หน้านี้เปิดมาจากหนังเรื่องนี้",
          detail: "ถ้าจะใส่ปกให้เรื่องอื่น กดล้างทั้งหมดก่อน",
        });
      else loadMovie(f);
    },
    [loadMovie, loadPoster, setOver, toast, fromMovie],
  );
  const pageOn = usePageActiveRef();
  useEffect(() => {
    if (!inApp) return;
    let off: (() => void) | undefined;
    let live = true;
    import("@tauri-apps/api/webview")
      .then(({ getCurrentWebview }) =>
        getCurrentWebview().onDragDropEvent((e) => {
          if (!pageOn.current) return; // หน้านี้ซ่อนอยู่ (ไปเมนูอื่นแล้ว) ไม่รับไฟล์ที่ลากมา (BUGS ข้อ 9)
          const t = e.payload.type;
          if (t === "over" || t === "enter") {
            if (busyNow()) {
              setOver(null);
              return;
            }
            const pos = e.payload.position;
            const paths = t === "enter" ? e.payload.paths : [];
            setOver((old) => zoneAt(pos.x, pos.y, paths) ?? old);
          } else if (t === "drop") {
            handleDrop(e.payload.paths, e.payload.position.x, e.payload.position.y);
          } else {
            setOver(null);
          }
        }),
      )
      .then((u) => {
        if (live) off = u;
        else u();
      });
    return () => {
      live = false;
      off?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleDrop, setOver]);
  // ตัวเทสหน้าจอเรียกตรงนี้แทนการลากจริง (มีเฉพาะตอนทดสอบ) · ลากจริงจาก Explorer ต้องให้คนลองเอง
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as Record<string, unknown>;
    w.__posterDrop = handleDrop;
    w.__posterOver = setOver;
    return () => {
      delete w.__posterDrop;
      delete w.__posterOver;
    };
  }, [handleDrop, setOver]);

  // ---------- ความคืบหน้า ----------
  // กลับมาหน้านี้ระหว่างงานหรือหลังงานจบ · ใส่ไฟล์หนังของงานนั้นกลับให้
  useEffect(() => {
    const j = getPosterJob();
    if (j.run.state !== "idle" && !p.initialPath) {
      setMoviePath(j.path);
      setMovie(j.movie);
      setPoster(j.poster);
      setChoice(j.choice as CropChoice | null);
      setTyped(j.name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- เงื่อนไขปุ่มเริ่ม ----------
  return { loadMovie, chooseImage, loadPoster, cancelCrop, loadChosen, zoneAt, busyNow, handleDrop, pageOn };
}
