// Импорт комплектаций (Trim) не-китайских брендов из открытого датасета swoiow/autohome.
//
// Источник: https://github.com/swoiow/autohome (Apache-2.0) — CSV-выгрузка
// конфигуратора car.autohome.com.cn. Файлы data/<品牌>_<серия>.csv устроены
// «наоборот»: первая строка — Feature,<id комплектации...>, далее строки фич.
//
// Режимы:
//   node fetch-autohome-trims.mjs --download          клонирует/обновляет датасет в .cache/autohome
//   node fetch-autohome-trims.mjs --build             парсит CSV, строит data/autohome-trims.json + отчёт
//   node fetch-autohome-trims.mjs --import            заливает JSON в БД (идемпотентно)
//   node fetch-autohome-trims.mjs --download --build  оба шага подряд
//
// Матчинг моделей: курируемый словарь MODEL_MAP (AutoHome серия → наш slug) +
// авто-фоллбэк по латинским токенам. Каждая пара валидируется:
//   * бренд файла ∈ BRAND_PREFIXES (наши 41 не-китайский бренд);
//   * модель существует в packages/db/data/models.csv у этого бренда;
//   * файл не «чужой» (в названиях комплектаций нет другого бренда AutoHome);
//   * годы комплектаций пересекаются с годами модели;
//   * тип кузова совместим с bodyTypes модели (несовместимые комплектации отбрасываются).
// Поколение выбирается из packages/db/data/generations.csv. Новые поколения НЕ создаются:
// если год не попадает в известные поколения модели — комплектация пропускается.
//
// Скрипт не требует новых зависимостей: только node:fs / node:path / node:child_process,
// PrismaClient берётся из @prisma/client (уже в dependencies @avto05/db).

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(DB_DIR, '..', '..');
const DATA_DIR = path.join(DB_DIR, 'data');
const CACHE_DIR = path.join(REPO_ROOT, '.cache', 'autohome');
const OUT_JSON = path.join(DATA_DIR, 'autohome-trims.json');
const REPORT_JSON = path.join(REPO_ROOT, '.cache', 'autohome-trims-report.json');
const REPORT_TXT = path.join(REPO_ROOT, '.cache', 'autohome-trims-report.txt');

const DATASET_URL = 'https://github.com/swoiow/autohome.git';
const DATASET_LICENSE = 'Apache-2.0';
const CURRENT_YEAR = new Date().getFullYear();
const GEN_TOLERANCE_YEARS = 2;

// ---------------------------------------------------------------------------
// 1. Бренды: наш slug → префиксы имён файлов AutoHome.
//    Только 41 не-китайский бренд из packages/db/data/models.csv.
// ---------------------------------------------------------------------------
const BRAND_PREFIXES = {
  toyota: ['丰田'],
  honda: ['本田'],
  nissan: ['日产'],
  mazda: ['马自达'],
  mitsubishi: ['三菱'],
  suzuki: ['铃木'],
  subaru: ['斯巴鲁'],
  lexus: ['雷克萨斯'],
  infiniti: ['英菲尼迪'],
  isuzu: ['五十铃'],
  hyundai: ['现代'],
  kia: ['起亚'],
  genesis: ['捷尼赛思'],
  bmw: ['宝马'],
  'mercedes-benz': ['奔驰'],
  audi: ['奥迪'],
  volkswagen: ['大众'],
  porsche: ['保时捷'],
  opel: ['欧宝'],
  skoda: ['斯柯达'],
  volvo: ['沃尔沃'],
  jaguar: ['捷豹'],
  'land-rover': ['路虎'],
  mini: ['MINI'],
  fiat: ['菲亚特'],
  ferrari: ['法拉利'],
  lamborghini: ['兰博基尼'],
  maserati: ['玛莎拉蒂'],
  renault: ['雷诺'],
  peugeot: ['标致'],
  citroen: ['雪铁龙'],
  ford: ['福特'],
  chevrolet: ['雪佛兰'],
  jeep: ['Jeep'],
  cadillac: ['凯迪拉克'],
  tesla: ['特斯拉'],
  lada: ['拉达'],
  uaz: ['瓦兹'],
  gaz: ['嘎斯'],
  moskvich: ['莫斯科人'],
  aurus: ['阿鲁斯'],
};

