// Content for "ในวงบอร์ดเกม คุณคือสายไหน?" — 8 player types and 10 questions.
// Each answer scores two types: the first gets 2 points, the second 1.
// English text sits next to the Thai so the language switch (STAYGO_I18N) can translate it.

export const TYPES = {
  stab: {
    emoji: "🐍",
    name: ["สายแทงข้างหลัง", "The Backstabber"],
    quote: ["\"เราเป็นทีมเดียวกันนะ…\"", "\"We're on the same team, right…?\""],
    desc: [
      "ยิ้มให้ทุกคนในวง ช่วยเหลือดี พูดจาน่าไว้ใจ แต่ในหัววางแผนไว้แล้วว่าตาไหนจะหักหลังใคร พันธมิตรของคุณอยู่ได้นานเท่าที่คุณยังต้องใช้เขา",
      "You smile at everyone, help out and sound trustworthy, but you've already planned which turn you'll betray whom. Your alliances last exactly as long as you need them.",
    ],
    good: ["อ่านเกมขาด รู้ว่าเมื่อไรควรเปลี่ยนข้าง", "Reads the table and knows exactly when to switch sides"],
    warn: ["หลังจบเกมเพื่อนอาจไม่คุยด้วยสักพัก", "Friends may stop talking to you for a while after the game"],
    buddy: "bluff",
    rival: "coach",
    color: "#7b4fd6",
    games: ["get-bit", "sitting-ducks", "uno-show-em-no-mercy"],
  },
  bluff: {
    emoji: "🎭",
    name: ["สายหน้านิ่ง", "The Poker Face"],
    quote: ["\"จริงดิ ไม่ได้โกหกนะ\"", "\"Seriously, I'm not lying.\""],
    desc: [
      "หน้าตาเหมือนเดิมทุกตา ไม่ว่าในมือจะดีหรือแย่ เพื่อนเดาไม่ออกว่าคิดอะไรอยู่ เกมบลัฟคือสนามของคุณ และคุณสนุกที่สุดตอนทุกคนเชื่อสิ่งที่คุณพูด",
      "Same face every turn, good hand or bad. Nobody can tell what you're thinking. Bluffing games are your home turf, and you're happiest when everyone believes you.",
    ],
    good: ["คุมสีหน้าเก่ง จับโกหกคนอื่นได้ไว", "Great poker face and quick to catch other people's lies"],
    warn: ["พูดความจริงทีไร ไม่มีใครเชื่อ", "When you actually tell the truth, nobody believes you"],
    buddy: "hype",
    rival: "think",
    color: "#2f4fd8",
    games: ["perudo", "love-letter"],
  },
  think: {
    emoji: "🧠",
    name: ["สายคิดนาน", "The Overthinker"],
    quote: ["\"แป๊บนะ ขอคิดอีกนิด\"", "\"Hold on, just a little longer.\""],
    desc: [
      "ทุกตาคือการคำนวณ คุณมองไปข้างหน้าสามตา คิดทุกทางที่เป็นไปได้ก่อนเดิน เพื่อนอาจได้ไปเข้าห้องน้ำหนึ่งรอบระหว่างรอ แต่ตาที่คุณเดินมักจะคุ้มเสมอ",
      "Every turn is a calculation. You look three moves ahead and weigh every option. Friends can grab a snack while they wait, but your moves are usually worth it.",
    ],
    good: ["วางแผนเก่ง เห็นทางที่คนอื่นมองข้าม", "Strong planner who spots moves others miss"],
    warn: ["นาฬิกาจับเวลาคือศัตรูตัวฉกาจ", "A sand timer is your worst enemy"],
    buddy: "rule",
    rival: "luck",
    color: "#1a9bf0",
    games: ["codenames", "black-stories"],
  },
  rule: {
    emoji: "📜",
    name: ["สายกฎหมาย", "The Rule Lawyer"],
    quote: ["\"ในคู่มือหน้า 12 เขียนว่า…\"", "\"Page 12 of the rulebook says…\""],
    desc: [
      "คุณคือคนที่อ่านคู่มือจบก่อนใคร จำข้อยกเว้นได้ทุกข้อ และเป็นคนตัดสินเวลามีข้อถกเถียง ถ้าไม่มีคุณ วงนี้คงเล่นผิดกฎกันมาตั้งนานแล้ว",
      "You finish the rulebook before anyone else, remember every exception and settle every argument. Without you, this group would have been playing wrong for years.",
    ],
    good: ["สอนเกมใหม่ได้ครบ ไม่มีกฎตกหล่น", "Teaches new games without missing a single rule"],
    warn: ["บางทีเพื่อนแค่อยากเล่นมั่วๆ ให้ฮา", "Sometimes your friends just want to play loose and laugh"],
    buddy: "think",
    rival: "hype",
    color: "#22b573",
    games: ["antidote", "quest-master-new-era"],
  },
  luck: {
    emoji: "🎲",
    name: ["สายดวงล้วน", "The Lucky Roller"],
    quote: ["\"ปล่อยให้ชะตานำทาง!\"", "\"Let fate lead the way!\""],
    desc: [
      "แผนคืออะไร ไม่รู้จัก คุณเชื่อในลูกเต๋าและสัญชาตญาณ บางวันชนะแบบไม่มีใครเข้าใจ บางวันแพ้แบบไม่มีใครช่วยได้ แต่ทุกตาของคุณลุ้นเสมอ",
      "Plans? Never heard of them. You trust the dice and your gut. Some days you win and nobody knows how, some days nothing can save you, but every turn is a thrill.",
    ],
    good: ["ตัดสินใจไว ทำให้เกมเดินเร็ว", "Decides fast and keeps the game moving"],
    warn: ["ดวงหมดเมื่อไร ก็หมดตัวเมื่อนั้น", "When the luck runs out, so does everything else"],
    buddy: "hype",
    rival: "think",
    color: "#ff8a1f",
    games: ["hot-streak", "jinxo"],
  },
  coach: {
    emoji: "🤝",
    name: ["สายพี่เลี้ยง", "The Team Coach"],
    quote: ["\"ไม่เป็นไร เดี๋ยวเราช่วย\"", "\"Don't worry, I'll help you.\""],
    desc: [
      "คุณคือคนที่ทำให้วงนี้ไปต่อได้ จัดเกม สอนมือใหม่ ช่วยคิดให้เพื่อนที่งง และชอบเกมร่วมมือที่ชนะไปด้วยกัน ใครมาเล่นกับคุณครั้งแรกจะอยากกลับมาเล่นอีก",
      "You keep this group going: you set up games, teach newcomers, help confused friends and love co-op games where everyone wins together. First-timers always want to come back.",
    ],
    good: ["ทำให้ทุกคนในวงสนุก รวมถึงมือใหม่", "Makes sure everyone has fun, beginners included"],
    warn: ["ช่วยคู่แข่งจนตัวเองแพ้มาหลายรอบแล้ว", "You've lost more than once by helping your opponents"],
    buddy: "hype",
    rival: "stab",
    color: "#e0559b",
    games: ["bomb-busters", "ito", "marvel-united-spiderman"],
  },
  hype: {
    emoji: "🎉",
    name: ["สายฮา", "The Party Starter"],
    quote: ["\"เล่นอีก! เมื่อกี้ขำมาก\"", "\"Again! That was hilarious.\""],
    desc: [
      "แพ้หรือชนะไม่สำคัญ ขอให้ทั้งวงหัวเราะ คุณคือคนเปิดมุก ชวนเล่นเกมปาร์ตี้ และทำให้ทุกคนลืมดูคะแนน วงไหนมีคุณ วงนั้นเสียงดังที่สุดในร้าน",
      "Winning doesn't matter as long as everyone's laughing. You crack the jokes, pick the party games and make people forget the score. Any table with you is the loudest in the room.",
    ],
    good: ["ทำให้บรรยากาศดี ใครก็อยากเล่นด้วย", "Lifts the mood so everyone wants to play with you"],
    warn: ["เล่นเกมจริงจังทีไร ลืมกฎทุกที", "Every serious game, you forget the rules"],
    buddy: "luck",
    rival: "rule",
    color: "#e8202a",
    games: ["name-it", "art-frenzy", "forbidden-word"],
  },
  win: {
    emoji: "👑",
    name: ["สายแพ้ไม่ได้", "The Sore Winner"],
    quote: ["\"อีกตา! ตานี้ไม่นับ\"", "\"One more! That round didn't count.\""],
    desc: [
      "สำหรับคุณ ไม่มีคำว่าเล่นขำๆ ทุกเกมคือการแข่งขัน แพ้แล้วต้องขอรีแมตช์จนกว่าจะชนะ เพื่อนรู้ดีว่าถ้าคุณแพ้ คืนนี้คงไม่ได้กลับบ้านเร็ว",
      "There's no such thing as a casual game for you. Every game is a competition, and a loss means rematches until you win. Your friends know that if you lose, nobody's going home early.",
    ],
    good: ["มุ่งมั่น เก่งขึ้นเร็วทุกเกมที่เล่น", "Driven, and gets better fast at every game"],
    warn: ["หัวร้อนเวลาแพ้ดวง", "Loses it when beaten by pure luck"],
    buddy: "stab",
    rival: "luck",
    color: "#c99500",
    games: ["here-to-slay", "trophies"],
  },
};

