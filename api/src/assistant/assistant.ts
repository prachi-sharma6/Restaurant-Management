import type { Diet } from '../generated/prisma/client.js';
import { matchByWords } from './keywords.js';

export interface MenuDish {
  id: string;
  name: string;
  description: string;
  category: string;
  pricePaise: number;
  diet: Diet;
}
/** Asks an AI model. The numbers are positions in the list of dishes. */
export type AskModel = (
  question: string,
  dishes: MenuDish[],
) => Promise<{ reply: string; dishes: number[] }>;

export interface Advice {
  reply: string;
  dishIds: string[];
  source: 'ai' | 'words';
}

const MOST_DISHES = 6;
const DAY_MS = 86_400_000;

/** Things a menu can't promise, whoever answers. */
const NEEDS_A_PERSON =
  /allerg|intoleran|gluten|lactose|dairy|\bnuts?\b|peanut|vegan|\bjain\b|celiac|coeliac|halal/i;
const ASK_A_WAITER =
  'For allergies and special diets, please ask a waiter before you order.';

/**
 * Helps guests choose from the real menu. The model only picks positions in a list, and names,
 * prices and ids always come from the database, so it can't invent a dish or a price.
 *
 * Without a model, after `perDay` questions, or when the model fails, plain words decide.
 */
export function createAssistant({ ask, perDay }: { ask?: AskModel; perDay: number }) {
  let day = 0;
  let asked = 0;

  const mayAsk = () => {
    const now = Math.floor(Date.now() / DAY_MS);
    if (now !== day) [day, asked] = [now, 0];
    return ++asked <= perDay;
  };

  const withModel = async (question: string, dishes: MenuDish[]): Promise<Advice> => {
    const { reply, dishes: positions } = await ask!(question, dishes);
    const dishIds = [...new Set(positions)].flatMap((n) => dishes[n]?.id ?? []);
    return { reply, dishIds: dishIds.slice(0, MOST_DISHES), source: 'ai' };
  };
  const withWords = (question: string, dishes: MenuDish[]): Advice => {
    const found = matchByWords(question, dishes);
    const reply =
      found.length > 0
        ? 'These dishes fit best.'
        : 'Nothing on the menu fits that. Try other words, such as “spicy under ₹300”.';
    return { reply, dishIds: found.map(({ id }) => id), source: 'words' };
  };

  return {
    async advise(question: string, dishes: MenuDish[]): Promise<Advice> {
      let advice: Advice | undefined;
      if (ask && dishes.length > 0 && mayAsk()) {
        advice = await withModel(question, dishes).catch((error: unknown) => {
          console.error('The menu assistant failed', error);
          return undefined;
        });
      }
      advice ??= withWords(question, dishes);
      return NEEDS_A_PERSON.test(question)
        ? { ...advice, reply: `${advice.reply} ${ASK_A_WAITER}` }
        : advice;
    },
  };
}

export type Assistant = ReturnType<typeof createAssistant>;
