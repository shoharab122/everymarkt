// =====================================================================
// Everymarkt · what each kind of product needs (like the category templates of the big marketplaces).
// Only the Seller Centre and the admin load this file.
//
// A type: k key · n name · m words that recognise it from the category (English + Bangla)
//   axes  : options the customer chooses. [name, groups of ready-made values]. A seller uses up to 2 and can type own values.
//   f     : details. [label, choices | 'text' | 'date' | 'long', { r: required, ph: example }]
//   chart : columns of the size guide (inches)
// To add a type: copy a block. To add a field: add a line. Nothing else has to change.
// =====================================================================
import { axesOf, byLabel, hasOpts, isColour, optStock, tracked, variantsOf, COLOURS } from './options.js'

const COL = ['Colour', [COLOURS]]
const YN = ['Yes', 'No']
const ORIGIN = ['Country of origin', ['Bangladesh', 'China', 'India', 'Pakistan', 'Thailand', 'Korea', 'Japan', 'Malaysia', 'Vietnam', 'Turkey', 'UAE', 'UK', 'USA', 'Germany', 'France']]
const WARR = ['Warranty', ['No warranty', '7 days replacement', '1 month', '3 months', '6 months', '1 year', '2 years', '3 years', '5 years']]
const WARR1 = [...WARR, { r: 1 }]
const COND = ['Condition', ['New', 'Refurbished', 'Used - like new', 'Used - good'], { r: 1 }]
const BOX = ['What is in the box', 'text', { ph: 'e.g. 1 phone, charger, cable, manual' }]
const DIM = ['Size (L × W × H)', 'text', { ph: 'e.g. 30 × 20 × 10 cm' }]
const WT = ['Weight', 'text', { ph: 'e.g. 450 g' }]
const NET = ['Net weight or volume', 'text', { ph: 'e.g. 50 ml or 25 g' }]
const EXP = ['Expiry date', 'date', { r: 1 }], EXP0 = ['Expiry date', 'date']
const FAB = ['Cotton', 'Cotton blend', 'Linen', 'Polyester', 'Georgette', 'Chiffon', 'Silk', 'Half silk', 'Viscose', 'Rayon', 'Denim', 'Khadi', 'Velvet', 'Net', 'Wool', 'Fleece', 'Knit / jersey', 'Lycra / spandex']
const CARE = ['Care', ['Machine wash', 'Hand wash', 'Dry clean only', 'Do not wash'], {}]
const PATT = ['Pattern', ['Plain', 'Printed', 'Striped', 'Checked', 'Embroidered', 'Block print', 'Floral', 'Graphic']]
const OCC = ['Occasion', ['Casual', 'Office / formal', 'Party', 'Wedding', 'Eid / festival', 'Sports', 'Home wear']]
const LETTERS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL']
const nums = (a, b, s = 1) => { const o = []; for (let i = a; i <= b; i += s) o.push(String(i)); return o }

