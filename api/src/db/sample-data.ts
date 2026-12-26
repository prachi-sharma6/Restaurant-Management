import type { Amenity, Diet, Role } from '../generated/prisma/client.js';

type Dish = [name: string, rupees: number, diet: Diet, description: string];

interface SampleRestaurant {
  name: string;
  slug: string;
  city: string;
  billing: { address: string; gstin: string; gstPercent: number };
  staff: { name: string; email: string; role: Role }[];
  tables: { label: string; seats: number }[];
  menu: { category: string; dishes: Dish[] }[];
  roomTypes: {
    name: string;
    description: string;
    beds: string;
    sleeps: number;
    rupees: number;
    /** For Friday and Saturday nights. */
    weekendRupees?: number;
    amenities: Amenity[];
    rooms: string[];
  }[];
}

/**
 * Lets you try every role on your own computer. It is public on purpose, so
 * production uses it only in demo mode.
 */
export const DEMO_PASSWORD = 'dineflow-local-demo';

/** Everyone here is fictional. example.com addresses can never receive real email. */
export const superAdmin = { name: 'Platform Admin', email: 'super@example.com' };

export const sampleRestaurants: SampleRestaurant[] = [
  {
    name: 'Saffron Court',
    slug: 'saffron-court',
    city: 'Jaipur',
    // Correctly formed, but made up.
    billing: {
      address: '12 Sample Lane, Jaipur 302001',
      gstin: '08AAAAA0000A1Z2',
      gstPercent: 5,
    },
    roomTypes: [
      {
        name: 'Courtyard Double',
        description: 'A quiet room that opens onto the courtyard and its neem tree.',
        beds: '1 queen bed',
        sleeps: 2,
        rupees: 3200,
        amenities: ['BREAKFAST', 'WIFI', 'AIR_CONDITIONING'],
        rooms: ['101', '102', '103'],
      },
      {
        name: 'Terrace Suite',
        description:
          'The top floor, with a private terrace that looks over the old city.',
        beds: '1 king bed',
        sleeps: 3,
        rupees: 6800,
        amenities: [
          'BREAKFAST',
          'WIFI',
          'AIR_CONDITIONING',
          'BALCONY',
          'VIEW',
          'BATHTUB',
        ],
        rooms: ['201'],
      },
      {
        name: 'Family Room',
        description: 'Space for everyone, one floor above the restaurant.',
        beds: '1 king bed and 2 single beds',
        sleeps: 4,
        rupees: 5400,
        weekendRupees: 6200,
        amenities: ['WIFI', 'AIR_CONDITIONING', 'PARKING'],
        rooms: ['104', '105'],
      },
    ],
    staff: [
      {
        name: 'Asha Verma',
        email: 'admin@saffron.example.com',
        role: 'RESTAURANT_ADMIN',
      },
      { name: 'Rohan Das', email: 'waiter@saffron.example.com', role: 'WAITER' },
      { name: 'Imran Qureshi', email: 'kitchen@saffron.example.com', role: 'KITCHEN' },
    ],
    tables: [
      { label: 'T1', seats: 2 },
      { label: 'T2', seats: 4 },
      { label: 'T3', seats: 4 },
      { label: 'T4', seats: 6 },
    ],
    menu: [
      {
        category: 'Starters',
        dishes: [
          ['Paneer Tikka', 269, 'VEG', 'Charred paneer, peppers and mint chutney.'],
          ['Samosa', 49, 'VEG', 'Crisp pastry filled with potato and peas.'],
          ['Onion Pakora', 129, 'VEG', 'Crisp onion fritters with green chutney.'],
          ['Hara Bhara Kebab', 199, 'VEG', 'Spinach, pea and potato patties.'],
          ['Dahi ke Kebab', 229, 'VEG', 'Soft hung curd patties with a crisp crust.'],
          [
            'Tandoori Mushroom',
            239,
            'VEG',
            'Mushrooms in spiced yoghurt, roasted in the tandoor.',
          ],
          ['Papdi Chaat', 119, 'VEG', 'Crisp wafers with yoghurt and chutneys.'],
          ['Tomato Soup', 109, 'VEG', 'Smooth tomato soup with croutons.'],
        ],
      },
      {
        category: 'Mains',
        dishes: [
          ['Dal Makhani', 249, 'VEG', 'Black lentils simmered slowly with butter.'],
          ['Dal Tadka', 199, 'VEG', 'Yellow lentils with a sizzling garlic tempering.'],
          ['Kadhai Paneer', 299, 'VEG', 'Paneer with peppers and crushed coriander.'],
          ['Palak Paneer', 279, 'VEG', 'Paneer in a smooth spinach gravy.'],
          [
            'Paneer Butter Masala',
            319,
            'VEG',
            'Paneer in a rich tomato and butter gravy.',
          ],
          ['Shahi Paneer', 309, 'VEG', 'Paneer in a creamy cashew gravy.'],
          ['Matar Paneer', 269, 'VEG', 'Paneer and green peas in tomato gravy.'],
          ['Malai Kofta', 299, 'VEG', 'Paneer dumplings in a mild, creamy gravy.'],
          ['Chana Masala', 219, 'VEG', 'Chickpeas in a tangy onion and tomato gravy.'],
          ['Aloo Gobi', 199, 'VEG', 'Potato and cauliflower with turmeric and cumin.'],
          ['Bhindi Masala', 209, 'VEG', 'Okra fried with onion and dry spices.'],
          [
            'Gatte ki Sabzi',
            229,
            'VEG',
            'Rajasthani gram flour dumplings in yoghurt gravy.',
          ],
          ['Mushroom Masala', 259, 'VEG', 'Mushrooms in a spiced onion gravy.'],
        ],
      },
      {
        category: 'Rice',
        dishes: [
          ['Veg Biryani', 249, 'VEG', 'Layered basmati rice with spiced vegetables.'],
          ['Paneer Biryani', 289, 'VEG', 'Layered basmati rice with marinated paneer.'],
          [
            'Veg Pulao',
            199,
            'VEG',
            'Basmati rice cooked with vegetables and whole spices.',
          ],
          ['Jeera Rice', 149, 'VEG', 'Basmati rice with toasted cumin.'],
          ['Steamed Rice', 119, 'VEG', 'Plain basmati rice.'],
        ],
      },
      {
        category: 'Breads',
        dishes: [
          ['Butter Naan', 59, 'VEG', 'Soft tandoor bread brushed with butter.'],
          ['Garlic Naan', 69, 'VEG', 'Tandoor bread with garlic and coriander.'],
          ['Tandoori Roti', 29, 'VEG', 'Whole wheat bread from the tandoor.'],
          ['Lachha Paratha', 59, 'VEG', 'Flaky layered whole wheat bread.'],
          ['Aloo Paratha', 89, 'VEG', 'Flatbread stuffed with spiced potato.'],
          ['Missi Roti', 49, 'VEG', 'Gram flour bread with onion and spices.'],
        ],
      },
      {
        category: 'Chinese',
        dishes: [
          ['Veg Manchurian', 219, 'VEG', 'Vegetable balls in a spicy soy sauce.'],
          ['Chilli Paneer', 259, 'VEG', 'Crisp paneer tossed with peppers and soy.'],
          ['Hakka Noodles', 199, 'VEG', 'Stir-fried noodles with vegetables.'],
          ['Veg Fried Rice', 199, 'VEG', 'Rice tossed with vegetables and soy.'],
          ['Spring Rolls', 179, 'VEG', 'Crisp rolls filled with vegetables.'],
        ],
      },
      {
        category: 'Desserts',
        dishes: [
          ['Gulab Jamun', 99, 'VEG', 'Two warm dumplings in cardamom syrup.'],
          ['Rasmalai', 129, 'VEG', 'Soft cheese discs in saffron milk.'],
          ['Gajar Halwa', 119, 'VEG', 'Warm carrot pudding with nuts.'],
          ['Kheer', 99, 'VEG', 'Slow-cooked rice pudding with cardamom.'],
          ['Kulfi', 89, 'VEG', 'Dense frozen milk with pistachio.'],
        ],
      },
      {
        category: 'Drinks',
        dishes: [
          ['Masala Chai', 39, 'VEG', 'Milk tea with ginger and cardamom.'],
          ['Sweet Lassi', 89, 'VEG', 'Churned yoghurt drink with a little sugar.'],
          ['Masala Chaas', 59, 'VEG', 'Thin spiced buttermilk with mint.'],
          ['Fresh Lime Soda', 79, 'VEG', 'Lime and soda, sweet or salted.'],
          ['Cold Coffee', 119, 'VEG', 'Chilled coffee blended with milk.'],
        ],
      },
    ],
  },
  {
    name: 'Coastal Leaf',
    slug: 'coastal-leaf',
    city: 'Kochi',
    billing: {
      address: '7 Sample Quay, Kochi 682001',
      gstin: '32AAAAA0000A1ZB',
      gstPercent: 5,
    },
    roomTypes: [
      {
        name: 'Garden Single',
        description: 'A small, bright room beside the garden, with a desk for work.',
        beds: '1 single bed',
        sleeps: 1,
        rupees: 1900,
        amenities: ['WIFI', 'WORKSPACE'],
        rooms: ['G1', 'G2'],
      },
      {
        name: 'Backwater Double',
        description: 'Wake up to boats passing under your balcony.',
        beds: '1 king bed',
        sleeps: 2,
        rupees: 4500,
        amenities: ['BREAKFAST', 'WIFI', 'AIR_CONDITIONING', 'BALCONY', 'VIEW'],
        rooms: ['B1', 'B2'],
      },
    ],
    staff: [
      {
        name: 'Meera Nair',
        email: 'admin@coastal.example.com',
        role: 'RESTAURANT_ADMIN',
      },
      { name: 'Joseph Mathew', email: 'waiter@coastal.example.com', role: 'WAITER' },
      { name: 'Lakshmi Iyer', email: 'kitchen@coastal.example.com', role: 'KITCHEN' },
    ],
    tables: [
      { label: 'T1', seats: 2 },
      { label: 'T2', seats: 4 },
      { label: 'Patio 1', seats: 6 },
    ],
    menu: [
      {
        category: 'Tiffin',
        dishes: [
          ['Masala Dosa', 139, 'VEG', 'Crisp dosa filled with spiced potato.'],
          ['Plain Dosa', 109, 'VEG', 'Crisp rice and lentil pancake with chutney.'],
          ['Rava Dosa', 149, 'VEG', 'Lacy semolina dosa with pepper and cumin.'],
          ['Idli Sambar', 99, 'VEG', 'Steamed rice cakes with lentil stew.'],
          ['Medu Vada', 99, 'VEG', 'Crisp lentil rings with coconut chutney.'],
          ['Uttapam', 139, 'VEG', 'Thick rice pancake topped with vegetables.'],
          ['Upma', 89, 'VEG', 'Savoury semolina with mustard seeds and curry leaves.'],
        ],
      },
      {
        category: 'Mains',
        dishes: [
          ['Vegetable Stew', 239, 'VEG', 'Garden vegetables in light coconut milk.'],
          ['Avial', 229, 'VEG', 'Mixed vegetables with coconut and yoghurt.'],
          ['Kadala Curry', 199, 'VEG', 'Black chickpeas in roasted coconut gravy.'],
          ['Paneer Chettinad', 279, 'VEG', 'Peppery paneer with roasted spices.'],
          ['Kerala Parotta', 49, 'VEG', 'Flaky layered flatbread.'],
          ['Appam', 59, 'VEG', 'Lacy rice pancake with a soft centre.'],
        ],
      },
      {
        category: 'Rice',
        dishes: [
          ['Lemon Rice', 149, 'VEG', 'Rice with lemon, peanuts and curry leaves.'],
          ['Curd Rice', 129, 'VEG', 'Cool yoghurt rice with a mustard tempering.'],
          ['Bisi Bele Bath', 179, 'VEG', 'Rice and lentils cooked with vegetables.'],
        ],
      },
      {
        category: 'Desserts',
        dishes: [
          ['Payasam', 109, 'VEG', 'Vermicelli pudding with cashews and raisins.'],
          ['Mysore Pak', 79, 'VEG', 'Soft gram flour sweet made with ghee.'],
        ],
      },
      {
        category: 'Drinks',
        dishes: [
          ['Filter Coffee', 59, 'VEG', 'Strong, milky and freshly frothed.'],
          ['Tender Coconut', 79, 'VEG', 'Served chilled in the shell.'],
          ['Sambharam', 49, 'VEG', 'Spiced buttermilk with ginger and curry leaves.'],
        ],
      },
    ],
  },
];

