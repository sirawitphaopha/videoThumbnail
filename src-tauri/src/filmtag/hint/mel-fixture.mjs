// สร้าง mel-fixture.json ตารางความถี่จากตัวต้นแบบ ใช้เทียบใน mel_tests.rs (BUGS ข้อ 1231)
// สูตรทั้งก้อนยกจาก mel2.mjs ที่ลองทั้งเรื่องแล้วคำต่อคำ (คอมบ้าน D:\dev\scene-models\tmp\mel2.mjs) เสียงเป็นเสียงที่คำนวณขึ้น · node src-tauri/src/filmtag/hint/mel-fixture.mjs
import { writeFileSync } from "node:fs";

const SR=16000,N=512,L=400,HOP=160,M=128,F=1024;
const mel=f=>1127*Math.log(1+f/700);const lo=mel(20),hi=mel(8000),dm=(hi-lo)/(M+1);
const fb=[];for(let m=0;m<M;m++){const a=[];for(let k=0;k<N/2;k++){const v=mel(k*SR/N),l=lo+m*dm;const w=Math.min((v-l)/dm,(l+2*dm-v)/dm);if(w>0)a.push([k,w])}fb.push(a)}
const win=Float64Array.from({length:L},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(L-1)));
const fft=(re,im)=>{const n=re.length;for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}for(let l=2;l<=n;l<<=1){const a=-2*Math.PI/l;for(let i=0;i<n;i+=l)for(let k=0;k<l/2;k++){const c=Math.cos(a*k),s=Math.sin(a*k),p=i+k,q=p+l/2,x=re[q]*c-im[q]*s,y=re[q]*s+im[q]*c;re[q]=re[p]-x;im[q]=im[p]-y;re[p]+=x;im[p]+=y}}};
const x=new Float32Array(HOP*F+L);
for(let i=0;i<x.length;i++)x[i]=.4*Math.sin(2*Math.PI*440*i/SR)*Math.min(1,i/40000)+.2*Math.sin(i*i*2e-6)+.05;
let mu=0;for(const v of x)mu+=v;mu/=x.length;const o=new Float32Array(F*M);
for(let f=0;f<F;f++){const re=new Float64Array(N),im=new Float64Array(N);let d=0;for(let i=0;i<L;i++)d+=x[f*HOP+i]-mu;d/=L;for(let i=L-1;i>=0;i--){const c=x[f*HOP+i]-mu-d,p=(i?x[f*HOP+i-1]:x[f*HOP])-mu-d;re[i]=(c-.97*p)*win[i]*32768}
  for(let i=0;i<L;i++)re[i]/=32768;fft(re,im);for(let m=0;m<M;m++){let e=0;for(const [k,w] of fb[m])e+=w*(re[k]**2+im[k]**2);o[f*M+m]=(Math.log(Math.max(e,1.1920929e-7))+4.2677393)/(2*4.5689974)}}
const rows = [0, 1, 250, 511, 800, 1023].map((f) => [f, [...o.slice(f * M, (f + 1) * M)].map((v) => +v.toFixed(5))]);
writeFileSync(new URL("mel-fixture.json", import.meta.url), JSON.stringify(rows) + "\n");
