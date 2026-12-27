// รอจนไม่มีงานหนักในคิวและไม่มีใครคอมไพล์ แล้วจบเอง · dev-app.ps1 เรียกก่อนเปิดโหมดพัฒนา ซึ่งเข้าคิวไม่ได้เพราะเปิดค้างยาว (BUGS ข้อ 1254)
// ใช้: node scripts/wait-heavy.mjs
import { takeTurn } from "./lib/heavy-turn.mjs";

const release = await takeTurn("รอเปิดโปรแกรมโหมดพัฒนา");
release();
