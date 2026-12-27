export type FlowerType = 'rose' | 'sunflower' | 'lotus' | 'sakura';
export type BloomArrangement = 'single' | 'bouquet';
export type PhotoSubject = 'portrait' | 'eye';
export type PixelStyle = 'halftone' | 'braille' | 'mosaic' | 'ascii';
export type MessageType = 'love' | 'sorry' | 'miss_you' | 'thank_you' | 'birthday' | 'anniversary' | 'congrats' | 'get_well' | 'custom';
export type AnimationStyle =
  | 'botanical'
  | 'classic_rose'
  | 'typographic'
  | 'constellation'
  | 'ascii_heart'
  | 'ascii_letter'
  | 'ascii_portrait';

export type AsciiMode = 'ascii_heart' | 'ascii_letter' | 'ascii_portrait';

export function isClassicStyle(style: AnimationStyle | string | null | undefined): boolean {
  return style === 'classic_rose';
}

export function isAsciiStyle(style: AnimationStyle | string | null | undefined): style is AsciiMode {
  return style === 'ascii_heart' || style === 'ascii_letter' || style === 'ascii_portrait';
}

export function normalizeToAsciiMode(style: AnimationStyle | string | null | undefined): AsciiMode {
  if (style === 'ascii_letter' || style === 'ascii_portrait' || style === 'ascii_heart') {
    return style;
  }
  return style === 'constellation' ? 'ascii_heart' : 'ascii_letter';
}

export interface StyleOptionMeta {
  id: AnimationStyle;
  label: string;
  shortLabel: string;
  hint: string;
}

export const STYLE_OPTIONS: StyleOptionMeta[] = [
  { id: 'botanical', label: '3D Botanical', shortLabel: '3D Botanical', hint: 'An interactive 3D flower or bouquet' },
  { id: 'typographic', label: 'Message Flower', shortLabel: 'Message Flower', hint: 'Your flower written in 12 clean languages' },
  { id: 'ascii_portrait', label: 'Pixel / Eye Print', shortLabel: 'Photo / Eye', hint: 'A crisp dot, Braille, mosaic, or ASCII reveal' },
  { id: 'ascii_letter', label: 'Letter to Rose', shortLabel: 'Letter', hint: 'An envelope opens into a digital rose' },
  { id: 'ascii_heart', label: 'Heart Morph', shortLabel: 'Heart', hint: 'A heart drawn from characters' },
];

export const ARRANGEMENT_OPTIONS: { id: BloomArrangement; label: string; hint: string }[] = [
  { id: 'single', label: 'Single stem', hint: 'One sculptural bloom' },
  { id: 'bouquet', label: 'Bouquet', hint: 'A tied bunch of stems' },
];

export const PHOTO_SUBJECT_OPTIONS: { id: PhotoSubject; label: string; hint: string; aspect: number }[] = [
  { id: 'portrait', label: 'Full photo', hint: '4:5 portrait frame', aspect: 4 / 5 },
  { id: 'eye', label: 'Eye close-up', hint: 'Wide 2.8:1 iris & lash crop', aspect: 2.8 },
];

export const PIXEL_STYLE_OPTIONS: { id: PixelStyle; label: string; hint: string }[] = [
  { id: 'halftone', label: 'Dots', hint: 'Color halftone dots' },
  { id: 'braille', label: 'Braille', hint: 'Ultra-sharp 2×4 dots (best for eyes)' },
  { id: 'mosaic', label: 'Mosaic', hint: 'Crisp micro pixel tiles' },
  { id: 'ascii', label: 'ASCII', hint: 'High-density shaded text' },
];

export const MESSAGE_FLOWER_LANGS = [
  'English', 'Hindi', 'Odia', 'Tamil', 'Bengali', 'Telugu',
  'French', 'Spanish', 'Japanese', 'Korean', 'Arabic', 'Italian',
] as const;
export type AudioPreset = 'velvet_pad' | 'celestial_chime' | 'sakura_drone';
export type BloomPhase = 'bud' | 'stem' | 'bloom' | 'read' | 'finale';
export type BloomTheme = 'default' | 'midnight_velvet' | 'gold_leaf' | 'aurora' | 'obsidian_ink';

export interface BloomThemeMeta {
  id: BloomTheme;
  name: string;
  swatch: string;
  accentHex: string;
  bgHex: string;
  tint?: [string, string, string];
  stemTint?: string;
}

