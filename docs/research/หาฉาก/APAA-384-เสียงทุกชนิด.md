# APAA-384 เสียงทุกชนิดที่ AST ได้ยิน

> รับ BUGS ข้อ 1078 · ข้อมูลประกอบของ[รายงานลองโมเดลหาฉาก](../../REPORT-2026-12-23-ลองโมเดลหาฉาก.md)
> ไปต่อ [แผนแท็กฉาก](../../PLAN-2026-12-23-แท็กฉาก.md) · [BUGS 1000 ถึง 1099](../../bugs/BUGS-1000-1099.md) · [APAA-384-เฉลย](APAA-384-เฉลย.md)
>
> 👉 อ่านแบบกรองแล้ว เหลือแปดกลุ่มสำคัญ [APAA-384-เสียง.md](APAA-384-เสียง.md)

ฟัง 10 วินาทีทุก 20 วินาที 369 ท่อน · คะแนน 0 ถึง 1 นับว่าเจอที่ 0.1 ขึ้นไป · เปิดหนังไปตามเวลาเพื่อฟังเทียบได้

## ครบ 527 ชนิด เรียงจากเจอมาก

| ชนิดเสียง | เจอกี่ท่อน | คะแนนสูงสุด | ห้าจุดที่ชัดสุด |
|---|---|---|---|
| Speech | 211 | 0.92 | 1:51:00 · 1:39:00 · 0:03:00 · 0:03:20 · 0:15:40 |
| Inside, small room | 94 | 0.36 | 1:20:00 · 1:37:20 · 0:23:20 · 1:31:20 · 1:21:00 |
| Bathtub (filling or washing) | 67 | 0.92 | 1:00:20 · 0:54:20 · 0:58:00 · 0:56:40 · 0:55:00 |
| Animal | 60 | 0.73 | 1:45:00 · 1:25:20 · 0:19:20 · 1:23:20 · 1:09:00 |
| Babbling | 58 | 0.67 | 1:37:20 · 1:59:00 · 1:55:20 · 1:28:20 · 1:38:40 |
| Wheeze | 52 | 0.84 | 1:37:40 · 1:38:00 · 1:35:20 · 1:30:40 · 0:27:20 |
| Snort | 32 | 0.46 | 0:25:40 · 1:51:00 · 1:33:20 · 0:01:20 · 0:11:00 |
| Laughter | 31 | 0.36 | 0:32:00 · 2:00:00 · 1:57:20 · 1:55:20 · 0:31:40 |
| Domestic animals, pets | 30 | 0.66 | 1:25:20 · 1:45:00 · 1:23:20 · 0:19:20 · 1:44:20 |
| Water | 29 | 0.33 | 1:00:20 · 0:56:40 · 0:59:40 · 1:14:20 · 0:55:00 |
| Dog | 20 | 0.56 | 1:25:20 · 1:45:00 · 1:09:00 · 0:53:20 · 0:19:20 |
| Humming | 18 | 0.57 | 1:27:40 · 0:23:40 · 1:27:20 · 1:40:40 · 1:48:40 |
| Music | 14 | 0.36 | 1:12:00 · 1:12:20 · 1:11:20 · 0:00:00 · 1:08:20 |
| Cupboard open or close | 13 | 0.61 | 0:21:20 · 0:22:00 · 0:20:00 · 1:49:40 · 0:21:40 |
| Crying, sobbing | 13 | 0.32 | 1:30:00 · 1:29:00 · 1:33:00 · 1:55:00 · 1:57:00 |
| Chewing, mastication | 11 | 0.41 | 1:45:40 · 0:05:40 · 1:21:00 · 1:21:20 · 1:57:40 |
| Water tap, faucet | 11 | 0.33 | 1:14:40 · 1:14:20 · 0:55:00 · 1:00:20 · 1:14:00 |
| Breathing | 9 | 0.19 | 0:49:40 · 0:11:00 · 1:38:20 · 1:24:00 · 1:25:00 |
| Biting | 8 | 0.65 | 1:45:40 · 1:47:40 · 0:05:40 · 1:22:20 · 0:17:20 |
| Squish | 8 | 0.53 | 0:20:20 · 1:45:40 · 0:05:40 · 0:16:20 · 1:39:00 |
| Sneeze | 7 | 0.55 | 1:50:20 · 1:44:40 · 0:02:20 · 0:04:00 · 1:57:40 |
| Belly laugh | 7 | 0.18 | 0:30:20 · 0:35:20 · 0:32:00 · 0:34:20 · 0:36:20 |
| Bouncing | 6 | 0.84 | 0:41:20 · 0:40:20 · 0:32:40 · 0:43:00 · 0:33:00 |
| Shuffle | 6 | 0.18 | 1:09:20 · 0:52:40 · 0:43:40 · 1:09:40 · 1:16:00 |
| Baby laughter | 6 | 0.17 | 1:55:20 · 0:32:00 · 1:57:00 · 2:00:00 · 0:34:20 |
| Fill (with liquid) | 6 | 0.16 | 1:18:00 · 1:02:00 · 0:54:00 · 0:56:20 · 0:57:00 |
| Tap | 5 | 0.30 | 0:46:00 · 0:45:20 · 0:45:00 · 0:43:00 · 0:45:40 |
| Gasp | 5 | 0.26 | 1:31:40 · 1:51:00 · 2:01:40 · 1:52:00 · 1:52:20 |
| Bird | 5 | 0.22 | 1:44:20 · 0:12:40 · 0:08:40 · 1:23:20 · 0:10:00 |
| Pant | 5 | 0.16 | 0:47:40 · 0:38:00 · 1:25:20 · 1:38:20 · 1:32:20 |
| Whispering | 4 | 0.24 | 0:26:00 · 1:39:00 · 1:40:00 · 1:50:40 |
| Baby cry, infant cry | 3 | 0.29 | 1:30:00 · 1:29:00 · 1:29:40 |
| Patter | 3 | 0.26 | 1:39:40 · 1:48:00 · 1:22:20 |
| Sniff | 3 | 0.22 | 1:50:00 · 1:48:00 · 1:44:00 |
| Electric shaver, electric razor | 3 | 0.19 | 0:13:00 · 0:13:20 · 0:13:40 |
| Rodents, rats, mice | 3 | 0.16 | 1:39:40 · 0:10:00 · 1:19:20 |
| Child speech, kid speaking | 3 | 0.14 | 0:28:00 · 0:49:40 · 0:31:20 |
| Silence | 2 | 0.43 | 0:00:00 · 2:02:40 |
| Beatboxing | 2 | 0.32 | 0:31:40 · 1:16:00 |
| Crow | 2 | 0.28 | 2:02:40 · 1:16:40 |
| Caw | 2 | 0.16 | 2:02:40 · 1:16:40 |
| Coo | 2 | 0.12 | 0:08:40 · 0:12:40 |
| Finger snapping | 1 | 0.50 | 0:12:00 |
| Fart | 1 | 0.34 | 1:25:20 |
| Bee, wasp, etc. | 1 | 0.34 | 1:18:20 |
| Owl | 1 | 0.31 | 0:23:20 |
| Insect | 1 | 0.27 | 1:18:20 |
| Clicking | 1 | 0.24 | 0:06:40 |
| Crunch | 1 | 0.23 | 1:45:40 |
| Ocean | 1 | 0.22 | 1:39:20 |
| Fly, housefly | 1 | 0.18 | 1:18:20 |
| Dishes, pots, and pans | 1 | 0.18 | 1:22:00 |
| Yip | 1 | 0.17 | 1:09:00 |
| Cutlery, silverware | 1 | 0.16 | 1:22:00 |
| Crushing | 1 | 0.15 | 0:17:40 |
| Wail, moan | 1 | 0.15 | 1:31:40 |
| Wild animals | 1 | 0.14 | 1:43:40 |
| Vehicle | 1 | 0.14 | 0:44:00 |
| Toilet flush | 1 | 0.14 | 1:18:00 |
| Waves, surf | 1 | 0.13 | 1:39:20 |
| Cat | 1 | 0.13 | 1:23:20 |
| Whimper (dog) | 1 | 0.13 | 1:09:00 |
| Drawer open or close | 1 | 0.12 | 0:20:00 |
| Sink (filling or washing) | 1 | 0.12 | 1:14:40 |
| Gush | 1 | 0.11 | 1:14:40 |
| Typing | 1 | 0.11 | 1:43:20 |
| Plucked string instrument | 1 | 0.11 | 1:08:20 |
| Musical instrument | 1 | 0.11 | 1:08:20 |
| Vocal music | 1 | 0.11 | 1:16:00 |
| Bow-wow | 1 | 0.11 | 1:09:00 |
| Computer keyboard | 1 | 0.11 | 1:43:20 |
| Drip | 1 | 0.10 | 0:20:20 |
| Sliding door | 0 | 0.10 | 0:12:40 |
| Single-lens reflex camera | 0 | 0.10 | 0:06:20 |
| Hiccup | 0 | 0.09 | 1:19:40 |
| Snake | 0 | 0.09 | 1:18:40 |
| Female singing | 0 | 0.09 | 1:10:00 |
| Pigeon, dove | 0 | 0.09 | 0:12:40 |
| Snoring | 0 | 0.09 | 0:26:20 |
| Singing | 0 | 0.09 | 1:12:40 |
| Inside, large room or hall | 0 | 0.09 | 1:10:20 |
| Door | 0 | 0.09 | 0:20:00 |
| Child singing | 0 | 0.09 | 1:12:40 |
| Giggle | 0 | 0.08 | 0:34:20 |
| Clapping | 0 | 0.08 | 0:43:40 |
| Clip-clop | 0 | 0.08 | 0:46:40 |
| Sigh | 0 | 0.08 | 2:02:40 |
| Whimper | 0 | 0.08 | 1:29:00 |
| Guitar | 0 | 0.08 | 1:08:20 |
| Writing | 0 | 0.08 | 0:08:00 |
| Chuckle, chortle | 0 | 0.08 | 0:00:20 |
| Zipper (clothing) | 0 | 0.07 | 1:18:40 |
| Pig | 0 | 0.07 | 0:58:40 |
| Buzz | 0 | 0.07 | 0:13:40 |
| Mechanical fan | 0 | 0.07 | 0:06:20 |
| Bark | 0 | 0.07 | 1:09:00 |
| Cough | 0 | 0.07 | 0:19:20 |
| Pump (liquid) | 0 | 0.06 | 0:54:00 |
| Scrape | 0 | 0.06 | 0:17:00 |
| Electric toothbrush | 0 | 0.06 | 0:13:00 |
| Slap, smack | 0 | 0.06 | 1:53:20 |
| Liquid | 0 | 0.06 | 0:54:00 |
| Thunk | 0 | 0.06 | 0:18:00 |
| Mouse | 0 | 0.06 | 1:39:40 |
| Throat clearing | 0 | 0.06 | 0:21:00 |
| Skateboard | 0 | 0.06 | 0:19:40 |
| Ping | 0 | 0.06 | 1:08:00 |
| Canidae, dogs, wolves | 0 | 0.06 | 0:53:20 |
| Snicker | 0 | 0.06 | 0:42:40 |
| Crackle | 0 | 0.05 | 1:47:20 |
| Scissors | 0 | 0.05 | 1:25:40 |
| Explosion | 0 | 0.05 | 1:40:20 |
| Wood | 0 | 0.05 | 0:16:40 |
| Outside, rural or natural | 0 | 0.05 | 1:39:20 |
| Basketball bounce | 0 | 0.05 | 0:41:20 |
| Burst, pop | 0 | 0.05 | 1:40:20 |
| Boat, Water vehicle | 0 | 0.05 | 1:39:20 |
| Crumpling, crinkling | 0 | 0.05 | 2:02:00 |
| Scratch | 0 | 0.05 | 0:51:20 |
| Walk, footsteps | 0 | 0.04 | 0:19:40 |
| Stomach rumble | 0 | 0.04 | 0:07:20 |
| Horse | 0 | 0.04 | 0:46:40 |
| Rustle | 0 | 0.04 | 1:39:20 |
| Wind | 0 | 0.04 | 1:39:20 |
| Hands | 0 | 0.04 | 0:43:40 |
| Gurgling | 0 | 0.04 | 1:01:40 |
| Growling | 0 | 0.04 | 1:25:20 |
| Gargling | 0 | 0.04 | 1:06:00 |
| Squawk | 0 | 0.04 | 0:10:00 |
| Male singing | 0 | 0.04 | 1:12:40 |
| Squeak | 0 | 0.04 | 0:16:00 |
| Caterwaul | 0 | 0.03 | 1:23:20 |
| Bird vocalization, bird call, bird song | 0 | 0.03 | 0:12:40 |
| Printer | 0 | 0.03 | 0:12:20 |
| Livestock, farm animals, working animals | 0 | 0.03 | 0:58:40 |
| Thump, thud | 0 | 0.03 | 0:45:40 |
| Hoot | 0 | 0.03 | 0:23:20 |
| Camera | 0 | 0.03 | 1:46:20 |
| Shuffling cards | 0 | 0.03 | 0:19:00 |
| White noise | 0 | 0.03 | 1:18:40 |
| Hammer | 0 | 0.03 | 1:02:00 |
| Typewriter | 0 | 0.03 | 0:42:00 |
| Chirp, tweet | 0 | 0.03 | 1:44:20 |
| Car | 0 | 0.03 | 0:07:40 |
| Rail transport | 0 | 0.03 | 0:44:00 |
| Hum | 0 | 0.03 | 0:13:00 |
| Female speech, woman speaking | 0 | 0.03 | 0:25:20 |
| Oink | 0 | 0.03 | 0:17:20 |
| Hiss | 0 | 0.03 | 1:18:40 |
| Roaring cats (lions, tigers) | 0 | 0.03 | 1:19:00 |
| Frog | 0 | 0.03 | 0:10:40 |
| Rustling leaves | 0 | 0.03 | 1:39:20 |
| Mains hum | 0 | 0.03 | 0:13:00 |
| Whale vocalization | 0 | 0.03 | 1:21:40 |
| Wind noise (microphone) | 0 | 0.02 | 1:39:20 |
| Train | 0 | 0.02 | 0:44:00 |
| Gunshot, gunfire | 0 | 0.02 | 1:40:20 |
| Slam | 0 | 0.02 | 0:20:00 |
| Arrow | 0 | 0.02 | 0:19:40 |
| Artillery fire | 0 | 0.02 | 1:40:20 |
| Sailboat, sailing ship | 0 | 0.02 | 1:39:20 |
| Railroad car, train wagon | 0 | 0.02 | 1:00:00 |
| Purr | 0 | 0.02 | 0:01:00 |
| Flamenco | 0 | 0.02 | 0:46:00 |
| Outside, urban or manmade | 0 | 0.02 | 0:43:00 |
| Microwave oven | 0 | 0.02 | 1:49:40 |
| Coin (dropping) | 0 | 0.02 | 1:22:00 |
| Fire | 0 | 0.02 | 1:48:00 |
| Chink, clink | 0 | 0.02 | 0:25:00 |
| Electric guitar | 0 | 0.02 | 1:08:20 |
| Raindrop | 0 | 0.02 | 1:17:20 |
| Firecracker | 0 | 0.02 | 1:40:20 |
| Chop | 0 | 0.02 | 0:42:40 |
| Carnatic music | 0 | 0.02 | 0:13:40 |
| Tick | 0 | 0.02 | 0:20:20 |
| Engine | 0 | 0.02 | 1:00:00 |
| Wind instrument, woodwind instrument | 0 | 0.02 | 0:45:00 |
| Pink noise | 0 | 0.02 | 1:39:20 |
| Toothbrush | 0 | 0.02 | 0:13:40 |
| Meow | 0 | 0.02 | 1:06:00 |
| Static | 0 | 0.02 | 0:07:20 |
| Rub | 0 | 0.01 | 1:10:20 |
| Keys jangling | 0 | 0.01 | 0:18:40 |
| Tick-tock | 0 | 0.01 | 0:12:20 |
| Bass guitar | 0 | 0.01 | 1:08:20 |
| Spray | 0 | 0.01 | 0:20:20 |
| Television | 0 | 0.01 | 1:17:20 |
| Truck | 0 | 0.01 | 0:44:00 |
| Trickle, dribble | 0 | 0.01 | 1:14:20 |
| Burping, eructation | 0 | 0.01 | 0:25:20 |
| Duck | 0 | 0.01 | 1:23:00 |
| Whistling | 0 | 0.01 | 1:23:40 |
| Sitar | 0 | 0.01 | 0:13:40 |
| Crack | 0 | 0.01 | 0:17:40 |
| Flute | 0 | 0.01 | 0:45:00 |
| Cash register | 0 | 0.01 | 0:22:00 |
| Tools | 0 | 0.01 | 0:16:40 |
| Sidetone | 0 | 0.01 | 0:00:00 |
| Run | 0 | 0.01 | 0:45:40 |
| Field recording | 0 | 0.01 | 0:23:00 |
| Quack | 0 | 0.01 | 1:23:00 |
| Lullaby | 0 | 0.01 | 1:27:20 |
| Inside, public space | 0 | 0.01 | 1:10:20 |
| Pizzicato | 0 | 0.01 | 0:00:00 |
| Whoosh, swoosh, swish | 0 | 0.01 | 2:02:40 |
| Strum | 0 | 0.01 | 1:08:20 |
| Tearing | 0 | 0.01 | 1:49:20 |
| Creak | 0 | 0.01 | 0:06:20 |
| Glass | 0 | 0.01 | 1:22:00 |
| Male speech, man speaking | 0 | 0.01 | 0:00:20 |
| Stir | 0 | 0.01 | 1:02:00 |
| Power windows, electric windows | 0 | 0.01 | 1:49:20 |
| Acoustic guitar | 0 | 0.01 | 1:08:20 |
| Air conditioning | 0 | 0.01 | 0:20:20 |
| Distortion | 0 | 0.01 | 1:08:20 |
| Boiling | 0 | 0.01 | 1:02:00 |
| Whack, thwack | 0 | 0.01 | 0:19:40 |
| Slosh | 0 | 0.01 | 1:17:00 |
| Noise | 0 | 0.01 | 0:17:00 |
| Yodeling | 0 | 0.01 | 1:10:20 |
| Mechanisms | 0 | 0.01 | 0:06:20 |
| Crowd | 0 | 0.01 | 1:09:20 |
| Didgeridoo | 0 | 0.01 | 1:08:20 |
| Air horn, truck horn | 0 | 0.01 | 0:13:20 |
| Bus | 0 | 0.01 | 0:44:00 |
| Heavy engine (low frequency) | 0 | 0.01 | 1:00:00 |
| Effects unit | 0 | 0.01 | 1:08:20 |
| Brass instrument | 0 | 0.01 | 0:45:00 |
| Sewing machine | 0 | 0.01 | 1:18:00 |
| Conversation | 0 | 0.01 | 0:25:20 |
| Roar | 0 | 0.01 | 1:19:00 |
| Splash, splatter | 0 | 0.01 | 0:52:20 |
| Steam | 0 | 0.01 | 1:08:40 |
| Children playing | 0 | 0.01 | 0:28:00 |
| Electronic music | 0 | 0.01 | 0:31:40 |
| Ukulele | 0 | 0.01 | 1:48:40 |
| Music of Asia | 0 | 0.01 | 1:11:20 |
| Clickety-clack | 0 | 0.01 | 1:00:00 |
| Theremin | 0 | 0.01 | 1:28:00 |
| Cattle, bovinae | 0 | 0.01 | 0:58:40 |
| Drum | 0 | 0.01 | 0:09:00 |
| Car passing by | 0 | 0.01 | 0:07:20 |
| Whip | 0 | 0.01 | 1:53:20 |
| Rain on surface | 0 | 0.01 | 0:52:00 |
| Bowed string instrument | 0 | 0.01 | 0:13:40 |
| Scratching (performance technique) | 0 | 0.01 | 0:31:40 |
| Classical music | 0 | 0.01 | 0:13:40 |
| Music of Latin America | 0 | 0.01 | 0:46:00 |
| Splinter | 0 | 0.01 | 0:17:40 |
| Vehicle horn, car horn, honking | 0 | 0.01 | 0:13:20 |
| Cap gun | 0 | 0.01 | 1:44:40 |
| Fowl | 0 | 0.01 | 1:23:20 |
| Rain | 0 | 0.01 | 0:52:00 |
| Motor vehicle (road) | 0 | 0.01 | 0:07:40 |
| Goat | 0 | 0.01 | 1:25:20 |
| Idling | 0 | 0.01 | 1:00:00 |
| Bicycle | 0 | 0.01 | 1:35:00 |
| Subway, metro, underground | 0 | 0.01 | 0:44:00 |
| Frying (food) | 0 | 0.01 | 1:10:40 |
| Breaking | 0 | 0.01 | 2:01:40 |
| Soul music | 0 | 0.01 | 0:00:00 |
| Opera | 0 | 0.01 | 1:11:20 |
| Ship | 0 | 0.01 | 0:13:20 |
| Filing (rasp) | 0 | 0.01 | 1:10:20 |
| Fixed-wing aircraft, airplane | 0 | 0.01 | 2:02:40 |
| Narration, monologue | 0 | 0.01 | 1:13:40 |
| Rowboat, canoe, kayak | 0 | 0.01 | 1:21:40 |
| Synthesizer | 0 | 0.01 | 1:28:00 |
| Percussion | 0 | 0.01 | 0:51:40 |
| Stream | 0 | 0.01 | 1:21:40 |
| Knock | 0 | 0.01 | 0:41:20 |
| Flap | 0 | 0.01 | 0:16:20 |
| Air brake | 0 | 0.01 | 0:25:40 |
| Traffic noise, roadway noise | 0 | 0.01 | 2:02:40 |
| Sound effect | 0 | 0.01 | 0:14:40 |
| Rattle (instrument) | 0 | 0.00 | 1:20:40 |
| Accelerating, revving, vroom | 0 | 0.00 | 0:07:40 |
| Civil defense siren | 0 | 0.00 | 0:13:20 |
| Clock | 0 | 0.00 | 0:07:20 |
| Telephone | 0 | 0.00 | 0:10:40 |
| Keyboard (musical) | 0 | 0.00 | 1:28:00 |
| Vacuum cleaner | 0 | 0.00 | 1:05:40 |
| Electronic tuner | 0 | 0.00 | 1:08:20 |
| Singing bowl | 0 | 0.00 | 0:00:00 |
| Fusillade | 0 | 0.00 | 1:40:20 |
| Howl | 0 | 0.00 | 1:12:00 |
| Neigh, whinny | 0 | 0.00 | 0:46:40 |
| Motorboat, speedboat | 0 | 0.00 | 0:43:00 |
| Choir | 0 | 0.00 | 1:11:20 |
| A capella | 0 | 0.00 | 1:13:20 |
| Groan | 0 | 0.00 | 2:02:20 |
| Applause | 0 | 0.00 | 1:08:20 |
| Cricket | 0 | 0.00 | 1:18:20 |
| Drum kit | 0 | 0.00 | 0:51:40 |
| Violin, fiddle | 0 | 0.00 | 0:13:40 |
| Whistle | 0 | 0.00 | 1:44:20 |
| Eruption | 0 | 0.00 | 1:40:20 |
| Mosquito | 0 | 0.00 | 0:13:40 |
| Tapping (guitar technique) | 0 | 0.00 | 1:08:20 |
| Medium engine (mid frequency) | 0 | 0.00 | 1:00:00 |
| Busy signal | 0 | 0.00 | 0:06:40 |
| Moo | 0 | 0.00 | 1:09:20 |
| Dance music | 0 | 0.00 | 0:00:00 |
| Blender | 0 | 0.00 | 0:58:40 |
| Gospel music | 0 | 0.00 | 0:00:00 |
| Song | 0 | 0.00 | 0:00:00 |
| Sawing | 0 | 0.00 | 0:00:00 |
| Synthetic singing | 0 | 0.00 | 0:39:00 |
| Waterfall | 0 | 0.00 | 1:17:20 |
| Aircraft | 0 | 0.00 | 0:44:00 |
| Siren | 0 | 0.00 | 0:13:20 |
| Screaming | 0 | 0.00 | 1:31:40 |
| New-age music | 0 | 0.00 | 0:00:00 |
| Environmental noise | 0 | 0.00 | 1:40:20 |
| Reverberation | 0 | 0.00 | 1:08:20 |
| Mantra | 0 | 0.00 | 1:10:40 |
| Jingle (music) | 0 | 0.00 | 0:00:00 |
| Fireworks | 0 | 0.00 | 1:19:00 |
| Harmonic | 0 | 0.00 | 1:08:20 |
| Radio | 0 | 0.00 | 0:06:40 |
| Turkey | 0 | 0.00 | 1:46:00 |
| Country | 0 | 0.00 | 0:00:00 |
| Funny music | 0 | 0.00 | 1:12:40 |
| Hair dryer | 0 | 0.00 | 0:00:00 |
| Buzzer | 0 | 0.00 | 0:13:20 |
| Squeal | 0 | 0.00 | 1:50:20 |
| Clatter | 0 | 0.00 | 0:16:20 |
| Heart sounds, heartbeat | 0 | 0.00 | 1:31:00 |
| Sheep | 0 | 0.00 | 1:25:20 |
| Funk | 0 | 0.00 | 0:31:40 |
| Jazz | 0 | 0.00 | 0:00:00 |
| Techno | 0 | 0.00 | 1:05:00 |
| Rattle | 0 | 0.00 | 1:35:00 |
| Saxophone | 0 | 0.00 | 0:45:00 |
| Electronica | 0 | 0.00 | 0:00:00 |
| Foghorn | 0 | 0.00 | 0:13:20 |
| Chirp tone | 0 | 0.00 | 0:10:40 |
| Chicken, rooster | 0 | 0.00 | 1:44:00 |
| Blues | 0 | 0.00 | 0:00:00 |
| Thunder | 0 | 0.00 | 1:40:20 |
| Piano | 0 | 0.00 | 1:48:40 |
| Rhythm and blues | 0 | 0.00 | 0:00:00 |
| Bluegrass | 0 | 0.00 | 0:00:00 |
| Beep, bleep | 0 | 0.00 | 0:20:40 |
| Cacophony | 0 | 0.00 | 0:13:20 |
| Tabla | 0 | 0.00 | 1:11:20 |
| Tuning fork | 0 | 0.00 | 1:21:40 |
| Rock and roll | 0 | 0.00 | 0:00:00 |
| Plop | 0 | 0.00 | 0:04:20 |
| Heart murmur | 0 | 0.00 | 1:31:00 |
| Pop music | 0 | 0.00 | 1:11:20 |
| Theme music | 0 | 0.00 | 0:00:00 |
| Vibration | 0 | 0.00 | 0:16:20 |
| Bellow | 0 | 0.00 | 1:12:40 |
| Goose | 0 | 0.00 | 0:30:00 |
| Tambourine | 0 | 0.00 | 1:11:20 |
| French horn | 0 | 0.00 | 1:14:20 |
| Electronic dance music | 0 | 0.00 | 0:00:00 |
| Sizzle | 0 | 0.00 | 1:02:00 |
| Echo | 0 | 0.00 | 1:08:20 |
| Whoop | 0 | 0.00 | 1:12:40 |
| Cello | 0 | 0.00 | 1:17:20 |
| Hip hop music | 0 | 0.00 | 0:31:40 |
| Disco | 0 | 0.00 | 0:00:00 |
| Happy music | 0 | 0.00 | 0:00:00 |
| Aircraft engine | 0 | 0.00 | 0:23:00 |
| Propeller, airscrew | 0 | 0.00 | 1:07:40 |
| Sonar | 0 | 0.00 | 0:00:00 |
| Clang | 0 | 0.00 | 1:40:20 |
| Rumble | 0 | 0.00 | 0:23:00 |
| Bird flight, flapping wings | 0 | 0.00 | 1:40:20 |
| Sampler | 0 | 0.00 | 1:28:00 |
| House music | 0 | 0.00 | 0:31:40 |
| Car alarm | 0 | 0.00 | 1:22:40 |
| Chopping (food) | 0 | 0.00 | 0:19:40 |
| Smash, crash | 0 | 0.00 | 1:09:40 |
| Croak | 0 | 0.00 | 1:06:20 |
| Drum machine | 0 | 0.00 | 0:31:40 |
| Rock music | 0 | 0.00 | 1:08:20 |
| Tender music | 0 | 0.00 | 0:00:00 |
| Toot | 0 | 0.00 | 0:39:00 |
| Machine gun | 0 | 0.00 | 1:40:20 |
| Grunt | 0 | 0.00 | 1:25:20 |
| Cluck | 0 | 0.00 | 1:16:20 |
| Honk | 0 | 0.00 | 0:30:00 |
| Bass drum | 0 | 0.00 | 0:31:40 |
| Double bass | 0 | 0.00 | 1:17:20 |
| Church bell | 0 | 0.00 | 1:17:00 |
| Shofar | 0 | 0.00 | 0:29:40 |
| Exciting music | 0 | 0.00 | 0:00:00 |
| Steam whistle | 0 | 0.00 | 1:12:00 |
| Pulse | 0 | 0.00 | 1:25:00 |
| Bleat | 0 | 0.00 | 1:06:00 |
| Gobble | 0 | 0.00 | 1:23:20 |
| Electric piano | 0 | 0.00 | 1:28:00 |
| Music of Africa | 0 | 0.00 | 0:00:00 |
| Independent music | 0 | 0.00 | 0:00:00 |
| Soundtrack music | 0 | 0.00 | 0:00:00 |
| Banjo | 0 | 0.00 | 0:00:00 |
| Zither | 0 | 0.00 | 0:00:00 |
| Harpsichord | 0 | 0.00 | 0:00:00 |
| Hi-hat | 0 | 0.00 | 0:51:40 |
| Wood block | 0 | 0.00 | 1:09:20 |
| Gong | 0 | 0.00 | 0:23:00 |
| Trumpet | 0 | 0.00 | 0:45:00 |
| Trance music | 0 | 0.00 | 0:00:00 |
| Background music | 0 | 0.00 | 0:00:00 |
| Race car, auto racing | 0 | 0.00 | 0:07:40 |
| Motorcycle | 0 | 0.00 | 1:00:00 |
| Fire alarm | 0 | 0.00 | 0:36:40 |
| Sanding | 0 | 0.00 | 1:13:40 |
| Steel guitar, slide guitar | 0 | 0.00 | 1:08:20 |
| Snare drum | 0 | 0.00 | 0:07:40 |
| Chime | 0 | 0.00 | 1:43:20 |
| Reversing beeps | 0 | 0.00 | 0:44:00 |
| Train horn | 0 | 0.00 | 0:45:00 |
| Ratchet, pawl | 0 | 0.00 | 1:02:00 |
| Power tool | 0 | 0.00 | 0:13:00 |
| Bang | 0 | 0.00 | 1:40:20 |
| Throbbing | 0 | 0.00 | 1:31:00 |
| Speech synthesizer | 0 | 0.00 | 0:52:00 |
| Cheering | 0 | 0.00 | 1:10:20 |
| Dubstep | 0 | 0.00 | 1:46:40 |
| Ambient music | 0 | 0.00 | 0:00:00 |
| Helicopter | 0 | 0.00 | 1:13:20 |
| Whir | 0 | 0.00 | 0:07:20 |
| Chant | 0 | 0.00 | 1:10:00 |
| Rapping | 0 | 0.00 | 1:12:40 |
| Hubbub, speech noise, speech babble | 0 | 0.00 | 0:23:00 |
| Orchestra | 0 | 0.00 | 0:00:00 |
| Punk rock | 0 | 0.00 | 1:12:40 |
| Telephone dialing, DTMF | 0 | 0.00 | 0:06:40 |
| Pour | 0 | 0.00 | 1:40:00 |
| Chorus effect | 0 | 0.00 | 1:08:20 |
| Sine wave | 0 | 0.00 | 0:06:40 |
| Maraca | 0 | 0.00 | 1:11:20 |
| Marimba, xylophone | 0 | 0.00 | 0:00:00 |
| String section | 0 | 0.00 | 0:00:00 |
| Jingle bell | 0 | 0.00 | 0:00:00 |
| Heavy metal | 0 | 0.00 | 1:08:20 |
| Folk music | 0 | 0.00 | 1:11:20 |
| Traditional music | 0 | 0.00 | 1:11:20 |
| Thunderstorm | 0 | 0.00 | 1:40:20 |
| Alarm | 0 | 0.00 | 1:22:40 |
| Drill | 0 | 0.00 | 0:00:00 |
| Chatter | 0 | 0.00 | 1:10:20 |
| Rimshot | 0 | 0.00 | 0:09:00 |
| Drum roll | 0 | 0.00 | 0:09:00 |
| Glockenspiel | 0 | 0.00 | 1:17:00 |
| Vibraphone | 0 | 0.00 | 1:28:00 |
| Clarinet | 0 | 0.00 | 1:28:00 |
| Scary music | 0 | 0.00 | 0:23:00 |
| Tire squeal | 0 | 0.00 | 2:02:40 |
| Doorbell | 0 | 0.00 | 0:07:20 |
| Gears | 0 | 0.00 | 0:12:00 |
| Mandolin | 0 | 0.00 | 0:00:00 |
| Organ | 0 | 0.00 | 0:00:00 |
| Cymbal | 0 | 0.00 | 0:00:00 |
| Trombone | 0 | 0.00 | 0:45:00 |
| Reggae | 0 | 0.00 | 0:00:00 |
| Swing music | 0 | 0.00 | 0:00:00 |
| Middle Eastern music | 0 | 0.00 | 1:11:20 |
| Christian music | 0 | 0.00 | 0:00:00 |
| Christmas music | 0 | 0.00 | 0:00:00 |
| Skidding | 0 | 0.00 | 0:07:20 |
| Fire engine, fire truck (siren) | 0 | 0.00 | 0:44:00 |
| Train wheels squealing | 0 | 0.00 | 0:44:00 |
| Smoke detector, smoke alarm | 0 | 0.00 | 0:14:00 |
| Yell | 0 | 0.00 | 0:37:20 |
| Cowbell | 0 | 0.00 | 0:14:00 |
| Tubular bells | 0 | 0.00 | 0:51:40 |
| Music for children | 0 | 0.00 | 0:00:00 |
| Emergency vehicle | 0 | 0.00 | 0:13:20 |
| Jet engine | 0 | 0.00 | 0:36:40 |
| Light engine (high frequency) | 0 | 0.00 | 0:44:00 |
| Ringtone | 0 | 0.00 | 0:10:40 |
| Boom | 0 | 0.00 | 1:40:20 |
| Ding | 0 | 0.00 | 0:25:00 |
| Shout | 0 | 0.00 | 1:10:20 |
| Harp | 0 | 0.00 | 0:51:40 |
| Bell | 0 | 0.00 | 1:17:00 |
| Wind chime | 0 | 0.00 | 0:13:20 |
| Ska | 0 | 0.00 | 0:00:00 |
| Sad music | 0 | 0.00 | 0:00:00 |
| Police car (siren) | 0 | 0.00 | 0:36:40 |
| Ding-dong | 0 | 0.00 | 0:00:00 |
| Alarm clock | 0 | 0.00 | 0:10:40 |
| Shatter | 0 | 0.00 | 1:31:40 |
| Roll | 0 | 0.00 | 1:13:20 |
| Zing | 0 | 0.00 | 1:44:40 |
| Boing | 0 | 0.00 | 1:23:20 |
| Timpani | 0 | 0.00 | 0:07:40 |
| Mallet percussion | 0 | 0.00 | 1:17:00 |
| Harmonica | 0 | 0.00 | 0:13:40 |
| Progressive rock | 0 | 0.00 | 1:08:20 |
| Psychedelic rock | 0 | 0.00 | 0:00:00 |
| Afrobeat | 0 | 0.00 | 0:00:00 |
| Wedding music | 0 | 0.00 | 0:00:00 |
| Train whistle | 0 | 0.00 | 1:12:00 |
| Lawn mower | 0 | 0.00 | 1:18:00 |
| Engine knocking | 0 | 0.00 | 1:00:00 |
| Battle cry | 0 | 0.00 | 1:08:20 |
| Children shouting | 0 | 0.00 | 1:10:20 |
| Crowing, cock-a-doodle-doo | 0 | 0.00 | 2:02:00 |
| Bagpipes | 0 | 0.00 | 0:13:20 |
| Grunge | 0 | 0.00 | 0:00:00 |
| Ambulance (siren) | 0 | 0.00 | 0:44:00 |
| Dental drill, dentist's drill | 0 | 0.00 | 0:13:00 |
| Chainsaw | 0 | 0.00 | 1:13:20 |
| Engine starting | 0 | 0.00 | 1:11:20 |
| Telephone bell ringing | 0 | 0.00 | 0:10:40 |
| Dial tone | 0 | 0.00 | 0:00:00 |
| Jingle, tinkle | 0 | 0.00 | 0:00:00 |
| Electronic organ | 0 | 0.00 | 0:12:00 |
| Hammond organ | 0 | 0.00 | 0:00:00 |
| Steelpan | 0 | 0.00 | 1:08:20 |
| Bicycle bell | 0 | 0.00 | 0:07:20 |
| Change ringing (campanology) | 0 | 0.00 | 0:58:00 |
| Accordion | 0 | 0.00 | 0:00:00 |
| Drum and bass | 0 | 0.00 | 0:00:00 |
| Salsa music | 0 | 0.00 | 0:00:00 |
| Video game music | 0 | 0.00 | 0:00:00 |
| Pulleys | 0 | 0.00 | 1:10:40 |
| Music of Bollywood | 0 | 0.00 | 0:44:20 |
| Angry music | 0 | 0.00 | 0:52:00 |
| Ice cream truck, ice cream van | 0 | 0.00 | 0:07:20 |
| Jackhammer | 0 | 0.00 | 0:00:00 |

