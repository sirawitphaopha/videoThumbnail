// สร้าง vote-fixture.json คะแนนสุ่มกับผลของตัวต้นแบบ ใช้เทียบใน vote_tests.rs (BUGS ข้อ 1231)
// base กับ dec ยกจาก v6.mjs ที่ลองกับสองเรื่องที่มีเฉลยคำต่อคำ (คอมบ้าน D:\dev\scene-models\tmp\v6.mjs) · node src-tauri/src/filmtag/hint/vote-fixture.mjs
import { writeFileSync } from "node:fs";

const g = (r, ...k) => Math.max(...k.map((x) => r[1][x] || 0));
const base = {
  M: (r) => g(r, "missionary"),
  C: (r) => Math.max(g(r, "cowgirl_position"), 0.8 * g(r, "girl_on_top", "straddling")),
  R: (r) => g(r, "reverse_cowgirl_position"),
  D: (r) => Math.max(g(r, "doggystyle"), 0.8 * g(r, "sex_from_behind")),
  O: (r) => g(r, "fellatio", "oral"),
};
// prettier-ignore
const dec=(F,cuts,m,step)=>{const st=Object.keys(m),raw=F.map(r=>st.map(k=>m[k](r))),SC=F.map(r=>cuts.filter(c=>r[0]>=c).length),W=45,b=.1,p=15*5/step,n=st.length;const sm=raw.map((_,i)=>st.map((_,j)=>{let a=0,q=0;for(let k=i;k>=0&&F[i][0]-F[k][0]<=W&&SC[k]===SC[i];k--){a+=raw[k][j];q++}for(let k=i+1;k<F.length&&F[k][0]-F[i][0]<=W&&SC[k]===SC[i];k++){a+=raw[k][j];q++}return a/q}));let v=Array(n+1).fill(0),bk=[];sm.forEach((e,i)=>{const c=i&&SC[i]!==SC[i-1],mx=Math.max(...v),mi=v.indexOf(mx),bb=[];v=v.map((x,j)=>{const sw=mx-(c?0:p);bb[j]=x>=sw?j:mi;return Math.max(x,sw)+Math.log(j===n?b:Math.max(.01,e[j]))});bk.push(bb)});let j=v.indexOf(Math.max(...v));const o=[];for(let i=F.length-1;i>=0;i--){o[i]=j===n?"-":st[j];j=bk[i][j]}return o};

// สุ่มแบบรู้ต้นทาง สร้างซ้ำได้ไฟล์เดิม
let seed = 7;
const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const TAGS = [
  "missionary",
  "cowgirl_position",
  "girl_on_top",
  "straddling",
  "reverse_cowgirl_position",
  "doggystyle",
  "sex_from_behind",
  "fellatio",
  "oral",
];
const cases = [5, 5, 5, 10, 10, 10].map((step, n) => {
  const count = 200;
  const cuts = [[], [402], [300, 900.5], [], [1111], [700, 1500]][n];
  const shots = [];
  while (shots.length < count) {
    const main = random() < 0.35 ? null : TAGS[Math.floor(random() * TAGS.length)];
    for (let left = 6 + Math.floor(random() * 40); left > 0 && shots.length < count; left--) {
      const shot = {};
      for (const tag of TAGS) {
        const score = Math.round(1000 * random() ** 2 * (tag === main ? 1 : 0.2));
        if (score >= 100) shot[tag] = score;
      }
      shots.push(shot);
    }
  }
  const film = shots.map((shot, i) => [i * step, Object.fromEntries(Object.entries(shot).map(([k, v]) => [k, v / 1000]))]);
  return { step, cuts, shots, want: dec(film, cuts, base, step).join("") };
});
writeFileSync(new URL("vote-fixture.json", import.meta.url), JSON.stringify(cases) + "\n");
console.log(cases.map((c) => c.want.replace(/(.)\1*/g, "$1")).join("\n"));