export const BLOOM_THEMES: Record<BloomTheme, BloomThemeMeta> = {
  default: {
    id: 'default',
    name: 'Botanical',
    swatch: 'linear-gradient(135deg, #f43f5e, #4ade80)',
    accentHex: '#f43f5e',
    bgHex: '#050507',
  },
  midnight_velvet: {
    id: 'midnight_velvet',
    name: 'Velvet',
    swatch: 'linear-gradient(135deg, #7e22ce, #f43f5e)',
    accentHex: '#c084fc',
    bgHex: '#07040b',
    tint: ['#581c87', '#a855f7', '#f5d0fe'],
    stemTint: '#6366f1',
  },
  gold_leaf: {
    id: 'gold_leaf',
    name: 'Gold Leaf',
    swatch: 'linear-gradient(135deg, #b45309, #fde68a)',
    accentHex: '#f59e0b',
    bgHex: '#080604',
    tint: ['#92400e', '#f59e0b', '#fef3c7'],
    stemTint: '#ca8a04',
  },
  aurora: {
    id: 'aurora',
    name: 'Aurora',
    swatch: 'linear-gradient(135deg, #06b6d4, #ec4899)',
    accentHex: '#22d3ee',
    bgHex: '#03070a',
    tint: ['#0891b2', '#2dd4bf', '#f472b6'],
    stemTint: '#10b981',
  },
  obsidian_ink: {
    id: 'obsidian_ink',
    name: 'Obsidian',
    swatch: 'linear-gradient(135deg, #52525b, #f4f4f5)',
    accentHex: '#e4e4e7',
    bgHex: '#040405',
    tint: ['#3f3f46', '#a1a1aa', '#fafafa'],
    stemTint: '#71717a',
  },
};

export const LANG_TO_BCP47: Record<string, string> = {
  English: 'en-US',
  Hindi: 'hi-IN',
  Odia: 'or-IN',
  Tamil: 'ta-IN',
  Bengali: 'bn-IN',
  Telugu: 'te-IN',
  Korean: 'ko-KR',
  Japanese: 'ja-JP',
  Arabic: 'ar-SA',
  French: 'fr-FR',
  Spanish: 'es-ES',
  German: 'de-DE',
  Russian: 'ru-RU',
  Urdu: 'ur-PK',
  Italian: 'it-IT',
  Portuguese: 'pt-BR',
  Mandarin: 'zh-CN',
  Thai: 'th-TH',
  Vietnamese: 'vi-VN',
  Turkish: 'tr-TR',
  Greek: 'el-GR',
  Dutch: 'nl-NL',
  Swedish: 'sv-SE',
  Polish: 'pl-PL',
  Marathi: 'mr-IN',
  Gujarati: 'gu-IN',
  Kannada: 'kn-IN',
  Malayalam: 'ml-IN',
  Punjabi: 'pa-IN',
  Indonesian: 'id-ID',
  Tagalog: 'fil-PH',
  Swahili: 'sw-KE',
};

export interface BloomShareRecord {
  id: string;
  slug: string;
  flower_type: FlowerType;
  message_type: MessageType;
  animation_style: AnimationStyle;
  theme?: BloomTheme | null;
  arrangement?: BloomArrangement | null;
  photo_subject?: PhotoSubject | null;
  pixel_style?: PixelStyle | null;
  recipient_name: string | null;
  sender_name: string | null;
  custom_note: string | null;
  message_phrase?: string | null;
  message_language?: string | null;
  photo_url: string | null;
  photo_url_2?: string | null;
  audio_url: string | null;
  audio_preset: AudioPreset | null;
  voice_note_url?: string | null;
  reveal_at?: string | null;
  burn_after_read?: boolean;
  burned_at?: string | null;
  pin_hash?: string | null;
  pin_hint?: string | null;
  view_token?: string | null;
  opened_at?: string | null;
  garden_id?: string | null;
  expires_at: string;
  created_at: string;
}

export type ExpiryOption = '24h' | '48h' | '7d' | '30d';

export const MAX_BLOOM_EXPIRY_HOURS = 720;

export const EXPIRY_OPTIONS: { id: ExpiryOption; label: string; hours: number }[] = [
  { id: '24h', label: '24 hours', hours: 24 },
  { id: '48h', label: '2 days', hours: 48 },
  { id: '7d', label: '7 days', hours: 168 },
  { id: '30d', label: '30 days', hours: 720 },
];

export interface FlowerMeta {
  id: FlowerType;
  name: string;
  subtitle: string;
  accent: string;
  palette: [string, string, string];
  stemColor: string;
}

export const FLOWERS: Record<FlowerType, FlowerMeta> = {
  rose: {
    id: 'rose',
    name: 'Rose',
    subtitle: 'Spiral-folded crimson bud',
    accent: '#e11d48',
    palette: ['#881337', '#e11d48', '#fda4af'],
    stemColor: '#22c55e',
  },
  sunflower: {
    id: 'sunflower',
    name: 'Sunflower',
    subtitle: 'Vogel phyllotaxis spiral',
    accent: '#eab308',
    palette: ['#78350f', '#eab308', '#fde047'],
    stemColor: '#4ade80',
  },
  lotus: {
    id: 'lotus',
    name: 'Lotus',
    subtitle: 'Pearlescent upright whorls',
    accent: '#d946ef',
    palette: ['#a21caf', '#e879f9', '#fae8ff'],
    stemColor: '#34d399',
  },
  sakura: {
    id: 'sakura',
    name: 'Sakura',
    subtitle: 'Woody twig blossom cluster',
    accent: '#f9a8d4',
    palette: ['#be123c', '#f9a8d4', '#fdf2f8'],
    stemColor: '#92400e',
  },
};

