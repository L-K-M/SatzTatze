import ocrModels from './ocr-models.json'
import type {Entry} from './books'

// Language metadata for the reader. Everything that depends on the language
// pair (prompts, TTS, OCR, segmentation, validation and UI locale) reads from
// here so adding a language is a data change rather than scattered constants.

export type Script='Latin'|'Han'|'Japanese'|'Korean'|'Cyrillic'|'Greek'|'Arabic'|'Hebrew'|'Devanagari'|'Thai'
export type UILocale='zh'|'en'
export type UISetting='auto'|UILocale

export type Language={
  code:string
  name:string
  native:string
  zh:string
  script:Script
  dir?:'ltr'|'rtl'
  tts:string
  ocr?:string
  ocrBundled?:boolean
  sample:string
  spaces?:boolean
  abbreviations?:string
}

export const languages:Language[]=[
  {code:'de',name:'German',native:'Deutsch',zh:'德语',script:'Latin',tts:'de-DE',ocr:'deu',
    sample:'Ein kleiner Hund schläft.',abbreviations:'Dr|Prof|Fr|Frl|Hr|St|bzw|vgl|ca|sog|[Zz]\\.\\s?B|[Dd]\\.\\s?h|v'},
  {code:'en',name:'English',native:'English',zh:'英语',script:'Latin',tts:'en-US',ocr:'eng',
    sample:'A small dog is sleeping.',abbreviations:'Mr|Mrs|Ms|Dr|Prof|St|Mt|Capt|Col|Gen|Lt|Rev|vs|e\\.g|i\\.e'},
  {code:'zh-Hans',name:'Simplified Chinese',native:'简体中文',zh:'简体中文',script:'Han',tts:'zh-CN',
    ocr:'chi_sim',sample:'一只小狗在睡觉。',spaces:false},
  {code:'zh-Hant',name:'Traditional Chinese',native:'繁體中文',zh:'繁體中文',script:'Han',tts:'zh-TW',
    ocr:'chi_tra',sample:'一隻小狗在睡覺。',spaces:false},
  {code:'fr',name:'French',native:'Français',zh:'法语',script:'Latin',tts:'fr-FR',ocr:'fra',
    sample:'Un petit chien dort.',abbreviations:'M|MM|Mme|Mmes|Mlle|Dr|Prof|St|Ste|p\\.\\s?ex'},
  {code:'es',name:'Spanish',native:'Español',zh:'西班牙语',script:'Latin',tts:'es-ES',ocr:'spa',
    sample:'Un perrito está durmiendo.',abbreviations:'Sr|Sra|Srta|Dr|Dra|Prof'},
  {code:'it',name:'Italian',native:'Italiano',zh:'意大利语',script:'Latin',tts:'it-IT',ocr:'ita',
    sample:'Un cagnolino sta dormendo.',abbreviations:'Sig|Sigg|Dott|Prof'},
  {code:'pt',name:'Portuguese',native:'Português',zh:'葡萄牙语',script:'Latin',tts:'pt-PT',ocr:'por',
    sample:'Um cachorrinho está dormindo.',abbreviations:'Sr|Sra|Dr|Dra|Prof'},
  {code:'nl',name:'Dutch',native:'Nederlands',zh:'荷兰语',script:'Latin',tts:'nl-NL',ocr:'nld',
    sample:'Een klein hondje slaapt.',abbreviations:'Dhr|Mevr|Mw|Dr|Prof'},
  {code:'sv',name:'Swedish',native:'Svenska',zh:'瑞典语',script:'Latin',tts:'sv-SE',ocr:'swe',
    sample:'En liten hund sover.'},
  {code:'no',name:'Norwegian',native:'Norsk',zh:'挪威语',script:'Latin',tts:'nb-NO',ocr:'nor',
    sample:'En liten hund sover.'},
  {code:'da',name:'Danish',native:'Dansk',zh:'丹麦语',script:'Latin',tts:'da-DK',ocr:'dan',
    sample:'En lille hund sover.'},
  {code:'fi',name:'Finnish',native:'Suomi',zh:'芬兰语',script:'Latin',tts:'fi-FI',ocr:'fin',
    sample:'Pieni koira nukkuu.'},
  {code:'pl',name:'Polish',native:'Polski',zh:'波兰语',script:'Latin',tts:'pl-PL',ocr:'pol',
    sample:'Mały piesek śpi.'},
  {code:'cs',name:'Czech',native:'Čeština',zh:'捷克语',script:'Latin',tts:'cs-CZ',ocr:'ces',
    sample:'Malý pejsek spí.'},
  {code:'sk',name:'Slovak',native:'Slovenčina',zh:'斯洛伐克语',script:'Latin',tts:'sk-SK',ocr:'slk',
    sample:'Malý psík spí.'},
  {code:'hu',name:'Hungarian',native:'Magyar',zh:'匈牙利语',script:'Latin',tts:'hu-HU',ocr:'hun',
    sample:'Egy kiskutya alszik.'},
  {code:'ro',name:'Romanian',native:'Română',zh:'罗马尼亚语',script:'Latin',tts:'ro-RO',ocr:'ron',
    sample:'Un cățeluș doarme.'},
  {code:'bg',name:'Bulgarian',native:'Български',zh:'保加利亚语',script:'Cyrillic',tts:'bg-BG',ocr:'bul',
    sample:'Едно малко кученце спи.'},
  {code:'hr',name:'Croatian',native:'Hrvatski',zh:'克罗地亚语',script:'Latin',tts:'hr-HR',ocr:'hrv',
    sample:'Mali pas spava.'},
  {code:'sr',name:'Serbian',native:'Српски',zh:'塞尔维亚语',script:'Cyrillic',tts:'sr-RS',ocr:'srp',
    sample:'Мали пас спава.'},
  {code:'ru',name:'Russian',native:'Русский',zh:'俄语',script:'Cyrillic',tts:'ru-RU',ocr:'rus',
    sample:'Маленькая собачка спит.'},
  {code:'uk',name:'Ukrainian',native:'Українська',zh:'乌克兰语',script:'Cyrillic',tts:'uk-UA',ocr:'ukr',
    sample:'Маленьке цуценя спить.'},
  {code:'el',name:'Greek',native:'Ελληνικά',zh:'希腊语',script:'Greek',tts:'el-GR',ocr:'ell',
    sample:'Ένα μικρό σκυλάκι κοιμάται.'},
  {code:'tr',name:'Turkish',native:'Türkçe',zh:'土耳其语',script:'Latin',tts:'tr-TR',ocr:'tur',
    sample:'Küçük bir köpek uyuyor.'},
  {code:'ar',name:'Arabic',native:'العربية',zh:'阿拉伯语',script:'Arabic',dir:'rtl',tts:'ar-SA',ocr:'ara',
    sample:'كلب صغير نائم.'},
  {code:'he',name:'Hebrew',native:'עברית',zh:'希伯来语',script:'Hebrew',dir:'rtl',tts:'he-IL',ocr:'heb',
    sample:'כלבלב קטן ישן.'},
  {code:'fa',name:'Persian',native:'فارسی',zh:'波斯语',script:'Arabic',dir:'rtl',tts:'fa-IR',ocr:'fas',
    sample:'یک توله‌سگ کوچک خوابیده است.'},
  {code:'hi',name:'Hindi',native:'हिन्दी',zh:'印地语',script:'Devanagari',tts:'hi-IN',ocr:'hin',
    sample:'एक छोटा कुत्ता सो रहा है।'},
  {code:'ja',name:'Japanese',native:'日本語',zh:'日语',script:'Japanese',tts:'ja-JP',ocr:'jpn',
    sample:'小さな犬が眠っています。',spaces:false},
  {code:'ko',name:'Korean',native:'한국어',zh:'韩语',script:'Korean',tts:'ko-KR',ocr:'kor',
    sample:'작은 강아지가 잠을 자고 있습니다.'},
  {code:'vi',name:'Vietnamese',native:'Tiếng Việt',zh:'越南语',script:'Latin',tts:'vi-VN',ocr:'vie',
    sample:'Một chú chó nhỏ đang ngủ.'},
  {code:'th',name:'Thai',native:'ไทย',zh:'泰语',script:'Thai',tts:'th-TH',ocr:'tha',
    sample:'ลูกสุนัขตัวเล็กกำลังนอนหลับ',spaces:false},
  {code:'id',name:'Indonesian',native:'Bahasa Indonesia',zh:'印度尼西亚语',script:'Latin',tts:'id-ID',ocr:'ind',
    sample:'Seekor anjing kecil sedang tidur.'},
  {code:'ms',name:'Malay',native:'Bahasa Melayu',zh:'马来语',script:'Latin',tts:'ms-MY',ocr:'msa',
    sample:'Seekor anjing kecil sedang tidur.'},
  {code:'ca',name:'Catalan',native:'Català',zh:'加泰罗尼亚语',script:'Latin',tts:'ca-ES',ocr:'cat',
    sample:'Un gosset petit dorm.'}
]