// ---------------------------------------------------------------------------
// 2. Курируемый словарь моделей: <префикс>|<сырое имя серии> → { model, generation? }
//    generation — необязательный override, когда авто-выбор поколения по году
//    дал бы неверный результат (китайская модель года N ещё относится к старому
//    поколению, а в generations.csv год N уже открывает следующее).
// ---------------------------------------------------------------------------
const MODEL_MAP = {
  // ---- Toyota ----
  '丰田|凯美瑞': { model: 'camry' },
  '丰田|RAV4荣放': { model: 'rav4' },
  '丰田|RAV4荣放双擎E+': { model: 'rav4' },
  '丰田|威兰达': { model: 'rav4' },
  '丰田|威兰达新能源': { model: 'rav4' },
  '丰田|卡罗拉': { model: 'corolla' },
  '丰田|雷凌': { model: 'corolla' },
  '丰田|丰田C-HR': { model: 'c-hr', generation: 'AX10/AX50' },
  '丰田|奕泽IZOA': { model: 'c-hr', generation: 'AX10/AX50' },
  '丰田|普拉多': { model: 'land-cruiser-prado' },
  '丰田|汉兰达': { model: 'highlander' },
  '丰田|皇冠陆放': { model: 'highlander' },
  '丰田|凌放HARRIER': { model: 'venza' },
  '丰田|威飒': { model: 'venza' },
  '丰田|埃尔法': { model: 'alphard' },
  '丰田|威尔法': { model: 'alphard' },
  '丰田|皇冠(进口)': { model: 'crown' },
  '丰田|皇冠SportCross': { model: 'crown' },
  '丰田|SUPRA': { model: 'supra' },
  '丰田|GR YARIS': { model: 'yaris' },

  // ---- Honda ----
  '本田|思域': { model: 'civic' },
  '本田|思域(进口)': { model: 'civic' },
  '本田|型格': { model: 'civic' },
  '本田|雅阁': { model: 'accord' },
  '本田|雅阁新能源': { model: 'accord' },
  '本田|英仕派': { model: 'accord' },
  '本田|英仕派新能源': { model: 'accord' },
  '本田|本田CR-V': { model: 'cr-v' },
  '本田|本田CR-V新能源': { model: 'cr-v' },
  '本田|皓影': { model: 'cr-v' },
  '本田|皓影新能源': { model: 'cr-v' },
  '本田|飞度': { model: 'fit' },
  '本田|LIFE': { model: 'fit' },
  '本田|缤智': { model: 'hr-v' },
  '本田|本田XR-V': { model: 'hr-v' },
  '本田|本田HR-V': { model: 'hr-v' },
  '本田|ZR-V 致在': { model: 'hr-v' },
  '本田|奥德赛': { model: 'odyssey' }, // в generations.csv у Odyssey нет поколений → пропуск

  // ---- Nissan ----
  '日产|轩逸': { model: 'sentra' },
  '日产|天籁': { model: 'teana' },
  '日产|奇骏': { model: 'x-trail' },
  '日产|逍客': { model: 'qashqai' },
  '日产|骐达TIIDA': { model: 'tiida' },
  '日产|纳瓦拉': { model: 'navara' },
  '日产|探陆': { model: 'pathfinder' },

  // ---- Mazda ----
  '马自达|马自达3 昂克赛拉': { model: '3' },
  '马自达|马自达CX-30': { model: 'cx-30' },
  '马自达|马自达CX-5': { model: 'cx-5' },

  // ---- Subaru ----
  '斯巴鲁|傲虎': { model: 'outback' },
  '斯巴鲁|森林人': { model: 'forester', generation: 'SK' },
  '斯巴鲁|斯巴鲁BRZ': { model: 'brz' },
  '斯巴鲁|斯巴鲁WRX': { model: 'wrx' },
  '斯巴鲁|旭豹': { model: 'xv' },

  // ---- Lexus ----
  '雷克萨斯|雷克萨斯ES': { model: 'es', generation: 'XZ10' },
  '雷克萨斯|雷克萨斯NX': { model: 'nx' },
  '雷克萨斯|雷克萨斯NX新能源': { model: 'nx' },
  '雷克萨斯|雷克萨斯RX': { model: 'rx' },
  '雷克萨斯|雷克萨斯RX新能源': { model: 'rx' },
  '雷克萨斯|雷克萨斯GX': { model: 'gx' },
  '雷克萨斯|雷克萨斯LX': { model: 'lx' },
  '雷克萨斯|雷克萨斯LS': { model: 'ls' },
  '雷克萨斯|雷克萨斯UX': { model: 'ux' },

  // ---- Infiniti ----
  '英菲尼迪|英菲尼迪Q50L': { model: 'q50' },
  '英菲尼迪|英菲尼迪QX50': { model: 'qx50' },
  '英菲尼迪|英菲尼迪QX60': { model: 'qx60' },
  '英菲尼迪|英菲尼迪QX80': { model: 'qx80' },

  // ---- Isuzu ----
  '五十铃|D-MAX': { model: 'd-max' },
  '五十铃|mu-X牧游侠': { model: 'mu-x' },

  // ---- Hyundai ----
  '现代|伊兰特': { model: 'elantra' },
  '现代|伊兰特Elantra N': { model: 'elantra' },
  '现代|索纳塔': { model: 'sonata' },
  '现代|途胜': { model: 'tucson' },
  '现代|胜达': { model: 'santa-fe' },
  '现代|帕里斯帝': { model: 'palisade' },
  '现代|北京现代ix35': { model: 'ix35' }, // другая (китайская) машина → отсечётся по годам

  // ---- Kia ----
  '起亚|起亚K3': { model: 'cerato' },
  '起亚|起亚K5': { model: 'k5' },
  '起亚|智跑': { model: 'sportage', generation: 'QL' },
  '起亚|狮铂拓界': { model: 'sportage', generation: 'NQ5' },
  '起亚|赛图斯': { model: 'seltos' },
  '起亚|嘉华': { model: 'carnival' },

  // ---- Genesis ----
  '捷尼赛思|捷尼赛思G70': { model: 'g70' },
  '捷尼赛思|捷尼赛思G80': { model: 'g80' },
  '捷尼赛思|捷尼赛思G90': { model: 'g90' },
  '捷尼赛思|捷尼赛思GV70': { model: 'gv70' },
  '捷尼赛思|捷尼赛思纯电GV70': { model: 'gv70' },
  '捷尼赛思|捷尼赛思GV80': { model: 'gv80' },

  // ---- BMW ----
  '宝马|宝马2系': { model: '2-series' }, // у 2-series нет поколений в generations.csv → пропуск
  '宝马|宝马2系(进口)': { model: '2-series' }, // у 2-series нет поколений → пропуск
  '宝马|宝马3系': { model: '3-series' },
  '宝马|宝马4系': { model: '4-series' },
  '宝马|宝马5系': { model: '5-series' },
  '宝马|宝马5系(进口)': { model: '5-series' },
  '宝马|宝马6系GT': { model: '6-series' },
  '宝马|宝马7系': { model: '7-series' },
  '宝马|宝马8系': { model: '8-series' },
  '宝马|宝马X1': { model: 'x1' },
  '宝马|宝马X2': { model: 'x2' },
  '宝马|宝马X2(进口)': { model: 'x2' },
  '宝马|宝马X3': { model: 'x3' },
  '宝马|宝马X4': { model: 'x4' },
  '宝马|宝马X5': { model: 'x5' },
  '宝马|宝马X6': { model: 'x6' },
  '宝马|宝马X7': { model: 'x7' },
  '宝马|宝马Z4': { model: 'z4' },
  '宝马|宝马M3': { model: 'm3' },
  '宝马|宝马M5新能源': { model: 'm5' },
  '宝马|宝马i3': { model: 'i3' }, // в Китае i3 — электрическая 3-я серия → отсечётся по годам

  // ---- Mercedes-Benz ----
  '奔驰|奔驰A级': { model: 'a-class' },
  '奔驰|奔驰A级(进口)': { model: 'a-class' },
  '奔驰|奔驰B级': { model: 'b-class', bodyOverride: 'MINIVAN' },
  '奔驰|奔驰C级': { model: 'c-class' },
  '奔驰|奔驰C级新能源': { model: 'c-class' },
  '奔驰|奔驰E级': { model: 'e-class' },
  '奔驰|奔驰E级(进口)': { model: 'e-class' },
  '奔驰|奔驰E级新能源': { model: 'e-class' },
  '奔驰|奔驰S级': { model: 's-class' },
  '奔驰|奔驰S级新能源': { model: 's-class' },
  '奔驰|奔驰CLA(进口)': { model: 'cla', generation: 'C118' },
  '奔驰|奔驰CLS': { model: 'cls' },
  '奔驰|奔驰GLA': { model: 'gla' },
  '奔驰|奔驰GLB': { model: 'glb' },
  '奔驰|奔驰GLC': { model: 'glc' },
  '奔驰|奔驰GLC新能源': { model: 'glc' },
  '奔驰|奔驰GLC轿跑': { model: 'glc' },
  '奔驰|奔驰GLE': { model: 'gle' },
  '奔驰|奔驰GLE新能源': { model: 'gle' },
  '奔驰|奔驰GLE轿跑': { model: 'gle' },
  '奔驰|奔驰GLE轿跑新能源': { model: 'gle' },
  '奔驰|奔驰GLS': { model: 'gls' },
  '奔驰|奔驰G级': { model: 'g-class' },
  '奔驰|奔驰V级': { model: 'v-class' },
  '奔驰|奔驰SL级AMG': { model: 'sl' },
  '奔驰|奔驰EQS': { model: 'eqs', bodyOverride: 'SEDAN' },

  // ---- Audi ----
  '奥迪|奥迪A3': { model: 'a3' },
  '奥迪|奥迪A4L': { model: 'a4' },
  '奥迪|奥迪A4(进口)': { model: 'a4' },
  '奥迪|一汽奥迪A5L': { model: 'a5', bodyOverride: 'LIFTBACK' },
  '奥迪|上汽奥迪A5L': { model: 'a5' },
  '奥迪|奥迪A5(进口)': { model: 'a5' },
  '奥迪|奥迪A6L': { model: 'a6' },
  '奥迪|奥迪A6(进口)': { model: 'a6' },
  '奥迪|奥迪A7': { model: 'a7' },
  '奥迪|奥迪A7L': { model: 'a7', bodyOverride: 'LIFTBACK' },
  '奥迪|奥迪A8': { model: 'a8' },
  '奥迪|奥迪Q2L': { model: 'q2' },
  '奥迪|奥迪Q3': { model: 'q3' },
  '奥迪|奥迪Q3 Sportback': { model: 'q3' },
  '奥迪|奥迪Q5L': { model: 'q5' },
  '奥迪|奥迪Q5L Sportback': { model: 'q5' },
  '奥迪|奥迪Q7': { model: 'q7' },
  '奥迪|奥迪Q8': { model: 'q8' },

  // ---- Volkswagen ----
  '大众|Polo': { model: 'polo' },
  '大众|高尔夫': { model: 'golf' },
  '大众|高尔夫GTI': { model: 'golf' },
  '大众|速腾': { model: 'jetta' },
  '大众|迈腾': { model: 'passat' },
  '大众|迈腾GTE插电混动': { model: 'passat' },
  '大众|途观L': { model: 'tiguan' },
  '大众|途观L新能源': { model: 'tiguan' },
  '大众|途昂': { model: 'teramont', generation: 'Mk1' },
  '大众|途锐': { model: 'touareg' },
  '大众|途锐新能源': { model: 'touareg' },
  '大众|途安': { model: 'touran' },
  '大众|一汽-大众CC': { model: 'arteon' },
  '大众|Arteon': { model: 'arteon', bodyOverride: 'LIFTBACK' },
  '福特|全顺T8': { model: 'transit' }, // файл содержит чужие данные (Xiaomi SU7) → отсечётся guard'ом
  '大众|ID.4 CROZZ': { model: 'id4' },
  '大众|ID.4 X': { model: 'id4' },

  // ---- Porsche ----
  '保时捷|Cayenne': { model: 'cayenne' },
  '保时捷|Cayenne新能源': { model: 'cayenne' },
  '保时捷|Macan': { model: 'macan', generation: '95B' },
  '保时捷|Macan新能源': { model: 'macan', generation: 'XAB' },
  '保时捷|Panamera': { model: 'panamera' },
  '保时捷|Panamera新能源': { model: 'panamera' },
  '保时捷|Taycan': { model: 'taycan' },

  // ---- Skoda ----
  '斯柯达|明锐': { model: 'octavia' },
  '斯柯达|速派': { model: 'superb', generation: 'Mk3' },
  '斯柯达|柯迪亚克': { model: 'kodiaq', generation: 'Mk1' },
  '斯柯达|柯珞克': { model: 'karoq' },
  '斯柯达|柯米克': { model: 'kamiq' },

  // ---- Volvo ----
  '沃尔沃|沃尔沃S60': { model: 's60' },
  '沃尔沃|沃尔沃S60插电式混动': { model: 's60' },
  '沃尔沃|沃尔沃S90': { model: 's90' },
  '沃尔沃|沃尔沃S90插电式混动': { model: 's90' },
  '沃尔沃|沃尔沃V60': { model: 'v60' },
  '沃尔沃|沃尔沃V90': { model: 'v90' },
  '沃尔沃|沃尔沃XC40': { model: 'xc40' },
  '沃尔沃|沃尔沃XC60': { model: 'xc60' },
  '沃尔沃|沃尔沃XC60插电式混动': { model: 'xc60' },
  '沃尔沃|沃尔沃XC90': { model: 'xc90' },
  '沃尔沃|沃尔沃XC90插电式混动': { model: 'xc90' },

  // ---- Jaguar ----
  '捷豹|捷豹XEL': { model: 'xe' },
  '捷豹|捷豹XFL': { model: 'xf' }, // у XF нет поколений → пропуск
  '捷豹|捷豹F-PACE': { model: 'f-pace' },
  '捷豹|捷豹E-PACE': { model: 'e-pace' },
  '捷豹|捷豹F-TYPE': { model: 'f-type' },

  // ---- Land Rover ----
  '路虎|揽胜': { model: 'range-rover' },
  '路虎|揽胜新能源': { model: 'range-rover' },
  '路虎|揽胜运动版': { model: 'range-rover-sport' },
  '路虎|揽胜运动版新能源': { model: 'range-rover-sport' },
  '路虎|揽胜星脉': { model: 'range-rover-velar' },
  '路虎|揽胜极光': { model: 'range-rover-evoque' },
  '路虎|揽胜极光新能源': { model: 'range-rover-evoque' },
  '路虎|发现': { model: 'discovery' }, // нет поколений → пропуск
  '路虎|发现运动版': { model: 'discovery-sport' },
  '路虎|发现运动版新能源': { model: 'discovery-sport' },
  '路虎|路虎卫士': { model: 'defender' }, // нет поколений → пропуск

  // ---- MINI ----
  'MINI|MINI': { model: 'hatch' },
  'MINI|MINI JCW': { model: 'hatch' },
  'MINI|电动MINI COOPER': { model: 'hatch' },
  'MINI|电动MINI JCW': { model: 'hatch' },
  'MINI|MINI JCW COUNTRYMAN': { model: 'countryman' },

  // ---- Ferrari ----
  '法拉利|Roma': { model: 'roma' }, // кузов Spider ≠ Coupe → отсечётся валидацией кузова

  // ---- Lamborghini ----
  '兰博基尼|Huracán': { model: 'huracan' },
  '兰博基尼|Urus': { model: 'urus' },
  '兰博基尼|Urus SE': { model: 'urus' },
  '兰博基尼|Revuelto': { model: 'revuelto' },

  // ---- Maserati ----
  '玛莎拉蒂|Ghibli': { model: 'ghibli' },
  '玛莎拉蒂|Levante': { model: 'levante' },
  '玛莎拉蒂|总裁': { model: 'quattroporte' },
  '玛莎拉蒂|GranCabrio': { model: 'grancabrio' },
  '玛莎拉蒂|玛莎拉蒂MC20': { model: 'mc20' },

  // ---- Peugeot ----
  '标致|标致508': { model: '508' },
  '标致|标致5008': { model: '5008', generation: 'P87' },

  // ---- Ford ----
  '福特|Mustang': { model: 'mustang' },
  '福特|探险者': { model: 'explorer' },
  '福特|锐界': { model: 'edge' },
  '福特|锐际': { model: 'kuga' },
  '福特|锐际新能源': { model: 'kuga' },
  '福特|全顺': { model: 'transit' },
  '福特|新世代全顺': { model: 'transit' },
  '福特|E全顺': { model: 'transit' },
  '福特|福特F-150猛禽': { model: 'f-150' },

  // ---- Jeep ----
  'Jeep|大切诺基4xe(进口)': { model: 'grand-cherokee' },
  'Jeep|牧马人': { model: 'wrangler' },
  'Jeep|牧马人新能源': { model: 'wrangler' },
  'Jeep|角斗士': { model: 'gladiator' },

  // ---- Cadillac ----
  '凯迪拉克|凯迪拉克XT5': { model: 'xt5' },

  // ---- Tesla ----
  '特斯拉|Model 3': { model: 'model-3' },
  '特斯拉|Model S': { model: 'model-s' },
  '特斯拉|Model X': { model: 'model-x' },
  '特斯拉|Model Y': { model: 'model-y' },
  '特斯拉|赛博越野旅行车': { model: 'cybertruck' },
};