export const TYPES = [
  { k: 'kids', n: "Kids' & baby clothing", m: /(kid|child|baby|boy|girl|infant|toddler|শিশু|বাচ্চা).*(cloth|wear|dress|fashion|পোশাক)|(cloth|wear|dress|fashion).*(kid|child|baby|boy|girl)/i,
    axes: [COL, ['Size', [['0-3 months', '3-6 months', '6-9 months', '9-12 months', '12-18 months', '18-24 months'], ['2-3 years', '3-4 years', '4-5 years', '5-6 years', '7-8 years', '9-10 years', '11-12 years', '13-14 years']]]],
    f: [['For', ['Boys', 'Girls', 'Boys & girls'], { r: 1 }], ['Product', ['Set', 'Frock / dress', 'T-shirt', 'Shirt', 'Panjabi', 'Pants', 'Shorts', 'Romper', 'Jacket / hoodie', 'Sleepwear', 'Innerwear']], ['Fabric', FAB, { r: 1 }], PATT, ['Sleeve', ['Sleeveless', 'Short sleeve', '3/4 sleeve', 'Full sleeve']], ['Closure', ['Pull on', 'Button', 'Zip', 'Snap buttons', 'Elastic']], ['Pieces in the set', 'text', { ph: 'e.g. 2 (top + pants)' }], CARE, ORIGIN], chart: ['Chest', 'Length'] },
  { k: 'saree', n: 'Saree & unstitched fabric', m: /saree|sari|unstitch|শাড়ি|শাড়ি|থ্রি ?পিস|fabric|three ?piece/i,
    axes: [COL, ['Size', [['Free size', 'Unstitched'], ['36', '38', '40', '42', '44', '46']]]],
    f: [['Product', ['Saree', 'Unstitched three piece', 'Fabric by the yard', 'Lehenga', 'Blouse piece'], { r: 1 }], ['Fabric', ['Cotton', 'Tant', 'Jamdani', 'Muslin', 'Silk', 'Half silk', 'Katan', 'Banarasi', 'Georgette', 'Chiffon', 'Linen', 'Organza', 'Net'], { r: 1 }], ['Work', ['Plain', 'Printed', 'Embroidered', 'Zari', 'Hand paint', 'Block print', 'Stone / sequin']], ['Length', 'text', { ph: 'e.g. 12 haat / 5.5 m' }], ['Blouse piece included', YN], OCC, ['Pieces in the set', 'text', { ph: 'e.g. Kameez, salwar, orna' }], CARE, ORIGIN] },
  { k: 'shoes', n: 'Shoes & sandals', m: /shoe|sandal|sneaker|footwear|slipper|heel|boot|loafer|জুতা|স্যান্ডেল/i,
    axes: [['Size', [nums(35, 46), nums(20, 34)]], COL],
    f: [['For', ['Women', 'Men', 'Unisex', 'Boys', 'Girls'], { r: 1 }], ['Product', ['Sneakers', 'Sandals', 'Formal shoes', 'Loafers', 'Heels', 'Flats', 'Slippers', 'Boots', 'Sports shoes', 'Kids shoes']], ['Upper material', ['Leather', 'Artificial leather', 'Canvas', 'Mesh', 'Suede', 'Rubber', 'Textile'], { r: 1 }], ['Sole', ['Rubber', 'PVC', 'EVA', 'TPR', 'PU', 'Leather']], ['Closure', ['Lace-up', 'Slip-on', 'Velcro', 'Buckle', 'Zip']], ['Heel height', 'text', { ph: 'e.g. Flat, 2 inch' }], OCC, WARR, ORIGIN], chart: ['Foot length'] },
  { k: 'bags', n: 'Bags, wallets & luggage', m: /\bbags?\b|backpack|wallet|purse|luggage|handbag|clutch|trolley|ব্যাগ/i,
    axes: [COL, ['Size', [['Small', 'Medium', 'Large', 'One size'], ['20 inch', '24 inch', '28 inch']]]],
    f: [['For', ['Women', 'Men', 'Unisex', 'Kids'], { r: 1 }], ['Product', ['Handbag', 'Shoulder bag', 'Crossbody', 'Tote', 'Backpack', 'Laptop bag', 'Wallet', 'Clutch', 'School bag', 'Travel bag / trolley']], ['Material', ['Leather', 'Artificial leather', 'Canvas', 'Nylon', 'Polyester', 'Jute', 'Cotton', 'ABS / polycarbonate'], { r: 1 }], ['Closure', ['Zip', 'Magnet', 'Buckle', 'Drawstring', 'Open']], ['Compartments', 'text', { ph: 'e.g. 3' }], DIM, ['Fits laptop', ['No', '13 inch', '14 inch', '15.6 inch', '17 inch']], ['Water resistant', YN], WT, WARR, ORIGIN] },
  { k: 'watches', n: 'Watches', m: /watch|ঘড়ি|ঘড়ি/i,
    axes: [COL, ['Strap size', [['Adjustable', '38 mm', '40 mm', '42 mm', '44 mm', '46 mm']]]],
    f: [['For', ['Men', 'Women', 'Unisex', 'Kids'], { r: 1 }], ['Product', ['Analog watch', 'Digital watch', 'Smart watch', 'Couple set'], { r: 1 }], ['Strap material', ['Leather', 'Artificial leather', 'Stainless steel', 'Silicone', 'Metal', 'Nylon']], ['Case size', 'text', { ph: 'e.g. 42 mm' }], ['Movement', ['Quartz', 'Automatic', 'Digital', 'Smart']], ['Water resistance', ['Not water resistant', 'Splash proof', '3 ATM', '5 ATM', 'IP67', 'IP68']], ['Battery life', 'text', { ph: 'Smart watch: e.g. 7 days' }], ['Works with', 'text', { ph: 'Smart watch: e.g. Android 8+, iOS 12+' }], BOX, WARR, ORIGIN] },
  { k: 'jewellery', n: 'Jewellery & accessories', m: /jewel|ornament|\brings?\b(?! ?light)|necklace|\bear+ ?ings?\b|bra[cs]e?let|pend[ae]nt|locket|\bbroo?ch|anklet|nose ?pin|bangle|(hair|small|claw|baby) ?(clips?|bands?|bans?|pins?|ties?)\b|scrunch|sunglass|belt|\bcaps?\b|hijab|scarf|গহনা|গয়না|(^|fashion |women.{0,3} |men.{0,3} |ladies |& )accessor(y|ies)$/i,
    axes: [['Colour', [['Gold', 'Silver', 'Rose gold', 'Black', 'White', 'Red', 'Green', 'Blue', 'Multicolour']]], ['Size', [['Free size', 'Adjustable'], ['6', '7', '8', '9', '10'], ['2.4', '2.6', '2.8', '2.10']]]],
    f: [['For', ['Women', 'Men', 'Unisex', 'Kids'], { r: 1 }], ['Product', ['Necklace', 'Earrings', 'Ring', 'Bracelet', 'Bangles', 'Jewellery set', 'Nose pin', 'Hijab / scarf', 'Sunglasses', 'Belt', 'Cap / hat', 'Hair accessory', 'Tie / cufflinks'], { r: 1 }], ['Material', ['Alloy', 'Brass', 'Stainless steel', '925 silver', 'Gold', 'Gold plated', 'Copper', 'Beads', 'Pearl', 'Leather', 'Fabric', 'Plastic'], { r: 1 }], ['Stone', 'text', { ph: 'e.g. Zircon, none' }], ['Pieces in the pack', 'text', { ph: 'e.g. 1 pair' }], OCC, ['Care', 'text', { ph: 'e.g. Keep away from water and perfume' }], WARR, ORIGIN] },
  { k: 'phonesacc', n: 'Phone accessories', m: /(phone|mobile|gadget).*(accessor|cover|case|charger)|charger|power ?bank|phone case|earphone|headphone|earbud|cable|gadget|audio|speaker|(phone|mobile).*accessor/i,
    axes: [COL, ['Model', []], ['Length', [['1 m', '1.5 m', '2 m', '3 m']]]],
    f: [['Product', ['Cover / case', 'Screen protector', 'Charger', 'Cable', 'Power bank', 'Earphones', 'Earbuds', 'Headphones', 'Speaker', 'Holder / stand', 'Memory card', 'Smart gadget'], { r: 1 }], ['Works with', 'text', { r: 1, ph: 'e.g. Samsung A15, all Type-C phones' }], ['Connector', ['Type-C', 'Lightning', 'Micro USB', 'USB-A', '3.5 mm', 'Bluetooth', 'Wireless']], ['Power / output', 'text', { ph: 'e.g. 20 W' }], ['Battery capacity', 'text', { ph: 'e.g. 10000 mAh' }], ['Bluetooth version', 'text', { ph: 'e.g. 5.3' }], ['Material', 'text', { ph: 'e.g. Silicone' }], BOX, WARR1, ORIGIN] },
  { k: 'phones', n: 'Mobile phones & tablets', m: /phone|mobile|tablet|মোবাইল/i,
    axes: [COL, ['Storage', [['4 + 64 GB', '4 + 128 GB', '6 + 128 GB', '8 + 128 GB', '8 + 256 GB', '12 + 256 GB', '12 + 512 GB']]]],
    f: [COND, ['Model', 'text', { r: 1, ph: 'e.g. Galaxy A15' }], ['Network', ['2G', '3G', '4G', '5G', 'Wi-Fi only'], { r: 1 }], ['Screen', 'text', { ph: 'e.g. 6.5 inch AMOLED, 90 Hz' }], ['Processor', 'text', { ph: 'e.g. Helio G99' }], ['Main camera', 'text', { ph: 'e.g. 50 MP + 5 MP' }], ['Front camera', 'text', { ph: 'e.g. 13 MP' }], ['Battery', 'text', { ph: 'e.g. 5000 mAh, 25 W' }], ['Operating system', 'text', { ph: 'e.g. Android 14' }], ['SIM', ['Single SIM', 'Dual SIM', 'eSIM', 'SIM + eSIM']], ['Official in Bangladesh (BTRC)', ['Official', 'Unofficial'], { r: 1 }], BOX, WARR1] },
  { k: 'computers', n: 'Computers & laptops', m: /computer|laptop|\bpc\b|monitor|printer|keyboard|mouse|router|কম্পিউটার/i,
    axes: [COL, ['Memory & storage', [['8 GB + 256 GB', '8 GB + 512 GB', '16 GB + 512 GB', '16 GB + 1 TB']]]],
    f: [['Product', ['Laptop', 'Desktop', 'Monitor', 'Keyboard', 'Mouse', 'Printer', 'Router', 'Storage / SSD', 'RAM', 'Webcam', 'Other part'], { r: 1 }], COND, ['Model', 'text', { r: 1, ph: 'e.g. IdeaPad Slim 3' }], ['Processor', 'text', { ph: 'e.g. Core i5 12th gen' }], ['Graphics', 'text', { ph: 'e.g. Intel Iris Xe' }], ['Screen', 'text', { ph: 'e.g. 15.6 inch Full HD' }], ['Operating system', 'text', { ph: 'e.g. Windows 11' }], ['Connection', 'text', { ph: 'e.g. USB, Bluetooth, Wi-Fi 6' }], ['Works with', 'text', { ph: 'e.g. Windows, Mac' }], WT, BOX, WARR1, ORIGIN] },
  { k: 'appliances', n: 'Electronics & home appliances', m: /electronic|electric|applian|\btv\b|television|fridge|fan\b|blender|iron\b|cooker|kettle|light|ইলেকট্র/i,
    axes: [COL, ['Capacity', [['1 L', '1.5 L', '1.8 L', '2 L', '3 L', '5 L']]], ['Size', [['24 inch', '32 inch', '43 inch', '50 inch', '55 inch'], ['Small', 'Medium', 'Large']]]],
    f: [['Model', 'text', { r: 1, ph: 'Model number on the box' }], ['Power', 'text', { ph: 'e.g. 750 W' }], ['Voltage', ['220-240 V', '110 V', 'Battery', 'USB / 5 V', 'Rechargeable']], ['Material', 'text', { ph: 'e.g. Stainless steel, plastic' }], ['Main functions', 'text', { ph: 'e.g. Grind, blend, juice' }], DIM, WT, ['Cable length', 'text', { ph: 'e.g. 1.2 m' }], BOX, WARR1, ORIGIN] },
  { k: 'makeup', n: 'Make-up', m: /make ?-?up|lip ?(stick|gloss|liner|oil|tint|balm)|\bfat oil\b|cosmetic|foundation|\bnails?\b|eye ?(liner|shadow)|mascara|\bkajal\b|concealer|highlighter|\bblush|contour|powder (puff|cake)|(setting|compact|face) powder|প্রসাধনী/i,
    axes: [['Shade', []], ['Volume', [['2 ml', '3.5 g', '5 ml', '10 ml', '30 ml']]]],
    f: [['Product', ['Lipstick', 'Lip gloss / tint', 'Foundation', 'Concealer', 'Powder', 'Blush', 'Highlighter', 'Eyeshadow', 'Eyeliner', 'Mascara', 'Kajal', 'Nail polish', 'Make-up set', 'Brush / tool'], { r: 1 }], EXP, NET, ['Finish', ['Matte', 'Dewy', 'Glossy', 'Satin', 'Shimmer', 'Natural']], ['Skin type', ['All skin types', 'Oily', 'Dry', 'Combination', 'Sensitive']], ['Lasting time', 'text', { ph: 'e.g. Up to 12 hours' }], ['Waterproof', YN], ['Ingredients', 'long', { ph: 'As written on the pack' }], ['How to use', 'long', {}], ['100% authentic', YN, { r: 1 }], ORIGIN] },
  { k: 'perfume', n: 'Perfume & fragrance', m: /perfume|fragrance|attar|body ?spray|আতর|সুগন্ধি/i,
    axes: [['Volume', [['3 ml', '6 ml', '10 ml', '12 ml', '30 ml', '50 ml', '100 ml', '150 ml', '200 ml']]], ['Scent', []]],
    f: [['For', ['Women', 'Men', 'Unisex'], { r: 1 }], ['Product', ['Eau de parfum', 'Eau de toilette', 'Attar (alcohol free)', 'Body spray', 'Deodorant', 'Body mist'], { r: 1 }], ['Scent family', ['Floral', 'Woody', 'Oud', 'Fresh', 'Citrus', 'Sweet', 'Musk', 'Spicy']], ['Notes', 'text', { ph: 'e.g. Rose, amber, musk' }], ['Lasting time', 'text', { ph: 'e.g. 6-8 hours' }], EXP, NET, ['100% authentic', YN, { r: 1 }], ORIGIN] },
  { k: 'hygiene', n: 'Hygiene & personal care', m: /hygien|sanitary|\bpads?\b|napkin|period|menstrua|feminine|personal ?care|intimate|lubric|condom|shav|groom|oral|tooth|soap|স্যানিটারি/i,
    axes: [['Pack size', [['1 pc', '3 pcs', '5 pcs', '8 pcs', '10 pcs', '16 pcs', '20 pcs', '30 pcs']]], ['Size', [['Regular', 'Large', 'XL', 'XXL'], ['240 mm', '280 mm', '320 mm']]]],
    f: [['Product', ['Sanitary pads', 'Panty liners', 'Tampons', 'Menstrual cup', 'Period underwear', 'Wipes / tissue', 'Soap / body wash', 'Tooth care', 'Shaving / hair removal', 'Deodorant', 'Hand wash / sanitiser'], { r: 1 }], EXP, NET, ['Absorbency', ['Light', 'Regular', 'Heavy', 'Overnight']], ['Wings', YN], ['Fragrance', ['Fragrance free', 'Scented']], ['Material', 'text', { ph: 'e.g. Cotton soft top' }], ['Skin type', ['All skin types', 'Sensitive']], ['How to use', 'long', {}], ORIGIN] },
  { k: 'beauty', n: 'Skin care & hair care', m: /beauty|skin|hair|shampoo|serum|\bcreams?\b|lotion|\bface\b|facial|sheet mask|cleans(er|ing)|sun ?(screen|block)|moisturi[sz]|toner|shower gel|body ?wash|রূপচর্চা|সৌন্দর্য/i,
    axes: [['Volume', [['15 ml', '30 ml', '50 ml', '100 ml', '150 ml', '200 ml', '250 ml', '400 ml'], ['20 g', '50 g', '100 g', '200 g']]], ['Type', []]],
    f: [['Product', ['Cleanser / face wash', 'Moisturiser', 'Serum', 'Sunscreen', 'Toner', 'Face mask', 'Body lotion', 'Lip care', 'Shampoo', 'Conditioner', 'Hair oil', 'Hair serum', 'Hair colour', 'Hair tool'], { r: 1 }], ['Skin / hair type', ['All types', 'Oily', 'Dry', 'Combination', 'Sensitive', 'Acne-prone', 'Damaged hair', 'Curly hair'], { r: 1 }], EXP, NET, ['Helps with', 'text', { ph: 'e.g. Dark spots, dryness' }], ['Key ingredients', 'text', { ph: 'e.g. Niacinamide 10%' }], ['SPF', 'text', { ph: 'Sunscreen: e.g. SPF 50 PA+++' }], ['Ingredients', 'long', { ph: 'As written on the pack' }], ['How to use', 'long', {}], ['100% authentic', YN, { r: 1 }], ORIGIN] },
  { k: 'health', n: 'Health & wellness', m: /health|wellness|medic|vitamin|supplement|স্বাস্থ্য/i,
    axes: [['Pack size', [['1 pc', '10 pcs', '30 pcs', '60 pcs', '100 pcs']]], ['Size', [['S', 'M', 'L', 'XL', 'Free size']]]],
    f: [['Product', 'text', { r: 1, ph: 'e.g. Thermometer, vitamin C, knee support' }], EXP0, NET, ['Form', ['Tablet', 'Capsule', 'Powder', 'Liquid', 'Cream', 'Device', 'Support / wearable']], ['Ingredients', 'long', { ph: 'As written on the pack' }], ['How to use', 'long', {}], ['Warnings', 'long', { ph: 'e.g. Not for children under 12' }], ['Licence / approval no.', 'text', { ph: 'e.g. DGDA or BSTI number' }], WARR, ORIGIN] },
  { k: 'baby', n: 'Baby care, toys & games', m: /baby|toy|diaper|game|kids?\b|mother|খেলনা|শিশু/i,
    axes: [['Size', [['NB', 'S', 'M', 'L', 'XL', 'XXL']]], COL, ['Pack size', [['1 pc', '10 pcs', '20 pcs', '40 pcs', '60 pcs']]]],
    f: [['Product', ['Toy', 'Educational toy', 'Game / puzzle', 'Diaper', 'Wipes', 'Feeding', 'Bath & skin', 'Stroller / carrier', 'Bedding', 'Baby food'], { r: 1 }], ['Age', ['0-6 months', '6-12 months', '1-2 years', '3-5 years', '6-8 years', '9-12 years', '12+ years', 'All ages'], { r: 1 }], ['Material', ['Plastic', 'Wood', 'Soft fabric', 'Silicone', 'Metal', 'Cotton', 'Paper']], ['Battery', ['Not needed', 'Included', 'Not included', 'Rechargeable']], ['Weight range (diaper)', 'text', { ph: 'e.g. 7-12 kg' }], EXP0, NET, ['Safety note', 'text', { ph: 'e.g. Small parts, not under 3 years' }], DIM, BOX, ORIGIN] },
  { k: 'food', n: 'Grocery & food', m: /^(?!.*\bpets?\b).*(grocer|food|snack|drink|beverage|spice|honey|rice|oil\b|tea\b|coffee|fruit|খাবার|মুদি|মধু)/i,
    axes: [['Weight', [['100 g', '250 g', '500 g', '1 kg', '2 kg', '5 kg'], ['250 ml', '500 ml', '1 L', '2 L', '5 L']]], ['Flavour', []]],
    f: [EXP, ['Ingredients', 'long', { r: 1, ph: 'As written on the pack' }], ['Storage', ['Cool, dry place', 'Keep refrigerated', 'Keep frozen'], { r: 1 }], ['Food type', ['Vegetarian', 'Non-vegetarian', 'Vegan']], ['Halal', YN], ['Organic', YN], ['Allergens', 'text', { ph: 'e.g. Contains nuts, milk' }], ['Nutrition', 'long', { ph: 'e.g. Per 100 g: 350 kcal, protein 8 g' }], ['BSTI number', 'text', {}], ['Made on', 'date', {}], ORIGIN] },
  { k: 'bedding', n: 'Bedding & home textiles', m: /bed ?sheet|bedding|curtain|pillow|blanket|towel|textile|mattress|চাদর/i,
    axes: [COL, ['Size', [['Single', 'Semi double', 'Double', 'King', 'Super king'], ['5 × 7 ft', '6 × 7 ft', '7.5 × 8.5 ft']]]],
    f: [['Product', ['Bed sheet set', 'Comforter', 'Blanket', 'Pillow', 'Pillow cover', 'Curtain', 'Towel', 'Mosquito net', 'Table cloth', 'Carpet / mat'], { r: 1 }], ['Fabric', FAB, { r: 1 }], PATT, ['Thread count', 'text', { ph: 'e.g. 300' }], ['Pieces in the set', 'text', { r: 1, ph: 'e.g. 1 sheet + 2 pillow covers' }], ['Exact size', 'text', { ph: 'e.g. 7.5 × 8.5 ft' }], CARE, ORIGIN] },
  { k: 'furniture', n: 'Furniture', m: /furnitur|sofa|chair|table|shelf|wardrobe|আসবাব/i,
    axes: [COL, ['Size', [['Small', 'Medium', 'Large'], ['Single', 'Double', 'King']]]],
    f: [['Product', 'text', { r: 1, ph: 'e.g. Study table' }], ['Material', ['Solid wood', 'Engineered wood', 'MDF', 'Metal', 'Plastic', 'Glass', 'Fabric', 'Rattan / cane'], { r: 1 }], ['Size (L × W × H)', 'text', { r: 1, ph: 'e.g. 120 × 60 × 75 cm' }], WT, ['Can carry', 'text', { ph: 'e.g. Up to 120 kg' }], ['Assembly', ['Ready to use', 'Easy assembly', 'Needs a carpenter'], { r: 1 }], ['Room', ['Living room', 'Bedroom', 'Dining', 'Office', 'Kitchen', 'Outdoor']], BOX, WARR, ORIGIN] },
  { k: 'home', n: 'Home & kitchen', m: /home|kitchen|cook|decor|house|dining|clean|storage|রান্নাঘর|ঘর/i,
    axes: [COL, ['Size', [['Small', 'Medium', 'Large'], ['20 cm', '24 cm', '28 cm'], ['500 ml', '1 L', '2 L']]], ['Pack size', [['1 pc', '2 pcs', '4 pcs', '6 pcs', '12 pcs']]]],
    f: [['Product', 'text', { r: 1, ph: 'e.g. Frying pan, wall clock' }], ['Material', ['Stainless steel', 'Aluminium', 'Non-stick', 'Cast iron', 'Glass', 'Ceramic', 'Melamine', 'Plastic', 'Wood', 'Bamboo', 'Silicone', 'Fabric', 'Metal'], { r: 1 }], DIM, ['Capacity', 'text', { ph: 'e.g. 1.5 L' }], WT, ['Pieces in the pack', 'text', { ph: 'e.g. 6' }], ['Dishwasher safe', YN], ['Microwave safe', YN], ['Works on', ['Gas', 'Induction', 'Gas + induction', 'Not for cooking']], ['Care', 'text', { ph: 'e.g. Wash with a soft sponge' }], WARR, ORIGIN] },
  { k: 'books', n: 'Books & stationery', m: /book|stationer|pen\b|notebook|বই|office/i,
    axes: [['Format', [['Paperback', 'Hardcover']]], COL, ['Pack size', [['1 pc', '3 pcs', '5 pcs', '10 pcs', '12 pcs']]]],
    f: [['Product', ['Book', 'Notebook / diary', 'Pen / pencil', 'Art supplies', 'Office supplies', 'School supplies'], { r: 1 }], ['Author', 'text', {}], ['Publisher', 'text', {}], ['Language', ['Bangla', 'English', 'Arabic', 'Bangla & English', 'Hindi']], ['Pages', 'text', { ph: 'e.g. 240' }], ['Edition', 'text', { ph: 'e.g. 3rd, 2026' }], ['ISBN', 'text', {}], ['Subject / age', 'text', { ph: 'e.g. Novel, class 8' }], ['Condition', ['New', 'Used - like new', 'Used - good']], ORIGIN] },
  { k: 'sports', n: 'Sports & fitness', m: /sport|fitness|gym|cricket|football|yoga|cycl|outdoor|খেলা/i,
    axes: [['Size', [LETTERS, ['3', '4', '5'], ['Free size']]], COL, ['Weight', [['1 kg', '2 kg', '3 kg', '5 kg', '10 kg']]]],
    f: [['Product', 'text', { r: 1, ph: 'e.g. Yoga mat, cricket bat' }], ['Sport', ['Cricket', 'Football', 'Badminton', 'Gym & fitness', 'Yoga', 'Running', 'Cycling', 'Swimming', 'Camping', 'Other']], ['Material', 'text', { r: 1, ph: 'e.g. TPE, English willow' }], ['For', ['Men', 'Women', 'Unisex', 'Kids']], DIM, WT, BOX, WARR, ORIGIN] },
  { k: 'auto', n: 'Car & motorbike', m: /car\b|auto|motor|bike|vehicle|helmet|গাড়ি/i,
    axes: [COL, ['Size', [['S', 'M', 'L', 'XL', 'Universal']]]],
    f: [['Product', 'text', { r: 1, ph: 'e.g. Helmet, seat cover' }], ['Fits', 'text', { r: 1, ph: 'e.g. Yamaha FZS v3, all cars' }], ['Material', 'text', { ph: 'e.g. ABS' }], ['Part number', 'text', {}], ['Safety standard', 'text', { ph: 'e.g. DOT, ECE, BSTI' }], ['Fitting', ['Fit it yourself', 'Needs a mechanic']], DIM, WT, BOX, WARR, ORIGIN] },
  { k: 'pets', n: 'Pet supplies', m: /\bpets?\b|\bcats?\b|\bdogs?\b|aquarium|পোষা/i,
    axes: [['Weight', [['100 g', '400 g', '500 g', '1 kg', '1.5 kg', '3 kg', '10 kg']]], ['Flavour', []], ['Size', [['S', 'M', 'L', 'XL']]]],
    f: [['For', ['Cat', 'Dog', 'Bird', 'Fish', 'Rabbit', 'Other'], { r: 1 }], ['Product', ['Dry food', 'Wet food', 'Treats', 'Litter', 'Toy', 'Collar / leash', 'Bed / house', 'Grooming', 'Bowl'], { r: 1 }], ['Age', ['Baby', 'Adult', 'Senior', 'All ages']], EXP0, ['Ingredients', 'long', {}], ['Material', 'text', {}], DIM, ORIGIN] },
  { k: 'tools', n: 'Tools, garden & hardware', m: /tool|hardware|garden|plant|seed|paint|গাছ/i,
    axes: [['Size', [['Small', 'Medium', 'Large']]], COL, ['Pack size', [['1 pc', '5 pcs', '10 pcs', '50 pcs', '100 pcs']]]],
    f: [['Product', 'text', { r: 1, ph: 'e.g. Drill machine, rose plant' }], ['Material', 'text', { ph: 'e.g. Carbon steel' }], ['Power', 'text', { ph: 'e.g. 600 W, manual' }], DIM, WT, ['How to use', 'long', {}], BOX, WARR, ORIGIN] },
  { k: 'clothing', n: 'Clothing', m: /cloth|fashion|wear|garment|lingerie|boutique|shirt|dress|panjabi|punjabi|kurti|kameez|borka|abaya|jeans|pant|jacket|hoodie|men\b|women|ladies|gents|পোশাক|জামা|ফ্যাশন/i,
    axes: [COL, ['Size', [LETTERS, ['Free size'], nums(28, 46, 2)]]],
    f: [['For', ['Women', 'Men', 'Unisex'], { r: 1 }], ['Product', ['T-shirt', 'Shirt', 'Polo', 'Panjabi', 'Kurti', 'Salwar kameez', 'Dress / gown', 'Borka / abaya', 'Top', 'Jeans', 'Trousers', 'Skirt', 'Jacket / hoodie', 'Sweater', 'Sportswear', 'Sleepwear', 'Innerwear', 'Lungi'], { r: 1 }], ['Fabric', FAB, { r: 1 }], ['Fit', ['Regular', 'Slim', 'Loose', 'Oversized']], ['Sleeve', ['Sleeveless', 'Short sleeve', '3/4 sleeve', 'Full sleeve']], ['Neck / collar', ['Round neck', 'V-neck', 'Collar', 'Band collar', 'Boat neck', 'Hooded']], PATT, ['Length', ['Crop', 'Regular', 'Long', 'Ankle length', 'Floor length']], ['Stretch', ['No stretch', 'Slight', 'High']], OCC, ['Pieces in the set', 'text', { ph: 'e.g. 1' }], CARE, ['Model wears', 'text', { ph: "e.g. Size M, height 5'6\"" }], ORIGIN], chart: ['Chest', 'Waist', 'Length', 'Sleeve'] },
  { k: 'other', n: 'Other product', m: /^$/,
    axes: [COL, ['Size', [LETTERS, ['Small', 'Medium', 'Large', 'Free size']]], ['Pack size', [['1 pc', '3 pcs', '5 pcs', '10 pcs']]]],
    f: [['Product', 'text', { r: 1, ph: 'What is it?' }], ['Material', 'text', { ph: 'What is it made of?' }], DIM, WT, ['Pieces in the pack', 'text', { ph: 'e.g. 1' }], ['How to use', 'long', {}], EXP0, BOX, WARR, ORIGIN] },
]
const TM = new Map(TYPES.map(t => [t.k, t]))
export const typeOf = k => TM.get(k) || TM.get('other')
// the best type for a category name; when the category says nothing, the product name decides
export function guessType(cat, name = '') {
  const hit = s => (String(s || '').trim() ? TYPES.find(t => t.k !== 'other' && t.m.test(s))?.k : null)
  return hit(cat) || hit(name) || 'other'
}