export interface PhraseEntry {
  text: string;
  lang: string;
  english: string;
}

export interface MessagePresetMeta {
  id: MessageType;
  label: string;
  shortLabel: string;
  finaleQuote: string;
  phrases: PhraseEntry[];
}

const occasion = (id: MessageType, shortLabel: string, english: string, hindi?: string, odia?: string): MessagePresetMeta => ({
  id, shortLabel, label: english, finaleQuote: english,
  phrases: [{ text: english, lang: 'English', english }, ...(hindi ? [{ text: hindi, lang: 'Hindi', english }] : []), ...(odia ? [{ text: odia, lang: 'Odia', english }] : [])],
});

export const MESSAGE_PRESETS: Record<MessageType, MessagePresetMeta> = {
  birthday: occasion('birthday', 'Birthday', 'Happy birthday!', 'जन्मदिन मुबारक हो!', 'ଜନ୍ମଦିନର ଶୁଭେଚ୍ଛା!'),
  anniversary: occasion('anniversary', 'Anniversary', 'Happy anniversary!', 'सालगिरह मुबारक हो!', 'ବାର୍ଷିକୀର ଶୁଭେଚ୍ଛା!'),
  congrats: occasion('congrats', 'Congratulations', 'Congratulations!', 'बधाई हो!', 'ଅଭିନନ୍ଦନ!'),
  get_well: occasion('get_well', 'Get well', 'Feel better soon.', 'जल्दी ठीक हो जाओ।', 'ଶୀଘ୍ର ସୁସ୍ଥ ହୁଅ।'),
  custom: occasion('custom', 'Write my own', 'For you'),
  love: {
    id: 'love',
    label: 'I love you',
    shortLabel: 'Love',
    finaleQuote: 'Love has no language, yet every language knows how to express it.',
    phrases: [
      { text: 'I love you', lang: 'English', english: 'I love you' },
      { text: 'मैं तुमसे प्यार करता हूँ', lang: 'Hindi', english: 'I love you' },
      { text: 'ମୁଁ ତୁମକୁ ଭଲ ପାଏ', lang: 'Odia', english: 'I love you' },
      { text: 'நான் உன்னை காதலிக்கிறேன்', lang: 'Tamil', english: 'I love you' },
      { text: 'আমি তোমায় ভালোবাসি', lang: 'Bengali', english: 'I love you' },
      { text: 'నేను నిన్ను ప్రేమిస్తున్నాను', lang: 'Telugu', english: 'I love you' },
      { text: '사랑해', lang: 'Korean', english: 'I love you' },
      { text: '愛してる', lang: 'Japanese', english: 'I love you' },
      { text: 'أحبك', lang: 'Arabic', english: 'I love you' },
      { text: 'Je t’aime', lang: 'French', english: 'I love you' },
      { text: 'Te amo', lang: 'Spanish', english: 'I love you' },
      { text: 'Ich liebe dich', lang: 'German', english: 'I love you' },
      { text: 'Я тебя люблю', lang: 'Russian', english: 'I love you' },
      { text: 'میں تم سے پیار کرتا ہوں', lang: 'Urdu', english: 'I love you' },
      { text: 'Ti amo', lang: 'Italian', english: 'I love you' },
      { text: 'Eu te amo', lang: 'Portuguese', english: 'I love you' },
      { text: '我爱你', lang: 'Mandarin', english: 'I love you' },
      { text: 'ฉันรักคุณ', lang: 'Thai', english: 'I love you' },
      { text: 'Anh yêu em', lang: 'Vietnamese', english: 'I love you' },
      { text: 'Seni seviyorum', lang: 'Turkish', english: 'I love you' },
      { text: 'Σ’ αγαπώ', lang: 'Greek', english: 'I love you' },
      { text: 'Ik hou van jou', lang: 'Dutch', english: 'I love you' },
      { text: 'Jag älskar dig', lang: 'Swedish', english: 'I love you' },
      { text: 'Kocham cię', lang: 'Polish', english: 'I love you' },
      { text: 'मी तुझ्यावर प्रेम करतो', lang: 'Marathi', english: 'I love you' },
      { text: 'હું તને પ્રેમ કરું છું', lang: 'Gujarati', english: 'I love you' },
      { text: 'ನಾನು ನಿನ್ನನ್ನು ಪ್ರೀತಿಸುತ್ತೇನೆ', lang: 'Kannada', english: 'I love you' },
      { text: 'ഞാൻ നിന്നെ സ്നേഹിക്കുന്നു', lang: 'Malayalam', english: 'I love you' },
      { text: 'ਮੈਂ ਤੈਨੂੰ ਪਿਆਰ ਕਰਦਾ ਹਾਂ', lang: 'Punjabi', english: 'I love you' },
      { text: 'Aku cinta kamu', lang: 'Indonesian', english: 'I love you' },
      { text: 'Mahal kita', lang: 'Tagalog', english: 'I love you' },
      { text: 'Nakupenda', lang: 'Swahili', english: 'I love you' },
    ],
  },
  sorry: {
    id: 'sorry',
    label: "I'm sorry",
    shortLabel: 'Sorry',
    finaleQuote: 'Even in silence, every petal carries what words struggle to say.',
    phrases: [
      { text: "I'm sorry", lang: 'English', english: "I'm sorry" },
      { text: 'मुझे माफ़ कर दो', lang: 'Hindi', english: 'Forgive me' },
      { text: 'ମୋତେ କ୍ଷମା କର', lang: 'Odia', english: 'Forgive me' },
      { text: 'என்னை மன்னித்துவிடு', lang: 'Tamil', english: 'Forgive me' },
      { text: 'আমাকে ক্ষমা করো', lang: 'Bengali', english: 'Forgive me' },
      { text: 'నన్ను క్షమించు', lang: 'Telugu', english: 'Forgive me' },
      { text: '미안해', lang: 'Korean', english: "I'm sorry" },
      { text: 'ごめんなさい', lang: 'Japanese', english: "I'm sorry" },
      { text: 'أنا آسف', lang: 'Arabic', english: "I'm sorry" },
      { text: 'Je suis désolé', lang: 'French', english: "I'm sorry" },
      { text: 'Lo siento', lang: 'Spanish', english: "I'm sorry" },
      { text: 'Es tut mir leid', lang: 'German', english: "I'm sorry" },
      { text: 'Прости меня', lang: 'Russian', english: 'Forgive me' },
      { text: 'مجھے معاف کر دو', lang: 'Urdu', english: 'Forgive me' },
      { text: 'Mi dispiace', lang: 'Italian', english: "I'm sorry" },
      { text: 'Me desculpe', lang: 'Portuguese', english: 'Forgive me' },
      { text: '对不起', lang: 'Mandarin', english: "I'm sorry" },
      { text: 'ขอโทษนะ', lang: 'Thai', english: "I'm sorry" },
      { text: 'Xin lỗi', lang: 'Vietnamese', english: "I'm sorry" },
      { text: 'Özür dilerim', lang: 'Turkish', english: "I'm sorry" },
      { text: 'Συγγνώμη', lang: 'Greek', english: "I'm sorry" },
      { text: 'Het spijt me', lang: 'Dutch', english: "I'm sorry" },
      { text: 'Förlåt mig', lang: 'Swedish', english: 'Forgive me' },
      { text: 'Przepraszam', lang: 'Polish', english: "I'm sorry" },
      { text: 'मला माफ कर', lang: 'Marathi', english: 'Forgive me' },
      { text: 'મને માફ કરજે', lang: 'Gujarati', english: 'Forgive me' },
      { text: 'ನನ್ನನ್ನು ಕ್ಷಮಿಸು', lang: 'Kannada', english: 'Forgive me' },
      { text: 'എന്നോട് ക്ഷമിക്കൂ', lang: 'Malayalam', english: 'Forgive me' },
      { text: 'ਮੈਨੂੰ ਮਾਫ਼ ਕਰ ਦਿਓ', lang: 'Punjabi', english: 'Forgive me' },
      { text: 'Maafkan aku', lang: 'Indonesian', english: 'Forgive me' },
      { text: 'Patawarin mo ako', lang: 'Tagalog', english: 'Forgive me' },
      { text: 'Nisamehe', lang: 'Swahili', english: 'Forgive me' },
    ],
  },
  miss_you: {
    id: 'miss_you',
    label: 'I miss you',
    shortLabel: 'Miss You',
    finaleQuote: 'Distance only measures space; every thought still finds its way back to you.',
    phrases: [
      { text: 'I miss you', lang: 'English', english: 'I miss you' },
      { text: 'मुझे तुम्हारी याद आती है', lang: 'Hindi', english: 'I miss you' },
      { text: 'ମୁଁ ତୁମକୁ ବହୁତ ମନେ ପକାଉଛି', lang: 'Odia', english: 'I miss you' },
      { text: 'நான் உன்னை மிகவும் நினைக்கிறேன்', lang: 'Tamil', english: 'I miss you' },
      { text: 'তোমাকে খুব মনে পড়ে', lang: 'Bengali', english: 'I miss you' },
      { text: 'నేను నిన్ను చాలా మిస్ అవుతున్నాను', lang: 'Telugu', english: 'I miss you' },
      { text: '보고 싶어', lang: 'Korean', english: 'I miss you' },
      { text: '会いたい', lang: 'Japanese', english: 'I miss you' },
      { text: 'أشتاق إليك', lang: 'Arabic', english: 'I miss you' },
      { text: 'Tu me manques', lang: 'French', english: 'I miss you' },
      { text: 'Te extraño', lang: 'Spanish', english: 'I miss you' },
      { text: 'Ich vermisse dich', lang: 'German', english: 'I miss you' },
      { text: 'Я скучаю по тебе', lang: 'Russian', english: 'I miss you' },
      { text: 'مجھے تمہاری یاد آتی ہے', lang: 'Urdu', english: 'I miss you' },
      { text: 'Mi manchi', lang: 'Italian', english: 'I miss you' },
      { text: 'Sinto sua falta', lang: 'Portuguese', english: 'I miss you' },
      { text: '我想你', lang: 'Mandarin', english: 'I miss you' },
      { text: 'คิดถึงนะ', lang: 'Thai', english: 'I miss you' },
      { text: 'Nhớ bạn', lang: 'Vietnamese', english: 'I miss you' },
      { text: 'Seni özledim', lang: 'Turkish', english: 'I miss you' },
      { text: 'Μου λείπεις', lang: 'Greek', english: 'I miss you' },
      { text: 'Ik mis je', lang: 'Dutch', english: 'I miss you' },
      { text: 'Jag saknar dig', lang: 'Swedish', english: 'I miss you' },
      { text: 'Tęsknię za tobą', lang: 'Polish', english: 'I miss you' },
      { text: 'मला तुझी आठवण येते', lang: 'Marathi', english: 'I miss you' },
      { text: 'મને તારી યાદ આવે છે', lang: 'Gujarati', english: 'I miss you' },
      { text: 'ನನಗೆ ನಿನ್ನ ನೆನಪಾಗುತ್ತಿದೆ', lang: 'Kannada', english: 'I miss you' },
      { text: 'എനിക്ക് നിന്നെ മിസ്സ് ചെയ്യുന്നു', lang: 'Malayalam', english: 'I miss you' },
      { text: 'ਮੈਨੂੰ ਤੇਰੀ ਯਾਦ ਆਉਂਦੀ ਹੈ', lang: 'Punjabi', english: 'I miss you' },
      { text: 'Aku merindukanmu', lang: 'Indonesian', english: 'I miss you' },
      { text: 'Miss na kita', lang: 'Tagalog', english: 'I miss you' },
      { text: 'Nimekukumbuka', lang: 'Swahili', english: 'I miss you' },
    ],
  },
  thank_you: {
    id: 'thank_you',
    label: 'Thank you',
    shortLabel: 'Thank You',
    finaleQuote: 'Gratitude is the quietest bloom, yet it stays the longest.',
    phrases: [
      { text: 'Thank you', lang: 'English', english: 'Thank you' },
      { text: 'धन्यवाद', lang: 'Hindi', english: 'Thank you' },
      { text: 'ଧନ୍ୟବାଦ', lang: 'Odia', english: 'Thank you' },
      { text: 'நன்றி', lang: 'Tamil', english: 'Thank you' },
      { text: 'ধন্যবাদ', lang: 'Bengali', english: 'Thank you' },
      { text: 'ధన్యవాదాలు', lang: 'Telugu', english: 'Thank you' },
      { text: '고마워요', lang: 'Korean', english: 'Thank you' },
      { text: 'ありがとう', lang: 'Japanese', english: 'Thank you' },
      { text: 'شكراً لك', lang: 'Arabic', english: 'Thank you' },
      { text: 'Merci', lang: 'French', english: 'Thank you' },
      { text: 'Gracias', lang: 'Spanish', english: 'Thank you' },
      { text: 'Danke schön', lang: 'German', english: 'Thank you' },
      { text: 'Спасибо', lang: 'Russian', english: 'Thank you' },
      { text: 'شکریہ', lang: 'Urdu', english: 'Thank you' },
      { text: 'Grazie', lang: 'Italian', english: 'Thank you' },
      { text: 'Obrigado', lang: 'Portuguese', english: 'Thank you' },
      { text: '谢谢你', lang: 'Mandarin', english: 'Thank you' },
      { text: 'ขอบคุณ', lang: 'Thai', english: 'Thank you' },
      { text: 'Cảm ơn bạn', lang: 'Vietnamese', english: 'Thank you' },
      { text: 'Teşekkür ederim', lang: 'Turkish', english: 'Thank you' },
      { text: 'Ευχαριστώ', lang: 'Greek', english: 'Thank you' },
      { text: 'Dank je wel', lang: 'Dutch', english: 'Thank you' },
      { text: 'Tack så mycket', lang: 'Swedish', english: 'Thank you' },
      { text: 'Dziękuję', lang: 'Polish', english: 'Thank you' },
      { text: 'आभारी आहे', lang: 'Marathi', english: 'Thank you' },
      { text: 'આભાર', lang: 'Gujarati', english: 'Thank you' },
      { text: 'ಧನ್ಯವಾದಗಳು', lang: 'Kannada', english: 'Thank you' },
      { text: 'നന്ദി', lang: 'Malayalam', english: 'Thank you' },
      { text: 'ਧੰਨਵਾਦ', lang: 'Punjabi', english: 'Thank you' },
      { text: 'Terima kasih', lang: 'Indonesian', english: 'Thank you' },
      { text: 'Salamat', lang: 'Tagalog', english: 'Thank you' },
      { text: 'Asante', lang: 'Swahili', english: 'Thank you' },
    ],
  },
};

