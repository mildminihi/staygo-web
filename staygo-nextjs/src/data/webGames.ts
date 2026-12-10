// เกมเล่นบนเว็บ — ใช้ทั้งหน้าแรก (จำนวนต่อหมวดดู HOME_GAMES_PER_CATEGORY) และหน้า /games

export type WebGameCover =
  | { images: [string, string] }
  | { emoji: string; background: string; color?: string };

export type GameCategoryId = 'staygo' | 'party' | 'solo';

export type GameCategory = {
  id: GameCategoryId;
  icon: string;
  title: string;
  subtitle: string;
};

// ลำดับในนี้คือลำดับที่แสดงบนหน้าเว็บ
export const GAME_CATEGORIES: GameCategory[] = [
  { id: 'staygo', icon: '🃏', title: 'Board Game Online by STAYGO', subtitle: 'บอร์ดเกมของ STAYGO เล่นออนไลน์กับเพื่อนได้เลย' },
  { id: 'party', icon: '🎉', title: 'Party Game', subtitle: 'เปิดจอใหญ่ เล่นกันเป็นกลุ่มจากมือถือ' },
  { id: 'solo', icon: '🕹️', title: 'เล่นคนเดียว', subtitle: 'เกมเล่นคนเดียวบนเว็บ ทั้งมือถือและคอม' },
];

export type WebGame = {
  href: string;
  category: GameCategoryId;
  title: string;
  meta: string;
  short: string;
  description: string;
  cover: WebGameCover;
  beta?: boolean;
  cta?: string;
};

// จำนวนเกมที่โชว์ในหน้าแรกของแต่ละหมวด — 2 = ครึ่งแถว (วางคู่กับหมวดถัดไป), 4 = เต็มแถว
export const HOME_GAMES_PER_CATEGORY: Record<GameCategoryId, 2 | 4> = { staygo: 2, party: 2, solo: 4 };

