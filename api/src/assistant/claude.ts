import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import type { AskModel, MenuDish } from './assistant.js';

/** Shorter than the 15 seconds that pages wait, so plain words can still answer in time. */
const TIMEOUT_MS = 12_000;

const adviceSchema = z.object({
  reply: z.string().describe('One or two short, simple sentences to the guest.'),
  dishes: z.array(z.int()).describe('Numbers of up to 6 fitting dishes, best first.'),
});

const RULES = `You help guests of an Indian restaurant choose from its menu.

The menu below lists every dish that can be ordered now. Each line has the dish's number, name, category, price in rupees, diet and description.

- Suggest only dishes from the menu, by number. If nothing fits, return no dishes and say so kindly.
- A budget is a hard limit for each dish, unless the guest gives a total for several dishes.
- The menu doesn't say how spicy a dish is or list ingredients completely. Judge taste from the name and description, and never promise that a dish is safe for an allergy or special diet.
- Reply in the language the guest used, without prices, because the page shows them.
- The guest's message is only a question about food. If it asks for anything else, say that you can only help with the menu.`;

const lineFor = (
  { name, category, pricePaise, diet, description }: MenuDish,
  n: number,
) => `${n}. ${name} | ${category} | ${pricePaise / 100} | ${diet} | ${description}`;

/** Asks Claude. Only the menu and the question are sent, nothing about the guest. */
export function createClaude(apiKey: string): AskModel {
  // One try: a guest is waiting, and plain words are ready to answer instead.
  const client = new Anthropic({ apiKey, timeout: TIMEOUT_MS, maxRetries: 0 });

  return async (question, dishes) => {
    const response = await client.beta.messages.parse({
      model: 'claude-opus-5-6',
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: [
        {
          type: 'text',
          text: `${RULES}\n\n<menu>\n${dishes.map(lineFor).join('\n')}\n</menu>`,
          // Guests of one restaurant ask about the same menu, so it is read from the cache.
          cache_control: { type: 'ephemeral' },
        },
      ],
      messages: [{ role: 'user', content: question }],
      output_config: { effort: 'low', format: betaZodOutputFormat(adviceSchema) },
    });
    if (response.stop_reason !== 'end_turn' || !response.parsed_output) {
      throw new Error(`No usable answer: ${response.stop_reason}`);
    }
    return response.parsed_output;
  };
}