export const LIM = { desc: 3000, descMin: 40, point: 160, points: 6, value: 30, combos: 100, perAxis: 30 }
const tidy = (v, m) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, m)
export const cleanValue = v => tidy(v, LIM.value).replace(/\s*\/\s*/g, '-') // " / " separates the parts of a label
const money = n => Math.round(n * 100) / 100

// every combination of the chosen values: [{ label, o }]
export function combos(axes) {
  const use = axes.filter(a => a.v.length)
  if (!use.length) return []
  return use.reduce((l, a) => l.flatMap(c => a.v.map(x => [...c, [a.n, x]])), [[]]).map(o => ({ label: o.map(x => x[1]).join(' / '), o }))
}
// the options shown for a type, keeping what was already chosen
export function axesFor(type, old = []) {
  const t = typeOf(type), have = new Map(old.map(a => [a.n, a.v]))
  const base = t.axes.map(([n]) => ({ n, v: have.get(n) || [] }))
  return [...base, ...old.filter(a => a.v.length && !base.some(b => b.n === a.n))]
}

// product (or nothing) → what the form edits
// base: the price the form edits (the admin edits the live price, a seller edits the regular price during a deal)
export function startExtras(p, type, { copy, base } = {}) {
  const a = p?.attrs && typeof p.attrs === 'object' ? p.attrs : {}, k = a.type && TM.has(a.type) ? a.type : type || 'other', on = hasOpts(p)
  const reg = base != null ? +base || 0 : +(p?.old_price && p?.deal_ends_at && new Date(p.deal_ends_at) > new Date() ? p.old_price : p?.price) || 0
  const rows = {}, made = new Set()
  if (on) variantsOf(p).forEach(v => { made.add(v.label); const m = +v.mult || 1, s = optStock(v); rows[v.label] = { p: Math.abs(m - 1) < 1e-9 ? '' : String(money(reg * m)), s: copy || s == null ? '' : String(s), off: false } })
  const axes = axesFor(k, on ? axesOf(p) : [])
  if (on) combos(axes).forEach(c => { if (!made.has(c.label)) rows[c.label] = { p: '', s: '', off: true } }) // combinations this shop does not sell
  const ch = a.chart && Array.isArray(a.chart.rows) ? Object.fromEntries(a.chart.rows.map(r => [r[0], Object.fromEntries((a.chart.cols || []).map((c, i) => [c, r[i + 1] || '']))])) : {}
  const pts = (Array.isArray(p?.features) ? p.features : []).map(String)
  return { type: k, picked: !!a.type, desc: p?.description || '', pts: pts.length ? pts : ['', '', ''], d: Object.fromEntries((Array.isArray(a.d) ? a.d : []).map(r => [r[0], String(r[1] ?? '')])), axes, rows, pics: Object.fromEntries((Array.isArray(a.pics) ? a.pics : []).filter(x => Array.isArray(x))), chart: ch,
    legacy: !on && variantsOf(p).length > 1 ? variantsOf(p).map(v => v.label) : null, had: on }
}
export const rowsOf = x => combos(x.axes).map(c => ({ ...c, ...(x.rows[c.label] || { p: '', s: '', off: false }) }))
export const usesOptions = x => x.axes.some(a => a.v.length)
export const totalStock = x => rowsOf(x).filter(r => !r.off).reduce((t, r) => t + (parseInt(r.s, 10) || 0), 0)

