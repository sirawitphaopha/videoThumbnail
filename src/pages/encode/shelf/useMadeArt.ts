/* ปกของไฟล์ที่แปลง (BUGS ข้อ 1105) · ปกที่ Rust โยงมาให้มีใบเดียว เรื่องต้นทางที่ยังอยู่ในคลังอาจมีทั้งปกตั้งและปกนอน
   สลับปกตั้งปกนอนแล้วใบที่โยงมาคนละแนว จึงหยิบอีกใบจากคลังมาแทน ไม่มีก็ใช้ใบเดิม */
import { useCallback, useMemo } from "react";
import type { EncodedItem } from "../../../lib/api";
import type { Art, Orient } from "../../../lib/encode/shelf";
import { useLibrary } from "../../../lib/library";
import { withCover } from "../../shelf/ShelfGrid";

const facing = (aspect: number | null | undefined): Orient => ((aspect ?? 0) >= 1 ? "wide" : "tall");

export function useMadeArt(orient: Orient): (it: EncodedItem) => Art {
  const { movies } = useLibrary(),
    byId = useMemo(() => new Map(movies.map((m) => [m.id, m])), [movies]);
  return useCallback(
    (it) => {
      if (it.cover && facing(it.coverAspect) === orient) return it;
      const from = it.movie ? byId.get(it.movie) : undefined,
        other = from && withCover(from, orient);
      return other?.thumb && facing(other.coverAspect) === orient
        ? { cover: other.thumb, coverAspect: other.coverAspect ?? null }
        : it;
    },
    [byId, orient],
  );
}
