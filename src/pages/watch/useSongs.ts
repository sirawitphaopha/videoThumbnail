/* เพลงเปิดเพลงปิดของเรื่องที่ดูอยู่ ถาม Rust ข้าม และแก้ช่วงเอง (แผน encode ชั้น 6.1 · BUGS ข้อ 1185)
   Rust หาเบื้องหลังหลังเปิดดูตอนแรก เสร็จแล้วบอกด้วยเหตุการณ์ intro-found */
import { listen } from "@tauri-apps/api/event";
import { useEffect, useMemo, useRef, useState } from "react";
import { inApp, introApi, type SongKind, type Songs } from "../../lib/api";
import { getWatch } from "../../lib/watchJob";
import { useWatchPrefs } from "../../lib/watchPrefs";
import { inFile, justBegan, onLine, SONG_NAME, songAt, type OnLine } from "./songCalc";
import type { SceneKeep } from "./useSceneKeep";
import type { WatchCtx } from "./useWatch";

/** ช่วงที่กำลังแก้ มิลลิวินาทีบนเส้นเวลา */
export type SongDraft = { which: SongKind; from: number | null; to: number | null; busy: boolean };

export function useSongs(pg: WatchCtx, active: boolean, say: SceneKeep["say"]) {
  const { w, fr } = pg,
    { songs: mode } = useWatchPrefs(),
    movie = active && mode !== "off" ? w.movie : null;
  const [known, setKnown] = useState<{ movie: string; songs: Songs } | null>(null);
  const [draft, setDraft] = useState<(SongDraft & { movie: string }) | null>(null);
  /** เพลงที่ผู้ใช้กดเลิกข้าม ไม่ข้ามซ้ำจนกว่าหนังออกจากเพลงนั้น */
  const stay = useRef<SongKind | null>(null);

  useEffect(() => {
    if (!movie || !inApp) return;
    let live = true;
    const ask = () =>
      introApi.get(movie).then(
        (songs) => live && setKnown({ movie, songs }),
        (e) => live && setKnown({ movie, songs: { op: null, ed: null, state: "failed", why: String(e) } }),
      );
    // ฟังก่อนถาม เรื่องที่หาเสร็จระหว่างนั้นจะได้ไม่หลุด
    const ear = listen<string>("intro-found", (e) => {
      if (e.payload === movie) void ask();
    });
    void ear.then(ask);
    return () => {
      live = false;
      void ear.then((off) => off());
    };
  }, [movie]);

  const songs = known && known.movie === movie ? known.songs : null,
    lines = useMemo(() => onLine(songs, w.table), [songs, w.table]),
    now = songAt(lines, w.posMs),
    edit = draft && draft.movie === w.movie ? draft : null;

  /** ไปเฟรมแรกหลังเพลง */
  const jump = (ms: number) => (fr ? pg.seekFrame(fr.frameAt(ms)) : pg.seekMs(ms));
  const skip = (song: OnLine, alone = false) => {
    jump(song.to);
    if (!alone) return;
    const undo = () => {
      stay.current = song.which;
      jump(song.from);
    };
    say({ kind: "ok", text: `ข้าม${SONG_NAME[song.which]}แล้ว`, undo });
  };

  const auto = useRef(skip);
  useEffect(() => {
    auto.current = skip;
  });
  useEffect(() => {
    if (!now) stay.current = null;
    if (mode !== "auto" || !now || edit || !w.playing) return;
    if (stay.current !== now.which && justBegan(now, w.posMs)) auto.current(now, true);
  }, [mode, now, edit, w.playing, w.posMs]);

  const open = (which: SongKind) => {
    if (!w.movie) return;
    const at = lines.find((s) => s.which === which);
    setDraft({ movie: w.movie, which, from: at?.from ?? null, to: at?.to ?? null, busy: false });
  };
  /** บันทึกหรือหาใหม่ · ไม่สำเร็จ ช่วงที่กำลังแก้ยังอยู่ */
  const send = async (work: (path: string) => Promise<Songs>, done: string, bad: string) => {
    const path = w.movie;
    if (!path) return;
    setDraft((d) => d && { ...d, busy: true });
    try {
      const songs = await work(path);
      setKnown({ movie: path, songs });
      setDraft(null);
      say({ kind: "ok", text: done });
    } catch (e) {
      setDraft((d) => d && { ...d, busy: false });
      say({ kind: "bad", text: bad, detail: String(e) });
    }
  };
  const save = (span: [number, number] | null) => {
    const { table } = getWatch();
    if (!edit || !table) return;
    const name = SONG_NAME[edit.which],
      secs = span && ([inFile(table, span[0]), inFile(table, span[1])] as [number, number]);
    void send(
      (path) => introApi.set(path, edit.which, secs),
      span ? `บันทึกช่วง${name}แล้ว` : `จำว่าเรื่องนี้ไม่มี${name}แล้ว`,
      `บันทึกช่วง${name}ไม่สำเร็จ`,
    );
  };
  return {
    songs,
    lines,
    /** ปุ่มข้าม ไม่ขึ้นระหว่างแก้ช่วง */
    now: edit ? null : now,
    edit,
    open,
    skip,
    save,
    setEdge: (side: "from" | "to") => setDraft((d) => d && { ...d, [side]: fr ? fr.timeAt(pg.frame) : w.posMs }),
    go: jump,
    cancel: () => setDraft(null),
    again: () => void send((path) => introApi.again(path), "กำลังหาเพลงใหม่", "สั่งหาเพลงใหม่ไม่สำเร็จ"),
  };
}
export type SongDesk = ReturnType<typeof useSongs>;