// what the form edits → what is saved. need = what is required: { desc, details, stock }. strict = false never throws (used to compare).
export function packExtras(x, price, { need = {}, strict = true } = {}) {
  const no = m => { if (strict) throw new Error(m) }
  const t = typeOf(x.type), desc = String(x.desc || '').replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, LIM.desc)
  if (need.desc && desc.length < LIM.descMin) no(desc ? `Write a longer description (at least ${LIM.descMin} characters). Tell customers what it is, who it is for and why it is good.` : 'Write a product description.')
  const pts = x.pts.map(s => tidy(s, LIM.point)).filter(Boolean).slice(0, 20)
  const d = []
  for (const [label, , o = {}] of t.f) { const v = String(x.d[label] ?? '').trim().slice(0, 1000); if (v) d.push([label, v]); else if (need.details && o.r) no(`Fill in "${label}" under Product details.`) }
  const attrs = { type: t.k, d }
  let variants = null
  if (usesOptions(x)) {
    const used = x.axes.filter(a => a.v.length)
    if (used.length > 2) no('Use at most 2 kinds of options, for example Colour and Size.')
    const all = rowsOf(x)
    if (all.length > LIM.combos) no(`Too many combinations (${all.length}). The limit is ${LIM.combos}: remove some sizes or colours.`)
    const rows = all.filter(r => !r.off), base = +price
    if (!rows.length) no('Switch on at least one size or colour.')
    const some = rows.some(r => String(r.s).trim() !== '')
    variants = rows.map(r => {
      const v = { label: r.label, mult: 1, o: r.o }
      if (String(r.p).trim() !== '') {
        const n = +r.p
        if (!Number.isFinite(n) || n <= 0 || n > 10000000) no(`Enter a valid price for ${r.label}.`)
        else if (n < base) no(`${r.label} costs less than the main price. Set the main price to your lowest price, then add higher prices per option.`)
        else if (base > 0) v.mult = money(n) / base
      }
      if (need.stock || some) {
        const s = String(r.s).trim(), n = Number(s)
        if (s === '' || !Number.isInteger(n) || n < 0 || n > 100000) no(`Enter the stock for ${r.label}. Type 0 if it is sold out.`)
        v.stock = Number.isInteger(n) && n >= 0 ? n : 0
      }
      return v
    })
    const cx = used.find(a => isColour(a.n)), sx = used.find(a => /size/i.test(a.n) && a.n !== 'Pack size')
    if (cx) { const pics = cx.v.filter(c => Number.isInteger(x.pics[c])).map(c => [c, x.pics[c]]); if (pics.length) attrs.pics = pics }
    if (sx && t.chart) { const rs = sx.v.map(s => [s, ...t.chart.map(c => tidy(x.chart[s]?.[c], 12))]).filter(r => r.slice(1).some(Boolean)); if (rs.length) attrs.chart = { cols: t.chart, rows: rs } }
  }
  return { description: desc || null, features: pts, attrs, variants }
}
export const textsOf = r => [r.description, ...r.features, ...r.attrs.d.map(x => x[1]), ...(r.variants || []).flatMap(v => v.o.map(o => o[1])), ...(r.attrs.chart?.rows.flat() || [])].filter(Boolean)