const bundledOcr=new Set<string>(ocrModels)
for(const lang of languages)if(lang.ocr&&bundledOcr.has(lang.ocr))lang.ocrBundled=true

const byCode=new Map(languages.map(l=>[l.code.toLowerCase(),l]))
const aliases:Record<string,string>={
  zh:'zh-Hans','zh-cn':'zh-Hans','zh-sg':'zh-Hans','zh-hans':'zh-Hans',
  'zh-tw':'zh-Hant','zh-hk':'zh-Hant','zh-mo':'zh-Hant','zh-hant':'zh-Hant',
  nb:'no','nn':'no','nb-no':'no','nn-no':'no',iw:'he',in:'id','pt-br':'pt','pt-pt':'pt',
  'en-us':'en','en-gb':'en','de-de':'de','de-at':'de','de-ch':'de',
  'fr-fr':'fr','fr-ca':'fr','es-es':'es','es-mx':'es','it-it':'it',
  'ru-ru':'ru','ja-jp':'ja','ko-kr':'ko','ar-sa':'ar','he-il':'he','fa-ir':'fa',
  'hi-in':'hi','th-th':'th','vi-vn':'vi','id-id':'id','ms-my':'ms','ca-es':'ca',
  'sv-se':'sv','da-dk':'da','fi-fi':'fi','pl-pl':'pl','cs-cz':'cs','sk-sk':'sk',
  'hu-hu':'hu','ro-ro':'ro','bg-bg':'bg','hr-hr':'hr','sr-rs':'sr','el-gr':'el',
  'tr-tr':'tr','uk-ua':'uk','nl-nl':'nl'
}
// Older EPUBs use the three-letter codes of ISO 639-2, some in two variants.
const threeLetters='deu:de ger:de eng:en zho:zh-Hans chi:zh-Hans cmn:zh-Hans fra:fr fre:fr spa:es ita:it por:pt nld:nl dut:nl swe:sv nor:no nob:no '+
  'nno:no dan:da fin:fi pol:pl ces:cs cze:cs slk:sk slo:sk hun:hu ron:ro rum:ro bul:bg hrv:hr srp:sr rus:ru ukr:uk ell:el gre:el tur:tr '+
  'ara:ar heb:he fas:fa per:fa hin:hi jpn:ja kor:ko vie:vi tha:th ind:id msa:ms may:ms cat:ca'