export interface AudioPresetMeta {
  id: AudioPreset;
  name: string;
  description: string;
}

export const AUDIO_PRESETS: AudioPresetMeta[] = [
  { id: 'velvet_pad', name: 'Velvet Pad', description: 'Warm suspended fifths & sub-bass shimmer' },
  { id: 'celestial_chime', name: 'Celestial Chime', description: 'Pentatonic crystalline bells & airy reverb' },
  { id: 'sakura_drone', name: 'Sakura Drift', description: 'Soft Japanese fifths & slow harmonic tide' },
];

export const BLOOM_PHASES: { id: BloomPhase; label: string; start: number; end: number }[] = [
  { id: 'bud', label: 'bud', start: 0, end: 0.2 },
  { id: 'stem', label: 'stem', start: 0.2, end: 0.38 },
  { id: 'bloom', label: 'bloom', start: 0.38, end: 0.66 },
  { id: 'read', label: 'read', start: 0.66, end: 0.84 },
  { id: 'finale', label: 'finale', start: 0.84, end: 1 },
];

export function getPhaseFromProgress(progress: number): BloomPhase {
  if (progress < 0.2) return 'bud';
  if (progress < 0.38) return 'stem';
  if (progress < 0.66) return 'bloom';
  if (progress < 0.84) return 'read';
  return 'finale';
}