// ---------------------------------------------------------------------------
// 3. Переводы китайских слов в названиях комплектаций (UI-имена — латиницей).
//    Сначала длинные фразы, потом отдельные слова.
// ---------------------------------------------------------------------------
const NAME_WORDS = [
  // силовые установки / привод
  ['智能电混双擎', 'Hybrid'],
  ['插电式混合动力', 'PHEV'],
  ['插电式电动混合版', 'PHEV'],
  ['智能插电双擎', 'PHEV'],
  ['插电式混动', 'PHEV'],
  ['插电混动', 'PHEV'],
  ['油电混合', 'Hybrid'],
  ['双擎E+', 'PHEV'],
  ['双擎', 'Hybrid'],
  ['增程', 'EREV'],
  ['混动', 'Hybrid'],
  ['纯电动', 'EV'],
  ['纯电', 'EV'],
  ['四轮驱动', 'AWD'],
  ['全轮驱动', 'AWD'],
  ['四驱', 'AWD'],
  ['两驱', '2WD'],
  ['前驱', 'FWD'],
  ['后驱', 'RWD'],
  ['手自一体', 'AT'],
  ['无级变速', 'CVT'],
  ['双离合', 'DCT'],
  ['手动', 'MT'],
  ['自动', 'AT'],
  // исполнения
  ['尊贵版', 'Premium'],
  ['尊贵型', 'Premium'],
  ['豪华版', 'Luxury'],
  ['豪华型', 'Luxury'],
  ['舒适版', 'Comfort'],
  ['舒适型', 'Comfort'],
  ['旗舰版', 'Flagship'],
  ['旗舰型', 'Flagship'],
  ['精英版', 'Elite'],
  ['精英型', 'Elite'],
  ['领先版', 'Leading'],
  ['领先型', 'Leading'],
  ['时尚版', 'Fashion'],
  ['时尚型', 'Fashion'],
  ['运动版', 'Sport'],
  ['运动型', 'Sport'],
  ['运动套装', 'Sport Package'],
  ['豪华套装', 'Luxury Package'],
  ['设计套装', 'Design Package'],
  ['智享版', 'Smart'],
  ['智享型', 'Smart'],
  ['智驾版', 'Smart Drive'],
  ['智尊版', 'Smart Premium'],
  ['至尊版', 'Supreme'],
  ['尊耀版', 'Prestige'],
  ['尊享版', 'Executive'],
  ['尊享型', 'Executive'],
  ['行政版', 'Executive'],
  ['臻享版', 'Prestige'],
  ['铂金版', 'Platinum'],
  ['铂金型', 'Platinum'],
  ['冠军版', 'Champion'],
  ['荣耀版', 'Honor'],
  ['标准版', 'Standard'],
  ['标准型', 'Standard'],
  ['基本型', 'Base'],
  ['基本版', 'Base'],
  ['实用型', 'Utility'],
  ['超值版', 'Value'],
  ['创业型', 'Business'],
  ['智联型', 'Connected'],
  ['智能型', 'Intelligent'],
  ['乐享型', 'Fun'],
  ['悦享型', 'Comfort'],
  ['劲享型', 'Sport'],
  ['典藏版', 'Collector'],
  ['纪念版', 'Anniversary'],
  ['特别版', 'Special Edition'],
  ['限量版', 'Limited'],
  ['加长版', 'Long'],
  ['长续航', 'Long Range'],
  ['高性能', 'Performance'],
  ['科技版', 'Tech'],
  ['智逸', 'Core'],
  ['智远', 'Plus'],
  ['智雅', 'Ultimate'],
  // прочее
  ['改款', ''],
  ['全新', ''],
  ['新款', ''],
  ['进口', ''],
  ['新能源', ''],
  ['四门', '4-door'],
  ['五门', '5-door'],
  ['两厢', 'Hatch'],
  ['三厢', 'Sedan'],
  ['四座', '4-seat'],
  ['五座', '5-seat'],
  ['六座', '6-seat'],
  ['七座', '7-seat'],
  ['八座', '8-seat'],
  ['座', ' seat'],
  ['手动版', 'MT'],
  ['自动版', 'AT'],
  ['版', ''],
  ['型', ''],
  // часто встречающиеся определения исполнений (второй проход)
  ['周年纪念', 'Anniversary'],
  ['周年', 'Anniversary'],
  ['纪念', 'Anniversary'],
  ['敞篷', 'Cabriolet'],
  ['硬顶', 'Coupe'],
  ['软顶', 'Soft-top'],
  ['轿跑SUV', 'Coupe SUV'],
  ['轿跑', 'Coupe'],
  ['超混电驱', 'e-POWER'],
  ['电驱', 'EV'],
  ['动感', 'Dynamic'],
  ['商旅', 'Business'],
  ['经典', 'Classic'],
  ['都市', 'Urban'],
  ['风尚', 'Fashion'],
  ['进取', 'Progressive'],
  ['先锋', 'Pioneer'],
  ['至尊', 'Supreme'],
  ['尊贵', 'Premium'],
  ['豪华', 'Luxury'],
  ['智领', 'Smart Leading'],
  ['众享', 'Edition'],
  ['舒享', 'Comfort'],
  ['奢享', 'Luxury'],
  ['臻选', 'Select'],
  ['焕新', 'Renew'],
  ['经典派', 'Classic'],
  ['艺术家', 'Artist'],
  ['赛车手', 'Racer'],
  ['创始人', 'Founder Edition'],
  ['创世', 'Founder Edition'],
  ['尊荣', 'Prestige'],
  ['尊崇', 'Prestige'],
  ['尊逸', 'Executive'],
  ['尊耀', 'Prestige'],
  ['臻享', 'Prestige'],
  ['智驾', 'Smart Drive'],
  ['智尊', 'Smart Premium'],
  ['赛道', 'Track'],
  ['性能', 'Performance'],
  ['科技', 'Tech'],
  ['驾趣', 'Fun'],
  ['双门', '2-door'],
  ['两门', '2-door'],
  ['长轴', 'Long Wheelbase'],
  ['标轴', 'Standard Wheelbase'],
  ['加长', 'Long'],
  ['汽油', ''],
  ['柴油', ''],
  ['款', ''],
  ['级', ''],
  ['系', ''],
  ['代', 'Gen'],
  ['运动曜夜套装', 'Sport Night Package'],
  ['曜夜套装', 'Night Package'],
  ['后轮驱动', 'RWD'],
  ['前轮驱动', 'FWD'],
  ['四轮', '4WD'],
  ['轿车', 'Sedan'],
  ['多功能商用车', 'Multivan'],
  ['封闭厢车', 'Panel Van'],
  ['中轴中顶', 'MWB High Roof'],
  ['中轴低顶', 'MWB Low Roof'],
  ['短轴中顶', 'SWB High Roof'],
  ['短轴低顶', 'SWB Low Roof'],
  ['长轴高顶', 'LWB High Roof'],
  ['长轴中顶', 'LWB Mid Roof'],
  ['长轴低顶', 'LWB Low Roof'],
  ['罗宾汉', 'Rubicon'],
  ['撒哈拉', 'Sahara'],
  ['黑武士', 'Black Knight'],
  ['极夜黑', 'Black Edition'],
  ['幻夜', 'Night'],
  ['纯净', 'Pure'],
  ['极智', 'Smart'],
  ['暗黑骑士', 'Dark Knight'],
  ['行政', 'Executive'],
  ['盛世', 'Prestige'],
  ['典范', 'Flagship'],
  ['运动', 'Sport'],
  ['时尚', 'Fashion'],
  ['精英', 'Elite'],
  ['旗舰', 'Flagship'],
  ['尊享', 'Executive'],
  ['先锋', 'Pioneer'],
  ['卓越', 'Excellence'],
  ['超越', 'Beyond'],
  ['夺目', 'Striking'],
  ['炫目', 'Dazzling'],
  ['耀目', 'Radiant'],
  ['飞驰', 'Flying Spur'],
  ['飞越', 'Leap'],
  ['龙腾', 'Dragon'],
  ['龙耀', 'Dragon Glory'],
  ['龙祥', 'Dragon Auspice'],
  ['智行', 'Smart Travel'],
  ['智尚', 'Smart Fashion'],
  ['智悦', 'Smart Joy'],
  ['智趣', 'Smart Fun'],
  ['劲悦', 'Sport Joy'],
  ['劲耀', 'Sport Glory'],
  ['劲擎', 'Sport Engine'],
  ['劲尊', 'Sport Premium'],
  ['悍野', 'Wild'],
  ['穿越', 'Cross'],
  ['全能', 'All-round'],
  ['远峰', 'Far Peak'],
  ['巅峰', 'Summit'],
  ['越野', 'Off-road'],
  ['领航', 'Pilot'],
  ['探索家', 'Explorer'],
  ['探险', 'Adventure'],
  ['大探险家', 'Grand Explorer'],
  ['鉴赏家', 'Connoisseur'],
  ['实力', 'Strength'],
  ['尊荣', 'Prestige'],
  ['荣誉', 'Honor'],
  ['真心', 'Sincere'],
  ['专属', 'Exclusive'],
  ['领潮', 'Leading Trend'],
  ['致雅', 'Elegant'],
  ['雅致', 'Elegant'],
  ['探享', 'Explore'],
  ['纵情', 'Passion'],
  ['乐活', 'Lohas'],
  ['光辉', 'Radiant'],
  ['黄金', 'Gold'],
  ['墨金', 'Ink Gold'],
  ['黑金', 'Black Gold'],
  ['星夜', 'Starry Night'],
  ['曜夜', 'Night'],
  ['皓夜', 'Night'],
  ['耀黑', 'Black Shine'],
  ['致雅', 'Elegant'],
  ['匠心', 'Craftsmanship'],
  ['高定', 'Bespoke'],
  ['礼乐', 'Ritual'],
  ['致敬', 'Tribute'],
  ['逐梦', 'Dream'],
  ['星夜', 'Starry Night'],
  ['超混双电机', 'e-POWER Dual Motor'],
  ['包', 'Package'],
  ['套件', 'Package'],
  ['燃速', 'Dynamic'],
  ['检', ''],
  ['修', ''],
  ['国', ''],
  ['年传奇', 'Year Legend'],
  ['列', ''],
  ['车', ''],
  ['距', ''],
  ['全', ''],
  ['超', ''],
  ['包', 'Package'],
  ['大屏', 'Big Screen'],
  ['标配', 'Standard'],
  ['舒适', 'Comfort'],
  ['豪华', 'Luxury'],
  ['运动', 'Sport'],
  ['改款二', ''],
  ['改款三', ''],
];

