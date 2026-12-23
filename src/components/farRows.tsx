/* แถวตารางที่ไกลจอ เป็นชิ้นเดิมทุกครั้งที่เลื่อน React เห็นว่าไม่เปลี่ยนแล้วข้ามทั้งแถว (BUGS ข้อ 1105)
   เดิมสร้างแถวเปล่าใหม่ทุกแถวทุกครั้ง ตารางพันแถวเลื่อนหนักกว่าชั้นปกสามถึงห้าเท่า · ใช้คู่กับ useNearRows (lib/nearRows.ts) */
import { useMemo, type ReactElement } from "react";

export function useFarRows(list: readonly { id: string }[], cols: number): Map<string, ReactElement> {
  return useMemo(() => {
    const row = ({ id }: { id: string }): [string, ReactElement] => [
      id,
      <tr key={id} data-far>
        <td colSpan={cols} />
      </tr>,
    ];
    return new Map(list.map(row));
  }, [list, cols]);
}
