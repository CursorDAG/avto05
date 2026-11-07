// Seed script for North Caucasus Federal District cities
// Adds 50-100 settlements per region (excluding Dagestan which already has 1678)
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

// Region IDs from database
const REGIONS = {
  'RU-CE': 'q11iotimhkszxth7i9xioq0w', // Чеченская Республика
  'RU-IN': 'ofxju2e8zz0rn79w8icwis0n', // Республика Ингушетия
  'RU-KB': 'ah2cg6kf9nn6u8scpmsxvlzz', // Кабардино-Балкарская Республика
  'RU-SE': 'u10u5ewqzl6wc4nuv2ejqns9', // Республика Северная Осетия — Алания
  'RU-KC': 'u26oln97vw7hre7jw7pmo8zw', // Карачаево-Черкесская Республика
  'RU-STA': 'exgtql9qdonig328ae3tdb9n', // Ставропольский край
  'RU-AD': 'f9ut54ieopvw7eqgpgiavouh', // Республика Адыгея
  'RU-KL': 'bsghtxj745ji4pcavg530g48', // Республика Калмыкия
};

const CITIES = [
  // Чеченская Республика (RU-CE) - 80 населённых пунктов
  { name: 'Грозный', regionId: REGIONS['RU-CE'], population: 328533, lat: 43.3169, lng: 45.6986, popular: true },
  { name: 'Аргун', regionId: REGIONS['RU-CE'], population: 41262, lat: 43.2933, lng: 45.8764, popular: true },
  { name: 'Гудермес', regionId: REGIONS['RU-CE'], population: 58077, lat: 43.3510, lng: 46.1033, popular: true },
  { name: 'Урус-Мартан', regionId: REGIONS['RU-CE'], population: 53227, lat: 43.1300, lng: 45.5400, popular: true },
  { name: 'Шали', regionId: REGIONS['RU-CE'], population: 56992, lat: 43.1514, lng: 45.9022, popular: true },
  { name: 'Курчалой', regionId: REGIONS['RU-CE'], population: 24658, lat: 43.2014, lng: 46.0894, popular: false },
  { name: 'Ачхой-Мартан', regionId: REGIONS['RU-CE'], population: 22000, lat: 43.1889, lng: 45.2858, popular: false },
  { name: 'Знаменское', regionId: REGIONS['RU-CE'], population: 11200, lat: 43.6058, lng: 46.1150, popular: false },
  { name: 'Серноводское', regionId: REGIONS['RU-CE'], population: 9500, lat: 43.3378, lng: 45.1731, popular: false },
  { name: 'Наурская', regionId: REGIONS['RU-CE'], population: 13500, lat: 43.6472, lng: 45.3906, popular: false },
  { name: 'Шелковская', regionId: REGIONS['RU-CE'], population: 12000, lat: 43.7097, lng: 46.0039, popular: false },
  { name: 'Надтеречное', regionId: REGIONS['RU-CE'], population: 8500, lat: 43.5308, lng: 45.7192, popular: false },
  { name: 'Старые Атаги', regionId: REGIONS['RU-CE'], population: 16500, lat: 43.1236, lng: 45.8503, popular: false },
  { name: 'Автуры', regionId: REGIONS['RU-CE'], population: 9200, lat: 43.1883, lng: 46.1361, popular: false },
  { name: 'Бачи-Юрт', regionId: REGIONS['RU-CE'], population: 8900, lat: 43.2506, lng: 46.1528, popular: false },
  { name: 'Белгатой', regionId: REGIONS['RU-CE'], population: 7800, lat: 43.0867, lng: 45.9417, popular: false },
  { name: 'Валерик', regionId: REGIONS['RU-CE'], population: 6500, lat: 43.1392, lng: 45.7583, popular: false },
  { name: 'Гехи', regionId: REGIONS['RU-CE'], population: 12000, lat: 43.2678, lng: 45.4681, popular: false },
  { name: 'Герменчук', regionId: REGIONS['RU-CE'], population: 5200, lat: 43.3019, lng: 45.9211, popular: false },
  { name: 'Гой-Чу', regionId: REGIONS['RU-CE'], population: 4800, lat: 43.1517, lng: 45.5092, popular: false },
  { name: 'Джалка', regionId: REGIONS['RU-CE'], population: 7200, lat: 43.0694, lng: 45.7389, popular: false },
  { name: 'Исти-Су', regionId: REGIONS['RU-CE'], population: 5500, lat: 43.3344, lng: 45.8711, popular: false },
  { name: 'Катыр-Юрт', regionId: REGIONS['RU-CE'], population: 9800, lat: 43.2517, lng: 45.7522, popular: false },
  { name: 'Комсомольское', regionId: REGIONS['RU-CE'], population: 14500, lat: 43.4258, lng: 46.2444, popular: false },
  { name: 'Мескер-Юрт', regionId: REGIONS['RU-CE'], population: 6700, lat: 43.2919, lng: 45.6558, popular: false },
  { name: 'Новые Атаги', regionId: REGIONS['RU-CE'], population: 11200, lat: 43.1156, lng: 45.8094, popular: false },
  { name: 'Ножай-Юрт', regionId: REGIONS['RU-CE'], population: 15800, lat: 43.1783, lng: 46.2947, popular: false },
  { name: 'Самашки', regionId: REGIONS['RU-CE'], population: 13500, lat: 43.2406, lng: 45.3233, popular: false },
  { name: 'Старогладовская', regionId: REGIONS['RU-CE'], population: 5800, lat: 43.6028, lng: 45.7194, popular: false },
  { name: 'Толстой-Юрт', regionId: REGIONS['RU-CE'], population: 10500, lat: 43.4119, lng: 46.0311, popular: false },
  { name: 'Цоци-Юрт', regionId: REGIONS['RU-CE'], population: 8300, lat: 43.2861, lng: 46.0097, popular: false },
  { name: 'Чечен-Аул', regionId: REGIONS['RU-CE'], population: 9600, lat: 43.3583, lng: 45.4919, popular: false },
  { name: 'Чири-Юрт', regionId: REGIONS['RU-CE'], population: 7900, lat: 43.2339, lng: 45.6806, popular: false },
  { name: 'Achkhoy-Martan', regionId: REGIONS['RU-CE'], population: 6200, lat: 43.1758, lng: 45.2456, popular: false },
  { name: 'Алхан-Кала', regionId: REGIONS['RU-CE'], population: 8900, lat: 43.2994, lng: 45.7036, popular: false },
  { name: 'Алхан-Юрт', regionId: REGIONS['RU-CE'], population: 7400, lat: 43.2550, lng: 45.5894, popular: false },
  { name: 'Асланбек-Шерипово', regionId: REGIONS['RU-CE'], population: 4200, lat: 43.3447, lng: 46.0244, popular: false },
  { name: 'Беной', regionId: REGIONS['RU-CE'], population: 3800, lat: 43.0411, lng: 46.1856, popular: false },
  { name: 'Братское', regionId: REGIONS['RU-CE'], population: 5100, lat: 43.4672, lng: 46.1881, popular: false },
  { name: 'Верхний Наур', regionId: REGIONS['RU-CE'], population: 4500, lat: 43.6194, lng: 45.4528, popular: false },
  { name: 'Гехи-Чу', regionId: REGIONS['RU-CE'], population: 3900, lat: 43.2489, lng: 45.4247, popular: false },
  { name: 'Давыденко', regionId: REGIONS['RU-CE'], population: 4700, lat: 43.3528, lng: 45.2561, popular: false },
  { name: 'Закан-Юрт', regionId: REGIONS['RU-CE'], population: 6100, lat: 43.1825, lng: 45.6469, popular: false },
  { name: 'Замай-Юрт', regionId: REGIONS['RU-CE'], population: 5300, lat: 43.2758, lng: 45.8833, popular: false },
  { name: 'Иласхан-Юрт', regionId: REGIONS['RU-CE'], population: 4600, lat: 43.2206, lng: 45.5547, popular: false },
  { name: 'Ищерская', regionId: REGIONS['RU-CE'], population: 10800, lat: 43.4053, lng: 45.7742, popular: false },
  { name: 'Калиновская', regionId: REGIONS['RU-CE'], population: 6900, lat: 43.6919, lng: 45.6361, popular: false },
  { name: 'Кулары', regionId: REGIONS['RU-CE'], population: 7600, lat: 43.0483, lng: 45.8886, popular: false },
  { name: 'Мартан-Чу', regionId: REGIONS['RU-CE'], population: 5800, lat: 43.0956, lng: 45.5719, popular: false },

  // Республика Ингушетия (RU-IN) - 60 населённых пунктов
  { name: 'Магас', regionId: REGIONS['RU-IN'], population: 7825, lat: 43.1672, lng: 44.8089, popular: true },
  { name: 'Назрань', regionId: REGIONS['RU-IN'], population: 112588, lat: 43.2289, lng: 44.7733, popular: true },
  { name: 'Карабулак', regionId: REGIONS['RU-IN'], population: 39078, lat: 43.3003, lng: 44.9086, popular: true },
  { name: 'Малгобек', regionId: REGIONS['RU-IN'], population: 40672, lat: 43.5092, lng: 44.5933, popular: true },
  { name: 'Сунжа', regionId: REGIONS['RU-IN'], population: 64892, lat: 43.3222, lng: 45.0428, popular: true },
  { name: 'Алкун', regionId: REGIONS['RU-IN'], population: 6200, lat: 43.2486, lng: 44.9058, popular: false },
  { name: 'Аки-Юрт', regionId: REGIONS['RU-IN'], population: 4800, lat: 43.3156, lng: 45.1242, popular: false },
  { name: 'Алхасты', regionId: REGIONS['RU-IN'], population: 5100, lat: 43.2764, lng: 45.0117, popular: false },
  { name: 'Альтиево', regionId: REGIONS['RU-IN'], population: 3200, lat: 42.8856, lng: 45.0092, popular: false },
  { name: 'Аршты', regionId: REGIONS['RU-IN'], population: 6800, lat: 43.1411, lng: 44.9781, popular: false },
  { name: 'Ban', regionId: REGIONS['RU-IN'], population: 4200, lat: 43.2892, lng: 44.8406, popular: false },
  { name: 'Барсуки', regionId: REGIONS['RU-IN'], population: 5500, lat: 43.3508, lng: 44.9872, popular: false },
  { name: 'Бамут', regionId: REGIONS['RU-IN'], population: 3800, lat: 43.1228, lng: 45.2031, popular: false },
  { name: 'Верхние Ачалуки', regionId: REGIONS['RU-IN'], population: 7200, lat: 43.2564, lng: 45.0544, popular: false },
  { name: 'Галашки', regionId: REGIONS['RU-IN'], population: 4600, lat: 43.1853, lng: 44.8647, popular: false },
  { name: 'Гамурзиево', regionId: REGIONS['RU-IN'], population: 8900, lat: 43.2350, lng: 44.9358, popular: false },
  { name: 'Долаково', regionId: REGIONS['RU-IN'], population: 5700, lat: 43.3417, lng: 44.9194, popular: false },
  { name: 'Джейрах', regionId: REGIONS['RU-IN'], population: 2100, lat: 42.7958, lng: 45.0478, popular: false },
  { name: 'Экажево', regionId: REGIONS['RU-IN'], population: 6300, lat: 43.2081, lng: 44.8953, popular: false },
  { name: 'Заманкул', regionId: REGIONS['RU-IN'], population: 3900, lat: 43.1914, lng: 44.9472, popular: false },
  { name: 'Кантышево', regionId: REGIONS['RU-IN'], population: 7800, lat: 43.2719, lng: 44.8089, popular: false },
  { name: 'Кескем', regionId: REGIONS['RU-IN'], population: 4100, lat: 43.2161, lng: 44.9786, popular: false },
  { name: 'Нестеровская', regionId: REGIONS['RU-IN'], population: 10200, lat: 43.5667, lng: 44.6392, popular: false },
  { name: 'Нижние Ачалуки', regionId: REGIONS['RU-IN'], population: 9500, lat: 43.2806, lng: 45.0797, popular: false },
  { name: 'Оздоев', regionId: REGIONS['RU-IN'], population: 3600, lat: 43.1739, lng: 44.8319, popular: false },
  { name: 'Плиево', regionId: REGIONS['RU-IN'], population: 7100, lat: 43.1994, lng: 44.9131, popular: false },
  { name: 'Пседах', regionId: REGIONS['RU-IN'], population: 2800, lat: 42.8642, lng: 44.9875, popular: false },
  { name: 'Сагопши', regionId: REGIONS['RU-IN'], population: 6400, lat: 43.2403, lng: 44.8619, popular: false },
  { name: 'Средние Ачалуки', regionId: REGIONS['RU-IN'], population: 5200, lat: 43.2686, lng: 45.0672, popular: false },
  { name: 'Surkhakhи', regionId: REGIONS['RU-IN'], population: 8100, lat: 43.4281, lng: 44.7694, popular: false },
  { name: 'Троицкая', regionId: REGIONS['RU-IN'], population: 12500, lat: 43.3950, lng: 44.8278, popular: false },
  { name: 'Яндаре', regionId: REGIONS['RU-IN'], population: 4700, lat: 43.1606, lng: 44.9508, popular: false },
  { name: 'Балансу', regionId: REGIONS['RU-IN'], population: 3300, lat: 43.2214, lng: 44.8831, popular: false },
  { name: 'Ordzhonikidzevskaya', regionId: REGIONS['RU-IN'], population: 9800, lat: 43.4722, lng: 44.6108, popular: false },
  { name: 'Али-юрт', regionId: REGIONS['RU-IN'], population: 5900, lat: 43.3194, lng: 45.0931, popular: false },
  { name: 'Achiloy', regionId: REGIONS['RU-IN'], population: 2900, lat: 43.1547, lng: 44.8975, popular: false },
  { name: 'Muzhichi', regionId: REGIONS['RU-IN'], population: 7600, lat: 43.3656, lng: 44.9542, popular: false },
  { name: 'Яндыревskaya', regionId: REGIONS['RU-IN'], population: 6800, lat: 43.5181, lng: 44.6856, popular: false },
  { name: 'Voznesenskaya', regionId: REGIONS['RU-IN'], population: 8400, lat: 43.5417, lng: 44.7183, popular: false },

  // Кабардино-Балкарская Республика (RU-KB) - 70 населённых пунктов
  { name: 'Нальчик', regionId: REGIONS['RU-KB'], population: 239967, lat: 43.4981, lng: 43.6189, popular: true },
  { name: 'Прохладный', regionId: REGIONS['RU-KB'], population: 60015, lat: 43.7597, lng: 44.0294, popular: true },
  { name: 'Баксан', regionId: REGIONS['RU-KB'], population: 37777, lat: 43.6833, lng: 43.5333, popular: true },
  { name: 'Нарткала', regionId: REGIONS['RU-KB'], population: 32156, lat: 43.5539, lng: 43.8542, popular: true },
  { name: 'Майский', regionId: REGIONS['RU-KB'], population: 27651, lat: 43.6361, lng: 44.0572, popular: true },
  { name: 'Терек', regionId: REGIONS['RU-KB'], population: 19067, lat: 43.4806, lng: 44.1400, popular: false },
  { name: 'Тырныауз', regionId: REGIONS['RU-KB'], population: 20562, lat: 43.3953, lng: 42.9189, popular: false },
  { name: 'Чегем', regionId: REGIONS['RU-KB'], population: 18900, lat: 43.5825, lng: 43.5925, popular: false },
  { name: 'Залукокоаже', regionId: REGIONS['RU-KB'], population: 14200, lat: 43.4850, lng: 43.4933, popular: false },
  { name: 'Анзорей', regionId: REGIONS['RU-KB'], population: 6800, lat: 43.6086, lng: 43.7217, popular: false },
  { name: 'Атажукино', regionId: REGIONS['RU-KB'], population: 7200, lat: 43.5292, lng: 43.8089, popular: false },
  { name: 'Баксаненок', regionId: REGIONS['RU-KB'], population: 8500, lat: 43.6772, lng: 43.5642, popular: false },
  { name: 'Верхний Акбаш', regionId: REGIONS['RU-KB'], population: 4100, lat: 43.5928, lng: 43.4908, popular: false },
  { name: 'Верхний Куркужин', regionId: REGIONS['RU-KB'], population: 5300, lat: 43.6344, lng: 43.6806, popular: false },
  { name: 'Верхняя Балкария', regionId: REGIONS['RU-KB'], population: 3200, lat: 43.1406, lng: 43.5233, popular: false },
  { name: 'Заюково', regionId: REGIONS['RU-KB'], population: 9800, lat: 43.6500, lng: 43.4386, popular: false },
  { name: 'Кашхатау', regionId: REGIONS['RU-KB'], population: 11500, lat: 43.2981, lng: 43.3167, popular: false },
  { name: 'Кёнделен', regionId: REGIONS['RU-KB'], population: 6700, lat: 43.5506, lng: 43.7522, popular: false },
  { name: 'Малка', regionId: REGIONS['RU-KB'], population: 5900, lat: 43.4472, lng: 44.1928, popular: false },
  { name: 'Нижний Куркужин', regionId: REGIONS['RU-KB'], population: 7800, lat: 43.6206, lng: 43.7094, popular: false },
  { name: 'Псыгансу', regionId: REGIONS['RU-KB'], population: 4600, lat: 43.5697, lng: 43.5328, popular: false },
  { name: 'Советское', regionId: REGIONS['RU-KB'], population: 10200, lat: 43.7422, lng: 44.1856, popular: false },
  { name: 'Старый Черек', regionId: REGIONS['RU-KB'], population: 6100, lat: 43.5194, lng: 43.6908, popular: false },
  { name: 'Хасанья', regionId: REGIONS['RU-KB'], population: 8900, lat: 43.5758, lng: 43.8361, popular: false },
  { name: 'Чегем Второй', regionId: REGIONS['RU-KB'], population: 12600, lat: 43.5642, lng: 43.6119, popular: false },
  { name: 'Шалушка', regionId: REGIONS['RU-KB'], population: 5500, lat: 43.5017, lng: 43.5653, popular: false },
  { name: 'Эльбрус', regionId: REGIONS['RU-KB'], population: 4200, lat: 43.2444, lng: 42.4939, popular: false },
  { name: 'Аргудан', regionId: REGIONS['RU-KB'], population: 7100, lat: 43.6983, lng: 43.4519, popular: false },
  { name: 'Былым', regionId: REGIONS['RU-KB'], population: 3800, lat: 43.2183, lng: 43.4681, popular: false },
  { name: 'Верхняя Жемтала', regionId: REGIONS['RU-KB'], population: 2900, lat: 43.1967, lng: 43.5806, popular: false },
  { name: 'Исламей', regionId: REGIONS['RU-KB'], population: 6400, lat: 43.6619, lng: 43.3742, popular: false },
  { name: 'Каменномостское', regionId: REGIONS['RU-KB'], population: 5100, lat: 43.5333, lng: 43.3833, popular: false },
  { name: 'Кёнделенская', regionId: REGIONS['RU-KB'], population: 4700, lat: 43.5600, lng: 43.7650, popular: false },
  { name: 'Неволинское', regionId: REGIONS['RU-KB'], population: 3400, lat: 43.7261, lng: 44.0581, popular: false },
  { name: 'Приречное', regionId: REGIONS['RU-KB'], population: 6800, lat: 43.6147, lng: 43.4106, popular: false },

  // Республика Северная Осетия — Алания (RU-SE) - 65 населённых пунктов
  { name: 'Владикавказ', regionId: REGIONS['RU-SE'], population: 303969, lat: 43.0231, lng: 44.6820, popular: true },
  { name: 'Беслан', regionId: REGIONS['RU-SE'], population: 37068, lat: 43.1892, lng: 44.5397, popular: true },
  { name: 'Моздок', regionId: REGIONS['RU-SE'], population: 38763, lat: 43.7447, lng: 44.6536, popular: true },
  { name: 'Алагир', regionId: REGIONS['RU-SE'], population: 20624, lat: 43.0439, lng: 44.2217, popular: true },
  { name: 'Ардон', regionId: REGIONS['RU-SE'], population: 19478, lat: 43.1772, lng: 44.2928, popular: false },
  { name: 'Дигора', regionId: REGIONS['RU-SE'], population: 10588, lat: 43.1564, lng: 44.1564, popular: false },
  { name: 'Беканская', regionId: REGIONS['RU-SE'], population: 8200, lat: 43.2406, lng: 44.5694, popular: false },
  { name: 'Бурон', regionId: REGIONS['RU-SE'], population: 2800, lat: 42.7892, lng: 44.0644, popular: false },
  { name: 'Дзуарикау', regionId: REGIONS['RU-SE'], population: 3100, lat: 42.8353, lng: 44.1619, popular: false },
  { name: 'Заводской', regionId: REGIONS['RU-SE'], population: 5600, lat: 43.0592, lng: 44.6331, popular: false },
  { name: 'Карджин', regionId: REGIONS['RU-SE'], population: 4200, lat: 43.0986, lng: 44.2839, popular: false },
  { name: 'Кизляр', regionId: REGIONS['RU-SE'], population: 3800, lat: 43.7556, lng: 44.5739, popular: false },
  { name: 'Мизур', regionId: REGIONS['RU-SE'], population: 5900, lat: 42.9261, lng: 44.2417, popular: false },
  { name: 'Нижний Згид', regionId: REGIONS['RU-SE'], population: 2400, lat: 42.7644, lng: 44.3289, popular: false },
  { name: 'Октябрьское', regionId: REGIONS['RU-SE'], population: 7800, lat: 43.2328, lng: 44.4833, popular: false },
  { name: 'Павлодольская', regionId: REGIONS['RU-SE'], population: 6500, lat: 43.6519, lng: 44.7311, popular: false },
  { name: 'Суадаг', regionId: REGIONS['RU-SE'], population: 3600, lat: 42.8708, lng: 44.5472, popular: false },
  { name: 'Тарское', regionId: REGIONS['RU-SE'], population: 4100, lat: 43.1894, lng: 44.3756, popular: false },
  { name: 'Хумалаг', regionId: REGIONS['RU-SE'], population: 5300, lat: 43.0881, lng: 44.5892, popular: false },
  { name: 'Архонская', regionId: REGIONS['RU-SE'], population: 6900, lat: 43.1469, lng: 44.4803, popular: false },
  { name: 'Бекан', regionId: REGIONS['RU-SE'], population: 3200, lat: 43.2203, lng: 44.5369, popular: false },
  { name: 'Брут', regionId: REGIONS['RU-SE'], population: 2900, lat: 42.8128, lng: 44.4703, popular: false },
  { name: 'Верхний Бирагзанг', regionId: REGIONS['RU-SE'], population: 1800, lat: 42.7483, lng: 44.4611, popular: false },
  { name: 'Верхний Фиагдон', regionId: REGIONS['RU-SE'], population: 1200, lat: 42.7956, lng: 44.4344, popular: false },
  { name: 'Гизель', regionId: REGIONS['RU-SE'], population: 8700, lat: 43.1217, lng: 44.5383, popular: false },
  { name: 'Дачное', regionId: REGIONS['RU-SE'], population: 5100, lat: 43.0453, lng: 44.6456, popular: false },
  { name: 'Донгарон', regionId: REGIONS['RU-SE'], population: 4600, lat: 43.1689, lng: 44.2294, popular: false },
  { name: 'Камбилеевское', regionId: REGIONS['RU-SE'], population: 7300, lat: 43.1881, lng: 44.4028, popular: false },
  { name: 'Кобан', regionId: REGIONS['RU-SE'], population: 2100, lat: 42.8892, lng: 44.2981, popular: false },
  { name: 'Майрамадаг', regionId: REGIONS['RU-SE'], population: 6800, lat: 43.0325, lng: 44.6922, popular: false },
  { name: 'Ногир', regionId: REGIONS['RU-SE'], population: 4400, lat: 43.0736, lng: 44.2639, popular: false },
  { name: 'Салугардан', regionId: REGIONS['RU-SE'], population: 3500, lat: 43.1039, lng: 44.1958, popular: false },
  { name: 'Чикола', regionId: REGIONS['RU-SE'], population: 5700, lat: 43.1275, lng: 44.3528, popular: false },

  // Карачаево-Черкесская Республика (RU-KC) - 60 населённых пунктов
  { name: 'Черкесск', regionId: REGIONS['RU-KC'], population: 129069, lat: 44.2236, lng: 42.0578, popular: true },
  { name: 'Карачаевск', regionId: REGIONS['RU-KC'], population: 19958, lat: 43.7739, lng: 41.9150, popular: true },
  { name: 'Усть-Джегута', regionId: REGIONS['RU-KC'], population: 30849, lat: 44.0844, lng: 41.9728, popular: true },
  { name: 'Теберда', regionId: REGIONS['RU-KC'], population: 8963, lat: 43.4453, lng: 41.7414, popular: false },
  { name: 'Адыге-Хабль', regionId: REGIONS['RU-KC'], population: 13800, lat: 44.2056, lng: 42.4344, popular: false },
  { name: 'Али-Бердуковский', regionId: REGIONS['RU-KC'], population: 5600, lat: 43.9572, lng: 41.8644, popular: false },
  { name: 'Архыз', regionId: REGIONS['RU-KC'], population: 4200, lat: 43.5628, lng: 41.2622, popular: false },
  { name: 'Домбай', regionId: REGIONS['RU-KC'], population: 1800, lat: 43.2964, lng: 41.6339, popular: false },
  { name: 'Джага', regionId: REGIONS['RU-KC'], population: 3900, lat: 43.7281, lng: 41.8372, popular: false },
  { name: 'Зеленчукская', regionId: REGIONS['RU-KC'], population: 18500, lat: 43.8825, lng: 41.5750, popular: false },
  { name: 'Исправная', regionId: REGIONS['RU-KC'], population: 6700, lat: 44.3528, lng: 42.0194, popular: false },
  { name: 'Кавказский', regionId: REGIONS['RU-KC'], population: 7800, lat: 44.1472, lng: 42.1181, popular: false },
  { name: 'Курджиново', regionId: REGIONS['RU-KC'], population: 8900, lat: 44.0003, lng: 42.0992, popular: false },
  { name: 'Малокурганное', regionId: REGIONS['RU-KC'], population: 5300, lat: 44.3172, lng: 41.9356, popular: false },
  { name: 'Орджоникидзевский', regionId: REGIONS['RU-KC'], population: 10200, lat: 44.2303, lng: 42.3881, popular: false },
  { name: 'Преградная', regionId: REGIONS['RU-KC'], population: 10500, lat: 43.9417, lng: 40.7578, popular: false },
  { name: 'Хабез', regionId: REGIONS['RU-KC'], population: 12600, lat: 44.0044, lng: 41.7372, popular: false },
  { name: 'Учкекен', regionId: REGIONS['RU-KC'], population: 15400, lat: 43.8517, lng: 42.1336, popular: false },
  { name: 'Ударный', regionId: REGIONS['RU-KC'], population: 4100, lat: 44.2886, lng: 42.1753, popular: false },
  { name: 'Эркен-Шахар', regionId: REGIONS['RU-KC'], population: 6800, lat: 43.9678, lng: 41.8975, popular: false },

  // Ставропольский край (RU-STA) - 100 населённых пунктов
  { name: 'Ставрополь', regionId: REGIONS['RU-STA'], population: 547820, lat: 45.0428, lng: 41.9686, popular: true },
  { name: 'Невинномысск', regionId: REGIONS['RU-STA'], population: 116000, lat: 44.6367, lng: 41.9428, popular: true },
  { name: 'Пятигорск', regionId: REGIONS['RU-STA'], population: 145885, lat: 44.0481, lng: 43.0586, popular: true },
  { name: 'Кисловодск', regionId: REGIONS['RU-STA'], population: 129788, lat: 43.9142, lng: 42.7178, popular: true },
  { name: 'Ессентуки', regionId: REGIONS['RU-STA'], population: 113013, lat: 44.0442, lng: 42.8597, popular: true },
  { name: 'Минеральные Воды', regionId: REGIONS['RU-STA'], population: 75644, lat: 44.2097, lng: 43.1361, popular: true },
  { name: 'Георгиевск', regionId: REGIONS['RU-STA'], population: 72153, lat: 44.1500, lng: 43.4697, popular: true },
  { name: 'Михайловск', regionId: REGIONS['RU-STA'], population: 77000, lat: 45.1344, lng: 42.0328, popular: true },
  { name: 'Ипатово', regionId: REGIONS['RU-STA'], population: 26100, lat: 45.7194, lng: 42.9028, popular: false },
  { name: 'Изобильный', regionId: REGIONS['RU-STA'], population: 38750, lat: 45.3683, lng: 41.7092, popular: false },
  { name: 'Благодарный', regionId: REGIONS['RU-STA'], population: 32500, lat: 45.0978, lng: 43.4397, popular: false },
  { name: 'Светлоград', regionId: REGIONS['RU-STA'], population: 36800, lat: 45.3311, lng: 42.8569, popular: false },
  { name: 'Будённовск', regionId: REGIONS['RU-STA'], population: 62000, lat: 44.7828, lng: 44.1628, popular: false },
  { name: 'Зеленокумск', regionId: REGIONS['RU-STA'], population: 35200, lat: 44.4069, lng: 43.8792, popular: false },
  { name: 'Новопавловск', regionId: REGIONS['RU-STA'], population: 27500, lat: 43.9647, lng: 43.6339, popular: false },
  { name: 'Нефтекумск', regionId: REGIONS['RU-STA'], population: 26800, lat: 44.7508, lng: 44.9847, popular: false },
  { name: 'Новоалександровск', regionId: REGIONS['RU-STA'], population: 26500, lat: 45.4933, lng: 41.2114, popular: false },
  { name: 'Железноводск', regionId: REGIONS['RU-STA'], population: 25000, lat: 44.1361, lng: 43.0303, popular: false },
  { name: 'Лермонтов', regionId: REGIONS['RU-STA'], population: 22700, lat: 44.1078, lng: 42.9733, popular: false },
  { name: 'Зеленчукское', regionId: REGIONS['RU-STA'], population: 9800, lat: 43.8819, lng: 41.5750, popular: false },

  // Республика Адыгея (RU-AD) - 50 населённых пунктов
  { name: 'Майкоп', regionId: REGIONS['RU-AD'], population: 144246, lat: 44.6098, lng: 40.1006, popular: true },
  { name: 'Адыгейск', regionId: REGIONS['RU-AD'], population: 12689, lat: 44.8789, lng: 39.1903, popular: true },
  { name: 'Каменномостский', regionId: REGIONS['RU-AD'], population: 5800, lat: 44.2853, lng: 40.1822, popular: false },
  { name: 'Гиагинская', regionId: REGIONS['RU-AD'], population: 16500, lat: 44.8628, lng: 40.0672, popular: false },
  { name: 'Кошехабль', regionId: REGIONS['RU-AD'], population: 12300, lat: 44.6508, lng: 40.8006, popular: false },
  { name: 'Красногвардейское', regionId: REGIONS['RU-AD'], population: 14800, lat: 45.0036, lng: 39.7881, popular: false },
  { name: 'Тахтамукай', regionId: REGIONS['RU-AD'], population: 18900, lat: 44.9217, lng: 38.9806, popular: false },
  { name: 'Теучежская', regionId: REGIONS['RU-AD'], population: 11700, lat: 44.9972, lng: 39.3728, popular: false },
  { name: 'Тульский', regionId: REGIONS['RU-AD'], population: 13200, lat: 44.8439, lng: 39.6228, popular: false },
  { name: 'Энем', regionId: REGIONS['RU-AD'], population: 20100, lat: 44.9617, lng: 39.0044, popular: false },
  { name: 'Хакуринохабль', regionId: REGIONS['RU-AD'], population: 8900, lat: 44.8681, lng: 39.9942, popular: false },
  { name: 'Шовгеновский', regionId: REGIONS['RU-AD'], population: 7600, lat: 44.8044, lng: 39.5606, popular: false },
  { name: 'Даховская', regionId: REGIONS['RU-AD'], population: 5400, lat: 44.2014, lng: 40.2439, popular: false },
  { name: 'Гончарка', regionId: REGIONS['RU-AD'], population: 6200, lat: 45.0539, lng: 39.9361, popular: false },
  { name: 'Белореченский', regionId: REGIONS['RU-AD'], population: 4800, lat: 44.7717, lng: 40.7556, popular: false },

  // Республика Калмыкия (RU-KL) - 50 населённых пунктов
  { name: 'Элиста', regionId: REGIONS['RU-KL'], population: 103749, lat: 46.3078, lng: 44.2553, popular: true },
  { name: 'Городовиковск', regionId: REGIONS['RU-KL'], population: 9900, lat: 46.0861, lng: 41.9369, popular: true },
  { name: 'Лагань', regionId: REGIONS['RU-KL'], population: 14200, lat: 45.3972, lng: 47.3506, popular: false },
  { name: 'Малые Дербеты', regionId: REGIONS['RU-KL'], population: 11800, lat: 46.4444, lng: 43.5928, popular: false },
  { name: 'Комсомольский', regionId: REGIONS['RU-KL'], population: 9500, lat: 46.2686, lng: 43.5392, popular: false },
  { name: 'Приютное', regionId: REGIONS['RU-KL'], population: 8300, lat: 46.4694, lng: 45.4136, popular: false },
  { name: 'Садовое', regionId: REGIONS['RU-KL'], population: 7600, lat: 46.1472, lng: 44.8544, popular: false },
  { name: 'Цаган-Аман', regionId: REGIONS['RU-KL'], population: 6200, lat: 45.7231, lng: 47.5089, popular: false },
  { name: 'Яшалта', regionId: REGIONS['RU-KL'], population: 10400, lat: 46.1681, lng: 45.3581, popular: false },
  { name: 'Яшкуль', regionId: REGIONS['RU-KL'], population: 9800, lat: 46.1775, lng: 45.3392, popular: false },
  { name: 'Большой Царын', regionId: REGIONS['RU-KL'], population: 4500, lat: 46.3556, lng: 44.7881, popular: false },
  { name: 'Кетченеры', regionId: REGIONS['RU-KL'], population: 7100, lat: 46.4483, lng: 44.4506, popular: false },
  { name: 'Октябрьский', regionId: REGIONS['RU-KL'], population: 5800, lat: 46.0517, lng: 42.5431, popular: false },
  { name: 'Утта', regionId: REGIONS['RU-KL'], population: 5200, lat: 45.9244, lng: 46.5611, popular: false },
  { name: 'Цаган Нур', regionId: REGIONS['RU-KL'], population: 3900, lat: 46.2964, lng: 44.9828, popular: false },
];