// ---------------------------------------------------------------------------
// 4. CSV / парсинг датасета
// ---------------------------------------------------------------------------
function parseCsvRows(text) {
  const rows = [];
  let cur = [];
  let field = '';
  let inQuotes = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += c;
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      cur.push(field);
      field = '';
    } else if (c === '\n') {
      cur.push(field);
      rows.push(cur);
      cur = [];
      field = '';
    } else if (c === '\r') {
      // skip
    } else field += c;
  }
  if (field.length > 0 || cur.length > 0) {
    cur.push(field);
    rows.push(cur);
  }
  return rows;
}

function parseCatalogCsv(text) {
  const rows = parseCsvRows(text);
  const header = rows.shift().map((h) => h.trim());
  return rows
    .filter((r) => r.some((x) => x !== ''))
    .map((r) => {
      const obj = {};
      header.forEach((h, i) => {
        obj[h] = (r[i] ?? '').trim();
      });
      return obj;
    });
}

const FEATURES = {
  names: ['车型名称'],
  year: ['上市时间', '年款'],
  volume: ['排量(L)'],
  volumeMl: ['排量(mL)'],
  kw: ['最大功率(kW)_y', '最大功率(kW)_x', '最大功率(kW)'],
  engine: ['发动机'],
  motorKw: ['电动机总功率(kW)'],
  fuel: ['能源类型_x', '能源类型_y', '能源类型'],
  trans: ['变速箱类型', '变速箱'],
  drive: ['驱动方式'],
  body: ['车身结构_y', '车身结构_x'],
  grade: ['级别'],
};

function pickFeatures(feats, keys, count) {
  for (const key of keys) {
    const values = feats.get(key);
    if (values && values.some((v) => v !== '')) {
      const out = values.slice(0, count);
      while (out.length < count) out.push('');
      return out;
    }
  }
  return new Array(count).fill('');
}

function parseAutoHomeFile(filePath) {
  const rows = parseCsvRows(fs.readFileSync(filePath, 'utf8'));
  if (rows.length < 2) return [];
  const count = rows[0].length - 1;
  const feats = new Map();
  for (const row of rows.slice(1)) {
    if (row[0]) feats.set(row[0], row.slice(1));
  }
  const names = pickFeatures(feats, FEATURES.names, count);
  const years = pickFeatures(feats, FEATURES.year, count);
  const kws = pickFeatures(feats, FEATURES.kw, count);
  const engines = pickFeatures(feats, FEATURES.engine, count);
  const volumes = pickFeatures(feats, FEATURES.volume, count);
  const volumeMls = pickFeatures(feats, FEATURES.volumeMl, count);
  const motors = pickFeatures(feats, FEATURES.motorKw, count);
  const fuels = pickFeatures(feats, FEATURES.fuel, count);
  const trans = pickFeatures(feats, FEATURES.trans, count);
  const drives = pickFeatures(feats, FEATURES.drive, count);
  const bodies = pickFeatures(feats, FEATURES.body, count);
  const grades = pickFeatures(feats, FEATURES.grade, count);

  const out = [];
  for (let i = 0; i < count; i++) {
    const rawName = (names[i] || '').trim();
    if (!rawName) continue;
    let year = 0;
    const nameYear = rawName.match(/(20\d{2})/);
    const listedYear = (years[i] || '').match(/(20\d{2})/);
    if (nameYear) year = Number(nameYear[1]);
    else if (listedYear) year = Number(listedYear[1]);

    const engine = (engines[i] || '').trim();
    const kw = Number((kws[i] || '').trim());
    const motorKw = Number((motors[i] || '').trim());
    let power = 0;
    const hpMatch = engine.match(/(\d+)\s*马力/);
    if (hpMatch) power = Number(hpMatch[1]);
    else if (Number.isFinite(kw) && kw > 0) power = Math.round(kw * 1.35962);
    else if (Number.isFinite(motorKw) && motorKw > 0) power = Math.round(motorKw * 1.35962);

    let volume = null;
    const volMatch = engine.match(/(\d\.\d)/);
    const volumeCell = Number((volumes[i] || '').trim());
    const volumeMlCell = Number((volumeMls[i] || '').trim());
    if (volMatch) volume = Number(volMatch[1]);
    else if (Number.isFinite(volumeCell) && volumeCell > 0) volume = volumeCell;
    else if (Number.isFinite(volumeMlCell) && volumeMlCell > 0) volume = Math.round(volumeMlCell / 100) / 10;

    const fuelRaw = (fuels[i] || '') + ' ' + engine;
    const fuelCell = fuels[i] || '';
    let fuelType = 'PETROL';
    if (/氢气|氢燃料/.test(fuelRaw)) fuelType = 'ELECTRIC';
    else if (/纯电|纯电动|电动/.test(fuelRaw)) fuelType = 'ELECTRIC';
    else if (/柴油/.test(fuelRaw)) fuelType = 'DIESEL';
    else if (/插电|增程|油电|混动/.test(fuelRaw)) fuelType = 'HYBRID';
    if (
      fuelType === 'PETROL' &&
      !engine &&
      volume === null &&
      Number.isFinite(motorKw) &&
      motorKw > 0 &&
      !/汽油|柴油/.test(fuelCell)
    ) {
      fuelType = 'ELECTRIC';
    }

    const transRaw = (trans[i] || '').trim();
    let transmission = 'AUTOMATIC';
    if (/手动/.test(transRaw)) transmission = 'MANUAL';
    else if (/无级|CVT|E-CVT/i.test(transRaw)) transmission = 'CVT';
    else if (/双离合|DCT/i.test(transRaw)) transmission = 'ROBOT';

    const driveRaw = (drives[i] || '').trim();
    const driveHaystack = rawName + ' ' + driveRaw;
    let drive = null;
    if (/四驱|全轮驱动|4MATIC|quattro|xDrive|4WD|AWD/i.test(driveHaystack)) drive = 'AWD';
    else if (/后驱|后轮驱动|RWD/i.test(driveHaystack)) drive = 'RWD';
    else if (/两驱|前驱|前轮驱动|sDrive|FWD/i.test(driveHaystack)) drive = 'FWD';

    const bodyRaw = (bodies[i] || grades[i] || '').trim();
    out.push({
      rawName,
      year,
      power: power > 0 ? power : null,
      volume,
      fuelType,
      transmission,
      drive,
      bodyRaw,
      bodyType: mapBodyType(bodyRaw),
      engine,
      transRaw,
    });
  }
  return out;
}