for(const row of threeLetters.split(' ')) {
  const [alias,code]=row.split(':')
  aliases[alias]=code
}
for(const [alias,code] of Object.entries(aliases))byCode.set(alias,byCode.get(code.toLowerCase())!)

export function language(code?:string|null):Language|undefined {
  if(typeof code!=='string')return
  const norm=code.trim().replace(/_/g,'-').toLowerCase()
  // Keep script and region distinctions in extended EPUB tags such as
  // zh-Hant-TW and zh-HK-x-private before falling back to the base language.
  const [base,variant]=norm.split('-',2)
  return byCode.get(norm)??byCode.get(base+'-'+variant)??byCode.get(base)
}

export function languageCode(code?:string|null,fallback=defaultLanguages.target) {
  return language(code)?.code??fallback
}

export function languageName(code:string,ui:UILocale):string {
  const lang=language(code)
  if(!lang)return code
  return ui==='zh'?lang.zh:lang.name
}

export function scriptPattern(lang:Language):RegExp {
  switch(lang.script){
    case 'Han': return /\p{Script=Han}/u
    case 'Japanese': return /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u
    case 'Korean': return /\p{Script=Hangul}/u
    case 'Cyrillic': return /\p{Script=Cyrillic}/u
    case 'Greek': return /\p{Script=Greek}/u
    case 'Arabic': return /\p{Script=Arabic}/u
    case 'Hebrew': return /\p{Script=Hebrew}/u
    case 'Devanagari': return /\p{Script=Devanagari}/u
    case 'Thai': return /\p{Script=Thai}/u
    default: return /\p{Script=Latin}/u
  }
}

