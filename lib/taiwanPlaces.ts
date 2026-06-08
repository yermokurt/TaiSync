// ============================================================
// TaiSync — Offline Taiwan Places Dataset
// 60+ curated locations for Taiwan 2026 trip
// No external API required — all data is embedded
// ============================================================

export interface TaiwanPlace {
  id: string
  name: string
  city: string
  district?: string
  category:
    | 'attraction'
    | 'food'
    | 'cafe'
    | 'shopping'
    | 'nature'
    | 'museum'
    | 'temple'
    | 'photo_spot'
    | 'transit'
    | 'accommodation'
  priority: 'must_visit' | 'recommended' | 'optional'
  coordinates: {
    lat: number
    lng: number
  }
  tags: string[]
  estimatedVisitMinutes?: number
  description?: string
}

export const taiwanPlaces: TaiwanPlace[] = [
  // ──────────────────────────────────────────────
  // TAIPEI — ATTRACTIONS
  // ──────────────────────────────────────────────
  {
    id: 'taipei-101',
    name: 'Taipei 101',
    city: 'Taipei',
    district: 'Xinyi',
    category: 'attraction',
    priority: 'must_visit',
    coordinates: { lat: 25.033964, lng: 121.564468 },
    tags: ['landmark', 'observatory', 'skyscraper', 'shopping', 'iconic'],
    estimatedVisitMinutes: 120,
    description: 'Iconic 508m skyscraper with indoor/outdoor observatory on floors 89–91.',
  },
  {
    id: 'ck-memorial-hall',
    name: 'Chiang Kai-shek Memorial Hall',
    city: 'Taipei',
    district: 'Zhongzheng',
    category: 'attraction',
    priority: 'must_visit',
    coordinates: { lat: 25.035773, lng: 121.521876 },
    tags: ['history', 'architecture', 'free', 'guard-change'],
    estimatedVisitMinutes: 60,
    description: 'Grand national monument with hourly guard-changing ceremony.',
  },
  {
    id: 'elephant-mountain',
    name: 'Elephant Mountain (Xiangshan)',
    city: 'Taipei',
    district: 'Xinyi',
    category: 'photo_spot',
    priority: 'must_visit',
    coordinates: { lat: 25.027376, lng: 121.570776 },
    tags: ['hike', 'skyline', 'sunset', 'photo', 'free'],
    estimatedVisitMinutes: 90,
    description: 'Famous hiking trail with stunning Taipei 101 skyline views, especially at sunset.',
  },
  {
    id: 'longshan-temple',
    name: 'Longshan Temple',
    city: 'Taipei',
    district: 'Wanhua',
    category: 'temple',
    priority: 'must_visit',
    coordinates: { lat: 25.037162, lng: 121.499929 },
    tags: ['temple', 'religious', 'historic', 'free', 'incense'],
    estimatedVisitMinutes: 45,
    description: 'Historic Taiwanese folk religion temple dating to 1738.',
  },
  {
    id: 'national-palace-museum',
    name: 'National Palace Museum',
    city: 'Taipei',
    district: 'Shilin',
    category: 'museum',
    priority: 'recommended',
    coordinates: { lat: 25.102283, lng: 121.548486 },
    tags: ['museum', 'art', 'chinese-culture', 'history'],
    estimatedVisitMinutes: 150,
    description: 'World-class collection of Chinese imperial art and artifacts.',
  },
  {
    id: 'ximending',
    name: 'Ximending Walking Street',
    city: 'Taipei',
    district: 'Wanhua',
    category: 'shopping',
    priority: 'must_visit',
    coordinates: { lat: 25.042308, lng: 121.508018 },
    tags: ['shopping', 'youth', 'street-food', 'fashion', 'nightlife'],
    estimatedVisitMinutes: 120,
    description: 'Taipei\'s youth fashion district — street art, boutiques, bubble tea & snacks.',
  },
  {
    id: 'maokong-gondola',
    name: 'Maokong Gondola',
    city: 'Taipei',
    district: 'Wenshan',
    category: 'attraction',
    priority: 'recommended',
    coordinates: { lat: 24.9999, lng: 121.5847 },
    tags: ['gondola', 'tea', 'mountain', 'views', 'scenic'],
    estimatedVisitMinutes: 120,
    description: 'Cable car ride up to Maokong — great for tea houses and city views.',
  },
  {
    id: 'taipei-zoo',
    name: 'Taipei Zoo (Muzha)',
    city: 'Taipei',
    district: 'Wenshan',
    category: 'attraction',
    priority: 'optional',
    coordinates: { lat: 24.998596, lng: 121.580285 },
    tags: ['zoo', 'family', 'giant-panda', 'animals'],
    estimatedVisitMinutes: 180,
    description: 'Largest zoo in Asia by area; famous for giant pandas.',
  },
  {
    id: 'beitou-hot-springs',
    name: 'Beitou Hot Springs',
    city: 'Taipei',
    district: 'Beitou',
    category: 'nature',
    priority: 'recommended',
    coordinates: { lat: 25.1366, lng: 121.5076 },
    tags: ['hot-springs', 'onsen', 'relaxation', 'nature'],
    estimatedVisitMinutes: 120,
    description: 'Famous hot springs district with both public and private baths.',
  },
  {
    id: 'yangmingshan-np',
    name: 'Yangmingshan National Park',
    city: 'Taipei',
    district: 'Shilin',
    category: 'nature',
    priority: 'recommended',
    coordinates: { lat: 25.1722, lng: 121.5603 },
    tags: ['hiking', 'volcano', 'nature', 'flowers', 'hot-springs'],
    estimatedVisitMinutes: 180,
    description: 'Volcanic national park with hiking trails, hot springs and seasonal cherry blossoms.',
  },

  // ──────────────────────────────────────────────
  // TAIPEI — NIGHT MARKETS
  // ──────────────────────────────────────────────
  {
    id: 'raohe-night-market',
    name: 'Raohe Night Market',
    city: 'Taipei',
    district: 'Songshan',
    category: 'food',
    priority: 'must_visit',
    coordinates: { lat: 25.050162, lng: 121.574483 },
    tags: ['night-market', 'street-food', 'pork-pepper-bun', 'authentic'],
    estimatedVisitMinutes: 90,
    description: 'One of Taipei\'s oldest night markets — famous for pepper pork buns.',
  },
  {
    id: 'shilin-night-market',
    name: 'Shilin Night Market',
    city: 'Taipei',
    district: 'Shilin',
    category: 'food',
    priority: 'must_visit',
    coordinates: { lat: 25.087962, lng: 121.524483 },
    tags: ['night-market', 'street-food', 'oyster-vermicelli', 'fried-chicken', 'large'],
    estimatedVisitMinutes: 120,
    description: 'Taipei\'s largest and most famous night market with hundreds of stalls.',
  },
  {
    id: 'ningxia-night-market',
    name: 'Ningxia Night Market',
    city: 'Taipei',
    district: 'Datong',
    category: 'food',
    priority: 'recommended',
    coordinates: { lat: 25.055, lng: 121.5193 },
    tags: ['night-market', 'street-food', 'oyster-omelet', 'traditional', 'local'],
    estimatedVisitMinutes: 75,
    description: 'Smaller, more authentic night market loved by locals — great oyster omelets.',
  },

  // ──────────────────────────────────────────────
  // TAIPEI — FOOD & RESTAURANTS
  // ──────────────────────────────────────────────
  {
    id: 'din-tai-fung-xinyi',
    name: 'Din Tai Fung (Xinyi Branch)',
    city: 'Taipei',
    district: 'Xinyi',
    category: 'food',
    priority: 'must_visit',
    coordinates: { lat: 25.033, lng: 121.5637 },
    tags: ['xiaolongbao', 'dumplings', 'michelin', 'famous', 'reservation-needed'],
    estimatedVisitMinutes: 90,
    description: 'World-famous soup dumpling restaurant. Expect queues — arrive early.',
  },
  {
    id: 'yongkang-beef-noodle',
    name: 'Yongkang Beef Noodle',
    city: 'Taipei',
    district: 'Da\'an',
    category: 'food',
    priority: 'must_visit',
    coordinates: { lat: 25.027, lng: 121.5307 },
    tags: ['beef-noodle', 'taiwanese', 'braised', 'classic'],
    estimatedVisitMinutes: 60,
    description: 'Iconic Taipei braised beef noodle soup shop, legendary among locals.',
  },
  {
    id: 'fuhang-soy-milk',
    name: 'Fu Hang Soy Milk (Alley 58)',
    city: 'Taipei',
    district: 'Zhongzheng',
    category: 'food',
    priority: 'recommended',
    coordinates: { lat: 25.0458, lng: 121.5302 },
    tags: ['breakfast', 'soy-milk', 'scallion-pancake', 'taiwanese-breakfast', 'queue'],
    estimatedVisitMinutes: 45,
    description: 'Legendary Taipei breakfast spot — soy milk, you tiao, and egg pancakes.',
  },
  {
    id: 'chia-te-bakery',
    name: 'Chia Te Pineapple Cake Bakery',
    city: 'Taipei',
    district: 'Songshan',
    category: 'food',
    priority: 'recommended',
    coordinates: { lat: 25.053, lng: 121.5514 },
    tags: ['pineapple-cake', 'souvenir', 'bakery', 'gift'],
    estimatedVisitMinutes: 30,
    description: 'Top-ranked pineapple cake shop — the ultimate Taiwan souvenir.',
  },

  // ──────────────────────────────────────────────
  // TAIPEI — CAFES
  // ──────────────────────────────────────────────
  {
    id: 'cafe-monte',
    name: 'Cafe Monte (Zhongshan)',
    city: 'Taipei',
    district: 'Zhongshan',
    category: 'cafe',
    priority: 'recommended',
    coordinates: { lat: 25.0573, lng: 121.5238 },
    tags: ['specialty-coffee', 'aesthetic', 'brunch', 'instagram'],
    estimatedVisitMinutes: 60,
    description: 'Beautifully designed specialty coffee shop in Zhongshan design district.',
  },
  {
    id: 'wistaria-tea-house',
    name: 'Wistaria Tea House',
    city: 'Taipei',
    district: 'Da\'an',
    category: 'cafe',
    priority: 'recommended',
    coordinates: { lat: 25.0267, lng: 121.5303 },
    tags: ['tea', 'traditional', 'historic', 'teahouse', 'cultural'],
    estimatedVisitMinutes: 75,
    description: 'Historic tea house with gorgeous garden setting — traditional tea ceremonies.',
  },
  {
    id: 'barista-cafe-taipei',
    name: 'Barista Cafe (Da\'an)',
    city: 'Taipei',
    district: 'Da\'an',
    category: 'cafe',
    priority: 'optional',
    coordinates: { lat: 25.0335, lng: 121.5404 },
    tags: ['coffee', 'work-friendly', 'specialty', 'cozy'],
    estimatedVisitMinutes: 60,
    description: 'Cozy specialty coffee bar popular with laptop workers.',
  },

  // ──────────────────────────────────────────────
  // TAIPEI — PHOTO SPOTS
  // ──────────────────────────────────────────────
  {
    id: 'rainbow-bridge-neihu',
    name: 'Rainbow Bridge (Neihu)',
    city: 'Taipei',
    district: 'Neihu',
    category: 'photo_spot',
    priority: 'optional',
    coordinates: { lat: 25.0844, lng: 121.5895 },
    tags: ['bridge', 'colorful', 'photo', 'instagram', 'night'],
    estimatedVisitMinutes: 30,
    description: 'Colorful pedestrian bridge popular for night photography.',
  },
  {
    id: 'zhongshan-metro-mall',
    name: 'Zhongshan Metro Mall (Underground)',
    city: 'Taipei',
    district: 'Zhongshan',
    category: 'photo_spot',
    priority: 'optional',
    coordinates: { lat: 25.0521, lng: 121.5197 },
    tags: ['underground', 'shopping', 'architecture', 'photo', 'rainy-day'],
    estimatedVisitMinutes: 45,
    description: 'A 1.2km underground pedestrian boulevard lined with boutiques and cafes.',
  },

  // ──────────────────────────────────────────────
  // TAIPEI — TRANSIT
  // ──────────────────────────────────────────────
  {
    id: 'taipei-main-station',
    name: 'Taipei Main Station',
    city: 'Taipei',
    district: 'Zhongzheng',
    category: 'transit',
    priority: 'must_visit',
    coordinates: { lat: 25.047806, lng: 121.517036 },
    tags: ['mrt', 'hsr', 'train', 'bus', 'hub'],
    estimatedVisitMinutes: 15,
    description: 'Central transport hub connecting MRT, HSR, TRA trains, and airport bus.',
  },
  {
    id: 'ximen-mrt',
    name: 'Ximen MRT Station',
    city: 'Taipei',
    district: 'Zhongzheng',
    category: 'transit',
    priority: 'recommended',
    coordinates: { lat: 25.0423, lng: 121.5085 },
    tags: ['mrt', 'ximending', 'blue-line', 'orange-line'],
    estimatedVisitMinutes: 5,
    description: 'Gateway MRT station to Ximending walking street.',
  },
  {
    id: 'taipei-101-mrt',
    name: 'Taipei 101 / World Trade Center MRT',
    city: 'Taipei',
    district: 'Xinyi',
    category: 'transit',
    priority: 'recommended',
    coordinates: { lat: 25.0327, lng: 121.5624 },
    tags: ['mrt', 'red-line', 'xinyi'],
    estimatedVisitMinutes: 5,
    description: 'MRT station directly connected to Taipei 101 mall.',
  },
  {
    id: 'songshan-airport',
    name: 'Taipei Songshan Airport (TSA)',
    city: 'Taipei',
    district: 'Songshan',
    category: 'transit',
    priority: 'optional',
    coordinates: { lat: 25.0697, lng: 121.5521 },
    tags: ['airport', 'domestic', 'songshan'],
    estimatedVisitMinutes: 30,
    description: 'Domestic airport in central Taipei, also serves some international routes.',
  },

  // ──────────────────────────────────────────────
  // NEW TAIPEI — JIUFEN, SHIFEN, TAMSUI
  // ──────────────────────────────────────────────
  {
    id: 'jiufen-old-street',
    name: 'Jiufen Old Street',
    city: 'New Taipei',
    district: 'Ruifang',
    category: 'attraction',
    priority: 'must_visit',
    coordinates: { lat: 25.1088, lng: 121.8438 },
    tags: ['old-street', 'lanterns', 'spirited-away', 'scenic', 'tea-houses', 'mountain'],
    estimatedVisitMinutes: 150,
    description: 'Atmospheric hillside town with red lanterns, tea houses, and ocean views. Inspiration for Spirited Away.',
  },
  {
    id: 'shifen-old-street',
    name: 'Shifen Old Street & Waterfall',
    city: 'New Taipei',
    district: 'Pingxi',
    category: 'attraction',
    priority: 'must_visit',
    coordinates: { lat: 25.0433, lng: 121.7828 },
    tags: ['sky-lanterns', 'waterfall', 'train-tracks', 'romantic', 'pingxi'],
    estimatedVisitMinutes: 120,
    description: 'Release sky lanterns over the train tracks, then visit Taiwan\'s widest waterfall.',
  },
  {
    id: 'shifen-waterfall',
    name: 'Shifen Waterfall',
    city: 'New Taipei',
    district: 'Pingxi',
    category: 'nature',
    priority: 'recommended',
    coordinates: { lat: 25.0494, lng: 121.7876 },
    tags: ['waterfall', 'nature', 'hiking', 'niagara-of-taiwan'],
    estimatedVisitMinutes: 60,
    description: 'Taiwan\'s widest waterfall — 40m wide, nicknamed the "Niagara of Taiwan".',
  },
  {
    id: 'yehliu-geopark',
    name: 'Yehliu Geopark',
    city: 'New Taipei',
    district: 'Wanli',
    category: 'nature',
    priority: 'recommended',
    coordinates: { lat: 25.2064, lng: 121.6905 },
    tags: ['geology', 'rocks', 'queen-head', 'ocean', 'coastal'],
    estimatedVisitMinutes: 90,
    description: 'Dramatic rocky coastline with bizarre wind-eroded geological formations.',
  },
  {
    id: 'tamsui-old-street',
    name: 'Tamsui Old Street',
    city: 'New Taipei',
    district: 'Tamsui',
    category: 'attraction',
    priority: 'recommended',
    coordinates: { lat: 25.1693, lng: 121.4443 },
    tags: ['old-street', 'sunset', 'riverside', 'fish-ball', 'agong-iron-egg'],
    estimatedVisitMinutes: 90,
    description: 'Charming riverside old street famous for fish balls and stunning sunsets.',
  },
  {
    id: 'golden-waterfall',
    name: 'Golden Waterfall (Huangjin Pubu)',
    city: 'New Taipei',
    district: 'Ruifang',
    category: 'photo_spot',
    priority: 'recommended',
    coordinates: { lat: 25.1055, lng: 121.8356 },
    tags: ['waterfall', 'yellow', 'gold', 'minerals', 'photo', 'unique'],
    estimatedVisitMinutes: 45,
    description: 'Naturally golden-colored waterfall caused by mineral-rich water from old gold mines.',
  },
  {
    id: 'yin-yang-sea',
    name: 'Yin Yang Sea',
    city: 'New Taipei',
    district: 'Ruifang',
    category: 'photo_spot',
    priority: 'recommended',
    coordinates: { lat: 25.105, lng: 121.853 },
    tags: ['ocean', 'minerals', 'yellow-sea', 'photo', 'unique', 'geology'],
    estimatedVisitMinutes: 30,
    description: 'Surreal ocean bay where mineral-rich yellow water meets blue ocean water.',
  },

  // ──────────────────────────────────────────────
  // TAOYUAN
  // ──────────────────────────────────────────────
  {
    id: 'taoyuan-airport',
    name: 'Taoyuan International Airport (TPE)',
    city: 'Taoyuan',
    district: 'Dayuan',
    category: 'transit',
    priority: 'must_visit',
    coordinates: { lat: 25.079651, lng: 121.234217 },
    tags: ['airport', 'international', 'departure', 'arrival', 'tpe'],
    estimatedVisitMinutes: 90,
    description: 'Taiwan\'s main international gateway — Terminals 1 and 2.',
  },
  {
    id: 'gloria-outlets-taoyuan',
    name: 'Gloria Outlets',
    city: 'Taoyuan',
    district: 'Zhongli',
    category: 'shopping',
    priority: 'optional',
    coordinates: { lat: 24.9657, lng: 121.2192 },
    tags: ['outlet', 'shopping', 'brands', 'discount', 'fashion'],
    estimatedVisitMinutes: 120,
    description: 'Large outlet mall with international brands near Taoyuan.',
  },

  // ──────────────────────────────────────────────
  // TAICHUNG
  // ──────────────────────────────────────────────
  {
    id: 'rainbow-village-taichung',
    name: 'Rainbow Village (Caihong Juancun)',
    city: 'Taichung',
    district: 'Nantun',
    category: 'photo_spot',
    priority: 'must_visit',
    coordinates: { lat: 24.135, lng: 120.6405 },
    tags: ['street-art', 'murals', 'colorful', 'instagram', 'rainbow', 'free'],
    estimatedVisitMinutes: 60,
    description: 'Vibrant village painted floor-to-ceiling with whimsical murals by 97-year-old artist.',
  },
  {
    id: 'miyahara-taichung',
    name: 'Miyahara Ice Cream (1920 Optician)',
    city: 'Taichung',
    district: 'Central',
    category: 'food',
    priority: 'must_visit',
    coordinates: { lat: 24.1385, lng: 120.6843 },
    tags: ['ice-cream', 'dessert', 'historic-building', 'pineapple-cake', 'gift'],
    estimatedVisitMinutes: 60,
    description: 'Iconic ice cream shop in a restored 1927 ophthalmologist\'s office — stunning interior.',
  },
  {
    id: 'gaomei-wetlands',
    name: 'Gaomei Wetlands',
    city: 'Taichung',
    district: 'Qingshui',
    category: 'nature',
    priority: 'recommended',
    coordinates: { lat: 24.3057, lng: 120.5455 },
    tags: ['wetlands', 'sunset', 'windmills', 'birds', 'scenic'],
    estimatedVisitMinutes: 90,
    description: 'Spectacular coastal wetlands with windmills — famous for golden sunset views.',
  },
  {
    id: 'fengjia-night-market',
    name: 'Fengjia Night Market',
    city: 'Taichung',
    district: 'Xitun',
    category: 'food',
    priority: 'recommended',
    coordinates: { lat: 24.1738, lng: 120.6461 },
    tags: ['night-market', 'street-food', 'largest', 'student', 'taichung'],
    estimatedVisitMinutes: 120,
    description: 'One of Taiwan\'s largest night markets — adjacent to Feng Chia University.',
  },

  // ──────────────────────────────────────────────
  // NANTOU
  // ──────────────────────────────────────────────
  {
    id: 'sun-moon-lake',
    name: 'Sun Moon Lake',
    city: 'Nantou',
    district: 'Yuchi',
    category: 'nature',
    priority: 'must_visit',
    coordinates: { lat: 23.8569, lng: 120.9161 },
    tags: ['lake', 'scenic', 'cycling', 'boat', 'aboriginal', 'romantic'],
    estimatedVisitMinutes: 240,
    description: 'Taiwan\'s largest lake — crystal clear waters surrounded by mountains, great for cycling.',
  },
  {
    id: 'xitou-nature-area',
    name: 'Xitou Nature Education Area',
    city: 'Nantou',
    district: 'Lugu',
    category: 'nature',
    priority: 'optional',
    coordinates: { lat: 23.6675, lng: 120.7961 },
    tags: ['forest', 'bamboo', 'hiking', 'nature', 'cool-climate'],
    estimatedVisitMinutes: 180,
    description: 'Dense bamboo forest and hiking trails in the mountains of central Taiwan.',
  },

  // ──────────────────────────────────────────────
  // TAIPEI — MORE ATTRACTIONS & PHOTO SPOTS
  // ──────────────────────────────────────────────
  {
    id: 'huashan-creative-park',
    name: 'Huashan 1914 Creative Park',
    city: 'Taipei',
    district: 'Zhongzheng',
    category: 'attraction',
    priority: 'recommended',
    coordinates: { lat: 25.0444, lng: 121.5294 },
    tags: ['creative', 'art', 'market', 'industrial', 'exhibitions', 'instagrammable'],
    estimatedVisitMinutes: 90,
    description: 'Repurposed 1914 winery complex hosting arts markets, food, and pop-up events.',
  },
  {
    id: 'songshan-cultural-park',
    name: 'Songshan Cultural & Creative Park',
    city: 'Taipei',
    district: 'Xinyi',
    category: 'attraction',
    priority: 'optional',
    coordinates: { lat: 25.0443, lng: 121.5593 },
    tags: ['creative', 'design', 'cultural', 'park', 'industrial'],
    estimatedVisitMinutes: 60,
    description: 'Former tobacco factory turned creative design hub near Taipei City Hall.',
  },
  {
    id: 'daan-park',
    name: 'Da\'an Forest Park',
    city: 'Taipei',
    district: 'Da\'an',
    category: 'nature',
    priority: 'optional',
    coordinates: { lat: 25.0287, lng: 121.5355 },
    tags: ['park', 'free', 'walking', 'lake', 'jogging', 'picnic'],
    estimatedVisitMinutes: 60,
    description: 'Taipei\'s lungs — large urban park with lake, jogging paths and outdoor stages.',
  },
  {
    id: 'taipei-dome-xinyi',
    name: 'Taipei Dome / Xinyi District',
    city: 'Taipei',
    district: 'Xinyi',
    category: 'shopping',
    priority: 'optional',
    coordinates: { lat: 25.0362, lng: 121.5587 },
    tags: ['shopping', 'xinyi', 'malls', 'nightlife', 'restaurants'],
    estimatedVisitMinutes: 120,
    description: 'Xinyi entertainment district with top malls, restaurants, and night views of Taipei 101.',
  },
  {
    id: 'dihua-street',
    name: 'Dihua Street (Dadaocheng)',
    city: 'Taipei',
    district: 'Datong',
    category: 'attraction',
    priority: 'recommended',
    coordinates: { lat: 25.0565, lng: 121.5098 },
    tags: ['historic', 'traditional', 'dried-goods', 'fabric', 'lunar-new-year'],
    estimatedVisitMinutes: 90,
    description: 'One of Taipei\'s oldest streets, famous for traditional goods, herbs, and fabric shops.',
  },

  // ──────────────────────────────────────────────
  // TRANSPORT HUBS
  // ──────────────────────────────────────────────
  {
    id: 'taichung-hsr',
    name: 'Taichung HSR Station',
    city: 'Taichung',
    district: 'Wuri',
    category: 'transit',
    priority: 'recommended',
    coordinates: { lat: 24.1122, lng: 120.6143 },
    tags: ['hsr', 'high-speed-rail', 'taichung', 'transport'],
    estimatedVisitMinutes: 15,
    description: 'High-speed rail station for Taichung — connects to Taipei in ~45 minutes.',
  },
  {
    id: 'airport-mrt-a1',
    name: 'Airport MRT – Taipei Main (A1)',
    city: 'Taipei',
    district: 'Zhongzheng',
    category: 'transit',
    priority: 'must_visit',
    coordinates: { lat: 25.0478, lng: 121.5171 },
    tags: ['airport-mrt', 'express', 'taoyuan', 'checkin', 'a1'],
    estimatedVisitMinutes: 5,
    description: 'Boarding point for Airport Express (A1) — reach Taoyuan Airport in 35 min.',
  },
]