function mapBodyType(raw) {
  if (!raw) return null;
  if (/皮卡/.test(raw)) return 'PICKUP';
  if (/敞篷/.test(raw)) return 'CABRIO';
  if (/跑车/.test(raw)) return 'COUPE';
  if (/旅行/.test(raw)) return 'WAGON';
  if (/MPV/i.test(raw)) return 'MINIVAN';
  if (/SUV/i.test(raw)) return 'SUV';
  if (/三厢/.test(raw)) return 'SEDAN';
  if (/掀背/.test(raw)) return 'LIFTBACK';
  if (/两厢/.test(raw)) return 'HATCHBACK';
  if (/客车/.test(raw)) return 'MINIVAN';
  if (/货车|卡车/.test(raw)) return null;
  if (/跨界/.test(raw)) return 'CROSSOVER';
  if (/微型车|小型车/.test(raw)) return 'HATCHBACK';
  return null;
}

const BODY_COMPAT = {
  SEDAN: ['SEDAN', 'LIMO'],
  LIMO: ['LIMO', 'SEDAN'],
  HATCHBACK: ['HATCHBACK', 'LIFTBACK'],
  LIFTBACK: ['LIFTBACK', 'HATCHBACK'],
  WAGON: ['WAGON'],
  SUV: ['SUV', 'CROSSOVER'],
  CROSSOVER: ['CROSSOVER', 'SUV'],
  COUPE: ['COUPE'],
  CABRIO: ['CABRIO'],
  MINIVAN: ['MINIVAN'],
  PICKUP: ['PICKUP'],
};

function isBodyCompatible(modelBodies, trimBody) {
  if (!trimBody) return false;
  const allowed = BODY_COMPAT[trimBody] || [];
  return modelBodies.some((b) => allowed.includes(b));
}

// ---------------------------------------------------------------------------
// 5. Чистка названий комплектаций
// ---------------------------------------------------------------------------
const residualChinese = new Map();

function translateWords(input) {
  let s = input;
  for (const [zh, en] of NAME_WORDS) {
    if (zh && s.includes(zh)) s = s.split(zh).join(' ' + en + ' ');
  }
  return s;
}

function removeResidualChinese(input) {
  return input.replace(/[\u4e00-\u9fff]+/g, (match) => {
    residualChinese.set(match, (residualChinese.get(match) || 0) + 1);
    return ' ';
  });
}

function tidyName(input) {
  return input
    .replace(/[()（）【】「」\[\]]/g, ' ')
    .replace(/[·•、,，/／|]+/g, ' ')
    .replace(/20\d{2}\s*年?\s*款?/g, ' ')
    .replace(/^L\s+(?=[0-9])/, ' ')
    .replace(/\b(PHEV|Hybrid|EV)\b(?:\s+\1\b)+/g, '$1')
    .replace(/\b(AT|MT|CVT|AWD|2WD|2-door|4-door)\b(?:\s+\1\b)+/g, '$1')
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—]+|[\s\-–—]+$/g, '')
    .trim();
}

function cleanTrimName(rawName, prefix, seriesRaw) {
  let s = rawName.replace(/\uFEFF/g, '').trim();
  const seriesVariants = [
    seriesRaw,
    seriesRaw.replace(/[（(]进口[）)]/g, ''),
    seriesRaw.replace(/新能源$/, ''),
    seriesRaw.replace(/插电式混动$/, ''),
    seriesRaw.replace(/双擎E\+$/, ''),
    seriesRaw.replace(/增程$/, ''),
  ]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const stripVariants = [prefix, ...seriesVariants]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (const variant of stripVariants) {
      if (variant && s.startsWith(variant)) {
        s = s.slice(variant.length).trim();
        changed = true;
      }
    }
    const beforeYear = s;
    s = s.replace(/^\s*20\d{2}\s*款/, '');
    s = s.replace(/^\s*(改款[一二三]?|全新|新款)\s*/, '');
    if (s !== beforeYear) changed = true;
    if (!changed) break;
  }
  s = translateWords(s);
  s = removeResidualChinese(s);
  s = tidyName(s);
  return s;
}

// ---------------------------------------------------------------------------
// 6. Поколения
// ---------------------------------------------------------------------------
function resolveGeneration(generations, year, override) {
  if (!generations.length) return { reason: 'no-generations' };
  if (!year) return { reason: 'no-year' };
  if (override) {
    const forced = generations.find((g) => g.name === override);
    if (forced) return { generation: forced };
  }
  const containing = generations.filter(
    (g) => year >= g.yearStart && (g.yearEnd === null || year <= g.yearEnd),
  );
  if (containing.length) {
    const newest = containing.reduce((a, b) => (a.yearStart >= b.yearStart ? a : b));
    return { generation: newest };
  }
  const before = generations
    .filter((g) => g.yearStart <= year)
    .sort((a, b) => b.yearStart - a.yearStart);
  if (before.length) {
    const candidate = before[0];
    const end = candidate.yearEnd ?? Infinity;
    if (year > end && year - end > GEN_TOLERANCE_YEARS) {
      return { reason: 'year-outside-generations' };
    }
    return { generation: candidate };
  }
  const earliest = [...generations].sort((a, b) => a.yearStart - b.yearStart)[0];
  if (earliest.yearStart - year > 1) return { reason: 'year-before-generations' };
  return { generation: earliest };
}

// ---------------------------------------------------------------------------
// 7. Матчинг файлов датасета к моделям
// ---------------------------------------------------------------------------
function normalizeToken(input) {
  return String(input || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function autoMatchByTokens(raw, ourModels) {
  const ascii = raw
    .replace(/[（(][^）)]*[）)]/g, ' ')
    .replace(/[\u4e00-\u9fff]/g, ' ')
    .trim();
  const norm = normalizeToken(ascii);
  if (!norm || norm.length < 2) return null;
  const candidates = ourModels.filter((m) => {
    const modelNorm = normalizeToken(m.name);
    const slugNorm = normalizeToken(m.slug);
    return modelNorm === norm || slugNorm === norm;
  });
  if (candidates.length === 1) return { model: candidates[0].slug, via: 'tokens' };
  return null;
}

function findAllAutoHomePrefixes() {
  const dir = path.join(CACHE_DIR, 'data');
  const prefixes = new Set();
  if (!fs.existsSync(dir)) return prefixes;
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.csv')) continue;
    const idx = file.indexOf('_');
    if (idx < 0) continue;
    prefixes.add(file.slice(0, idx));
  }
  return prefixes;
}

const FOREIGN_PREFIX_ALLOW = new Set([
  '一汽',
  '上汽',
  '广汽',
  '东风',
  '北京',
  '长安',
  '奇瑞',
  '吉利',
  '江淮',
  '江铃',
  '五菱',
  '上喆',
]);

function detectForeignBrand(trimNames, ourPrefixes, allPrefixes) {
  const variants = [];
  for (const p of allPrefixes) {
    if (ourPrefixes.includes(p) || FOREIGN_PREFIX_ALLOW.has(p)) continue;
    const candidateVariants = [p];
    if (p.endsWith('汽车')) candidateVariants.push(p.slice(0, -2));
    if (p.endsWith('新能源')) candidateVariants.push(p.slice(0, -3));
    for (const v of candidateVariants) {
      if (v.length >= 2 && !FOREIGN_PREFIX_ALLOW.has(v)) variants.push(v);
    }
  }
  variants.sort((a, b) => b.length - a.length);
  const counts = new Map();
  let checked = 0;
  for (const name of trimNames) {
    checked++;
    for (const v of variants) {
      if (v.length >= 2 && name.startsWith(v)) {
        counts.set(v, (counts.get(v) || 0) + 1);
        break;
      }
    }
  }
  if (checked === 0) return null;
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const top = sorted[0];
  if (!top) return null;
  const variant = top[0];
  const hits = top[1];
  return hits / checked >= 0.5 ? variant : null;
}