const newOccasions = ['birthday', 'anniversary', 'congrats', 'get_well', 'custom'] as const;
const newTapestries = Object.fromEntries(newOccasions.map(id => [id, MESSAGE_PRESETS[id].phrases.map(phrase => phrase.text)])) as Record<typeof newOccasions[number], string[]>;

export const ASCII_TAPESTRY_PHRASES: Record<MessageType, string[]> = {
  ...newTapestries,
  love: [
    'Ami tomake bhalobashi',
    'Wo ai ni',
    "T'estimo",
    "S'agapo",
    'Ti amo',
    'Te amo',
    'Mahal kita',
    'Ek is lief vir jou',
    'Seni seviyorum',
    'Te dua',
    "Je t'aime",
    'Ich liebe dich',
    'Aishiteru',
    'Saranghae',
    'Eu te amo',
    'Ik hou van jou',
    'Kocham cie',
    'Jag alskar dig',
    'Nakupenda',
    'Aku cinta kamu',
    'Eg elska thig',
    'Main tumse pyar',
    'Mu tumaku bhalapae',
    'Anh yeu em',
    'Chan rak khun',
    'Ya tebya lyublyu',
    'Ana uhibbuka',
    'Miluji te',
    'Szeretlek',
    'Te iubesc',
    'Volim te',
    'Ljubim te',
  ],
  sorry: [
    "I'm sorry",
    'Mujhe maaf karo',
    'Mote khyama kara',
    'Gomennasai',
    'Mianhae',
    'Lo siento',
    'Je suis desole',
    'Es tut mir leid',
    'Mi dispiace',
    'Me desculpe',
    'Dui bu qi',
    'Xin loi',
    'Ozur dilerim',
    'Syngnomi',
    'Het spijt me',
    'Forlat mig',
    'Przepraszam',
    'Maafkan aku',
    'Nisamehe',
    'Prosti menya',
    'Ana asif',
    'Patawarin ako',
    'Ami khoma chai',
    'Promin mi',
    'Ne haragudj',
    'Imi pare rau',
    'Anteeksi',
    'Undskyld',
    'Lo sinto',
    'Forgive me',
    'Oprostite',
    'Sorye',
  ],
  miss_you: [
    'I miss you',
    'Yaad aati hai',
    'Mane paduchhi',
    'Aitai yo',
    'Bogo sipeo',
    'Te extrano',
    'Tu me manques',
    'Ich vermisse dich',
    'Mi manchi',
    'Sinto sua falta',
    'Wo xiang ni',
    'Nho ban',
    'Seni ozledim',
    'Mou leipeis',
    'Ik mis je',
    'Jag saknar dig',
    'Teskni za toba',
    'Merindukanmu',
    'Nimekukumbuka',
    'Ya skuchayu',
    'Ashtaq ilayk',
    'Miss na kita',
    'Mone pore',
    'Chybish mi',
    'Hianyzol',
    'Mi-e dor de tine',
    'Kaipaan sinua',
    'Jeg savner dig',
    'Khid thueng',
    'Think of you',
    'Nedostajes mi',
    'Miss you',
  ],
  thank_you: [
    'Thank you',
    'Dhanyawad',
    'Dhanyabad',
    'Arigatou',
    'Gomawoyo',
    'Gracias',
    'Merci',
    'Danke schon',
    'Grazie',
    'Obrigado',
    'Xie xie ni',
    'Cam on ban',
    'Tesekkur ederim',
    'Efharisto',
    'Dank je wel',
    'Tack sa mycket',
    'Dziekuje',
    'Terima kasih',
    'Asante sana',
    'Spasibo',
    'Shukran lak',
    'Salamat po',
    'Dhanyobad',
    'Dekuji',
    'Koszonom',
    'Multumesc',
    'Kiitos',
    'Tak skal du have',
    'Khob khun',
    'Grateful for you',
    'Hvala ti',
    'Diolch',
  ],
};