// ─── Backwards-compatibility alias for existing imports ─────────────────────
// Some pages still import TAIWAN_PRESETS — keep this until migrated.
export interface TaiwanPresetPlace {
  name: string
  address: string
  latitude: number
  longitude: number
  category: 'food' | 'attraction' | 'shopping' | 'night_market' | 'cafe' | 'hotel' | 'convenience_store' | 'other'
  priority: 'low' | 'medium' | 'high' | 'must_visit'
}

export const TAIWAN_PRESETS: TaiwanPresetPlace[] = taiwanPlaces.map(p => ({
  name: p.name,
  address: [p.district, p.city, 'Taiwan'].filter(Boolean).join(', '),
  latitude: p.coordinates.lat,
  longitude: p.coordinates.lng,
  category: (
    p.category === 'nature' || p.category === 'museum' || p.category === 'temple' || p.category === 'photo_spot'
      ? 'attraction'
      : p.category === 'accommodation'
      ? 'hotel'
      : p.category === 'transit'
      ? 'other'
      : p.category
  ) as TaiwanPresetPlace['category'],
  priority: (
    p.priority === 'must_visit' ? 'must_visit'
    : p.priority === 'recommended' ? 'high'
    : 'medium'
  ) as TaiwanPresetPlace['priority'],
}))
