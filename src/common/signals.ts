// ═══════════════════════════════════════════════════════════
// SIGNAL SO'ZLAR — Haydovchi va Yo'lovchi aniqlash uchun
// ═══════════════════════════════════════════════════════════

export const DRIVER_SIGNALS: string[] = [
  // ── Mashina borligi ──
  'mashinada', 'mashina bilan', 'mashinam bor', 'mashinam bor ekan',
  'mashinasi bor', 'avtomashina', 'avto bilan',

  // ── Olib ketaman/boraman ──
  'olib ketaman', 'olib boraman', 'olib ketadi', 'olib boradi',
  'olib ketamiz', 'olib boramiz', 'olib ketasiz', 'olib borasiz',
  'olib ketadi', 'olib boradi', 'olib ketyapman', 'olib boryapman',
  'olib ketyapmiz', 'olib boryapmiz',
  'olib boraman', 'olib ketaman',
  'olib olib ketaman', 'olib olib boraman',

  // ── Yuraman/boramiz/ketamiz ──
  'yuramiz', 'yuraman', 'yuradi', 'yurayapman', 'yurayapmiz',
  'ketamiz', 'ketaman', 'ketadi', 'ketyapman', 'ketyapmiz',
  'boramiz', 'boraman', 'boradi', 'boryapman', 'boryapmiz',
  'ketyapti', 'boryapti', 'yuryapti',

  // ── Haydovchi ──
  'haydovchi', 'haydovchiman', 'haydovchimiz',
  '司机', 'водитель',

  // ── Taksi/Safe ──
  'taksi', 'taxi', 'safe', 'сейф',

  // ── Yo'nalish ──
  'yo\'nalish', 'marshrut', 'mashrut',
  'qatnov', 'qatnash', 'kunlik qatnov', 'haftalik qatnov',

  // ── Joy bor ──
  'joy bor', 'joy bor ekan', 'o\'rin bor', 'o\'rin bor ekan',
  'bo\'sh joy', 'bo\'sh o\'rin', 'joy mavjud',
  '4 ta joy', '3 ta joy', '2 ta joy', '1 ta joy',
  '5 ta joy', '6 ta joy', '7 ta joy',

  // ── Chipta ──
  'chipta', 'chiptam bor', 'chipta bor',

  // ── Vaqt bilan ──
  'ertalab yuramiz', 'kechqurun yuramiz', 'tunda yuramiz',
  'ertalab boramiz', 'kechqurun boramiz',
  'ertalab ketamiz', 'kechqurun ketamiz',
  'soat da yuramiz', 'soat da boramiz', 'soat da ketamiz',

  // ── Narx aytish (haydovchi narx aytsa) ──
  'narxi', 'narx', 'tulov', 'pul',
  ' ming so\'m', ' ming',

  // ── Kirish ──
  'kirib ketaman', 'kirib boraman', 'kiriB ketadi',

  // ── Safe/Taxi nomlari ──
  'yandex', 'in drive', 'indriver', 'bringo', 'ubergroup',

  // ── Kirillcha haydovchi ──
  'водитель', 'такси', 'машинада', 'веду',
  'отвезу', 'подвезу', 'подберу',
];