/** What made-up guests of the public demo say. The banner there says that it is a demo. */
export const sampleReviews: [rating: number, comment: string][] = [
  [5, 'Ordering from the table was so easy, and the dal makhani came hot.'],
  [4, 'Lovely food. The naan took a little while on a busy evening.'],
  [5, 'My parents don’t use apps, but they managed this menu by themselves.'],
  [4, 'Good portions and a fair price. We will come again.'],
  [3, 'Tasty, but the paneer was too spicy for our children.'],
  [5, ''],
  [4, ''],
];

/** Every sample guest has this number. Room service asks for its last 4 digits. */
export const SAMPLE_PHONE = '90000 00000';

/** Stays in the public demo, counted in days from today, so its calendar is not empty. */
export const sampleStays = [
  { room: '101', guestName: 'Nikhil Rao', guests: 2, from: 0, nights: 3 },
  { room: '102', guestName: 'Sara Thomas', guests: 1, from: 1, nights: 2 },
  { room: '104', guestName: 'The Kapoor family', guests: 4, from: 2, nights: 4 },
  { room: '201', guestName: 'Dev Malhotra', guests: 2, from: 5, nights: 2 },
  { room: 'B1', guestName: 'Anita George', guests: 2, from: 1, nights: 5 },
];

export const sampleEmails = [
  superAdmin,
  ...sampleRestaurants.flatMap(({ staff }) => staff),
].map(({ email }) => email);