export const QUESTIONS = [
  {
    q: ["เพื่อนชวนเล่นเกมใหม่ที่ไม่เคยเล่น คุณ…", "A friend brings a game you've never played. You…"],
    a: [
      [["ขอคู่มือมาอ่านเองก่อน ทุกหน้า", "Ask for the rulebook and read every page"], "rule", "think"],
      [["\"เล่นไปเรียนไป เดี๋ยวก็เข้าใจ\"", "\"Let's learn as we go.\""], "luck", "hype"],
      [["ฟังแค่ว่า \"ชนะยังไง\" แล้วพอ", "Only listen to \"how do I win?\""], "win", "stab"],
      [["อาสาอธิบายให้คนอื่นแทน", "Volunteer to explain it to everyone"], "rule", "coach"],
    ],
  },
  {
    q: ["ถึงตาคุณแล้ว แต่ยังคิดไม่ออก", "It's your turn and you have no idea what to do"],
    a: [
      [["\"ขออีกนิด…\" (ผ่านไป 5 นาที)", "\"Just a sec…\" (five minutes later)"], "think", "rule"],
      [["ทำอะไรก็ได้ เดี๋ยวดวงช่วย", "Do anything, luck will sort it out"], "luck", "hype"],
      [["แกล้งลังเล ทั้งที่คิดไว้ตั้งแต่ตาที่แล้ว", "Fake hesitation, though you planned it last turn"], "bluff", "stab"],
      [["ถามเพื่อนว่า \"ถ้าเป็นเธอจะทำไง\"", "Ask a friend, \"What would you do?\""], "coach", "hype"],
    ],
  },
  {
    q: ["เกมที่ต้องโกหก คุณ…", "In a game where you have to lie, you…"],
    a: [
      [["หน้านิ่ง ไม่มีใครจับได้", "Keep a straight face, nobody catches you"], "bluff", "win"],
      [["หัวเราะก่อนเลย โป๊ะทุกที", "Burst out laughing and give it away"], "hype", "coach"],
      [["ไม่โกหก แค่พูดความจริงไม่หมด", "Don't lie, just don't tell the whole truth"], "stab", "think"],
      [["คอยจับพิรุธคนอื่นแทน", "Focus on catching everyone else's tells"], "think", "bluff"],
    ],
  },
  {
    q: ["เพื่อนเกือบชนะแล้ว คุณ…", "A friend is about to win. You…"],
    a: [
      [["ชวนทุกคนรุมเขา", "Get everyone to gang up on them"], "stab", "win"],
      [["ยินดีด้วย ตานี้เขาเล่นดีจริง", "Congratulate them, they played well"], "coach", "hype"],
      [["เปิดคู่มือหาทางหยุดเขา", "Check the rulebook for a way to stop them"], "rule", "think"],
      [["ภาวนาให้เขาทอยพลาด", "Pray they roll badly"], "luck", "bluff"],
    ],
  },
  {
    q: ["แพ้เกมแล้วรู้สึก…", "After losing a game, you…"],
    a: [
      [["\"อีกตา! ตานี้ไม่นับ\"", "\"One more! That one didn't count.\""], "win", "rule"],
      [["สนุกก็พอ", "Had fun, that's enough"], "hype", "coach"],
      [["นั่งย้อนดูว่าพลาดตรงไหน", "Replay it in your head to find the mistake"], "think", "rule"],
      [["ไม่พูดอะไร แต่ตาหน้าจะเอาคืนเงียบๆ", "Say nothing, but quietly plan revenge"], "stab", "bluff"],
    ],
  },
  {
    q: ["ลูกเต๋าออกแต้มแย่ 3 รอบติด", "You roll terribly three times in a row"],
    a: [
      [["ท่องคาถาใส่ลูกเต๋า เอาไสยศาสตร์เข้าช่วย", "Chant a spell over the dice and call in some black magic"], "luck", "hype"],
      [["โทษเต๋า ขอเปลี่ยนลูก", "Blame the dice and ask for new ones"], "win", "luck"],
      [["ปรับแผนให้ไม่ต้องพึ่งดวง", "Change plans so you don't need luck"], "rule", "think"],
      [["บ่นว่าแย่ ทั้งที่จริงๆวางแผนไว้อยู่แล้ว", "Complain it's going badly, though you planned for this all along"], "bluff", "stab"],
    ],
  },
  {
    q: ["บทบาทของคุณในวงคือ…", "Your role in the group is…"],
    a: [
      [["คนจัดเกม เตรียมของ แจกการ์ด", "The host who sets up and deals the cards"], "rule", "coach"],
      [["ตัวสร้างเสียงหัวเราะเอาบันเทิงไว้ก่อน", "The one who keeps everyone laughing: fun comes first"], "hype", "luck"],
      [["ตัวอันตรายที่ทุกคนระวังเพราะมีแผนในหัวเสมอ", "The threat everyone watches, because you always have a plan"], "win", "stab"],
      [["คนเงียบๆ ที่ชนะบ่อยแบบงงๆ", "The quiet one who somehow keeps winning"], "bluff", "think"],
    ],
  },
  {
    q: ["เพื่อนเล่นผิดกฎโดยไม่รู้ตัว", "A friend breaks a rule without noticing"],
    a: [
      [["ทักทันที \"เดี๋ยวๆ อันนี้ทำไม่ได้\"", "Call it out: \"Wait, you can't do that!\""], "rule", "win"],
      [["ปล่อยไป สนุกกันอยู่", "Let it go, everyone's having fun"], "luck", "hype"],
      [["อธิบายดีๆ แล้วให้ย้อนตาได้", "Explain kindly and let them redo the turn"], "coach", "rule"],
      [["เก็บไว้ก่อน เอาไว้ทักตอนที่เราเสียเปรียบพอ", "Keep quiet and only bring it up once you're falling behind"], "stab", "bluff"],
    ],
  },
  {
    q: ["เกมแบบที่ชอบที่สุด", "Your favourite kind of game"],
    a: [
      [["เกมร่วมมือ ชนะหรือแพ้ด้วยกัน", "Co-op: win or lose together"], "coach", "think"],
      [["เกมปาร์ตี้ฮาๆ เล่นได้หลายคน", "Silly party games for a big group"], "hype", "luck"],
      [["เกมวางแผนหนักๆ คิดลึกๆ", "Heavy strategy games that make you think"], "think", "win"],
      [["เกมหักหลัง หาตัวคนร้าย", "Betrayal games: find the traitor"], "bluff", "stab"],
    ],
  },
  {
    q: ["เหลือคุณกับเพื่อนสนิทเป็นสองคนสุดท้าย", "It's down to you and your best friend"],
    a: [
      [["ต้องชนะ เพื่อนก็คือคู่แข่ง", "You must win, friends are rivals too"], "win", "think"],
      [["แอบยอมให้เพื่อนนิดนึง", "Secretly go a little easy on them"], "coach", "hype"],
      [["ทำทีเป็นพันธมิตร แล้วหักหลังตาสุดท้าย", "Play allies, then betray them on the last turn"], "stab", "bluff"],
      [["ปล่อยให้ดวงตัดสิน ให้ชะตาฟ้าลิขิตไปเอง", "Let luck decide and leave it in fate's hands"], "luck", "hype"],
    ],
  },
];

export const ORDER = ["stab", "bluff", "think", "rule", "luck", "coach", "hype", "win"];