// ---------------------------------------------------------------------------
// 8. Сборка датасета
// ---------------------------------------------------------------------------
function loadCatalog() {
  const models = parseCatalogCsv(fs.readFileSync(path.join(DATA_DIR, 'models.csv'), 'utf8'));
  const generations = parseCatalogCsv(fs.readFileSync(path.join(DATA_DIR, 'generations.csv'), 'utf8'));
  const gensByModel = new Map();
  for (const g of generations) {
    const key = g.brand_slug + '/' + g.model_slug;
    if (!gensByModel.has(key)) gensByModel.set(key, []);
    gensByModel.get(key).push({
      name: g.name,
      yearStart: Number(g.year_start),
      yearEnd: g.year_end ? Number(g.year_end) : null,
    });
  }
  const modelsByBrand = new Map();
  for (const m of models) {
    if (!modelsByBrand.has(m.brand_slug)) modelsByBrand.set(m.brand_slug, []);
    modelsByBrand.get(m.brand_slug).push(m);
  }
  return { models, gensByModel, modelsByBrand };
}

function readDatasetCommit() {
  try {
    return execFileSync('git', ['-C', CACHE_DIR, 'rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

function bump(map, key) {
  map.set(key, (map.get(key) || 0) + 1);
}

const DRIVE_DEFAULT_BY_MODEL = {
  'bmw/1-series': 'RWD',
  'bmw/2-series': 'RWD',
  'bmw/3-series': 'RWD',
  'bmw/4-series': 'RWD',
  'bmw/5-series': 'RWD',
  'bmw/6-series': 'RWD',
  'bmw/7-series': 'RWD',
  'bmw/8-series': 'RWD',
  'bmw/x1': 'FWD',
  'bmw/x2': 'FWD',
  'bmw/x3': 'AWD',
  'bmw/x4': 'AWD',
  'bmw/x5': 'AWD',
  'bmw/x6': 'AWD',
  'bmw/x7': 'AWD',
  'bmw/z4': 'RWD',
  'bmw/m3': 'RWD',
  'bmw/m5': 'AWD',
  'mercedes-benz/c-class': 'RWD',
  'mercedes-benz/e-class': 'RWD',
  'mercedes-benz/s-class': 'RWD',
  'mercedes-benz/cls': 'RWD',
  'mercedes-benz/cla': 'FWD',
  'mercedes-benz/a-class': 'FWD',
  'mercedes-benz/b-class': 'FWD',
  'mercedes-benz/gla': 'FWD',
  'mercedes-benz/glb': 'FWD',
  'mercedes-benz/glc': 'AWD',
  'mercedes-benz/gle': 'AWD',
  'mercedes-benz/gls': 'AWD',
  'mercedes-benz/g-class': 'AWD',
  'mercedes-benz/v-class': 'RWD',
  'mercedes-benz/sl': 'RWD',
  'mercedes-benz/eqs': 'RWD',
  'toyota/supra': 'RWD',
  'toyota/crown': 'RWD',
  'toyota/land-cruiser-prado': 'AWD',
  'toyota/highlander': 'AWD',
  'toyota/alphard': 'FWD',
  'subaru/forester': 'AWD',
  'subaru/outback': 'AWD',
  'subaru/xv': 'AWD',
  'subaru/impreza': 'AWD',
  'subaru/legacy': 'AWD',
  'subaru/wrx': 'AWD',
  'subaru/brz': 'RWD',
  'infiniti/q50': 'RWD',
  'infiniti/qx80': 'AWD',
  'lexus/lx': 'AWD',
  'lexus/gx': 'AWD',
  'lexus/ls': 'RWD',
  'lexus/is': 'RWD',
  'lexus/rc': 'RWD',
  'isuzu/d-max': 'AWD',
  'isuzu/mu-x': 'AWD',
  'land-rover/range-rover': 'AWD',
  'land-rover/range-rover-sport': 'AWD',
  'land-rover/range-rover-velar': 'AWD',
  'land-rover/range-rover-evoque': 'AWD',
  'land-rover/discovery-sport': 'AWD',
  'jeep/grand-cherokee': 'AWD',
  'jeep/wrangler': 'AWD',
  'jeep/gladiator': 'AWD',
  'ford/explorer': 'AWD',
  'ford/f-150': 'AWD',
  'ford/mustang': 'RWD',
  'ford/transit': 'FWD',
  'lamborghini/huracan': 'AWD',
  'lamborghini/urus': 'AWD',
  'lamborghini/revuelto': 'AWD',
  'maserati/ghibli': 'RWD',
  'maserati/levante': 'AWD',
  'maserati/quattroporte': 'RWD',
  'maserati/grancabrio': 'RWD',
  'maserati/mc20': 'RWD',
  'porsche/cayenne': 'AWD',
  'porsche/macan': 'AWD',
  'porsche/panamera': 'AWD',
  'porsche/taycan': 'AWD',
  'peugeot/508': 'FWD',
  'peugeot/5008': 'FWD',
  'cadillac/xt5': 'AWD',
  'volkswagen/touareg': 'AWD',
  'volkswagen/teramont': 'AWD',
  'volvo/xc60': 'AWD',
  'volvo/xc90': 'AWD',
  'toyota/land-cruiser': 'AWD',
  'toyota/fortuner': 'AWD',
  // уточнения по китайским версиям (привод в датасете не заполнен)
  'volkswagen/id4': 'RWD', // MEB одномоторные ID.4 — задний привод
  'genesis/g90': 'AWD',
  'genesis/gv70': 'AWD',
  'genesis/gv80': 'AWD',
  'mercedes-benz/amg-gt': 'AWD',
  'mini/countryman': 'AWD',
  'porsche/panamera': 'RWD', // базовая Panamera — задний привод, AWD у 4/4S/Turbo/GTS
};

// Правила привода по названию комплектации — применяются до дефолта модели.
const DRIVE_NAME_RULES = {
  'porsche/panamera': [[/\b4S?\b|Turbo|GTS/, 'AWD']],
};

function resolveDrive(trim, modelKey) {
  if (trim.drive) return trim.drive;
  const rules = DRIVE_NAME_RULES[modelKey] || [];
  for (const [pattern, drive] of rules) {
    if (pattern.test(trim.rawName)) return drive;
  }
  return DRIVE_DEFAULT_BY_MODEL[modelKey] || 'FWD';
}

function buildTrimName(baseName, trim, seenCount) {
  let name = baseName;
  if (!name || normalizeToken(name).length < 2) {
    const parts = [];
    if (trim.volume) parts.push(String(trim.volume) + 'L');
    if (trim.power) parts.push(String(trim.power) + 'hp');
    if (!parts.length && trim.fuelType === 'ELECTRIC') parts.push('EV');
    name = parts.join(' ');
  }
  if (!name) name = 'Trim ' + trim.year;
  if (seenCount) name = trim.year + ' ' + name;
  return name.slice(0, 80).trim();
}

function buildDataset(options) {
  const opts = options || {};
  const catalog = loadCatalog();
  const allPrefixes = findAllAutoHomePrefixes();
  if (allPrefixes.size === 0) {
    throw new Error(
      'Датасет не найден в ' + CACHE_DIR + '. Сначала запусти: node scripts/fetch-autohome-trims.mjs --download',
    );
  }
  const dataDir = path.join(CACHE_DIR, 'data');
  const files = fs.readdirSync(dataDir).filter((f) => f.endsWith('.csv'));

  const result = {
    source: {
      name: 'swoiow/autohome',
      url: 'https://github.com/swoiow/autohome',
      license: DATASET_LICENSE,
      datasetCommit: readDatasetCommit(),
      generatedAt: new Date().toISOString(),
      matching: 'curated-model-map + latin-token fallback; validated by brand, model years, body type',
      parser: 'packages/db/scripts/fetch-autohome-trims.mjs',
    },
    stats: {},
    models: [],
  };

  const unmatched = [];
  const skippedTrims = new Map();
  const mapWarnings = [];

  for (const [key, entry] of Object.entries(MODEL_MAP)) {
    const parts = key.split('|');
    const prefix = parts[0];
    const brandSlug = Object.entries(BRAND_PREFIXES).find((pair) => pair[1].includes(prefix))?.[0];
    if (!brandSlug) {
      mapWarnings.push('MODEL_MAP: префикс «' + prefix + '» не привязан к бренду');
      continue;
    }
    const model = (catalog.modelsByBrand.get(brandSlug) || []).find((m) => m.slug === entry.model);
    if (!model) {
      mapWarnings.push('MODEL_MAP: «' + key + '» → модель ' + brandSlug + '/' + entry.model + ' не найдена в models.csv');
      continue;
    }
    if (entry.generation) {
      const gens = catalog.gensByModel.get(brandSlug + '/' + entry.model) || [];
      if (!gens.some((g) => g.name === entry.generation)) {
        mapWarnings.push(
          'MODEL_MAP: «' + key + '» → поколение ' + entry.generation + ' не найдено (' + brandSlug + '/' + entry.model + ')',
        );
      }
    }
  }

  const fileEntries = files
    .map((file) => {
      const idx = file.indexOf('_');
      if (idx < 0) return null;
      return { file: file, prefix: file.slice(0, idx), raw: file.slice(idx + 1, -4) };
    })
    .filter(Boolean);

  const coveredModels = new Map();
  let filesForOurBrands = 0;

  for (const entry of fileEntries) {
    const file = entry.file;
    const prefix = entry.prefix;
    const raw = entry.raw;
    const brandSlug = Object.entries(BRAND_PREFIXES).find((pair) => pair[1].includes(prefix))?.[0];
    if (!brandSlug) continue;
    filesForOurBrands++;
    const filePath = path.join(dataDir, file);
    const trims = parseAutoHomeFile(filePath);
    if (!trims.length) {
      unmatched.push({ file: file, prefix: prefix, raw: raw, reason: 'empty-file' });
      continue;
    }
    const trimNames = trims.map((t) => t.rawName);
    const mapKey = prefix + '|' + raw;
    let modelEntry = MODEL_MAP[mapKey];
    if (!modelEntry) {
      const auto = autoMatchByTokens(raw, catalog.modelsByBrand.get(brandSlug) || []);
      if (auto) modelEntry = auto;
    }
    if (!modelEntry) {
      unmatched.push({ file: file, prefix: prefix, raw: raw, reason: 'no-model-in-dictionary', trims: trims.length });
      continue;
    }
    const model = (catalog.modelsByBrand.get(brandSlug) || []).find((m) => m.slug === modelEntry.model);
    if (!model) {
      unmatched.push({ file: file, prefix: prefix, raw: raw, reason: 'model-not-in-catalog', trims: trims.length });
      continue;
    }
    const ourPrefixes = BRAND_PREFIXES[brandSlug] || [];
    const foreign = detectForeignBrand(trimNames, ourPrefixes, allPrefixes);
    if (foreign) {
      unmatched.push({
        file: file,
        prefix: prefix,
        raw: raw,
        reason: 'foreign-brand-in-trims:' + foreign,
        trims: trims.length,
      });
      continue;
    }
    const rawCore = raw.replace(/[（(][^）)]*[）)]/g, '').trim();
    const hasChineseCore = /[\u4e00-\u9fff]/.test(rawCore);
    if (hasChineseCore) {
      const hits = trims.filter((t) => t.rawName.includes(rawCore) || t.rawName.includes(prefix)).length;
      if (hits / trims.length < 0.5) {
        unmatched.push({ file: file, prefix: prefix, raw: raw, reason: 'series-name-mismatch', trims: trims.length });
        continue;
      }
    }

    const modelKey = brandSlug + '/' + model.slug;
    const modelYearStart = Number(model.year_start) || 0;
    const modelYearEnd = model.year_end ? Number(model.year_end) : CURRENT_YEAR + 1;
    const modelBodies = model.body_types_csv.split(/\s*\|\s*/).filter(Boolean);
    const generations = catalog.gensByModel.get(modelKey) || [];

    const usableYears = trims.map((t) => t.year).filter(Boolean);
    const hasYearOverlap = usableYears.some((y) => y >= modelYearStart && y <= modelYearEnd);
    if (!hasYearOverlap) {
      const range = usableYears.length ? Math.min(...usableYears) + '-' + Math.max(...usableYears) : 'n/a';
      unmatched.push({
        file: file,
        prefix: prefix,
        raw: raw,
        reason: 'year-outside-model:' + range + ' vs ' + modelYearStart + '-' + (model.year_end || 'now'),
        trims: trims.length,
      });
      continue;
    }
    const effectiveBody = (trim) => modelEntry.bodyOverride || trim.bodyType;
    if (!modelBodies.some((b) => trims.some((t) => isBodyCompatible([b], effectiveBody(t))))) {
      const bodyList = [...new Set(trims.map((t) => t.bodyType || 'unknown'))].join('/');
      unmatched.push({
        file: file,
        prefix: prefix,
        raw: raw,
        reason: 'body-mismatch:' + bodyList + ' vs ' + modelBodies.join('|'),
        trims: trims.length,
      });
      continue;
    }
    if (!generations.length) {
      unmatched.push({ file: file, prefix: prefix, raw: raw, reason: 'no-generations-in-catalog', trims: trims.length });
      continue;
    }

    let covered = coveredModels.get(modelKey);
    if (!covered) {
      covered = {
        brandSlug: brandSlug,
        modelSlug: model.slug,
        modelName: model.name,
        trims: [],
        sources: [],
      };
      coveredModels.set(modelKey, covered);
    }
    covered.sources.push(file);

    for (const trim of trims) {
      if (!trim.year) {
        bump(skippedTrims, 'no-year');
        continue;
      }
      if (trim.year < modelYearStart || trim.year > modelYearEnd) {
        bump(skippedTrims, 'year-outside-model');
        continue;
      }
      const trimBody = effectiveBody(trim);
      if (!trimBody) {
        bump(skippedTrims, 'body-unknown');
        continue;
      }
      if (!isBodyCompatible(modelBodies, trimBody)) {
        bump(skippedTrims, 'body-incompatible');
        continue;
      }
      const resolved = resolveGeneration(generations, trim.year, modelEntry.generation);
      if (!resolved.generation) {
        bump(skippedTrims, resolved.reason || 'generation-unresolved');
        continue;
      }
      const trimmedName = cleanTrimName(trim.rawName, prefix, raw);
      covered.trims.push({
        generationName: resolved.generation.name,
        name: trimmedName,
        enginePower: trim.power,
        engineVolume: trim.volume,
        fuelType: trim.fuelType,
        transmission: trim.transmission,
        drive: resolveDrive(trim, modelKey),
        year: trim.year,
      });
    }
  }

  const modelsOut = [];
  for (const item of coveredModels.values()) {
    const seen = new Map();
    const finalTrims = [];
    for (const trim of item.trims) {
      let name = buildTrimName(trim.name, trim, 0);
      trim.name = name;
      const normKey = trim.generationName + '|' + normalizeToken(trim.name);
      if (seen.has(normKey)) {
        const duplicate = seen.get(normKey);
        if (
          duplicate.enginePower === trim.enginePower &&
          duplicate.engineVolume === trim.engineVolume &&
          duplicate.fuelType === trim.fuelType &&
          duplicate.transmission === trim.transmission
        ) {
          bump(skippedTrims, 'duplicate-trim');
          continue;
        }
        let candidate = (trim.year + ' ' + trim.name).trim();
        let suffix = 2;
        while (seen.has(trim.generationName + '|' + normalizeToken(candidate))) {
          candidate = trim.year + ' ' + trim.name + ' #' + suffix;
          suffix++;
        }
        trim.name = candidate;
        name = candidate;
      }
      seen.set(trim.generationName + '|' + normalizeToken(name), trim);
      finalTrims.push(trim);
    }
    if (!finalTrims.length) continue;
    modelsOut.push({
      brandSlug: item.brandSlug,
      modelSlug: item.modelSlug,
      modelName: item.modelName,
      sources: [...new Set(item.sources)].sort(),
      trims: finalTrims.sort(
        (a, b) =>
          a.generationName.localeCompare(b.generationName) ||
          (a.year || 0) - (b.year || 0) ||
          a.name.localeCompare(b.name),
      ),
    });
  }
  modelsOut.sort(
    (a, b) => a.brandSlug.localeCompare(b.brandSlug) || a.modelSlug.localeCompare(b.modelSlug),
  );

  result.models = modelsOut;
  result.mapWarnings = mapWarnings;

  const byBrand = new Map();
  let totalTrims = 0;
  const fuelCounts = {};
  for (const item of modelsOut) {
    totalTrims += item.trims.length;
    if (!byBrand.has(item.brandSlug)) {
      byBrand.set(item.brandSlug, { models: 0, trims: 0, sources: new Set() });
    }
    const b = byBrand.get(item.brandSlug);
    b.models++;
    b.trims += item.trims.length;
    for (const s of item.sources) b.sources.add(s);
    for (const t of item.trims) {
      fuelCounts[t.fuelType] = (fuelCounts[t.fuelType] || 0) + 1;
    }
  }
  const ourModelsByBrand = new Map();
  for (const [brandSlug, list] of catalog.modelsByBrand) {
    if (!BRAND_PREFIXES[brandSlug]) continue;
    ourModelsByBrand.set(
      brandSlug,
      list.map((m) => m.slug),
    );
  }
  const coveredSet = new Set(modelsOut.map((m) => m.brandSlug + '/' + m.modelSlug));
  const uncovered = [];
  for (const [brandSlug, slugs] of ourModelsByBrand) {
    for (const slug of slugs) {
      if (!coveredSet.has(brandSlug + '/' + slug)) {
        uncovered.push({ brandSlug: brandSlug, modelSlug: slug });
      }
    }
  }

  const countryByBrand = {
    toyota: 'JP', honda: 'JP', nissan: 'JP', mazda: 'JP', mitsubishi: 'JP', suzuki: 'JP',
    subaru: 'JP', lexus: 'JP', infiniti: 'JP', isuzu: 'JP', hyundai: 'KR', kia: 'KR',
    genesis: 'KR', bmw: 'DE', 'mercedes-benz': 'DE', audi: 'DE', volkswagen: 'DE',
    porsche: 'DE', opel: 'DE', skoda: 'CZ', volvo: 'SE', jaguar: 'GB', 'land-rover': 'GB',
    mini: 'GB', fiat: 'IT', ferrari: 'IT', lamborghini: 'IT', maserati: 'IT', renault: 'FR',
    peugeot: 'FR', citroen: 'FR', ford: 'US', chevrolet: 'US', jeep: 'US', cadillac: 'US',
    tesla: 'US', lada: 'RU', uaz: 'RU', gaz: 'RU', moskvich: 'RU', aurus: 'RU',
  };

  result.stats = {
    datasetFilesTotal: files.length,
    datasetFilesForOurBrands: filesForOurBrands,
    filesMatched: [...new Set(modelsOut.flatMap((m) => m.sources))].length,
    brandsCovered: byBrand.size,
    modelsCovered: modelsOut.length,
    trimsTotal: totalTrims,
    trimsSkipped: Object.fromEntries([...skippedTrims.entries()].sort((a, b) => b[1] - a[1])),
    fuelCounts: fuelCounts,
    byBrand: [...byBrand.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map((pair) => ({
        brandSlug: pair[0],
        country: countryByBrand[pair[0]] || '?',
        models: pair[1].models,
        trims: pair[1].trims,
        sources: [...pair[1].sources].sort(),
      })),
    uncoveredModels: uncovered.sort((a, b) => a.brandSlug.localeCompare(b.brandSlug)),
    unmatched: unmatched,
    residualChineseWords: [...residualChinese.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 200)
      .map((pair) => ({ word: pair[0], count: pair[1] })),
  };

  if (opts.write !== false) {
    fs.writeFileSync(OUT_JSON, JSON.stringify(result, null, 1) + '\n', 'utf8');
    fs.writeFileSync(REPORT_JSON, JSON.stringify({ generatedAt: result.source.generatedAt, stats: result.stats }, null, 1) + '\n', 'utf8');
    fs.writeFileSync(REPORT_TXT, formatReport(result), 'utf8');
  }
  return result;
}

function formatReport(result) {
  const s = result.stats;
  const lines = [];
  lines.push('== AutoHome trims for non-Chinese brands ==');
  lines.push('generated: ' + result.source.generatedAt);
  lines.push('dataset commit: ' + result.source.datasetCommit);
  lines.push('');
  lines.push('files parsed (our brands): ' + s.datasetFilesForOurBrands);
  lines.push('files matched to models: ' + s.filesMatched);
  lines.push('brands covered: ' + s.brandsCovered);
  lines.push('models covered: ' + s.modelsCovered);
  lines.push('trims total: ' + s.trimsTotal);
  lines.push('fuel: ' + JSON.stringify(s.fuelCounts));
  lines.push('skipped trims: ' + JSON.stringify(s.trimsSkipped));
  lines.push('');
  lines.push('-- by brand --');
  for (const b of s.byBrand) {
    lines.push(b.brandSlug + ' (' + b.country + '): models=' + b.models + ' trims=' + b.trims + ' files=' + b.sources.length);
  }
  lines.push('');
  lines.push('-- unmatched dataset series (' + s.unmatched.length + ') --');
  for (const u of s.unmatched) {
    lines.push(u.prefix + '_' + u.raw + ': ' + u.reason + (u.trims ? ' (trims=' + u.trims + ')' : ''));
  }
  lines.push('');
  lines.push('-- our models without trims (' + s.uncoveredModels.length + ') --');
  lines.push(s.uncoveredModels.map((m) => m.brandSlug + '/' + m.modelSlug).join(', '));
  lines.push('');
  lines.push('-- residual chinese words (top 80) --');
  lines.push(s.residualChineseWords.map((w) => w.word + ':' + w.count).join(' '));
  lines.push('');
  lines.push('-- map warnings --');
  lines.push((result.mapWarnings || []).join('\n') || 'none');
  return lines.join('\n') + '\n';
}

// ---------------------------------------------------------------------------
// 9. Скачивание датасета
// ---------------------------------------------------------------------------
function downloadDataset() {
  fs.mkdirSync(path.dirname(CACHE_DIR), { recursive: true });
  if (fs.existsSync(path.join(CACHE_DIR, 'data'))) {
    console.log('[autohome] датасет уже есть: ' + CACHE_DIR + ' (обновляю)');
    try {
      execFileSync('git', ['-C', CACHE_DIR, 'fetch', '--depth', '1', 'origin'], { stdio: 'inherit' });
      execFileSync('git', ['-C', CACHE_DIR, 'reset', '--hard', 'FETCH_HEAD'], { stdio: 'inherit' });
    } catch (error) {
      console.warn('[autohome] не удалось обновить кэш, использую существующий:', String(error));
    }
    console.log('[autohome] commit: ' + readDatasetCommit());
    return;
  }
  console.log('[autohome] клонирую ' + DATASET_URL + ' → ' + CACHE_DIR);
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  execFileSync('git', ['clone', '--depth', '1', DATASET_URL, CACHE_DIR], { stdio: 'inherit' });
  console.log('[autohome] commit: ' + readDatasetCommit());
}

// ---------------------------------------------------------------------------
// 10. Импорт в БД
// ---------------------------------------------------------------------------
async function importDataset(jsonPath) {
  const file = jsonPath || OUT_JSON;
  if (!fs.existsSync(file)) {
    throw new Error('Нет файла ' + file + '. Сначала выполни --build');
  }
  const dataset = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient();
  const summary = {
    modelsInJson: dataset.models.length,
    trimsInJson: 0,
    trimsCreated: 0,
    trimsExisting: 0,
    generationsMissing: [],
    invalidFuel: 0,
    invalidTransmission: 0,
    invalidDrive: 0,
  };
  const FUEL = new Set(['PETROL', 'DIESEL', 'HYBRID', 'ELECTRIC', 'GAS_LPG', 'GAS_CNG']);
  const TRANSMISSION = new Set(['MANUAL', 'AUTOMATIC', 'ROBOT', 'CVT']);
  const DRIVE = new Set(['FWD', 'RWD', 'AWD']);
  try {
    const brands = await prisma.brand.findMany({ select: { id: true, slug: true } });
    const brandBySlug = new Map(brands.map((b) => [b.slug, b]));
    const models = await prisma.model.findMany({ select: { id: true, slug: true, brandId: true } });
    const modelByKey = new Map(models.map((m) => [m.brandId + '/' + m.slug, m]));
    const generations = await prisma.generation.findMany({ select: { id: true, name: true, modelId: true } });
    const generationByKey = new Map(generations.map((g) => [g.modelId + '/' + g.name, g]));

    for (const model of dataset.models) {
      const brand = brandBySlug.get(model.brandSlug);
      if (!brand) continue;
      const dbModel = modelByKey.get(brand.id + '/' + model.modelSlug);
      if (!dbModel) continue;
      const rowsByGeneration = new Map();
      for (const trim of model.trims) {
        summary.trimsInJson++;
        const generation = generationByKey.get(dbModel.id + '/' + trim.generationName);
        if (!generation) {
          summary.generationsMissing.push(
            model.brandSlug + '/' + model.modelSlug + '/' + trim.generationName,
          );
          continue;
        }
        if (!FUEL.has(trim.fuelType)) {
          summary.invalidFuel++;
          continue;
        }
        if (!TRANSMISSION.has(trim.transmission)) {
          summary.invalidTransmission++;
          continue;
        }
        if (!DRIVE.has(trim.drive)) {
          summary.invalidDrive++;
          continue;
        }
        if (!rowsByGeneration.has(generation.id)) rowsByGeneration.set(generation.id, []);
        rowsByGeneration.get(generation.id).push({
          generationId: generation.id,
          name: trim.name,
          enginePower: trim.enginePower ?? null,
          engineVolume: trim.engineVolume ?? null,
          fuelType: trim.fuelType,
          transmission: trim.transmission,
          drive: trim.drive,
        });
      }
      for (const rows of rowsByGeneration.values()) {
        for (let i = 0; i < rows.length; i += 500) {
          const chunk = rows.slice(i, i + 500);
          const created = await prisma.trim.createMany({ data: chunk, skipDuplicates: true });
          summary.trimsCreated += created.count;
          summary.trimsExisting += chunk.length - created.count;
        }
      }
    }
    summary.generationsMissing = [...new Set(summary.generationsMissing)];
    console.log('[autohome] import summary:', JSON.stringify({ ...summary, generationsMissing: undefined, generationsMissingCount: summary.generationsMissing.length }, null, 1));
    if (summary.generationsMissing.length) {
      console.log('[autohome] generationsMissing:', summary.generationsMissing.slice(0, 20));
    }
    return summary;
  } finally {
    await prisma.$disconnect();
  }
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------
function parseArgs(argv) {
  const args = new Set(argv);
  return {
    download: args.has('--download'),
    build: args.has('--build'),
    import: args.has('--import'),
    help: args.has('--help') || args.has('-h'),
  };
}

function printHelp() {
  console.log(
    [
      'Использование:',
      '  node scripts/fetch-autohome-trims.mjs --download   # скачать/обновить датасет в .cache/autohome',
      '  node scripts/fetch-autohome-trims.mjs --build      # собрать data/autohome-trims.json + отчёт',
      '  node scripts/fetch-autohome-trims.mjs --import     # залить JSON в БД (идемпотентно)',
      '  node scripts/fetch-autohome-trims.mjs --download --build',
    ].join('\n'),
  );
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }
  if (options.download) downloadDataset();
  if (options.build) {
    const result = buildDataset();
    const s = result.stats;
    console.log(
      JSON.stringify(
        {
          json: path.relative(REPO_ROOT, OUT_JSON),
          report: path.relative(REPO_ROOT, REPORT_TXT),
          brands: s.brandsCovered,
          models: s.modelsCovered,
          trims: s.trimsTotal,
          unmatched: s.unmatched.length,
          skipped: s.trimsSkipped,
        },
        null,
        1,
      ),
    );
  }
  if (options.import) {
    await importDataset();
  }
  if (!options.download && !options.build && !options.import) {
    printHelp();
  }
}

const entry = process.argv[1];
const isMain = entry !== undefined && import.meta.url === pathToFileURL(entry).href;
if (isMain) {
  main().catch((error) => {
    console.error('[autohome] failed:', error);
    process.exit(1);
  });
}

export {
  BRAND_PREFIXES,
  MODEL_MAP,
  buildDataset,
  importDataset,
  parseAutoHomeFile,
  parseCsvRows,
  resolveGeneration,
  cleanTrimName,
};
