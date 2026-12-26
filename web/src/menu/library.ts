import type { Diet } from './menu';
import { searchByName } from './search';

export interface KnownDish {
  name: string;
  diet: Diet;
  description: string;
}

/** Common veg dishes, so a manager can pick one instead of typing everything. */
const KNOWN: [name: string, diet: Diet, description: string][] = [
  ['Aloo Gobi', 'VEG', 'Potato and cauliflower with turmeric and cumin.'],
  ['Aloo Paratha', 'VEG', 'Flatbread stuffed with spiced potato.'],
  ['Appam', 'VEG', 'Lacy rice pancake with a soft centre.'],
  ['Avial', 'VEG', 'Mixed vegetables with coconut and yoghurt.'],
  ['Baingan Bharta', 'VEG', 'Smoky mashed aubergine with onion and tomato.'],
  ['Bhindi Masala', 'VEG', 'Okra fried with onion and dry spices.'],
  ['Bisi Bele Bath', 'VEG', 'Rice and lentils cooked with vegetables.'],
  ['Bread Pakora', 'VEG', 'Fried bread filled with spiced potato.'],
  ['Butter Naan', 'VEG', 'Soft tandoor bread brushed with butter.'],
  ['Chana Masala', 'VEG', 'Chickpeas in a tangy onion and tomato gravy.'],
  ['Chilli Paneer', 'VEG', 'Crisp paneer tossed with peppers and soy.'],
  ['Chole Bhature', 'VEG', 'Spiced chickpeas with puffed fried bread.'],
  ['Cold Coffee', 'VEG', 'Chilled coffee blended with milk.'],
  ['Curd Rice', 'VEG', 'Cool yoghurt rice with a mustard tempering.'],
  ['Dahi ke Kebab', 'VEG', 'Soft hung curd patties with a crisp crust.'],
  ['Dal Makhani', 'VEG', 'Black lentils simmered slowly with butter and cream.'],
  ['Dal Tadka', 'VEG', 'Yellow lentils with a sizzling garlic tempering.'],
  ['Filter Coffee', 'VEG', 'Strong, milky and freshly frothed.'],
  ['Fresh Lime Soda', 'VEG', 'Lime and soda, sweet or salted.'],
  ['Gajar Halwa', 'VEG', 'Warm carrot pudding with nuts.'],
  ['Garlic Naan', 'VEG', 'Tandoor bread with garlic and coriander.'],
  ['Gatte ki Sabzi', 'VEG', 'Rajasthani gram flour dumplings in yoghurt gravy.'],
  ['Gobi Manchurian', 'VEG', 'Crisp cauliflower in a spicy soy sauce.'],
  ['Gulab Jamun', 'VEG', 'Warm milk dumplings in cardamom syrup.'],
  ['Hakka Noodles', 'VEG', 'Stir-fried noodles with vegetables.'],
  ['Hara Bhara Kebab', 'VEG', 'Spinach, pea and potato patties.'],
  ['Idli Sambar', 'VEG', 'Steamed rice cakes with lentil stew.'],
  ['Jeera Rice', 'VEG', 'Basmati rice with toasted cumin.'],
  ['Kadai Paneer', 'VEG', 'Paneer and peppers with crushed coriander.'],
  ['Kadala Curry', 'VEG', 'Black chickpeas in roasted coconut gravy.'],
  ['Kerala Parotta', 'VEG', 'Flaky layered flatbread.'],
  ['Kheer', 'VEG', 'Slow-cooked rice pudding with cardamom.'],
  ['Kulfi', 'VEG', 'Dense frozen milk with pistachio.'],
  ['Lachha Paratha', 'VEG', 'Flaky layered whole wheat bread.'],
  ['Lassi', 'VEG', 'Churned yoghurt drink, sweet or salted.'],
  ['Lemon Rice', 'VEG', 'Rice with lemon, peanuts and curry leaves.'],
  ['Malai Kofta', 'VEG', 'Paneer dumplings in a mild, creamy gravy.'],
  ['Masala Chaas', 'VEG', 'Thin spiced buttermilk with mint.'],
  ['Masala Chai', 'VEG', 'Milk tea with ginger and cardamom.'],
  ['Masala Dosa', 'VEG', 'Crisp dosa filled with spiced potato.'],
  ['Matar Paneer', 'VEG', 'Paneer and green peas in tomato gravy.'],
  ['Medu Vada', 'VEG', 'Crisp lentil rings with coconut chutney.'],
  ['Missi Roti', 'VEG', 'Gram flour bread with onion and spices.'],
  ['Mushroom Masala', 'VEG', 'Mushrooms in a spiced onion gravy.'],
  ['Mysore Pak', 'VEG', 'Soft gram flour sweet made with ghee.'],
  ['Onion Pakora', 'VEG', 'Crisp onion fritters with chutney.'],
  ['Palak Paneer', 'VEG', 'Paneer in a smooth spinach gravy.'],
  ['Paneer Biryani', 'VEG', 'Layered basmati rice with marinated paneer.'],
  ['Paneer Butter Masala', 'VEG', 'Paneer in a rich tomato and butter gravy.'],
  ['Paneer Chettinad', 'VEG', 'Peppery paneer with roasted spices.'],
  ['Paneer Tikka', 'VEG', 'Paneer and peppers grilled in the tandoor.'],
  ['Papdi Chaat', 'VEG', 'Crisp wafers with yoghurt and chutneys.'],
  ['Pav Bhaji', 'VEG', 'Mashed vegetable curry with buttered buns.'],
  ['Payasam', 'VEG', 'Vermicelli pudding with cashews and raisins.'],
  ['Plain Dosa', 'VEG', 'Crisp rice and lentil pancake with chutney.'],
  ['Raita', 'VEG', 'Cool yoghurt with cucumber and cumin.'],
  ['Rajma Chawal', 'VEG', 'Kidney bean curry with steamed rice.'],
  ['Rasmalai', 'VEG', 'Soft cheese discs in saffron milk.'],
  ['Rava Dosa', 'VEG', 'Lacy semolina dosa with pepper and cumin.'],
  ['Sambharam', 'VEG', 'Spiced buttermilk with ginger and curry leaves.'],
  ['Samosa', 'VEG', 'Crisp pastry filled with potato and peas.'],
  ['Shahi Paneer', 'VEG', 'Paneer in a creamy cashew gravy.'],
  ['Spring Rolls', 'VEG', 'Crisp rolls filled with vegetables.'],
  ['Steamed Rice', 'VEG', 'Plain basmati rice.'],
  ['Sweet Lassi', 'VEG', 'Churned yoghurt drink with a little sugar.'],
  ['Tandoori Mushroom', 'VEG', 'Mushrooms in spiced yoghurt, roasted in the tandoor.'],
  ['Tandoori Roti', 'VEG', 'Whole wheat bread from the tandoor.'],
  ['Tender Coconut', 'VEG', 'Served chilled in the shell.'],
  ['Tomato Soup', 'VEG', 'Smooth tomato soup with croutons.'],
  ['Upma', 'VEG', 'Savoury semolina with mustard seeds and curry leaves.'],
  ['Uttapam', 'VEG', 'Thick rice pancake topped with vegetables.'],
  ['Vada Pav', 'VEG', 'Potato fritter in a bun with garlic chutney.'],
  ['Veg Biryani', 'VEG', 'Layered basmati rice with spiced vegetables.'],
  ['Veg Fried Rice', 'VEG', 'Rice tossed with vegetables and soy.'],
  ['Veg Manchurian', 'VEG', 'Vegetable balls in a spicy soy sauce.'],
  ['Veg Pulao', 'VEG', 'Basmati rice cooked with vegetables and whole spices.'],
  ['Vegetable Stew', 'VEG', 'Garden vegetables in light coconut milk.'],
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