export type LanguageSettings={native:string;target:string;ui:UISetting}
export type Pair={native:Language;target:Language;key:string}

export const defaultLanguages:LanguageSettings={native:'zh-Hans',target:'de',ui:'auto'}
export const languageSettingsKey='language-settings'

function validSetting(value:unknown):UISetting {
  return value==='zh'||value==='en'?value:'auto'
}

export function normalizeSettings(value?:Partial<LanguageSettings>|null):LanguageSettings {
  const native=language(value?.native)?.code??defaultLanguages.native
  let target=language(value?.target)?.code??defaultLanguages.target
  if(target===native)target=native==='de'?'en':'de'
  return {native,target,ui:validSetting(value?.ui)}
}

export function getLanguageSettings():LanguageSettings {
  try {
    const raw=localStorage.getItem(languageSettingsKey)
    return normalizeSettings(raw?JSON.parse(raw):null)
  } catch {return {...defaultLanguages}}
}

export function saveLanguageSettings(value:LanguageSettings):LanguageSettings {
  const next=normalizeSettings(value)
  localStorage.setItem(languageSettingsKey,JSON.stringify(next))
  return next
}

export function uiLocale(settings:LanguageSettings=getLanguageSettings()):UILocale {
  if(settings.ui==='zh'||settings.ui==='en')return settings.ui
  return settings.native.startsWith('zh')?'zh':'en'
}

export function makePair(target:string,native:string):Pair {
  const t=language(target)??language(defaultLanguages.target)!
  const n=language(native)??language(defaultLanguages.native)!
  return {native:n,target:t,key:t.code+'>'+n.code}
}

export function bookLanguage(entry?:Entry|null,settings:LanguageSettings=getLanguageSettings()):string {
  if(entry?.imported) {
    try {
      const override=localStorage.getItem('book-lang-'+entry.id)
      if(override&&language(override))return language(override)!.code
    } catch {}
  }
  if(entry?.lang&&language(entry.lang))return language(entry.lang)!.code
  return settings.target
}

export function bookPair(entry?:Entry|null,settings:LanguageSettings=getLanguageSettings()):Pair {
  return makePair(bookLanguage(entry,settings)||settings.target,settings.native)
}

export const builtInPair='de>zh-Hans'

export function validPairKey(value:unknown):value is string {
  if(typeof value!=='string')return false
  const parts=value.split('>')
  if(parts.length!==2)return false
  const [target,native]=parts
  return !!target && !!native && target!==native && language(target)?.code===target && language(native)?.code===native
}

export function pairFromRoute(value?:string|null) {
  try {const pair=decodeURIComponent(value??'');return validPairKey(pair)?pair:''}catch {return ''}
}

export function builtInStoriesAvailable(settings:LanguageSettings):boolean {
  const target=language(settings.target)
  const native=language(settings.native)
  return target?.code==='de'&&native?.code==='zh-Hans'
}