const asciiWords = (line: string, intro: [string, string]) => ({ intro, core: line, heroLine: line, letterFallback: line });
export const ASCII_CORE_WORDS: Record<
  MessageType,
  { intro: [string, string]; core: string; heroLine: string; letterFallback: string }
> = {
  birthday: asciiWords('Happy birthday!', ['Happy', 'birthday']),
  anniversary: asciiWords('Happy anniversary!', ['Happy', 'anniversary']),
  congrats: asciiWords('Congratulations!', ['Well', 'done']),
  get_well: asciiWords('Feel better soon.', ['Feel better', 'soon']),
  custom: asciiWords('For you', ['For', 'you']),
  love: {
    intro: ['I love', 'you'],
    core: 'I love you',
    heroLine: 'I love you',
    letterFallback: 'Some words fade, but a rose blooms forever for you.',
  },
  sorry: {
    intro: ["I'm", 'sorry'],
    core: "I'm sorry",
    heroLine: "I'm sorry",
    letterFallback: 'Even in silence, every petal carries what words struggle to say.',
  },
  miss_you: {
    intro: ['I miss', 'you'],
    core: 'I miss you',
    heroLine: 'I miss you',
    letterFallback: 'Distance only measures space; every thought returns to you.',
  },
  thank_you: {
    intro: ['Thank', 'you'],
    core: 'Thank you',
    heroLine: 'Thank you',
    letterFallback: 'Gratitude is the quietest bloom, yet it stays the longest.',
  },
};