export const PASSENGER_SIGNALS: string[] = [
  // ── Yo'lovchi ──
  'yo\'lovchi', 'yo`lovchi', 'passajir', 'passenger',

  // ── Ketishim/borishim kerak ──
  'ketishim kerak', 'borishim kerak',
  'ketishim kerak ekan', 'borishim kerak ekan',
  'ketishim zarur', 'borishim zarur',
  'ketishim lozim', 'borishim lozim',
  'ketishim darkor', 'borishim darkor',

  // ── Ketmoqchi/bormoqchi ──
  'ketmoqchiman', 'bormoqchiman',
  'ketmoqchimiz', 'bormoqchimiz',
  'ketmoqchi ekanman', 'bormoqchi ekanman',
  'ketyapman', 'boryapman',
  'ketyapmiz', 'boryapmiz',

  // ── Kerak so'zi ──
  'menga kerak', 'menga mashina kerak',
  'mashina kerak', 'mashinaga kerak',
  'taksi kerak', 'haydovchi kerak',
  'menga taksi kerak', 'menga haydovchi kerak',

  // ── Topildi ──
  'mashina topildi', 'joy topildi', 'yo\'l topildi',
  'taksi topildi', 'haydovchi topildi',

  // ── O'tiradi ──
  'o\'tiradi', 'otirib ketaman', 'otirib boraman',
  'o\'tiraman', 'olib ketasan',

  // ── Narx so'rash (yo'lovchi so'raydi) ──
  'yol kira', 'yo\'l kira', 'yol kira qancha',
  'qancha turadi', 'qancha qiladi', 'qancha so\'m',
  'necha so\'m', 'necha ming',
  'narx qancha', 'narxi qancha',
  'pul qancha', 'qancha pul',
  'qanaqa narx', 'qanday narx',

  // ── So'rash ──
  'borish', 'ketish', 'qanday borish', 'qanday ketish',
  'qayerdan', 'qaerdan', 'qayerga', 'qaerga',
  'menga kerak', 'menga zarur', 'menga lozim',

  // ── Joy so'rash ──
  'joy bormi', 'joy bor ekanmi', 'joy topiladimi',
  'o\'rin bormi', 'bo\'sh joy bormi',
  'chipta bormi', 'chipta topiladimi',

  // ── Kutish ──
  'kutyapman', 'kutaman', 'kutib turaman',
  'meni kutib turing', 'kelyapman', 'kelaman',
  'kelaman', 'kelyapman',

  // ── Kirillcha yo'lovchi ──
  'пассажир', 'нужна машина', 'нужно доехать',
  'как доехать', 'сколько стоит', 'цена',
  'ищу машину', 'ищу такси',
];

// ── Mashina nomlari (haydovchi belgisi) ──
export const CAR_KEYWORDS = [
  'cobalt', 'lacetti', 'nexia', 'nexia 2', 'nexia 3',
  'matiz', 'gentra', 'spark', 'damas', 'tico',
  'malibu', 'malibu 2', 'sonata', 'camry', 'rando',
  'captiva', 'tucson', 'sportage', 'raf',
  'vaz', 'volkswagen', 'bmw', 'mercedes',
  'toyota', 'hyundai', 'chevrolet', 'kia',
  'range rover', 'land cruiser',
];

// ── Shahar nomlari (kirill ham) ──
export const CITY_KEYWORDS: Record<string, string[]> = {
  'toshkent': ['toshkent', 'ташкент', 'tashkent'],
  'samarqand': ['samarqand', 'самарканд', 'samarkand'],
  'buxoro': ['buxoro', 'бухара', 'bukhara'],
  'namangan': ['namangan', 'наманган'],
  'andijon': ['andijon', 'андижан', 'andijan'],
  'fargona': ['farg\'ona', 'фергана', 'fergana', 'fargona'],
  'xiva': ['xiva', 'хива', 'khiva'],
  'nukus': ['nukus', 'нукус'],
  'qarshi': ['qarshi', 'карши', 'karshi'],
  'termiz': ['termiz', 'термез', 'termez'],
  'jizzax': ['jizzax', 'джизак', 'jizzakh'],
  'navoiy': ['navoiy', 'навои', 'navoi'],
  'rishton': ['rishton', 'риштан'],
  'bulungur': ['bulungur', 'булунгур'],
  'urgench': ['urgench', 'ургенч'],
  'kokand': ['kokand', 'коканд'],
  'margilan': ['margilan', 'маргилан'],
  'chirchiq': ['chirchiq', 'чиричк'],
  'almalyk': ['almalyk', 'алмалык'],
  'beruniy': ['beruniy', 'беруний'],
  'chimbay': ['chimbay', 'чимбай'],
  'kosonsoy': ['kosonsoy', 'косонсай'],
  'murgab': ['murgab', 'мургаб'],
  'toshloq': ['toshloq', 'тошлок'],
  'quqon': ['quqon', 'кукан'],
  'chust': ['chust', 'чуст'],
  'koson': ['koson', 'косон'],
  'shahrisabz': ['shahrisabz', 'шахрисабз'],
  'kitob': ['kitob', 'китаб'],
  'kattaqorgon': ['kattaqorgon', 'каттакурган'],
};
