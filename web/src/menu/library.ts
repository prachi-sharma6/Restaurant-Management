import type { Diet } from './menu';
import { searchByName } from './search';

export interface KnownDish {
  name: string;
  diet: Diet;
  description: string;
}

/** Common dishes, so a manager can pick one instead of typing everything. */
const KNOWN: [name: string, diet: Diet, description: string][] = [
  ['Aloo Gobi', 'VEG', 'Potato and cauliflower with turmeric and cumin.'],
  ['Aloo Paratha', 'VEG', 'Flatbread stuffed with spiced potato.'],
  ['Baingan Bharta', 'VEG', 'Smoky mashed aubergine with onion and tomato.'],
  ['Butter Chicken', 'NON_VEG', 'Tandoori chicken in a creamy tomato gravy.'],
  ['Butter Naan', 'VEG', 'Soft tandoor bread brushed with butter.'],
  ['Chana Masala', 'VEG', 'Chickpeas in a tangy onion and tomato gravy.'],
  ['Chicken Biryani', 'NON_VEG', 'Layered basmati rice with spiced chicken.'],
  ['Chicken Tikka', 'NON_VEG', 'Boneless chicken marinated in yoghurt and grilled.'],
  ['Chilli Chicken', 'NON_VEG', 'Crisp chicken tossed with peppers and soy.'],
  ['Chilli Paneer', 'VEG', 'Crisp paneer tossed with peppers and soy.'],
  ['Chole Bhature', 'VEG', 'Spiced chickpeas with puffed fried bread.'],
  ['Cold Coffee', 'VEG', 'Chilled coffee blended with milk.'],
  ['Dal Makhani', 'VEG', 'Black lentils simmered slowly with butter and cream.'],
  ['Dal Tadka', 'VEG', 'Yellow lentils with a sizzling garlic tempering.'],
  ['Egg Curry', 'EGG', 'Boiled eggs in an onion and tomato gravy.'],
  ['Fish Curry', 'NON_VEG', 'Fish in a tangy, spiced gravy.'],
  ['Fresh Lime Soda', 'VEG', 'Lime and soda, sweet or salted.'],
  ['Gajar Halwa', 'VEG', 'Warm carrot pudding with nuts.'],
  ['Garlic Naan', 'VEG', 'Tandoor bread with garlic and coriander.'],
  ['Gobi Manchurian', 'VEG', 'Crisp cauliflower in a spicy soy sauce.'],
  ['Gulab Jamun', 'VEG', 'Warm milk dumplings in cardamom syrup.'],
  ['Hakka Noodles', 'VEG', 'Stir-fried noodles with vegetables.'],
  ['Idli Sambar', 'VEG', 'Steamed rice cakes with lentil stew.'],
  ['Jeera Rice', 'VEG', 'Basmati rice with toasted cumin.'],
  ['Kadai Paneer', 'VEG', 'Paneer and peppers with crushed coriander.'],
  ['Kheer', 'VEG', 'Slow-cooked rice pudding with cardamom.'],
  ['Lassi', 'VEG', 'Churned yoghurt drink, sweet or salted.'],
  ['Malai Kofta', 'VEG', 'Paneer dumplings in a mild, creamy gravy.'],
  ['Masala Chai', 'VEG', 'Milk tea with ginger and cardamom.'],
  ['Masala Dosa', 'VEG', 'Crisp dosa filled with spiced potato.'],
  ['Matar Paneer', 'VEG', 'Paneer and green peas in tomato gravy.'],
  ['Mutton Rogan Josh', 'NON_VEG', 'Slow-cooked mutton in a Kashmiri gravy.'],
  ['Onion Pakora', 'VEG', 'Crisp onion fritters with chutney.'],
  ['Palak Paneer', 'VEG', 'Paneer in a smooth spinach gravy.'],
  ['Paneer Butter Masala', 'VEG', 'Paneer in a rich tomato and butter gravy.'],
  ['Paneer Tikka', 'VEG', 'Paneer and peppers grilled in the tandoor.'],
  ['Papdi Chaat', 'VEG', 'Crisp wafers with yoghurt and chutneys.'],
  ['Pav Bhaji', 'VEG', 'Mashed vegetable curry with buttered buns.'],
  ['Raita', 'VEG', 'Cool yoghurt with cucumber and cumin.'],
  ['Rajma Chawal', 'VEG', 'Kidney bean curry with steamed rice.'],
  ['Rasmalai', 'VEG', 'Soft cheese discs in saffron milk.'],
  ['Samosa', 'VEG', 'Crisp pastry filled with potato and peas.'],
  ['Tandoori Chicken', 'NON_VEG', 'Chicken on the bone, roasted in the tandoor.'],
  ['Tandoori Roti', 'VEG', 'Whole wheat bread from the tandoor.'],
  ['Tomato Soup', 'VEG', 'Smooth tomato soup with croutons.'],
  ['Uttapam', 'VEG', 'Thick rice pancake topped with vegetables.'],
  ['Vada Pav', 'VEG', 'Potato fritter in a bun with garlic chutney.'],
  ['Veg Biryani', 'VEG', 'Layered basmati rice with spiced vegetables.'],
];

/** Dishes that fit what was typed and are not on the menu yet. */
export function suggestDishes(typed: string, taken: string[]): KnownDish[] {
  const onMenu = new Set(taken.map((name) => name.toLowerCase()));
  const all = KNOWN.map(([name, diet, description]) => ({ name, diet, description }));
  return searchByName(typed, all)
    .filter(
      ({ name }) =>
        !onMenu.has(name.toLowerCase()) &&
        name.toLowerCase() !== typed.trim().toLowerCase(),
    )
    .slice(0, 5);
}
