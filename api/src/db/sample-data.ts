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