const bare = l => JSON.stringify((l || []).map(v => [v.label, Math.round((+v.mult || 1) * 1e6), v.o || null]))
export const sameOptions = (p, variants) => bare(variantsOf(p)) === bare(variants) && variants.every(v => optStock(v) === optStock(byLabel(p, v.label)))
// Orders placed while the form was open keep their count: only the difference the person typed is applied to today's stock.
export const mergeStock = (variants, was, now) => variants.map(v => {
  const n = optStock(v), a = optStock(byLabel(was, v.label)), b = optStock(byLabel(now, v.label))
  return n == null || a == null || b == null ? v : { ...v, stock: Math.max(0, b + n - a) }
})
// Save options + stock of an existing product. The update only goes through when the stock is still what we just read
// (every order changes it), otherwise it reads again. filter = extra conditions, e.g. the shop.
export async function updateWithOptions(sb, was, row, filter = q => q) {
  for (let a = 0; a < 5; a++) {
    const r = await filter(sb.from('products').select('variants,stock').eq('id', was.id)).maybeSingle()
    if (r.error) return r
    if (!r.data) return { data: null, error: { message: 'This product was not found. Refresh the page.' } }
    const variants = mergeStock(row.variants, was, r.data), tr = tracked({ variants }), next = { ...row, variants }
    if (tr) next.stock = variants.reduce((t, v) => t + (optStock(v) || 0), 0)
    let q = filter(sb.from('products').update(next).eq('id', was.id)); q = r.data.stock == null ? q.is('stock', null) : q.eq('stock', r.data.stock)
    const w = await q.select().maybeSingle()
    if (w.error || w.data) return w
  }
  return { data: null, error: { message: 'This product is selling right now. Try again in a moment.' } }
}
// the database must really have kept the options (an older setup may drop them without an error)
export const optionsKept = (saved, variants) => !variants || variants.map(v => v.label).join('|') === variantsOf(saved).map(v => v.label).join('|')
export const NEEDS_SQL = /'?(description|attrs)'? column|column .*(description|attrs)/i
