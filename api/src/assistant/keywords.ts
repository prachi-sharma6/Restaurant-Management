import type { MenuDish } from './assistant.js';

const MOST = 6;

/** Words guests use, and what menus write instead. */
const MEANINGS: [RegExp, RegExp][] = [
  [
    /spicy|spice|hot and|teekha|chatpata/,
    /spic|chil|pepper|tikka|schezwan|manchurian|tangy|masala/,
  ],
  [/sweet|dessert|meetha/, /dessert|sweet|syrup|sugar|jaggery|milk/],
  [/drink|thirsty|beverage|cold/, /drink|lassi|soda|coffee|chai|chaas/],
  [/snack|starter|light|small bite/, /starter|tiffin|snack/],
  [/creamy|mild|kids?|child/, /cream|mild|butter|malai|cashew/],
  [/filling|hungry|heavy|full meal/, /main|biryani|rice|thali/],
  [/crisp|crunchy|fried/, /crisp|fried|fritter|crunch/],
];
/** Words that say nothing about a dish. */
const FILLER = new Set(
  (
    'a an and any are can could dish dishes eat find food for from get give good have i in is ' +
    'it less like max maximum me menu my need nice not of on or order please rs rupees show ' +
    'some something suggest tasty than that the to under below upto up veg vegetarian want we ' +
    'what which with within would you your best'
  ).split(' '),
);

/** The most a dish may cost, for "under ₹300" or "300 rupees". */
export function budgetIn(question: string) {
  const match =
    /(?:under|below|less than|within|up ?to|max(?:imum)?|₹|\brs\.?)\s*(?:₹|rs\.?)?\s*(\d{2,5})/.exec(
      question,
    ) ?? /(\d{2,5})\s*(?:₹|rs\b|rupees)/.exec(question);
  return match ? Number(match[1]) * 100 : null;
}

/** Finds dishes by plain words. It works without any AI, so guests always get an answer. */
export function matchByWords(question: string, dishes: MenuDish[]) {
  const asked = question.toLowerCase();
  const budget = budgetIn(asked);
  const onlyVeg = /\bveg(etarian)?\b/.test(asked) && !/non[- ]?veg/.test(asked);
  const meant = MEANINGS.filter(([said]) => said.test(asked));
  const words = (asked.match(/\p{L}{3,}/gu) ?? []).filter(
    (word) => !FILLER.has(word) && !meant.some(([said]) => said.test(word)),
  );

  const allowed = dishes.filter(
    ({ pricePaise, diet }) =>
      (budget === null || pricePaise <= budget) && (!onlyVeg || diet === 'VEG'),
  );
  if (meant.length + words.length === 0) {
    // Only a budget or "veg" was asked for, so every allowed dish fits.
    return budget === null && !onlyVeg ? [] : allowed.slice(0, MOST);
  }
  return allowed
    .map((dish) => {
      const name = dish.name.toLowerCase();
      const rest = `${dish.description} ${dish.category}`.toLowerCase();
      const byMeaning = meant.filter(([, written]) => written.test(`${name} ${rest}`));
      const byName = words.filter((word) => name.includes(word));
      const byRest = words.filter((word) => rest.includes(word));
      return {
        dish,
        score: byMeaning.length * 2 + byName.length * 3 + byRest.length,
      };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MOST)
    .map(({ dish }) => dish);
}