## ตามเวลา ห้าเสียงที่คะแนนสูงสุดของแต่ละท่อน

| เวลา | เสียง |
|---|---|
| 0:00:00 | Silence 0.43 · Music 0.33 · Musical instrument 0.03 · Speech 0.02 · Sidetone 0.01 |
| 0:00:20 | Speech 0.46 · Chuckle, chortle 0.08 · Breathing 0.05 · Laughter 0.05 · Animal 0.05 |
| 0:00:40 | Snort 0.09 · Inside, small room 0.07 · Mouse 0.05 · Animal 0.04 · Chewing, mastication 0.03 |
| 0:01:00 | Speech 0.14 · Animal 0.08 · Domestic animals, pets 0.07 · Inside, small room 0.07 · Cat 0.04 |
| 0:01:20 | Speech 0.40 · Snort 0.40 · Breathing 0.09 · Inside, small room 0.08 · Hiccup 0.04 |
| 0:01:40 | Speech 0.45 · Biting 0.08 · Inside, small room 0.08 · Animal 0.07 · Patter 0.05 |
| 0:02:00 | Animal 0.16 · Domestic animals, pets 0.13 · Chewing, mastication 0.12 · Biting 0.11 · Inside, small room 0.09 |
| 0:02:20 | Speech 0.57 · Domestic animals, pets 0.36 · Animal 0.33 · Sneeze 0.25 · Dog 0.25 |
| 0:02:40 | Speech 0.59 · Animal 0.15 · Cupboard open or close 0.13 · Snake 0.04 · Domestic animals, pets 0.04 |
| 0:03:00 | Speech 0.90 · Inside, small room 0.10 · Wheeze 0.09 · Snort 0.08 · Child speech, kid speaking 0.04 |
| 0:03:20 | Speech 0.88 · Wheeze 0.34 · Snort 0.08 · Child speech, kid speaking 0.05 · Inside, small room 0.05 |
| 0:03:40 | Snort 0.21 · Animal 0.09 · Speech 0.07 · Wheeze 0.07 · Breathing 0.05 |
| 0:04:00 | Speech 0.31 · Inside, small room 0.20 · Sneeze 0.20 · Chewing, mastication 0.07 · Animal 0.05 |
| 0:04:20 | Speech 0.28 · Inside, small room 0.21 · Animal 0.14 · Domestic animals, pets 0.09 · Chewing, mastication 0.07 |
| 0:04:40 | Speech 0.53 · Laughter 0.09 · Inside, small room 0.06 · Snort 0.04 · Chuckle, chortle 0.03 |
| 0:05:00 | Speech 0.62 · Wheeze 0.07 · Snort 0.07 · Animal 0.06 · Inside, small room 0.05 |
| 0:05:20 | Speech 0.73 · Breathing 0.11 · Whimper 0.06 · Inside, small room 0.06 · Snort 0.05 |
| 0:05:40 | Chewing, mastication 0.27 · Squish 0.19 · Biting 0.16 · Speech 0.10 · Inside, small room 0.09 |
| 0:06:00 | Speech 0.32 · Inside, small room 0.09 · Snort 0.05 · Animal 0.05 · Squish 0.03 |
| 0:06:20 | Speech 0.44 · Single-lens reflex camera 0.10 · Inside, small room 0.08 · Mechanical fan 0.07 · Squish 0.05 |
| 0:06:40 | Clicking 0.24 · Inside, small room 0.07 · Squish 0.06 · Humming 0.04 · Silence 0.03 |
| 0:07:00 | Speech 0.27 · Inside, small room 0.06 · Animal 0.05 · Humming 0.05 · Hiccup 0.04 |
| 0:07:20 | Inside, small room 0.06 · Music 0.05 · Animal 0.05 · Stomach rumble 0.04 · Bird 0.04 |
| 0:07:40 | Speech 0.42 · Animal 0.15 · Inside, small room 0.05 · Domestic animals, pets 0.05 · Snort 0.04 |
| 0:08:00 | Speech 0.28 · Inside, small room 0.13 · Writing 0.08 · Humming 0.07 · Snort 0.06 |
| 0:08:20 | Speech 0.39 · Animal 0.24 · Domestic animals, pets 0.07 · Inside, small room 0.07 · Snort 0.05 |
| 0:08:40 | Animal 0.16 · Bird 0.15 · Coo 0.12 · Inside, small room 0.10 · Pigeon, dove 0.07 |
| 0:09:00 | Speech 0.14 · Inside, small room 0.06 · Animal 0.04 · Patter 0.04 · Sniff 0.03 |
| 0:09:20 | Speech 0.55 · Snort 0.16 · Breathing 0.09 · Wheeze 0.09 · Inside, small room 0.06 |
| 0:09:40 | Speech 0.61 · Cupboard open or close 0.20 · Animal 0.18 · Inside, small room 0.06 · Drawer open or close 0.05 |
| 0:10:00 | Animal 0.18 · Domestic animals, pets 0.17 · Rodents, rats, mice 0.15 · Bird 0.11 · Patter 0.06 |
| 0:10:20 | Speech 0.32 · Inside, small room 0.08 · Wheeze 0.04 · Cough 0.03 · Breathing 0.03 |
| 0:10:40 | Speech 0.07 · Inside, small room 0.07 · Animal 0.06 · Bird 0.03 · Stomach rumble 0.03 |
| 0:11:00 | Speech 0.67 · Snort 0.34 · Breathing 0.18 · Sniff 0.07 · Animal 0.05 |
| 0:11:20 | Humming 0.16 · Babbling 0.13 · Domestic animals, pets 0.09 · Animal 0.08 · Inside, small room 0.08 |
| 0:11:40 | Wheeze 0.30 · Babbling 0.14 · Snoring 0.08 · Speech 0.06 · Snort 0.06 |
| 0:12:00 | Finger snapping 0.50 · Inside, small room 0.11 · Speech 0.05 · Bird 0.04 · Vehicle 0.04 |
| 0:12:20 | Speech 0.33 · Animal 0.07 · Inside, small room 0.05 · Child speech, kid speaking 0.04 · Printer 0.03 |
| 0:12:40 | Bird 0.18 · Coo 0.11 · Animal 0.10 · Sliding door 0.10 · Pigeon, dove 0.09 |
| 0:13:00 | Speech 0.36 · Inside, small room 0.23 · Electric shaver, electric razor 0.19 · Electric toothbrush 0.06 · Child speech, kid speaking 0.06 |
| 0:13:20 | Speech 0.21 · Electric shaver, electric razor 0.18 · Inside, small room 0.12 · Music 0.10 · Vehicle 0.04 |
| 0:13:40 | Speech 0.39 · Music 0.13 · Electric shaver, electric razor 0.12 · Buzz 0.07 · Inside, small room 0.06 |
| 0:14:00 | Humming 0.21 · Speech 0.19 · Inside, small room 0.07 · Animal 0.04 · Stomach rumble 0.04 |
| 0:14:20 | Speech 0.17 · Humming 0.14 · Inside, small room 0.10 · Child speech, kid speaking 0.05 · Typing 0.04 |
| 0:14:40 | Cupboard open or close 0.26 · Speech 0.21 · Child speech, kid speaking 0.05 · Snort 0.04 · Inside, small room 0.04 |
| 0:15:00 | Speech 0.45 · Animal 0.12 · Inside, small room 0.10 · Fart 0.07 · Domestic animals, pets 0.05 |
| 0:15:20 | Animal 0.40 · Speech 0.23 · Domestic animals, pets 0.22 · Dog 0.09 · Inside, small room 0.06 |
| 0:15:40 | Speech 0.81 · Inside, small room 0.22 · Sneeze 0.13 · Chewing, mastication 0.09 · Squish 0.07 |
| 0:16:00 | Inside, small room 0.09 · Animal 0.09 · Squish 0.08 · Domestic animals, pets 0.07 · Cupboard open or close 0.07 |
| 0:16:20 | Cupboard open or close 0.32 · Squish 0.14 · Biting 0.07 · Inside, small room 0.07 · Drawer open or close 0.04 |
| 0:16:40 | Cupboard open or close 0.17 · Squish 0.07 · Wood 0.05 · Inside, small room 0.02 · Door 0.02 |
| 0:17:00 | Fart 0.07 · Zipper (clothing) 0.07 · Scrape 0.06 · Cupboard open or close 0.05 · Squish 0.03 |
| 0:17:20 | Speech 0.71 · Domestic animals, pets 0.14 · Biting 0.13 · Chewing, mastication 0.13 · Animal 0.10 |
| 0:17:40 | Crushing 0.15 · Cupboard open or close 0.04 · Inside, small room 0.03 · Wood 0.03 · Tap 0.02 |
| 0:18:00 | Tap 0.07 · Thunk 0.06 · Door 0.05 · Inside, small room 0.03 · Wood 0.02 |
| 0:18:20 | Chewing, mastication 0.10 · Inside, small room 0.05 · Animal 0.04 · Biting 0.04 · Squish 0.03 |
| 0:18:40 | Chewing, mastication 0.14 · Speech 0.13 · Inside, small room 0.10 · Animal 0.09 · Domestic animals, pets 0.05 |
| 0:19:00 | Inside, small room 0.07 · Speech 0.05 · Shuffling cards 0.03 · Chewing, mastication 0.02 · Crackle 0.02 |
| 0:19:20 | Animal 0.53 · Domestic animals, pets 0.52 · Dog 0.35 · Speech 0.22 · Cat 0.08 |
| 0:19:40 | Skateboard 0.06 · Bouncing 0.05 · Walk, footsteps 0.04 · Arrow 0.02 · Cupboard open or close 0.02 |
| 0:20:00 | Cupboard open or close 0.44 · Drawer open or close 0.12 · Speech 0.11 · Door 0.09 · Wood 0.04 |
| 0:20:20 | Squish 0.53 · Drip 0.10 · Inside, small room 0.07 · Mechanical fan 0.05 · Single-lens reflex camera 0.04 |
| 0:20:40 | Cupboard open or close 0.17 · Squish 0.11 · Animal 0.07 · Inside, small room 0.05 · Speech 0.04 |
| 0:21:00 | Speech 0.44 · Inside, small room 0.07 · Throat clearing 0.06 · Snort 0.05 · Sneeze 0.02 |
| 0:21:20 | Cupboard open or close 0.61 · Speech 0.23 · Inside, small room 0.06 · Door 0.04 · Squish 0.03 |
| 0:21:40 | Speech 0.49 · Cupboard open or close 0.32 · Animal 0.13 · Domestic animals, pets 0.09 · Inside, small room 0.06 |
| 0:22:00 | Cupboard open or close 0.46 · Animal 0.03 · Door 0.03 · Domestic animals, pets 0.03 · Mechanical fan 0.03 |
| 0:22:20 | Speech 0.08 · Door 0.08 · Inside, small room 0.07 · Cupboard open or close 0.06 · Drawer open or close 0.05 |
| 0:22:40 | Animal 0.24 · Speech 0.16 · Cupboard open or close 0.08 · Domestic animals, pets 0.07 · Inside, small room 0.05 |
| 0:23:00 | Speech 0.21 · Inside, small room 0.16 · Chewing, mastication 0.08 · Animal 0.08 · Clicking 0.04 |
| 0:23:20 | Owl 0.31 · Inside, small room 0.26 · Animal 0.08 · Speech 0.07 · Domestic animals, pets 0.06 |
| 0:23:40 | Speech 0.47 · Humming 0.41 · Inside, small room 0.09 · Snort 0.03 · Dishes, pots, and pans 0.03 |
| 0:24:00 | Wheeze 0.36 · Snort 0.11 · Bird 0.09 · Inside, small room 0.05 · Speech 0.03 |
| 0:24:20 | Speech 0.53 · Inside, small room 0.09 · Child speech, kid speaking 0.07 · Babbling 0.06 · Vehicle 0.03 |
| 0:24:40 | Inside, small room 0.23 · Speech 0.21 · Babbling 0.18 · Snort 0.06 · Child speech, kid speaking 0.05 |
| 0:25:00 | Animal 0.15 · Dishes, pots, and pans 0.09 · Inside, small room 0.09 · Cutlery, silverware 0.09 · Speech 0.09 |
| 0:25:20 | Speech 0.80 · Inside, small room 0.07 · Chuckle, chortle 0.07 · Breathing 0.06 · Hiccup 0.05 |
| 0:25:40 | Snort 0.46 · Gasp 0.09 · Breathing 0.07 · Animal 0.05 · Inside, small room 0.05 |
| 0:26:00 | Speech 0.60 · Whispering 0.24 · Inside, small room 0.11 · Chewing, mastication 0.09 · Animal 0.07 |
| 0:26:20 | Wheeze 0.26 · Inside, small room 0.13 · Snoring 0.09 · Animal 0.07 · Humming 0.06 |
| 0:26:40 | Speech 0.70 · Humming 0.19 · Inside, small room 0.13 · Child speech, kid speaking 0.05 · Whispering 0.03 |
| 0:27:00 | Humming 0.13 · Speech 0.10 · Wheeze 0.09 · Inside, small room 0.09 · Babbling 0.07 |
| 0:27:20 | Wheeze 0.44 · Speech 0.19 · Inside, small room 0.16 · Snort 0.12 · Babbling 0.07 |
| 0:27:40 | Speech 0.63 · Babbling 0.18 · Wheeze 0.14 · Inside, small room 0.11 · Humming 0.05 |
| 0:28:00 | Speech 0.46 · Inside, small room 0.20 · Child speech, kid speaking 0.14 · Babbling 0.10 · Laughter 0.08 |
| 0:28:20 | Speech 0.36 · Babbling 0.19 · Snort 0.12 · Inside, small room 0.10 · Breathing 0.07 |
| 0:28:40 | Speech 0.23 · Babbling 0.12 · Inside, small room 0.12 · Dog 0.06 · Crying, sobbing 0.05 |
| 0:29:00 | Babbling 0.20 · Inside, small room 0.13 · Speech 0.11 · Laughter 0.10 · Crying, sobbing 0.05 |
| 0:29:20 | Speech 0.29 · Babbling 0.16 · Inside, small room 0.14 · Laughter 0.14 · Crying, sobbing 0.07 |
| 0:29:40 | Speech 0.14 · Wheeze 0.11 · Inside, small room 0.07 · Humming 0.03 · Music 0.03 |
| 0:30:00 | Speech 0.51 · Inside, small room 0.10 · Wheeze 0.08 · Wail, moan 0.06 · Whimper 0.04 |
| 0:30:20 | Speech 0.42 · Laughter 0.26 · Inside, small room 0.21 · Belly laugh 0.18 · Chuckle, chortle 0.05 |
| 0:30:40 | Speech 0.48 · Inside, small room 0.13 · Wheeze 0.06 · Humming 0.05 · Child speech, kid speaking 0.04 |
| 0:31:00 | Speech 0.35 · Wheeze 0.27 · Inside, small room 0.16 · Laughter 0.07 · Babbling 0.05 |
| 0:31:20 | Speech 0.49 · Child speech, kid speaking 0.11 · Inside, small room 0.07 · Babbling 0.05 · Snort 0.03 |
| 0:31:40 | Beatboxing 0.32 · Laughter 0.26 · Music 0.20 · Speech 0.08 · Vocal music 0.06 |
| 0:32:00 | Laughter 0.36 · Speech 0.35 · Babbling 0.19 · Inside, small room 0.15 · Baby laughter 0.15 |
| 0:32:20 | Babbling 0.17 · Crying, sobbing 0.14 · Wheeze 0.12 · Baby cry, infant cry 0.07 · Inside, small room 0.07 |
| 0:32:40 | Bouncing 0.24 · Speech 0.21 · Babbling 0.15 · Laughter 0.12 · Belly laugh 0.10 |
| 0:33:00 | Speech 0.13 · Bouncing 0.11 · Laughter 0.08 · Shuffle 0.08 · Chuckle, chortle 0.05 |
| 0:33:20 | Speech 0.36 · Babbling 0.12 · Child speech, kid speaking 0.09 · Gasp 0.08 · Breathing 0.06 |
| 0:33:40 | Speech 0.78 · Babbling 0.19 · Inside, small room 0.19 · Laughter 0.08 · Baby laughter 0.05 |
| 0:34:00 | Speech 0.70 · Snort 0.15 · Wheeze 0.12 · Inside, small room 0.05 · Breathing 0.05 |
| 0:34:20 | Speech 0.33 · Laughter 0.23 · Inside, small room 0.20 · Belly laugh 0.12 · Baby laughter 0.11 |
| 0:34:40 | Speech 0.36 · Inside, small room 0.06 · Beatboxing 0.05 · Wheeze 0.05 · Tap 0.04 |
| 0:35:00 | Speech 0.29 · Inside, small room 0.06 · Tap 0.05 · Door 0.05 · Inside, large room or hall 0.03 |
| 0:35:20 | Speech 0.31 · Babbling 0.27 · Laughter 0.23 · Inside, small room 0.20 · Belly laugh 0.15 |
| 0:35:40 | Bathtub (filling or washing) 0.42 · Speech 0.38 · Inside, small room 0.07 · Snort 0.06 · Breathing 0.06 |
| 0:36:00 | Babbling 0.37 · Inside, small room 0.12 · Wheeze 0.06 · Laughter 0.05 · Speech 0.04 |
| 0:36:20 | Laughter 0.25 · Babbling 0.15 · Belly laugh 0.12 · Speech 0.12 · Inside, small room 0.09 |
| 0:36:40 | Inside, small room 0.05 · Dog 0.03 · Speech 0.03 · Animal 0.03 · Child singing 0.03 |
| 0:37:00 | Babbling 0.26 · Speech 0.24 · Inside, small room 0.16 · Laughter 0.14 · Animal 0.06 |
| 0:37:20 | Inside, small room 0.05 · Child singing 0.05 · Singing 0.04 · Breathing 0.03 · Crying, sobbing 0.03 |
| 0:37:40 | Inside, small room 0.11 · Laughter 0.09 · Speech 0.07 · Pant 0.06 · Crying, sobbing 0.04 |
| 0:38:00 | Pant 0.14 · Speech 0.05 · Gasp 0.04 · Babbling 0.04 · Inside, small room 0.03 |
| 0:38:20 | Babbling 0.16 · Inside, small room 0.12 · Laughter 0.08 · Speech 0.04 · Dog 0.03 |
| 0:38:40 | Speech 0.17 · Snort 0.14 · Wheeze 0.11 · Pant 0.07 · Breathing 0.06 |
| 0:39:00 | Laughter 0.17 · Speech 0.10 · Wheeze 0.07 · Babbling 0.06 · Belly laugh 0.05 |
| 0:39:20 | Speech 0.26 · Babbling 0.15 · Wheeze 0.13 · Inside, small room 0.11 · Laughter 0.08 |
| 0:39:40 | Inside, small room 0.12 · Laughter 0.10 · Babbling 0.09 · Speech 0.06 · Crying, sobbing 0.05 |
| 0:40:00 | Snort 0.30 · Wheeze 0.26 · Inside, small room 0.06 · Sneeze 0.05 · Breathing 0.03 |
| 0:40:20 | Bouncing 0.34 · Inside, small room 0.08 · Laughter 0.06 · Speech 0.06 · Belly laugh 0.04 |
| 0:40:40 | Speech 0.40 · Shuffle 0.09 · Bouncing 0.07 · Inside, small room 0.04 · Tap 0.03 |
| 0:41:00 | Speech 0.23 · Snort 0.16 · Wheeze 0.14 · Gasp 0.09 · Vehicle 0.07 |
| 0:41:20 | Bouncing 0.84 · Speech 0.09 · Laughter 0.09 · Basketball bounce 0.05 · Inside, small room 0.03 |
| 0:41:40 | Wheeze 0.25 · Speech 0.22 · Snort 0.10 · Babbling 0.09 · Crying, sobbing 0.05 |
| 0:42:00 | Speech 0.38 · Inside, small room 0.06 · Animal 0.05 · Tap 0.05 · Laughter 0.04 |
| 0:42:20 | Wheeze 0.17 · Speech 0.16 · Gasp 0.09 · Snort 0.08 · Pant 0.08 |
| 0:42:40 | Speech 0.17 · Laughter 0.14 · Bouncing 0.11 · Snicker 0.06 · Chuckle, chortle 0.06 |
| 0:43:00 | Speech 0.34 · Bouncing 0.21 · Tap 0.17 · Vehicle 0.08 · Laughter 0.03 |
| 0:43:20 | Wheeze 0.36 · Speech 0.35 · Inside, small room 0.13 · Snort 0.07 · Bouncing 0.03 |
| 0:43:40 | Shuffle 0.15 · Clapping 0.08 · Tap 0.06 · Speech 0.06 · Bouncing 0.04 |
| 0:44:00 | Babbling 0.16 · Vehicle 0.14 · Laughter 0.07 · Baby cry, infant cry 0.06 · Inside, small room 0.06 |
| 0:44:20 | Shuffle 0.10 · Speech 0.05 · Music 0.04 · Laughter 0.04 · Inside, small room 0.03 |
| 0:44:40 | Speech 0.09 · Finger snapping 0.07 · Bouncing 0.05 · Inside, small room 0.05 · Clapping 0.03 |
| 0:45:00 | Tap 0.21 · Music 0.14 · Speech 0.14 · Inside, small room 0.05 · Clapping 0.03 |
| 0:45:20 | Tap 0.24 · Speech 0.15 · Music 0.09 · Inside, small room 0.07 · Clapping 0.05 |
| 0:45:40 | Dog 0.12 · Tap 0.12 · Animal 0.10 · Domestic animals, pets 0.09 · Speech 0.05 |
| 0:46:00 | Tap 0.30 · Speech 0.23 · Music 0.05 · Clapping 0.04 · Inside, small room 0.04 |
| 0:46:20 | Wheeze 0.30 · Inside, small room 0.10 · Snort 0.04 · Sniff 0.04 · Speech 0.01 |
| 0:46:40 | Speech 0.31 · Animal 0.17 · Wheeze 0.10 · Inside, small room 0.08 · Clip-clop 0.08 |
| 0:47:00 | Speech 0.14 · Inside, small room 0.08 · Domestic animals, pets 0.07 · Beatboxing 0.05 · Wail, moan 0.05 |
| 0:47:20 | Dog 0.11 · Pant 0.10 · Domestic animals, pets 0.09 · Animal 0.08 · Speech 0.06 |
| 0:47:40 | Pant 0.16 · Dog 0.14 · Laughter 0.12 · Domestic animals, pets 0.11 · Animal 0.09 |
| 0:48:00 | Babbling 0.25 · Inside, small room 0.19 · Laughter 0.09 · Wheeze 0.08 · Speech 0.08 |
| 0:48:20 | Wheeze 0.24 · Pant 0.06 · Dog 0.05 · Speech 0.04 · Animal 0.04 |
| 0:48:40 | Babbling 0.25 · Inside, small room 0.18 · Speech 0.08 · Laughter 0.04 · Wheeze 0.03 |
| 0:49:00 | Speech 0.72 · Wheeze 0.26 · Inside, small room 0.14 · Snort 0.07 · Child speech, kid speaking 0.04 |
| 0:49:20 | Speech 0.37 · Inside, small room 0.13 · Laughter 0.08 · Babbling 0.08 · Belly laugh 0.05 |
| 0:49:40 | Speech 0.74 · Snort 0.23 · Breathing 0.19 · Child speech, kid speaking 0.12 · Inside, small room 0.07 |
| 0:50:00 | Speech 0.40 · Inside, small room 0.07 · Humming 0.06 · Snort 0.06 · Gasp 0.05 |
| 0:50:20 | Speech 0.35 · Snort 0.10 · Wheeze 0.08 · Inside, small room 0.06 · Pant 0.03 |
| 0:50:40 | Speech 0.29 · Inside, small room 0.14 · Snort 0.05 · Sniff 0.05 · Breathing 0.03 |
| 0:51:00 | Speech 0.77 · Wheeze 0.23 · Inside, small room 0.09 · Cupboard open or close 0.05 · Door 0.03 |
| 0:51:20 | Speech 0.13 · Cupboard open or close 0.10 · Inside, small room 0.10 · Scratch 0.05 · Scissors 0.04 |
| 0:51:40 | Bathtub (filling or washing) 0.80 · Water 0.16 · Water tap, faucet 0.11 · Gush 0.07 · Music 0.05 |
| 0:52:00 | Speech 0.43 · Bathtub (filling or washing) 0.37 · Gush 0.09 · Fill (with liquid) 0.06 · Water 0.04 |
| 0:52:20 | Bathtub (filling or washing) 0.54 · Animal 0.33 · Dog 0.18 · Domestic animals, pets 0.13 · Water 0.10 |
| 0:52:40 | Shuffle 0.17 · Bathtub (filling or washing) 0.15 · Speech 0.12 · Music 0.09 · Animal 0.08 |
| 0:53:00 | Animal 0.40 · Dog 0.32 · Domestic animals, pets 0.29 · Bathtub (filling or washing) 0.23 · Speech 0.07 |
| 0:53:20 | Dog 0.37 · Animal 0.36 · Bathtub (filling or washing) 0.34 · Domestic animals, pets 0.28 · Speech 0.24 |
| 0:53:40 | Bathtub (filling or washing) 0.78 · Water 0.23 · Water tap, faucet 0.12 · Fill (with liquid) 0.10 · Gush 0.05 |
| 0:54:00 | Bathtub (filling or washing) 0.28 · Water 0.17 · Fill (with liquid) 0.12 · Pump (liquid) 0.06 · Liquid 0.06 |
| 0:54:20 | Bathtub (filling or washing) 0.92 · Speech 0.38 · Water 0.13 · Animal 0.07 · Dog 0.06 |
| 0:54:40 | Bathtub (filling or washing) 0.66 · Water 0.09 · Fill (with liquid) 0.08 · Water tap, faucet 0.08 · Inside, small room 0.06 |
| 0:55:00 | Bathtub (filling or washing) 0.84 · Water 0.27 · Water tap, faucet 0.25 · Inside, small room 0.06 · Fill (with liquid) 0.06 |
| 0:55:20 | Bathtub (filling or washing) 0.52 · Water 0.12 · Fill (with liquid) 0.07 · Water tap, faucet 0.07 · Gush 0.06 |
| 0:55:40 | Bathtub (filling or washing) 0.24 · Animal 0.13 · Water 0.07 · Gush 0.07 · Domestic animals, pets 0.06 |
| 0:56:00 | Bathtub (filling or washing) 0.17 · Fill (with liquid) 0.10 · Water 0.05 · Animal 0.03 · Dishes, pots, and pans 0.03 |
| 0:56:20 | Bathtub (filling or washing) 0.64 · Water 0.18 · Fill (with liquid) 0.12 · Water tap, faucet 0.07 · Gush 0.06 |
| 0:56:40 | Bathtub (filling or washing) 0.86 · Water 0.30 · Water tap, faucet 0.13 · Inside, small room 0.07 · Fill (with liquid) 0.06 |
| 0:57:00 | Bathtub (filling or washing) 0.64 · Water 0.17 · Fill (with liquid) 0.11 · Water tap, faucet 0.08 · Gush 0.07 |
| 0:57:20 | Bathtub (filling or washing) 0.77 · Speech 0.26 · Water 0.10 · Dog 0.09 · Animal 0.09 |
| 0:57:40 | Bathtub (filling or washing) 0.68 · Water 0.11 · Gush 0.09 · Speech 0.07 · Water tap, faucet 0.05 |
| 0:58:00 | Bathtub (filling or washing) 0.90 · Water 0.24 · Water tap, faucet 0.07 · Inside, small room 0.05 · Animal 0.04 |
| 0:58:20 | Bathtub (filling or washing) 0.82 · Water 0.27 · Water tap, faucet 0.08 · Fill (with liquid) 0.06 · Inside, small room 0.05 |
| 0:58:40 | Bathtub (filling or washing) 0.37 · Animal 0.16 · Water 0.10 · Dog 0.09 · Pig 0.07 |
| 0:59:00 | Bathtub (filling or washing) 0.72 · Water 0.22 · Water tap, faucet 0.08 · Animal 0.06 · Fill (with liquid) 0.05 |
| 0:59:20 | Bathtub (filling or washing) 0.77 · Speech 0.16 · Animal 0.11 · Water 0.09 · Domestic animals, pets 0.08 |
| 0:59:40 | Bathtub (filling or washing) 0.76 · Water 0.30 · Water tap, faucet 0.13 · Inside, small room 0.09 · Toilet flush 0.08 |
| 1:00:00 | Bathtub (filling or washing) 0.19 · Animal 0.09 · Speech 0.08 · Water 0.06 · Vehicle 0.04 |
| 1:00:20 | Bathtub (filling or washing) 0.92 · Water 0.33 · Water tap, faucet 0.21 · Sink (filling or washing) 0.07 · Speech 0.06 |
| 1:00:40 | Bathtub (filling or washing) 0.16 · Animal 0.08 · Water 0.07 · Inside, small room 0.05 · Gush 0.04 |
| 1:01:00 | Animal 0.24 · Bathtub (filling or washing) 0.22 · Domestic animals, pets 0.10 · Pig 0.07 · Dog 0.06 |
| 1:01:20 | Bathtub (filling or washing) 0.81 · Speech 0.46 · Water 0.19 · Water tap, faucet 0.08 · Fill (with liquid) 0.05 |
| 1:01:40 | Bathtub (filling or washing) 0.55 · Water 0.14 · Toilet flush 0.04 · Gurgling 0.04 · Water tap, faucet 0.04 |
| 1:02:00 | Fill (with liquid) 0.15 · Dishes, pots, and pans 0.08 · Water 0.05 · Bathtub (filling or washing) 0.04 · Hammer 0.03 |
| 1:02:20 | Bathtub (filling or washing) 0.81 · Speech 0.38 · Water 0.21 · Water tap, faucet 0.08 · Animal 0.07 |
| 1:02:40 | Bathtub (filling or washing) 0.44 · Water 0.15 · Toilet flush 0.06 · Water tap, faucet 0.06 · Fill (with liquid) 0.05 |
| 1:03:00 | Bathtub (filling or washing) 0.76 · Speech 0.45 · Water 0.17 · Water tap, faucet 0.14 · Inside, small room 0.05 |
| 1:03:20 | Bathtub (filling or washing) 0.32 · Animal 0.21 · Water 0.11 · Domestic animals, pets 0.07 · Dog 0.07 |
| 1:03:40 | Bathtub (filling or washing) 0.46 · Speech 0.31 · Animal 0.26 · Domestic animals, pets 0.13 · Water 0.08 |
| 1:04:00 | Speech 0.42 · Bathtub (filling or washing) 0.36 · Animal 0.29 · Dog 0.21 · Domestic animals, pets 0.18 |
| 1:04:20 | Speech 0.61 · Bathtub (filling or washing) 0.40 · Animal 0.16 · Domestic animals, pets 0.08 · Water 0.07 |
| 1:04:40 | Bathtub (filling or washing) 0.37 · Water 0.16 · Animal 0.09 · Domestic animals, pets 0.07 · Dog 0.07 |
| 1:05:00 | Bathtub (filling or washing) 0.31 · Water 0.09 · Animal 0.07 · Speech 0.07 · Music 0.05 |
| 1:05:20 | Bathtub (filling or washing) 0.34 · Animal 0.18 · Speech 0.16 · Domestic animals, pets 0.11 · Water 0.09 |
| 1:05:40 | Speech 0.50 · Bathtub (filling or washing) 0.12 · Child speech, kid speaking 0.08 · Music 0.05 · Shuffle 0.04 |
| 1:06:00 | Bathtub (filling or washing) 0.67 · Speech 0.52 · Music 0.06 · Water 0.05 · Animal 0.04 |
| 1:06:20 | Bathtub (filling or washing) 0.39 · Speech 0.09 · Water 0.06 · Music 0.06 · Pump (liquid) 0.03 |
| 1:06:40 | Speech 0.38 · Bathtub (filling or washing) 0.26 · Animal 0.13 · Breathing 0.04 · Domestic animals, pets 0.04 |
| 1:07:00 | Speech 0.37 · Bathtub (filling or washing) 0.13 · Animal 0.11 · Shuffle 0.08 · Domestic animals, pets 0.04 |
| 1:07:20 | Bathtub (filling or washing) 0.61 · Speech 0.26 · Inside, small room 0.06 · Music 0.05 · Child speech, kid speaking 0.04 |
| 1:07:40 | Speech 0.33 · Bathtub (filling or washing) 0.10 · Child speech, kid speaking 0.06 · Beatboxing 0.06 · Inside, small room 0.04 |
| 1:08:00 | Speech 0.30 · Shuffle 0.11 · Tap 0.10 · Crow 0.08 · Music 0.08 |
| 1:08:20 | Music 0.31 · Speech 0.23 · Animal 0.23 · Dog 0.20 · Domestic animals, pets 0.14 |
| 1:08:40 | Speech 0.35 · Shuffle 0.10 · Inside, large room or hall 0.05 · Bathtub (filling or washing) 0.04 · Animal 0.04 |
| 1:09:00 | Speech 0.58 · Animal 0.42 · Dog 0.38 · Domestic animals, pets 0.29 · Yip 0.17 |
| 1:09:20 | Speech 0.18 · Shuffle 0.18 · Bathtub (filling or washing) 0.11 · Music 0.08 · Inside, large room or hall 0.08 |
| 1:09:40 | Speech 0.34 · Shuffle 0.13 · Animal 0.10 · Music 0.07 · Bathtub (filling or washing) 0.06 |
| 1:10:00 | Speech 0.29 · Female singing 0.09 · Dog 0.09 · Child singing 0.08 · Music 0.08 |
| 1:10:20 | Speech 0.33 · Inside, large room or hall 0.09 · Music 0.07 · Singing 0.07 · Female singing 0.05 |
| 1:10:40 | Speech 0.24 · Bathtub (filling or washing) 0.24 · Child singing 0.05 · Inside, small room 0.03 · Singing 0.03 |
| 1:11:00 | Bathtub (filling or washing) 0.74 · Speech 0.10 · Female singing 0.09 · Water 0.05 · Music 0.05 |
| 1:11:20 | Music 0.33 · Speech 0.20 · Bathtub (filling or washing) 0.06 · Inside, large room or hall 0.06 · Singing 0.05 |
| 1:11:40 | Speech 0.39 · Dog 0.16 · Animal 0.13 · Domestic animals, pets 0.10 · Whimper (dog) 0.05 |
| 1:12:00 | Music 0.36 · Speech 0.21 · Dog 0.13 · Animal 0.12 · Bathtub (filling or washing) 0.11 |
| 1:12:20 | Music 0.34 · Speech 0.16 · Bathtub (filling or washing) 0.12 · Shuffle 0.08 · Female singing 0.06 |
| 1:12:40 | Music 0.27 · Bathtub (filling or washing) 0.18 · Singing 0.09 · Child singing 0.09 · Female singing 0.08 |
| 1:13:00 | Bathtub (filling or washing) 0.78 · Speech 0.10 · Water 0.09 · Music 0.07 · Child singing 0.06 |
| 1:13:20 | Bathtub (filling or washing) 0.11 · Speech 0.10 · Music 0.09 · Singing 0.07 · Female singing 0.06 |
| 1:13:40 | Speech 0.51 · Inside, large room or hall 0.07 · Shuffle 0.07 · Dog 0.06 · Animal 0.03 |
| 1:14:00 | Bathtub (filling or washing) 0.78 · Water 0.20 · Water tap, faucet 0.20 · Speech 0.13 · Dog 0.09 |
| 1:14:20 | Bathtub (filling or washing) 0.68 · Water tap, faucet 0.32 · Water 0.27 · Speech 0.21 · Music 0.09 |
| 1:14:40 | Bathtub (filling or washing) 0.37 · Water tap, faucet 0.33 · Water 0.23 · Music 0.19 · Speech 0.15 |
| 1:15:00 | Bathtub (filling or washing) 0.49 · Music 0.22 · Speech 0.14 · Water 0.14 · Water tap, faucet 0.10 |
| 1:15:20 | Bathtub (filling or washing) 0.43 · Speech 0.39 · Dog 0.16 · Domestic animals, pets 0.13 · Animal 0.10 |
| 1:15:40 | Speech 0.23 · Music 0.12 · Bathtub (filling or washing) 0.08 · Shuffle 0.07 · Child singing 0.07 |
| 1:16:00 | Beatboxing 0.22 · Speech 0.15 · Shuffle 0.12 · Vocal music 0.11 · Music 0.09 |
| 1:16:20 | Speech 0.49 · Music 0.20 · Dog 0.15 · Animal 0.14 · Domestic animals, pets 0.10 |
| 1:16:40 | Speech 0.64 · Animal 0.32 · Crow 0.27 · Caw 0.16 · Domestic animals, pets 0.11 |
| 1:17:00 | Bathtub (filling or washing) 0.52 · Water 0.17 · Speech 0.07 · Fill (with liquid) 0.04 · Music 0.04 |
| 1:17:20 | Speech 0.49 · Bathtub (filling or washing) 0.31 · Music 0.20 · Gush 0.09 · Water 0.04 |
| 1:17:40 | Bathtub (filling or washing) 0.61 · Speech 0.27 · Water 0.12 · Music 0.06 · Fill (with liquid) 0.04 |
| 1:18:00 | Water 0.19 · Fill (with liquid) 0.16 · Speech 0.15 · Toilet flush 0.14 · Bathtub (filling or washing) 0.11 |
| 1:18:20 | Bee, wasp, etc. 0.34 · Insect 0.27 · Fly, housefly 0.18 · Snake 0.04 · Rustle 0.04 |
| 1:18:40 | Animal 0.13 · Snake 0.09 · Zipper (clothing) 0.07 · Snort 0.06 · Inside, small room 0.05 |
| 1:19:00 | Animal 0.14 · Speech 0.05 · Snake 0.04 · Wild animals 0.03 · Rustle 0.03 |
| 1:19:20 | Speech 0.18 · Domestic animals, pets 0.18 · Animal 0.16 · Rodents, rats, mice 0.12 · Inside, small room 0.08 |
| 1:19:40 | Speech 0.13 · Hiccup 0.09 · Squish 0.08 · Humming 0.06 · Inside, small room 0.06 |
| 1:20:00 | Inside, small room 0.36 · Chewing, mastication 0.11 · Bathtub (filling or washing) 0.10 · Speech 0.09 · Humming 0.08 |
| 1:20:20 | Speech 0.33 · Humming 0.17 · Inside, small room 0.15 · Wheeze 0.12 · Animal 0.08 |
| 1:20:40 | Speech 0.39 · Inside, small room 0.17 · Babbling 0.07 · Humming 0.07 · Child speech, kid speaking 0.05 |
| 1:21:00 | Chewing, mastication 0.26 · Inside, small room 0.24 · Speech 0.16 · Babbling 0.04 · Domestic animals, pets 0.04 |
| 1:21:20 | Inside, small room 0.22 · Chewing, mastication 0.16 · Humming 0.11 · Speech 0.09 · Biting 0.07 |
| 1:21:40 | Speech 0.16 · Ocean 0.09 · Waves, surf 0.08 · Animal 0.07 · Inside, small room 0.05 |
| 1:22:00 | Speech 0.45 · Dishes, pots, and pans 0.18 · Cutlery, silverware 0.16 · Inside, small room 0.09 · Squish 0.06 |
| 1:22:20 | Animal 0.30 · Inside, small room 0.24 · Domestic animals, pets 0.24 · Patter 0.14 · Biting 0.13 |
| 1:22:40 | Animal 0.33 · Domestic animals, pets 0.28 · Inside, small room 0.11 · Dog 0.07 · Rodents, rats, mice 0.07 |
| 1:23:00 | Animal 0.20 · Domestic animals, pets 0.16 · Inside, small room 0.12 · Speech 0.11 · Biting 0.07 |
| 1:23:20 | Domestic animals, pets 0.59 · Animal 0.49 · Dog 0.16 · Cat 0.13 · Biting 0.13 |
| 1:23:40 | Animal 0.29 · Domestic animals, pets 0.27 · Inside, small room 0.20 · Dog 0.10 · Biting 0.08 |
| 1:24:00 | Breathing 0.13 · Snort 0.06 · Animal 0.05 · Fart 0.05 · Inside, small room 0.04 |
| 1:24:20 | Speech 0.70 · Domestic animals, pets 0.17 · Inside, small room 0.17 · Animal 0.14 · Breathing 0.10 |
| 1:24:40 | Chewing, mastication 0.08 · Inside, small room 0.07 · Breathing 0.06 · Domestic animals, pets 0.06 · Cupboard open or close 0.05 |
| 1:25:00 | Breathing 0.12 · Inside, small room 0.09 · Speech 0.08 · Snort 0.07 · Domestic animals, pets 0.07 |
| 1:25:20 | Animal 0.70 · Domestic animals, pets 0.66 · Dog 0.56 · Fart 0.34 · Pant 0.14 |
| 1:25:40 | Inside, small room 0.14 · Squish 0.12 · Chewing, mastication 0.10 · Biting 0.09 · Scissors 0.05 |
| 1:26:00 | Animal 0.09 · Inside, small room 0.09 · Domestic animals, pets 0.05 · Breathing 0.03 · Mechanical fan 0.03 |
| 1:26:20 | Speech 0.17 · Animal 0.10 · Inside, small room 0.07 · Wild animals 0.05 · Single-lens reflex camera 0.02 |
| 1:26:40 | Inside, small room 0.14 · Chewing, mastication 0.10 · Biting 0.10 · Cupboard open or close 0.06 · Animal 0.04 |
| 1:27:00 | Speech 0.13 · Inside, small room 0.08 · Biting 0.05 · Crackle 0.04 · Whispering 0.03 |
| 1:27:20 | Speech 0.52 · Humming 0.29 · Snort 0.09 · Gasp 0.09 · Inside, small room 0.09 |
| 1:27:40 | Humming 0.57 · Inside, small room 0.21 · Speech 0.09 · Babbling 0.05 · Child speech, kid speaking 0.03 |
| 1:28:00 | Speech 0.18 · Inside, small room 0.14 · Humming 0.08 · Music 0.06 · Whispering 0.05 |
| 1:28:20 | Speech 0.75 · Babbling 0.49 · Inside, small room 0.21 · Child speech, kid speaking 0.06 · Whispering 0.04 |
| 1:28:40 | Wheeze 0.40 · Babbling 0.25 · Inside, small room 0.17 · Speech 0.08 · Snort 0.04 |
| 1:29:00 | Crying, sobbing 0.23 · Baby cry, infant cry 0.15 · Whimper 0.08 · Speech 0.07 · Inside, small room 0.05 |
| 1:29:20 | Wheeze 0.12 · Speech 0.09 · Dog 0.05 · Crying, sobbing 0.04 · Wail, moan 0.03 |
| 1:29:40 | Babbling 0.23 · Dog 0.16 · Baby cry, infant cry 0.13 · Crying, sobbing 0.13 · Inside, small room 0.11 |
| 1:30:00 | Crying, sobbing 0.32 · Baby cry, infant cry 0.29 · Speech 0.23 · Babbling 0.18 · Inside, small room 0.09 |
| 1:30:20 | Wheeze 0.15 · Snort 0.12 · Gasp 0.06 · Babbling 0.05 · Breathing 0.03 |
| 1:30:40 | Wheeze 0.60 · Babbling 0.15 · Inside, small room 0.12 · Speech 0.10 · Snort 0.06 |
| 1:31:00 | Babbling 0.13 · Wheeze 0.09 · Baby cry, infant cry 0.09 · Inside, small room 0.06 · Speech 0.05 |
| 1:31:20 | Babbling 0.27 · Inside, small room 0.26 · Speech 0.19 · Wheeze 0.18 · Laughter 0.14 |
| 1:31:40 | Gasp 0.26 · Wail, moan 0.15 · Speech 0.12 · Inside, small room 0.10 · Crying, sobbing 0.09 |
| 1:32:00 | Babbling 0.42 · Laughter 0.13 · Inside, small room 0.12 · Crying, sobbing 0.10 · Baby cry, infant cry 0.06 |
| 1:32:20 | Speech 0.20 · Pant 0.11 · Inside, small room 0.08 · Humming 0.07 · Child speech, kid speaking 0.05 |
| 1:32:40 | Babbling 0.46 · Inside, small room 0.12 · Pant 0.07 · Speech 0.05 · Breathing 0.04 |
| 1:33:00 | Crying, sobbing 0.21 · Speech 0.20 · Babbling 0.15 · Laughter 0.11 · Inside, small room 0.11 |
| 1:33:20 | Snort 0.41 · Wheeze 0.22 · Gasp 0.07 · Speech 0.05 · Breathing 0.03 |
| 1:33:40 | Speech 0.22 · Wheeze 0.11 · Snort 0.11 · Inside, small room 0.08 · Humming 0.05 |
| 1:34:00 | Wheeze 0.35 · Snort 0.12 · Speech 0.04 · Gasp 0.03 · Inside, small room 0.03 |
| 1:34:20 | Speech 0.18 · Babbling 0.13 · Inside, small room 0.09 · Wheeze 0.07 · Child speech, kid speaking 0.05 |
| 1:34:40 | Speech 0.26 · Babbling 0.18 · Breathing 0.12 · Inside, small room 0.10 · Crying, sobbing 0.07 |
| 1:35:00 | Wheeze 0.12 · Inside, small room 0.10 · Babbling 0.09 · Laughter 0.06 · Speech 0.04 |
| 1:35:20 | Wheeze 0.69 · Snort 0.18 · Speech 0.08 · Gasp 0.04 · Inside, small room 0.04 |
| 1:35:40 | Inside, small room 0.08 · Speech 0.07 · Dog 0.07 · Crying, sobbing 0.05 · Whimper (dog) 0.04 |
| 1:36:00 | Babbling 0.30 · Snort 0.14 · Wheeze 0.13 · Speech 0.11 · Inside, small room 0.10 |
| 1:36:20 | Babbling 0.32 · Inside, small room 0.17 · Wheeze 0.06 · Speech 0.05 · Wail, moan 0.03 |
| 1:36:40 | Babbling 0.24 · Wheeze 0.17 · Snort 0.08 · Crying, sobbing 0.07 · Inside, small room 0.06 |
| 1:37:00 | Babbling 0.24 · Inside, small room 0.13 · Speech 0.10 · Chewing, mastication 0.08 · Snort 0.05 |
| 1:37:20 | Babbling 0.67 · Speech 0.54 · Inside, small room 0.35 · Laughter 0.20 · Baby laughter 0.08 |
| 1:37:40 | Wheeze 0.84 · Snort 0.14 · Inside, small room 0.06 · Speech 0.04 · Sniff 0.03 |
| 1:38:00 | Wheeze 0.73 · Snort 0.23 · Speech 0.13 · Gasp 0.04 · Inside, small room 0.04 |
| 1:38:20 | Speech 0.34 · Breathing 0.14 · Pant 0.12 · Snort 0.07 · Wheeze 0.05 |
| 1:38:40 | Babbling 0.47 · Speech 0.20 · Inside, small room 0.19 · Wheeze 0.11 · Child speech, kid speaking 0.04 |
| 1:39:00 | Speech 0.92 · Inside, small room 0.21 · Whispering 0.19 · Squish 0.13 · Snort 0.10 |
| 1:39:20 | Speech 0.26 · Ocean 0.22 · Waves, surf 0.13 · Breathing 0.07 · Outside, rural or natural 0.05 |
| 1:39:40 | Speech 0.55 · Patter 0.26 · Rodents, rats, mice 0.16 · Inside, small room 0.15 · Animal 0.08 |
| 1:40:00 | Speech 0.72 · Whispering 0.17 · Inside, small room 0.13 · Breathing 0.09 · Animal 0.08 |
| 1:40:20 | Animal 0.06 · Owl 0.05 · Explosion 0.05 · Burst, pop 0.05 · Speech 0.05 |
| 1:40:40 | Humming 0.26 · Speech 0.17 · Inside, small room 0.09 · Whispering 0.06 · Snort 0.05 |
| 1:41:00 | Speech 0.72 · Babbling 0.34 · Inside, small room 0.12 · Whimper 0.04 · Hiccup 0.04 |
| 1:41:20 | Speech 0.32 · Inside, small room 0.18 · Snort 0.17 · Humming 0.15 · Wheeze 0.10 |
| 1:41:40 | Speech 0.52 · Humming 0.25 · Snort 0.12 · Inside, small room 0.12 · Wheeze 0.11 |
| 1:42:00 | Speech 0.39 · Wheeze 0.25 · Snort 0.12 · Babbling 0.10 · Inside, small room 0.06 |
| 1:42:20 | Speech 0.61 · Humming 0.19 · Inside, small room 0.09 · Babbling 0.08 · Child speech, kid speaking 0.06 |
| 1:42:40 | Speech 0.26 · Inside, small room 0.23 · Humming 0.12 · Wheeze 0.08 · Snort 0.05 |
| 1:43:00 | Humming 0.23 · Wheeze 0.10 · Speech 0.07 · Inside, small room 0.06 · Snort 0.04 |
| 1:43:20 | Typing 0.11 · Computer keyboard 0.11 · Speech 0.08 · Inside, small room 0.07 · Single-lens reflex camera 0.06 |
| 1:43:40 | Speech 0.23 · Animal 0.20 · Wild animals 0.14 · Crushing 0.05 · Crunch 0.04 |
| 1:44:00 | Speech 0.75 · Sniff 0.12 · Animal 0.12 · Inside, small room 0.09 · Wild animals 0.05 |
| 1:44:20 | Domestic animals, pets 0.47 · Animal 0.27 · Bird 0.22 · Inside, small room 0.08 · Cat 0.06 |
| 1:44:40 | Sneeze 0.30 · Animal 0.18 · Domestic animals, pets 0.11 · Dog 0.07 · Inside, small room 0.03 |
| 1:45:00 | Animal 0.73 · Domestic animals, pets 0.63 · Dog 0.43 · Inside, small room 0.16 · Cat 0.09 |
| 1:45:20 | Speech 0.32 · Animal 0.07 · Inside, small room 0.03 · Drawer open or close 0.03 · Cupboard open or close 0.03 |
| 1:45:40 | Biting 0.65 · Chewing, mastication 0.41 · Crunch 0.23 · Squish 0.20 · Inside, small room 0.17 |
| 1:46:00 | Animal 0.14 · Breathing 0.08 · Domestic animals, pets 0.07 · Snort 0.07 · Inside, small room 0.07 |
| 1:46:20 | Chewing, mastication 0.12 · Cupboard open or close 0.10 · Biting 0.09 · Inside, small room 0.09 · Squish 0.03 |
| 1:46:40 | Animal 0.11 · Inside, small room 0.09 · Finger snapping 0.08 · Domestic animals, pets 0.07 · Patter 0.04 |
| 1:47:00 | Cupboard open or close 0.08 · Door 0.03 · Inside, small room 0.03 · Animal 0.02 · Walk, footsteps 0.02 |
| 1:47:20 | Speech 0.14 · Biting 0.07 · Inside, small room 0.07 · Crackle 0.05 · Crow 0.05 |
| 1:47:40 | Animal 0.22 · Biting 0.19 · Inside, small room 0.12 · Chewing, mastication 0.09 · Domestic animals, pets 0.08 |
| 1:48:00 | Patter 0.15 · Sniff 0.14 · Speech 0.13 · Animal 0.12 · Inside, small room 0.08 |
| 1:48:20 | Humming 0.23 · Speech 0.22 · Inside, small room 0.21 · Child speech, kid speaking 0.07 · Chewing, mastication 0.03 |
| 1:48:40 | Humming 0.25 · Speech 0.19 · Inside, small room 0.13 · Music 0.06 · Vehicle 0.03 |
| 1:49:00 | Cupboard open or close 0.23 · Inside, small room 0.04 · Snort 0.03 · Drawer open or close 0.03 · Wood 0.03 |
| 1:49:20 | Inside, small room 0.19 · Biting 0.06 · Walk, footsteps 0.03 · Chewing, mastication 0.03 · Crackle 0.03 |
| 1:49:40 | Cupboard open or close 0.33 · Sliding door 0.05 · Door 0.04 · Animal 0.04 · Inside, small room 0.04 |
| 1:50:00 | Speech 0.28 · Sniff 0.22 · Wheeze 0.19 · Snort 0.14 · Inside, small room 0.07 |
| 1:50:20 | Sneeze 0.55 · Domestic animals, pets 0.24 · Animal 0.21 · Squish 0.12 · Dog 0.11 |
| 1:50:40 | Speech 0.55 · Animal 0.15 · Whispering 0.14 · Inside, small room 0.13 · Domestic animals, pets 0.10 |
| 1:51:00 | Speech 0.92 · Snort 0.42 · Gasp 0.24 · Wheeze 0.13 · Inside, small room 0.07 |
| 1:51:20 | Wheeze 0.29 · Snort 0.17 · Speech 0.04 · Gasp 0.03 · Sniff 0.02 |
| 1:51:40 | Wheeze 0.10 · Laughter 0.08 · Inside, small room 0.07 · Speech 0.04 · Crying, sobbing 0.04 |
| 1:52:00 | Speech 0.51 · Snort 0.29 · Gasp 0.12 · Breathing 0.07 · Inside, small room 0.06 |
| 1:52:20 | Speech 0.59 · Wheeze 0.30 · Gasp 0.10 · Snort 0.09 · Inside, small room 0.05 |
| 1:52:40 | Snort 0.14 · Wheeze 0.08 · Speech 0.04 · Sniff 0.03 · Animal 0.03 |
| 1:53:00 | Babbling 0.35 · Laughter 0.17 · Crying, sobbing 0.08 · Inside, small room 0.06 · Breathing 0.06 |
| 1:53:20 | Laughter 0.24 · Bouncing 0.10 · Speech 0.07 · Slap, smack 0.06 · Belly laugh 0.05 |
| 1:53:40 | Breathing 0.11 · Babbling 0.11 · Inside, small room 0.11 · Laughter 0.11 · Crying, sobbing 0.09 |
| 1:54:00 | Babbling 0.18 · Laughter 0.12 · Inside, small room 0.08 · Breathing 0.05 · Speech 0.05 |
| 1:54:20 | Speech 0.30 · Wheeze 0.24 · Babbling 0.13 · Inside, small room 0.11 · Laughter 0.09 |
| 1:54:40 | Babbling 0.21 · Laughter 0.18 · Inside, small room 0.09 · Crying, sobbing 0.06 · Speech 0.06 |
| 1:55:00 | Crying, sobbing 0.16 · Laughter 0.13 · Wheeze 0.12 · Speech 0.07 · Babbling 0.07 |
| 1:55:20 | Babbling 0.55 · Laughter 0.27 · Baby laughter 0.17 · Inside, small room 0.16 · Belly laugh 0.07 |
| 1:55:40 | Babbling 0.34 · Inside, small room 0.09 · Wheeze 0.07 · Speech 0.05 · Laughter 0.04 |
| 1:56:00 | Crying, sobbing 0.11 · Laughter 0.09 · Inside, small room 0.08 · Babbling 0.08 · Baby cry, infant cry 0.05 |
| 1:56:20 | Babbling 0.36 · Inside, small room 0.24 · Speech 0.08 · Crying, sobbing 0.06 · Laughter 0.05 |
| 1:56:40 | Wheeze 0.24 · Laughter 0.08 · Crying, sobbing 0.07 · Wail, moan 0.05 · Speech 0.05 |
| 1:57:00 | Laughter 0.22 · Inside, small room 0.15 · Crying, sobbing 0.14 · Babbling 0.14 · Belly laugh 0.12 |
| 1:57:20 | Laughter 0.28 · Babbling 0.19 · Inside, small room 0.15 · Crying, sobbing 0.12 · Baby laughter 0.10 |
| 1:57:40 | Speech 0.50 · Chewing, mastication 0.14 · Sneeze 0.13 · Snort 0.12 · Inside, small room 0.10 |
| 1:58:00 | Speech 0.40 · Inside, small room 0.17 · Babbling 0.15 · Laughter 0.13 · Chewing, mastication 0.04 |
| 1:58:20 | Wheeze 0.30 · Inside, small room 0.13 · Speech 0.07 · Snort 0.07 · Laughter 0.04 |
| 1:58:40 | Speech 0.21 · Wheeze 0.14 · Inside, small room 0.06 · Whimper 0.05 · Gasp 0.05 |
| 1:59:00 | Babbling 0.61 · Inside, small room 0.13 · Speech 0.11 · Laughter 0.05 · Baby laughter 0.03 |
| 1:59:20 | Laughter 0.16 · Speech 0.15 · Sneeze 0.13 · Child speech, kid speaking 0.08 · Babbling 0.06 |
| 1:59:40 | Babbling 0.22 · Inside, small room 0.17 · Laughter 0.14 · Speech 0.11 · Belly laugh 0.09 |
| 2:00:00 | Laughter 0.32 · Babbling 0.14 · Baby laughter 0.12 · Belly laugh 0.08 · Crying, sobbing 0.07 |
| 2:00:20 | Crying, sobbing 0.14 · Babbling 0.10 · Whimper 0.07 · Speech 0.07 · Inside, small room 0.06 |
| 2:00:40 | Speech 0.55 · Wheeze 0.20 · Breathing 0.11 · Inside, small room 0.07 · Snort 0.07 |
| 2:01:00 | Wheeze 0.27 · Speech 0.25 · Babbling 0.19 · Crying, sobbing 0.13 · Inside, small room 0.07 |
| 2:01:20 | Speech 0.61 · Crying, sobbing 0.12 · Breathing 0.09 · Babbling 0.08 · Wheeze 0.07 |
| 2:01:40 | Wheeze 0.34 · Speech 0.15 · Gasp 0.13 · Snort 0.08 · Breathing 0.06 |
| 2:02:00 | Animal 0.17 · Inside, small room 0.09 · Patter 0.06 · Domestic animals, pets 0.05 · Speech 0.05 |
| 2:02:20 | Speech 0.11 · Wheeze 0.10 · Snort 0.09 · Animal 0.07 · Inside, small room 0.06 |
| 2:02:40 | Crow 0.28 · Silence 0.25 · Caw 0.16 · Animal 0.10 · Sigh 0.08 |
