/** ชื่อเขียนด้วยอักษรโรมันล้วนไหม ใช้แยกชื่อนักแสดงโรมันกับคันจิ */
export const isRoman = (s: string) => /^\p{ASCII}+$/u.test(s);
