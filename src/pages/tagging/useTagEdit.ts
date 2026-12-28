/* งานแก้ช่วงของหน้าติดแท็ก ใส่ท่า การกระทำ ขยับขอบ หัวใจ นักแสดง ลบ (BUGS ข้อ 1230)
   ทุกอย่างผ่าน saves.change ก้อนเดียวต่อหนึ่งครั้ง เลิกทำครั้งเดียวจึงคืนครบ รวมช่วงเดิมที่ถูกตัด · ตัวคิดอยู่ lib/tagging/spans.ts */
import { useCallback, useMemo } from "react";
import { aliasKey } from "../../lib/actressAlias";
import type { TagSpan } from "../../lib/api";
import { mainPose, POSE_KINDS, POSES, poseOf } from "../../lib/scene/adultTags";
import type { Edge, Frames } from "../../lib/scene/strip";
import { autoCast, flipCast } from "../../lib/tagging/cast";
import { asSpan } from "../../lib/tagging/drafts";
import { hitText } from "../../lib/tagging/hitText";
import {
  addSpan,
  dropSpan,
  framesIn,
  markAt,
  moveSpan,
  patchSpan,
  sameFrames,
  stepSpan,
  wallsOf,
  type Hit,
} from "../../lib/tagging/spans";
import { fileSec } from "../../lib/watchJob";
import { useBrief } from "../scene/useBrief";
import type { Stage } from "../scene/useStage";
import type { View } from "../scene/useView";
import type { Marks } from "./useMarks";
import type { Saves } from "./useSaves";
import { useLatestRef } from "../../lib/useLatestRef";

/** กดเริ่มหรือจบนอกช่วงที่เลือก ได้ช่วงใหม่ยาวเท่านี้ไว้ก่อน แล้วค่อยตั้งอีกปลาย เท่ากับหน้าฉาก */
const NEW_MS = 5_000;
/** บอกว่าตัดช่วงไหนไปนานเท่านี้ */
const NOTE_MS = 6_000;
const newId = () => crypto.randomUUID();

/** ท่าหลัก แบบย่อย และชนิดของชื่อที่เก็บ */
export function partsOf(name: string) {
  const [main = "", ...rest] = name.split("/"),
    forms = POSES.find((p) => p.name === main)?.forms ?? [];
  return {
    main,
    form: rest.find((x) => forms.some((f) => f.name === x)),
    kind: rest.find((x) => POSE_KINDS.some((k) => k.name === x)),
  };
}

/** ทุกคำสั่งใน impl ข้างล่าง เพิ่มคำสั่งแล้วเติมชื่อที่นี่ด้วย */
const CALLS = [
  ...(["setRange", "fresh", "mark", "pose", "form", "kind", "act"] as const),
  ...(["like", "cast", "drop", "show", "step", "pick", "clear"] as const),
];

