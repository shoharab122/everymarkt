// =====================================================================
// Everymarkt search · what words mean.
//
// A customer types "juta", "জুতা", "shoes" or "footwear" and wants the same thing. Every line here is one thing you can buy:
//   what to show | which products (kind from looks.js, or the words in the name) | every way people write it
// Add a word to a line and the search knows it from then on. English, Bangla and Bangla in English letters.
// =====================================================================
// A word with ? is only a question: who types "light" wants a lamp, but a "Light cleansing oil" is no lamp.
// [name for suggestions, { g: kind, s: part of that kind, t: type of the product form }, 'word|word|two words|…']
export const THINGS = [
  ['wallet', { g: 'wallet' }, 'wallet|money bag|moneybag|manibag|mani bag|purse?|ওয়ালেট|মানিব্যাগ|মানি ব্যাগ|পার্স'],
  ['card holder', { g: 'wallet', s: 'cards' }, 'card holder|cardholder|card wallet|কার্ড হোল্ডার'],
  ['handbag', { g: 'bag', s: 'handbags' }, 'handbag|hand bag|side bag|shoulder bag|crossbody|cross body|crossbody bag|vanity bag|vanity?|satchel|clutch|purse?|ladies bag|হ্যান্ডব্যাগ|হ্যান্ড ব্যাগ|সাইড ব্যাগ|ভ্যানিটি ব্যাগ|লেডিস ব্যাগ'],
  ['tote bag', { g: 'bag', s: 'totes' }, 'tote|tote bag|টোট ব্যাগ'],
  ['backpack', { g: 'bag', s: 'backpacks' }, 'backpack|back pack|school bag|schoolbag|laptop bag|college bag|ব্যাকপ্যাক|স্কুল ব্যাগ|ল্যাপটপ ব্যাগ|কলেজ ব্যাগ'],
  ['travel bag', { g: 'bag', s: 'luggage' }, 'travel bag|luggage|suitcase|trolley|trolley bag|ট্রাভেল ব্যাগ|ট্রলি|লাগেজ'],
  ['bag', { g: 'bag' }, 'bag|beg|ব্যাগ'],
  ['sneakers', { g: 'shoes', s: 'sneakers' }, 'sneaker|keds|kets|trainer|running shoe|sports shoe|sport shoe|casual shoe|স্নিকার|স্নিকার্স|কেডস'],
  ['sandals', { g: 'shoes', s: 'sandals' }, 'sandal|slipper|slide?|flip flop|sendel|sandel|chappal|স্যান্ডেল|সেন্ডেল|চপ্পল|স্লিপার'],
  ['heels', { g: 'shoes', s: 'heels' }, 'heel|high heel|pump?|হিল|হাই হিল'],
  ['boots', { g: 'shoes', s: 'boots' }, 'boot|hiking boot|বুট'],
  ['loafers', { g: 'shoes', s: 'loafers' }, 'loafer|moccasin|লোফার'],
  ['formal shoes', { g: 'shoes', s: 'formal' }, 'formal shoe|office shoe|oxford|ফরমাল জুতা'],
  ['shoes', { g: 'shoes' }, 'shoe|footwear|foot wear|juta|juto|jutta|জুতা|জুতো|শু|সু'],
  ['t-shirt', { g: 'clothing', s: 'tshirts' }, 't shirt|tshirt|tee?|genji|ganji|টি শার্ট|টিশার্ট|টি-শার্ট|গেঞ্জি'],
  ['polo shirt', { g: 'clothing', s: 'polos' }, 'polo|polo shirt|পোলো'],
  ['shirt', { g: 'clothing', s: 'shirts' }, 'shirt|শার্ট'],
  ['panjabi', { g: 'clothing', s: 'panjabi' }, 'panjabi|punjabi|panjabee|পাঞ্জাবি|পাঞ্জাবী'],
  ['kurti', { g: 'clothing', s: 'kurti' }, 'kurti|kurta|kameez|kamiz|salwar|three piece|threepiece|3 piece|3pcs|কুর্তি|কামিজ|সালোয়ার|থ্রি পিস|থ্রিপিস'],
  ['dress', { g: 'clothing', s: 'dress' }, 'dress|gown|frock|jama|ড্রেস|গাউন|ফ্রক|জামা'],
  ['borka', { g: 'clothing', s: 'modest' }, 'borka|burka|burqa|abaya|বোরকা|আবায়া'],
  ['hijab', {}, 'hijab|scarf|orna|dupatta|হিজাব|ওড়না|স্কার্ফ'],
  ['jacket', { g: 'clothing', s: 'jackets' }, 'jacket|hoodie|sweater|sweatshirt|জ্যাকেট|হুডি|সোয়েটার'],
  ['pants', { g: 'clothing', s: 'pants' }, 'pant|jean|trouser|shorts?|প্যান্ট|জিন্স|ট্রাউজার'],
  ['saree', { g: 'saree' }, 'saree|sari?|shari|sharee|shareee|শাড়ি|শাড়ী'],
  ['clothing', { g: 'clothing' }, 'clothes|clothing|cloth?|kapor|garment|পোশাক|কাপড়|জামাকাপড়'],
  ['raincoat', {}, 'raincoat|rain coat|রেইনকোট|রেইন কোট'],
  ['earrings', {}, 'earring|ear ring|earing|ear ringing|jhumka|jhumko|kaner dul|dul?|কানের দুল|দুল|ঝুমকা|ইয়ারিং'],
  ['ring', {}, 'ring|finger ring|angti|aangti|আংটি|রিং'],
  ['necklace', {}, 'necklace|neckless|neck lace|neck less|pendant|pendent|locket|mala|নেকলেস|হার|লকেট|মালা|পেনডেন্ট'],
  ['bracelet', {}, 'bracelet|braclet|braclete|bangle|churi|chudi|bala?|ব্রেসলেট|চুড়ি|বালা'],
  ['brooch', {}, 'brooch|broch|ব্রোচ'],
  ['jewellery', { g: 'jewellery' }, 'jewellery|jewelry|jewelery|jewellry|jwelery|ornament|gohona|গহনা|গয়না|জুয়েলারি|অলংকার'],
  ['watch', { g: 'watches' }, 'watch|wrist watch|smart watch|smartwatch|ghori|gori?|ঘড়ি|ওয়াচ|স্মার্ট ওয়াচ'],
  ['sunglasses', {}, 'sunglass|sunglasses|shades?|chosma|সানগ্লাস|চশমা'],
  ['face wash', {}, 'face wash|facewash|cleanser|face cleanser|facial wash|cleansing gel|cleansing foam|micellar|ফেসওয়াশ|ফেস ওয়াশ'],
  ['sunscreen', {}, 'sunscreen|sun screen|sunblock|sun block|sun cream|suncream|sunscrin|spf?|সানস্ক্রিন|সান স্ক্রিন|সানব্লক'],
  ['moisturizer', {}, 'moisturizer|moisturiser|moisturizing|moisturising|moisturizing cream|moisturising cream|moistrizer|ময়েশ্চারাইজার|ময়শ্চারাইজার'],
  ['serum', {}, 'serum|ampoule|seram|সিরাম|সেরাম'],
  ['face mask', {}, 'face mask|facial mask|facemask|ফেস মাস্ক|ফেসমাস্ক'],
  ['mask', {}, 'mask|মাস্ক'],
  ['cream', {}, 'cream|creame|ক্রিম|ক্রীম'],
  ['lotion', {}, 'lotion|লোশন'],
  ['acne care', {}, 'acne|pimple|bron?|brn?|ব্রণ|ব্রন|পিম্পল'],
  ['brightening', {}, 'whitening|brightening|brighten|forsa|fairness?|ফর্সা|উজ্জ্বল'],
  ['shampoo', {}, 'shampoo|শ্যাম্পু|স্যাম্পু'],
  ['conditioner', {}, 'conditioner|কন্ডিশনার'],
  ['hair oil', {}, 'hair oil|chuler tel|চুলের তেল|হেয়ার অয়েল'],
  ['soap', {}, 'soap|body wash|bodywash|shower gel|saban|shaban|সাবান|বডি ওয়াশ|শাওয়ার জেল'],
  ['sanitary pads', {}, 'sanitary pad|sanitary napkin|napkin|pad?|period pad|menstrual|panty liner|স্যানিটারি ন্যাপকিন|ন্যাপকিন|প্যাড|স্যানিটারি প্যাড'],
  ['diapers', {}, 'diaper|pampers|baby diaper|ডায়াপার|প্যাম্পার্স|ডাইপার'],
  ['wipes & tissue', {}, 'wipe|wet wipe|baby wipe|tissue|টিস্যু|ওয়াইপস'],
  ['toothpaste', {}, 'toothpaste|tooth paste|toothbrush|tooth brush|dater brush|টুথপেস্ট|টুথব্রাশ'],
  ['hair removal', {}, 'hair removal|hair remover|veet|wax?'],
  ['skin care', { t: 'beauty' }, 'skin care|skincare|skin?|স্কিন কেয়ার|স্কিনকেয়ার|ত্বক'],
  ['makeup', { t: 'makeup' }, 'makeup|make up|mekup|makup|মেকআপ|মেকাপ|মেক আপ'],
  ['cosmetics', { g: 'beauty' }, 'cosmetic|beauty?|beauty product|কসমেটিক|কসমেটিকস|কসমেটিক্স|প্রসাধনী'],
  ['lipstick', {}, 'lipstick|lip stick|lipistick|lipstic|লিপস্টিক|লিপিস্টিক'],
  ['lip gloss', {}, 'lip gloss|lipgloss|lip oil|lip tint|lip glos|fat oil|লিপগ্লস|লিপ গ্লস'],
  ['lip liner', {}, 'lip liner|lipliner|লিপলাইনার'],
  ['lip care', {}, 'lip balm|lipbalm|lip care|lip mask|lipmask|lip jel|lip gel|লিপবাম|লিপ বাম|লিপজেল'],
  ['eyeliner', {}, 'eyeliner|eye liner|ai liner|আইলাইনার|আই লাইনার'],
  ['kajal', {}, 'kajal|kajol|kohl|কাজল'],
  ['mascara', {}, 'mascara|maskara|মাসকারা|মাস্কারা'],
  ['eyeshadow', {}, 'eyeshadow|eye shadow|আইশ্যাডো'],
  ['foundation', {}, 'foundation|bb cream|cc cream|ফাউন্ডেশন'],
  ['face powder', {}, 'face powder|setting powder|compact powder|powder cake|makeup powder|ফেস পাউডার'],
  ['blush', {}, 'blush|blusher|contour|highlighter|ব্লাশ'],
  ['nails', {}, 'nail|fake nail|nail polish|nailpolish|nail sticker|nokh|nel polish|নখ|নেইল|নেলপলিশ|নেইল পলিশ'],
  ['hair clip', {}, 'hair clip|hairclip|hair band|hairband|claw clip|clip|চুলের ক্লিপ|ক্লিপ|হেয়ার ব্যান্ড|হেয়ার ক্লিপ'],
  ['perfume', { g: 'perfume' }, 'perfume|parfum|parfume|fragrance|scent|sent?|attar|ator?|atar|body spray|bodyspray|body mist|body splash|deodorant|পারফিউম|আতর|বডি স্প্রে|সেন্ট|সুগন্ধি|পারফিউমস'],
  ['tea', {}, 'tea|cha?|চা|টি'],
  ['salt', {}, 'salt|lobon|লবণ|লবন|সল্ট'],
  ['powder', {}, 'powder|gura|guri|পাউডার|গুঁড়া|গুড়া|গুঁড়ো'],
  ['honey', {}, 'honey|modhu|মধু'],
  ['amloki', {}, 'amloki|amla|amlaki|আমলকি|আমলকী'],
  ['beetroot', {}, 'beetroot|beet root|bitrut|বিটরুট|বিট রুট'],
  ['spearmint', {}, 'spearmint|spiarmint|pudina|স্পিয়ারমেন্ট|পুদিনা'],
  ['dates', {}, 'khejur|khajur|খেজুর'],
  ['groceries', { g: 'food' }, 'grocery|food|khabar|মুদি|খাবার'],
  ['mobile phone', { t: 'phones' }, 'phone?|mobile?|smartphone?|smart phone?|iphone?|মোবাইল|ফোন|আইফোন'],
  ['charger', {}, 'charger|charging|adapter|চার্জার'],
  ['headphones', {}, 'headphone|head phone|earphone|earbud|airpod|airbud|head set|headset|হেডফোন|ইয়ারফোন|এয়ারপড'],
  ['power bank', {}, 'power bank|powerbank|পাওয়ার ব্যাংক'],
  ['phone cover', {}, 'phone cover|mobile cover|back cover|phone case|মোবাইল কভার'],
  ['lamp', {}, 'lamp|light?|night light|বাতি|লাইট|ল্যাম্প'],
  ['toys', { t: 'baby' }, 'toy|khelna|খেলনা'],
  ['home & kitchen', { g: 'home' }, 'kitchen|home decor|রান্নাঘর'],
  ['gift', {}, 'gift|gift item|present?|upohar|uphar|উপহার|গিফট'],
]
// colours: found in the name and in the colours a customer can choose
export const COLOURS = `black|kalo|কালো|ব্ল্যাক
white|sada|shada|সাদা
red|lal|laal|লাল
blue|nil|neel|নীল|ব্লু
navy|navy blue
sky blue|akashi|আকাশি
green|sobuj|shobuj|সবুজ
olive
yellow|holud|হলুদ
pink|golapi|গোলাপি|গোলাপী
purple|violet|beguni|বেগুনি
brown|badami|বাদামি|বাদামী
grey|gray|ছাই
orange|komola|কমলা
maroon|মেরুন
gold|golden|sonali|সোনালি|গোল্ডেন
silver|rupali|রুপালি
beige|cream colour|off white
taupe
mocha`.split('\n').map(l => l.split('|'))
// for whom. b and g: a boy or a man, a girl or a woman, nobody can know
export const WHO = {
  m: 'men|mens|man|mans|gent|gents|male|husband|boyfriend|father|ছেলেদের|পুরুষ|পুরুষদের|জেন্টস|cheleder|chele|purush',
  w: 'women|womens|woman|womans|lady|ladies|female|wife|girlfriend|mother|মেয়েদের|মহিলা|মহিলাদের|নারী|নারীদের|লেডিস|meyeder|meye|mohila',
  k: 'kid|kids|child|children|childrens|toddler|বাচ্চা|বাচ্চাদের|শিশু|শিশুদের|bacca|baccader|baccha|bacchader|shishu',
  b: 'boy|boys|ছেলে', g: 'girl|girls|মেয়ে',
}
// words that say nothing about the product
export const SMALL = 'for the a an of with in on to and or by from at is it i my me we need want show find buy get some any please best good nice better quality online shop store price prices dam dame koto taka tk bdt bangladesh bd item items product products type types all er jonno jonyo জন্য এর দাম কত টাকা টাকার সব ভালো ভাল চাই লাগবে কিনতে সেরা পণ্য'
export const CHEAP = 'cheap|cheapest|budget|low price|lowest price|affordable|kom dame|kom dam|shosta|sosta|সস্তা|কম দামে|কম দামের|কম দাম'
export const DEAL = 'offer|offers|sale|on sale|discount|discounts|deal|deals|flash deal|flash deals|অফার|ছাড়|ডিসকাউন্ট'
export const FRESH = 'new arrival|new arrivals|just arrived|latest|newest|নতুন'