const OCCASION_12: Partial<Record<MessageType, PhraseEntry[]>> = {
  birthday: [
    { text: 'Happy Birthday', lang: 'English', english: 'Happy Birthday' },
    { text: 'जन्मदिन मुबारक', lang: 'Hindi', english: 'Happy Birthday' },
    { text: 'ଜନ୍ମଦିନ ଶୁଭେଚ୍ଛା', lang: 'Odia', english: 'Happy Birthday' },
    { text: 'பிறந்தநாள் வாழ்த்துகள்', lang: 'Tamil', english: 'Happy Birthday' },
    { text: 'শুভ জন্মদিন', lang: 'Bengali', english: 'Happy Birthday' },
    { text: 'పుట్టినరోజు శుభాకాంక్షలు', lang: 'Telugu', english: 'Happy Birthday' },
    { text: 'Joyeux anniversaire', lang: 'French', english: 'Happy Birthday' },
    { text: 'Feliz cumpleaños', lang: 'Spanish', english: 'Happy Birthday' },
    { text: 'お誕生日おめでとう', lang: 'Japanese', english: 'Happy Birthday' },
    { text: '생일 축하해', lang: 'Korean', english: 'Happy Birthday' },
    { text: 'عيد ميلاد سعيد', lang: 'Arabic', english: 'Happy Birthday' },
    { text: 'Buon compleanno', lang: 'Italian', english: 'Happy Birthday' },
  ],
  anniversary: [
    { text: 'Happy Anniversary', lang: 'English', english: 'Happy Anniversary' },
    { text: 'सालगिरह मुबारक', lang: 'Hindi', english: 'Happy Anniversary' },
    { text: 'ବାର୍ଷିକୀ ଶୁଭେଚ୍ଛା', lang: 'Odia', english: 'Happy Anniversary' },
    { text: 'திருமண நாள் வாழ்த்துகள்', lang: 'Tamil', english: 'Happy Anniversary' },
    { text: 'শুভ বার্ষিকী', lang: 'Bengali', english: 'Happy Anniversary' },
    { text: 'వార్షికోత్సవ శుభాకాంక్షలు', lang: 'Telugu', english: 'Happy Anniversary' },
    { text: 'Joyeux anniversaire', lang: 'French', english: 'Happy Anniversary' },
    { text: 'Feliz aniversario', lang: 'Spanish', english: 'Happy Anniversary' },
    { text: '記念日おめでとう', lang: 'Japanese', english: 'Happy Anniversary' },
    { text: '기념일 축하해', lang: 'Korean', english: 'Happy Anniversary' },
    { text: 'ذكرى سعيدة', lang: 'Arabic', english: 'Happy Anniversary' },
    { text: 'Buon anniversario', lang: 'Italian', english: 'Happy Anniversary' },
  ],
  congrats: [
    { text: 'Congratulations', lang: 'English', english: 'Congratulations' },
    { text: 'बधाई हो', lang: 'Hindi', english: 'Congratulations' },
    { text: 'ଅଭିନନ୍ଦନ', lang: 'Odia', english: 'Congratulations' },
    { text: 'வாழ்த்துகள்', lang: 'Tamil', english: 'Congratulations' },
    { text: 'অভিনন্দন', lang: 'Bengali', english: 'Congratulations' },
    { text: 'అభినందనలు', lang: 'Telugu', english: 'Congratulations' },
    { text: 'Félicitations', lang: 'French', english: 'Congratulations' },
    { text: 'Felicidades', lang: 'Spanish', english: 'Congratulations' },
    { text: 'おめでとう', lang: 'Japanese', english: 'Congratulations' },
    { text: '축하해', lang: 'Korean', english: 'Congratulations' },
    { text: 'مبروك', lang: 'Arabic', english: 'Congratulations' },
    { text: 'Congratulazioni', lang: 'Italian', english: 'Congratulations' },
  ],
  get_well: [
    { text: 'Get well soon', lang: 'English', english: 'Get well soon' },
    { text: 'जल्दी ठीक हो जाओ', lang: 'Hindi', english: 'Get well soon' },
    { text: 'ଶୀଘ୍ର ସୁସ୍ଥ ହୁଅ', lang: 'Odia', english: 'Get well soon' },
    { text: 'விரைவில் குணமடையவும்', lang: 'Tamil', english: 'Get well soon' },
    { text: 'তাড়াতাড়ি সুস্থ হও', lang: 'Bengali', english: 'Get well soon' },
    { text: 'త్వరగా కోలుకో', lang: 'Telugu', english: 'Get well soon' },
    { text: 'Bon rétablissement', lang: 'French', english: 'Get well soon' },
    { text: 'Mejórate pronto', lang: 'Spanish', english: 'Get well soon' },
    { text: 'お大事に', lang: 'Japanese', english: 'Get well soon' },
    { text: '빨리 나아', lang: 'Korean', english: 'Get well soon' },
    { text: 'أتمنى لك الشفاء العاجل', lang: 'Arabic', english: 'Get well soon' },
    { text: 'Guarisci presto', lang: 'Italian', english: 'Get well soon' },
  ],
};