type EditIn = {
  stage: Stage;
  ready: boolean;
  count: number;
  view: View;
  marks: Marks;
  saves: Saves;
  /** แก้ไม่ได้เพราะอะไร */
  locked: string | null;
  /** นักแสดงของเรื่อง */
  film: readonly string[];
};
export function useTagEdit({ stage, ready, count, view, marks, saves, locked, film }: EditIn) {
  const { spans, cur, draft, drafts } = marks,
    { fr, frame, w } = stage,
    [note, setNote] = useBrief<string>(NOTE_MS),
    range = useMemo(() => (cur ? framesIn(cur) : (draft?.r ?? null)), [cur, draft]),
    why = locked ?? (ready && fr ? null : "กำลังเตรียมเส้นเวลา รอสักครู่"),
    clock = useCallback((f: number) => (fr ? fileSec(w.table, fr.timeAt(f)) : 0), [fr, w.table]);

  const timed = (r: Frames) => ({ from: clock(r.a), to: clock(r.b), r }),
    fresh = (r: Frames) => marks.addDraft(timed(r)),
    /** ช่วงใหม่ที่เลือกอยู่ไปที่ขอบนี้ */
    fit = (r: Frames) => (draft ? marks.fitDraft(draft.id, timed(r)) : fresh(r)),
    move = (s: TagSpan, to: Frames, joint: boolean) =>
      void saves.change(`เลื่อนขอบช่วง ${mainPose(s.name)}`, (now) => {
        const next = moveSpan(now.spans, { id: s.id, to, clock, count, joint });
        return next === now.spans ? now : { ...now, spans: next };
      });

  /** ใส่ช่วงใหม่ลงช่วงที่เลือก คืนเลขประจำช่วง · บันทึกไม่ลง คืนช่วงที่เลือกไว้ให้ลองใหม่ */
  const add = (kind: TagSpan["kind"], name: string, r: Frames) => {
    const id = newId();
    let hits: Hit[] = [];
    const job = saves.change(`ติด ${mainPose(name)}`, (now) => {
      const got = addSpan(now, { id, kind, name, cast: autoCast(film), r, clock }, newId);
      ({ hits } = got);
      return got.body;
    });
    setNote(null);
    void job.then((ok) => {
      if (ok) setNote(hitText(hits));
      else if (kind === "pose") fresh(r);
    });
    return id;
  };

  const impl = {
    /** ลากปลายหรือกดลูกศรแล้ว ลงค่าใหม่ */
    setRange: (r: Frames) => {
      if (why) return;
      if (cur) move(cur, r, true);
      else fit(r);
    },
    fresh: (r: Frames) => !why && fresh(r),
    mark: (edge: Edge) => {
      if (why || !fr) return;
      const ms = fr.timeAt(edge === "in" ? frame : frame + 1),
        far = fr.frameAt(edge === "in" ? ms + NEW_MS : ms - NEW_MS),
        got = markAt({ range, fixed: !!cur, edge, frame, count, far });
      if (got.fresh) fresh(got.r);
      else if (cur) move(cur, got.r, false);
      else fit(got.r);
    },
    /** ใส่ท่าลงช่วงที่เลือก หรือเปลี่ยนท่าของช่วงที่เลือก */
    pose: (name: string) => {
      if (why || !range) return;
      if (cur?.kind === "pose") {
        if (mainPose(cur.name) !== name)
          void saves.change(`เปลี่ยน ${mainPose(cur.name)} เป็น ${name}`, (now) => patchSpan(now, cur.id, { name }));
        return;
      }
      const id = add("pose", name, range);
      if (draft) marks.dropDraft(draft.id, id);
      else marks.pick(id);
    },
    /** แบบย่อยกับชนิด กดซ้ำเอาออก */
    form: (form: string) => {
      if (why || cur?.kind !== "pose") return;
      const p = partsOf(cur.name),
        name = poseOf(p.main, p.form === form ? undefined : form, p.kind);
      void saves.change(`แก้แบบย่อยของ ${p.main}`, (now) => patchSpan(now, cur.id, { name }));
    },
    kind: (kind: string) => {
      if (why || cur?.kind !== "pose") return;
      const p = partsOf(cur.name),
        name = poseOf(p.main, p.form, p.kind === kind ? undefined : kind);
      void saves.change(`แก้ชนิดของ ${p.main}`, (now) => patchSpan(now, cur.id, { name }));
    },
    /** ใส่การกระทำลงช่วงที่เลือก กดซ้ำเอาออก · ช่วงที่เลือกอยู่ที่เดิม ใส่ต่อได้หลายอย่าง */
    act: (name: string) => {
      if (why || !range) return;
      const had = spans.find((s) => s.kind === "act" && s.name === name && sameFrames(framesIn(s), range));
      if (!had) return void add("act", name, range);
      void saves.change(`เอา ${name} ออก`, (now) => dropSpan(now, had.id));
      if (had === cur) fresh(range);
    },
    like: () => {
      if (why || !cur) return;
      const liked = !cur.liked;
      void saves.change(liked ? "ใส่หัวใจ" : "เอาหัวใจออก", (now) => patchSpan(now, cur.id, { liked }));
    },
    cast: (name: string) => {
      if (why || !cur) return;
      void saves.change("เลือกนักแสดงในช่วง", (now) =>
        patchSpan(now, cur.id, { cast: flipCast(cur.cast, name, aliasKey) }),
      );
    },
    drop: () => {
      if (why || !cur) return;
      void saves.change(`ลบช่วง ${mainPose(cur.name)}`, (now) => dropSpan(now, cur.id));
      marks.pick(null);
    },
    /** เลือกช่วงนี้แล้วพาไปดู */
    show: (s: TagSpan) => {
      const r = framesIn(s),
        { a, b } = view.now();
      marks.pick(s.id);
      if (r.a < a || r.b > b) view.fit(r);
      void stage.land(r.a);
    },
    step: (dir: 1 | -1) => {
      // ช่วงใหม่ที่ยังไม่ใส่ท่าอยู่ในลำดับเดียวกับช่วงของท่า
      const all = [...spans, ...drafts.filter((d) => d.r).map((d) => asSpan(d, "pose"))],
        s = stepSpan(all, cur ?? (draft && asSpan(draft, "pose")), frame, dir);
      if (s && ready) impl.show(s);
    },
    pick: (id: string) => marks.pick((cur ?? draft)?.id === id ? null : id),
    /** ไม่เอาช่วงใหม่นี้ ไม่ส่งคือช่วงที่เลือกอยู่ · ช่วงที่ติดไว้แล้วแค่เลิกเลือก */
    clear: (id = draft?.id) => (id ? marks.dropDraft(id) : marks.pick(null)),
  };
  const live = useLatestRef(impl),
    // ชิ้นเดิมตลอด แผงขวาจึงไม่วาดใหม่ทุกครั้งที่หัวเล่นขยับ
    acts = useMemo(
      () =>
        Object.fromEntries(
          CALLS.map((k) => [k, (...a: unknown[]) => (live.current[k] as (...a: unknown[]) => unknown)(...a)]),
        ) as { [K in keyof typeof impl]: (...a: Parameters<(typeof impl)[K]>) => void },
      [live],
    );
  const walls = useCallback(
    (edge: Edge) => (cur ? wallsOf(spans, cur.id, edge, count) : ([0, count] as const)),
    [spans, cur, count],
  );
  return { range, why, note, acts, walls, clock };
}
export type TagEdit = ReturnType<typeof useTagEdit>;