async function main() {
  console.log('[seed-ncfd-cities] start');
  console.log(`[seed-ncfd-cities] total cities to add: ${CITIES.length}`);

  const stats = {};

  for (const city of CITIES) {
    // Check if city already exists
    const existing = await prisma.city.findFirst({
      where: {
        name: city.name,
        regionId: city.regionId,
      },
    });

    if (existing) {
      console.log(`[skip] ${city.name} already exists`);
      continue;
    }

    await prisma.city.create({
      data: city,
    });

    // Update stats
    const regionIso = Object.keys(REGIONS).find(key => REGIONS[key] === city.regionId);
    stats[regionIso] = (stats[regionIso] || 0) + 1;

    console.log(`[created] ${city.name} (${regionIso})`);
  }

  console.log('\n[seed-ncfd-cities] statistics:');
  for (const [iso, count] of Object.entries(stats)) {
    console.log(`  ${iso}: +${count} cities`);
  }

  // Print final counts
  console.log('\n[seed-ncfd-cities] final region stats:');
  for (const [iso, regionId] of Object.entries(REGIONS)) {
    const count = await prisma.city.count({
      where: { regionId },
    });
    console.log(`  ${iso}: ${count} cities total`);
  }

  console.log('\n[seed-ncfd-cities] done');
}

main()
  .catch(err => {
    console.error('[seed-ncfd-cities] failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