/**
 * Curated 12 clean languages for Message Flower (never cluttered 32-lang wall).
 * If the sender wrote a custom phrase, it takes center priority.
 */
export function getMessageFlowerPhrases(messageType: MessageType, customPhrase?: string | null, customLang?: string | null): PhraseEntry[] {
  const cleanCustom = customPhrase?.trim();
  if (messageType === 'custom' && cleanCustom) {
    return [{ text: cleanCustom, lang: customLang || 'Custom', english: cleanCustom }];
  }
  const extra = OCCASION_12[messageType];
  let list: PhraseEntry[];
  if (extra) {
    list = extra;
  } else {
    const preset = MESSAGE_PRESETS[messageType]?.phrases ?? MESSAGE_PRESETS.love.phrases;
    const curated = MESSAGE_FLOWER_LANGS
      .map((lang) => preset.find((p) => p.lang === lang))
      .filter((entry): entry is PhraseEntry => Boolean(entry));
    list = curated.length >= 4 ? curated : preset.slice(0, 12);
  }
  if (cleanCustom && !list.some((p) => p.text.toLowerCase() === cleanCustom.toLowerCase())) {
    return [{ text: cleanCustom, lang: customLang || 'English', english: cleanCustom }, ...list.slice(0, 11)];
  }
  return list.slice(0, 12);
}
