import type { Diet, Role } from '../generated/prisma/client.js';

type Dish = [name: string, rupees: number, diet: Diet, description: string];

interface SampleRestaurant {
  name: string;
  slug: string;
  staff: { name: string; email: string; role: Role }[];
  tables: { label: string; seats: number }[];
  menu: { category: string; dishes: Dish[] }[];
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
          [
            'Chicken Malai Kebab',
            329,
            'NON_VEG',
            'Tender chicken in cream and cardamom.',
          ],
        ],
      },
      {
        category: 'Mains',
        dishes: [
          ['Dal Makhani', 249, 'VEG', 'Black lentils simmered slowly with butter.'],
          ['Kadhai Paneer', 299, 'VEG', 'Paneer with peppers and crushed coriander.'],
          ['Butter Chicken', 379, 'NON_VEG', 'Tandoori chicken in a silky tomato gravy.'],
          ['Egg Curry', 229, 'EGG', 'Boiled eggs in a spiced onion masala.'],
        ],
      },
      {
        category: 'Breads',
        dishes: [
          ['Butter Naan', 59, 'VEG', 'Soft tandoor bread brushed with butter.'],
          ['Tandoori Roti', 29, 'VEG', 'Whole wheat bread from the tandoor.'],
        ],
      },
      {
        category: 'Desserts',
        dishes: [['Gulab Jamun', 99, 'VEG', 'Two warm dumplings in cardamom syrup.']],
      },
    ],
  },
  {
    name: 'Coastal Leaf',
    slug: 'coastal-leaf',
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
          ['Idli Sambar', 99, 'VEG', 'Steamed rice cakes with lentil stew.'],
          ['Egg Appam', 149, 'EGG', 'Lacy rice pancake with an egg centre.'],
        ],
      },
      {
        category: 'Mains',
        dishes: [
          ['Meen Moilee', 389, 'NON_VEG', 'Fish in a gentle coconut and turmeric curry.'],
          ['Vegetable Stew', 239, 'VEG', 'Garden vegetables in light coconut milk.'],
          ['Chicken Chettinad', 349, 'NON_VEG', 'Peppery chicken with roasted spices.'],
        ],
      },
      {
        category: 'Drinks',
        dishes: [
          ['Filter Coffee', 59, 'VEG', 'Strong, milky and freshly frothed.'],
          ['Tender Coconut', 79, 'VEG', 'Served chilled in the shell.'],
        ],
      },
    ],
  },
];

export const sampleEmails = [
  superAdmin,
  ...sampleRestaurants.flatMap(({ staff }) => staff),
].map(({ email }) => email);