export const WEB_GAMES: WebGame[] = [
  {
    href: '/staygo/',
    category: 'staygo',
    title: 'STAYGO! ออนไลน์',
    meta: '2–5 Players • เกมการ์ดออนไลน์',
    short: 'เรียงแถว S-T-A-Y-G-O ให้ครบก่อนใคร',
    description: 'เกมการ์ด STAYGO! เล่นออนไลน์กับเพื่อนคนละเครื่อง สร้างห้องแล้วแชร์รหัส เรียงแถว S T A Y G O ให้ครบก่อนใคร ใช้พลัง Swap Take Again Yolo Got Oops! แกล้งกันได้เต็มที่',
    cover: { images: ['/assets/image/staygo-cover-1.webp', '/assets/image/staygo-cover-2.webp'] },
    beta: true,
    cta: 'สร้าง / เข้าห้อง',
  },
  {
    href: '/games/speed-draw/',
    category: 'party',
    title: 'วาดไว 15 วิ',
    meta: '2–30 Players • เกมวาดรูปปาร์ตี้',
    short: 'วาดตามโจทย์ข้อละ 15 วิ 10 รูปรวด แล้วสลับกันเรียงรูปของเพื่อน',
    description: 'เกมปาร์ตี้วาดรูปบนมือถือ โฮสต์เปิดห้องบนจอใหญ่ ทุกคนวาดโจทย์เดียวกันข้อละ 15 วินาทีติดกัน 10 รูป แล้วสลับกันเรียงรูปของเพื่อนให้ตรงกับโจทย์ เรียงถูกกี่ข้อ ได้คะแนนทั้งคนเรียงและเจ้าของรูป',
    cover: { images: ['/assets/image/speed-draw-cover-1.webp', '/assets/image/speed-draw-cover-2.webp'] },
    cta: 'สร้าง / เข้าห้อง',
  },
  {
    href: '/games/blind-draw/party.html',
    category: 'party',
    title: 'ปิดไฟวาด!',
    meta: '1–30 Players • เกมวาดรูปในความมืด',
    short: 'ดูภาพ 3 วิ แล้ววาดตามในความมืด เปิดไฟมาดูว่าใครเหมือนสุด ใครเพี้ยนสุด',
    description: 'เกมวาดรูปตามความจำโดยมองไม่เห็นเส้นตัวเอง ดูภาพต้นแบบ 3 วินาที แล้วไฟดับ วาดตามบนมือถือ เปิดไฟมาเกมจะวัดว่าเหมือนต้นแบบกี่ % โหมดปาร์ตี้เปิดห้องบนจอใหญ่ ทุกคนวาดภาพเดียวกันพร้อมกัน แล้วเปิดไฟดูพร้อมรางวัลเหมือนสุดและเพี้ยนสุด เกมละ 5 ภาพ หรือเล่นคนเดียวก็ได้',
    cover: { images: ['/assets/image/blind-draw-cover-1.webp', '/assets/image/blind-draw-cover-2.webp'] },
    beta: true,
    cta: 'สร้าง / เข้าห้อง',
  },
  {
    href: '/games/lunjua/',
    category: 'staygo',
    title: 'ลุ้นจั่ว',
    meta: '2–6 Players • เกมเสี่ยงดวง',
    short: 'เปิดการ์ดทีละใบ เก็บ STAYGO ให้ครบ ตัวซ้ำ = ระเบิด!',
    description: 'เกมเสี่ยงดวงด้วยการ์ด STAYGO เล่นบนเครื่องเดียว เปิดการ์ดทีละใบเก็บตัวอักษร S T A Y G O ให้ครบก่อนใคร แต่ถ้าเปิดได้ตัวซ้ำในเทิร์นเดียว ระเบิด! มีโหมดจอใหญ่สำหรับเปิดให้ทุกคนดู',
    cover: { images: ['/assets/image/lunjua-cover-1.webp', '/assets/image/lunjua-cover-2.webp'] },
  },
  {
    href: '/games/player-type/',
    category: 'solo',
    title: 'ในวงบอร์ดเกม คุณคือสายไหน?',
    meta: '1 Player • แบบทดสอบ',
    short: 'ตอบ 10 ข้อ รู้เลยว่าคุณคือสายไหนใน 8 สาย',
    description: 'แบบทดสอบ 10 ข้อ ดูว่าเวลาอยู่ในวงบอร์ดเกมคุณคือสายแทงข้างหลัง สายคิดนาน สายดวงล้วน หรือสายไหน พร้อมคู่หู คู่กัด และรูปผลลัพธ์ไว้แชร์ลง Story',
    cover: { images: ['/assets/image/player-type-cover-1.webp', '/assets/image/player-type-cover-2.webp'] },
    cta: 'ทำแบบทดสอบ',
  },
  {
    href: '/games/flipped/',
    category: 'solo',
    title: 'FLIPPED: พินบอลกลับด้าน',
    meta: '1 Player • เกมฟิสิกส์ Roguelike',
    short: 'คุณคือลูกเหล็ก ไม้ตีคือบอส ลงหลุมให้ได้!',
    description: 'พินบอลกลับด้านแนว roguelike คุณเป็นลูกเหล็กที่ดีดตัวเองชนบัมเปอร์ ทำลายเกราะแล้วพุ่งชนไม้ตีให้พังจนลงหลุมได้ เก็บบัฟทุกตู้ ตายแล้วเอาเศษเหล็กไปอัปเกรดถาวร เล่นได้ทั้งมือถือและคอม',
    cover: { images: ['/assets/image/flipped-cover-1.webp', '/assets/image/flipped-cover-2.webp'] },
    beta: true,
  },
  {
    href: '/games/scribble-spy/',
    category: 'party',
    title: 'ใครวาดมั่ว',
    meta: '3–20 Players • เกมวาดรูปจับผิด',
    short: 'ทุกคนรู้คำยกเว้น 1 คน ผลัดกันวาดคนละเส้น แล้วโหวตจับคนวาดมั่ว',
    description: 'เกมปาร์ตี้วาดรูปจับผิด เปิดจอกลางบนทีวีหรือคอม ทุกคนเข้าห้องจากมือถือ เกือบทุกคนเห็นคำลับ ยกเว้นคนวาดมั่ว 1 คน ผลัดกันวาดคนละเส้นบนภาพเดียวกัน แล้วโหวตหาตัวคนที่ไม่รู้คำ ถ้าโดนจับยังพลิกชนะได้ด้วยการเดาคำ',
    cover: { images: ['/assets/image/scribble-spy-cover-1.webp', '/assets/image/scribble-spy-cover-2.webp'] },
    beta: true,
    cta: 'สร้าง / เข้าห้อง',
  },
  {
    href: '/games/market-run/',
    category: 'solo',
    title: 'แม่ฝากซื้อ',
    meta: '1 Player • เกมจ่ายตลาดแข่งเวลา',
    short: 'ซื้อของให้แม่ให้ครบ หาร้านลดราคา เงินที่เหลือคือค่าขนม!',
    description: 'แม่ให้เงินไปจ่ายตลาด ซื้อของตามลิสต์ให้ครบก่อนหมดเวลา แต่ละร้านราคาและโปรสุ่มใหม่ทุกวัน ต้องเดินไปเช็กเอง ระวังแฟลชเซลที่มาแป๊บเดียว ยิ่งเหลือเงินมาก ยิ่งได้ค่าขนมไปซื้อขนมและของเล่น เล่น 3 วันแล้วบันทึกคะแนนลงกระดาน',
    cover: { images: ['/assets/image/market-run-cover-1.webp', '/assets/image/market-run-cover-2.webp'] },
    beta: true,
  },
  {
    href: '/games/gang-survivors/',
    category: 'solo',
    title: 'แก๊งค์ซ่า ฝ่าบอร์ดเกม!',
    meta: '1 Player • Survivor แอคชั่น',
    short: 'เล่นเป็นแก๊ง STAYGO เอาตัวรอดในกล่องบอร์ดเกมยักษ์ให้นานที่สุด!',
    description: 'เกมแอคชั่นเอาตัวรอดแบบไม่รู้จบ เลือกเล่นเป็นมายด์ จูนเนอร์ นน หยก หรือนาย แต่ละคนมีอาวุธ ของติดตัว และท่าพิเศษไม่เหมือนกัน ลากนิ้วหลบฝูงเบี้ย ลูกเต๋า ไพ่ และจิ๊กซอว์ที่มีชีวิต อาวุธยิงเอง เก็บแต้มเลือกพลังใหม่ บอสมาทุก 10 นาที และกติกาสุดป่วนเปลี่ยนทุก 90 วินาที เล่นได้ทั้งมือถือและคอม',
    cover: { images: ['/assets/image/gang-survivors-cover-1.webp', '/assets/image/gang-survivors-cover-2.webp'] },
  },
  {
    href: '/games/meeple-merge/',
    category: 'solo',
    title: 'มีเพิลรวมร่าง',
    meta: '1 Player • เกมจัดกระเป๋ารวมร่าง',
    short: 'ยัดบอร์ดเกมลงกระเป๋าไปบ้านเพื่อน ชิ้นเหมือนกันรวมร่างได้ อย่าให้ล้นจนรูดซิปไม่ลง!',
    description: 'เกมจัดของรวมร่างแบบมีฟิสิกส์ จะไปเล่นบอร์ดเกมบ้านเพื่อนแต่ของเยอะจนยัดไม่ลง จัดอุปกรณ์บอร์ดเกมลงกระเป๋า ชิ้นเหมือนกันชนกันจะรวมร่างเป็นชิ้นที่ใหญ่ขึ้น จากมีเพิล ลูกเต๋า เหรียญ การ์ด ไปจนถึงกล่อง STAYGO รวมต่อกันไวๆ ได้คอมโบ เก็บเกจรับการ์ดพลัง เขย่า Take และ Yolo มาช่วยแก้เกม ถ้าล้นจนรูดซิปไม่ลงเมื่อไหร่ จบเกม! เล่นรอบละไม่กี่นาที เล่นได้ทั้งมือถือและคอม',
    cover: { images: ['/assets/image/meeple-merge-cover-1.webp', '/assets/image/meeple-merge-cover-2.webp'] },
    beta: true,
  },
  {
    href: '/games/ant-raid/',
    category: 'solo',
    title: 'มดบุกโต๊ะ!',
    meta: '1 Player • Tower Defense Roguelike',
    short: 'สุ่มแมพทุกรอบ เลือกป้อม 4 สาย สะสมไอเทม ปกป้องเค้กให้รอด 15 เวฟ!',
    description: 'เกม Tower Defense แนว roguelike บนโต๊ะบอร์ดเกม ทุกรอบสุ่มแมพ สุ่มชุดป้อมเริ่มต้น และเวฟที่มีลูกเล่นต่างกัน จบแต่ละเวฟเลือกรางวัล ป้อมใหม่ ไอเทมติดตัว หรือเหรียญ ป้อม 8 แบบ 4 สาย วางสายเดียวกันได้โบนัส อัปเกรดแยกได้ 2 ทาง ต้านมด แมลงวัน แมลงสาบ และบอสหนูให้ครบ 15 เวฟ แชร์ลิงก์ซีดให้เพื่อนเล่นแมพเดียวกันได้ เล่นได้ทั้งมือถือและคอม',
    cover: { images: ['/assets/image/ant-raid-cover-1.webp', '/assets/image/ant-raid-cover-2.webp'] },
    beta: true,
  },
  {
    href: '/games/rider-rush/',
    category: 'solo',
    title: 'ด่วนจี๋ทะลุแยก',
    meta: '1 Player • เกมต่อถนนแข่งเวลา',
    short: 'หมุนถนนให้ต่อกัน รับข้าวไปส่งให้ทันก่อนข้าวเย็น ส่งได้ไม่รู้จบ!',
    description: 'เกม puzzle แข่งกับเวลา แตะหมุนถนนให้ต่อจากไรเดอร์ไปถึงร้าน รับข้าวแล้วรีบต่อทางไปส่งบ้านลูกค้า ส่งต่อไปเรื่อยๆ ไม่รู้จบ ยิ่งข้าวร้อนยิ่งได้ทิปเยอะ ยิ่งส่งเยอะยิ่งยาก มีถนนปิดซ่อม รถติด หมาวิ่งขวางทาง และฝนตก เล่นได้ทั้งมือถือและคอม',
    cover: { images: ['/assets/image/rider-rush-cover-1.webp', '/assets/image/rider-rush-cover-2.webp'] },
    beta: true,
  },
  {
    href: '/games/emoji-match/',
    category: 'solo',
    title: 'จับคู่อีโมจิ',
    meta: '1 Player • เกมจำ',
    short: 'จับคู่อีโมจิให้ถูกต้อง',
    description: 'จับคู่อีโมจิให้ถูกต้อง เลือกระดับความยากและโหมดจับเวลา',
    cover: { images: ['/assets/image/match-cover-1.webp', '/assets/image/match-cover-2.webp'] },
  },
  {
    href: '/games/dice-roguelike/',
    category: 'solo',
    title: 'Dice Roguelike',
    meta: '1 Player • เกมกลยุทธ์',
    short: 'ทอยเต๋าผจญภัยใน Dungeon',
    description: 'เกมผจญภัยด้วยลูกเต๋า วางแผนการต่อสู้แบบเทิร์นเบส รวบรวมไอเทมและเอาชนะบอส',
    cover: { images: ['/assets/image/dice-rouge-cover-1.webp', '/assets/image/dice-rouge-cover-2.webp'] },
    beta: true,
  },
  {
    href: '/games/decoder/',
    category: 'solo',
    title: 'ถอดรหัสตัวเลข',
    meta: '1 Player • เกมปริศนา',
    short: 'ทายตัวเลขลับภายใน 8 ครั้ง',
    description: 'ใช้ logic ทายตัวเลขลับภายใน 8 ครั้ง ด้วยระบบสีที่บอกคำใบ้ เหมือน Mastermind',
    cover: { images: ['/assets/image/decoder-cover-1.webp', '/assets/image/decoder-cover-2.webp'] },
  },
  {
    href: '/games/dice-challenge/',
    category: 'party',
    title: 'เกมทอยเต๋า',
    meta: 'Multiplayer • เกมทอยเต๋า',
    short: 'เลือกแผ่นป้ายและทอยเต๋าเพื่อเก็บแต้ม',
    description: 'เลือกแผ่นป้ายและทอยเต๋า d6 เพื่อเก็บแต้ม รองรับโหมดปกติและโหมด Team สำหรับจัดกิจกรรม',
    cover: { images: ['/assets/image/dice-challenge-cover-1.webp', '/assets/image/dice-challenge-cover-2.webp'] },
  },
  {
    href: '/games/dungeon-ledger/',
    category: 'solo',
    title: 'Dungeon Ledger',
    meta: '1 Player • เกม Idle ผจญภัย',
    short: 'สุ่มฮีโร่ ลุยดันเจี้ยนแบบ auto-battle',
    description: 'สุ่มฮีโร่ ลุยดันเจี้ยนแบบ auto-battle เก็บไอเทม ตีเสริมพลัง แล้วบันทึกทุกการต่อสู้ลงในสมุดบัญชี',
    cover: { images: ['/assets/image/ledger-cover-1.webp', '/assets/image/ledger-cover-2.webp'] },
    beta: true,
  },
  {
    href: '/games/ouroboros/',
    category: 'staygo',
    title: 'Ouroboros',
    meta: '2–6 Players • เกมกระดานไล่ล่า',
    short: 'งูกินหาง เป็นทั้งผู้ล่าและผู้ถูกล่า รอดคนสุดท้ายชนะ',
    description: 'วนรอบบนกระดาน เลือกลูกเต๋าแบบปิดหน้าจอ ไล่กินคู่แข่ง รอดคนสุดท้ายคือผู้ชนะ เล่นแบบส่งต่ออุปกรณ์เดียวหรือห้องออนไลน์',
    cover: { images: ['/assets/image/ouroboros-cover-1.webp', '/assets/image/ouroboros-cover-2.webp'] },
  },
  {
    href: '/games/zoom-quiz/',
    category: 'party',
    title: 'Zoom Quiz',
    meta: 'Multiplayer • เกมทายภาพ',
    short: 'สร้าง quiz ภาพซูมของตัวเอง แล้วให้เพื่อนทาย',
    description: 'สร้างเกมทายภาพของตัวเอง ใส่รูปแล้วเพิ่มตัวเลือกช่วยทายได้ ภาพจะซูมเข้าสุดแล้วค่อยๆ ซูมออก ให้ทุกคนช่วยกันทาย',
    cover: { images: ['/assets/image/zoom-cover-1.webp', '/assets/image/zoom-cover-2.webp'] },
  },
  {
    href: '/games/thai-wordle/',
    category: 'solo',
    title: 'ทายคำศัพท์ 5 ตัว',
    meta: '1 Player • เกมทายคำ',
    short: 'ทายคำศัพท์ไทยสไตล์ Wordle มีคำประจำวันให้เล่นทุกวัน',
    description: 'เกมทายคำศัพท์ไทยสไตล์ Wordle ทายให้ถูกภายใน 6 ครั้ง มีคำประจำวันให้เล่นทุกวันและโหมดฝึกฝนเล่นได้ไม่จำกัด',
    cover: { images: ['/assets/image/wordle-cover-1.webp', '/assets/image/wordle-cover-2.webp'] },
  },
  {
    href: '/games/cardloop/',
    category: 'solo',
    title: 'ลูปนรกหมกมุ่น',
    meta: '1 Player • เกมไพ่',
    short: 'ตอบคำถาม 4 ข้อติดเพื่อชนะ',
    description: 'ตอบคำถาม 4 ข้อให้ถูกต้องติดต่อกันเพื่อชนะ เกมท้าทายความจำและโชค',
    cover: { images: ['/assets/image/cardloop-cover-1.webp', '/assets/image/cardloop-cover-2.webp'] },
  },
];
