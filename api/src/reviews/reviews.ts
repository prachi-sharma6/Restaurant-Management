import { Router } from 'express';
import { z } from 'zod';
import { restaurantData, type RoleGuard } from '../auth/guards.js';
import type { RestaurantData } from '../db/restaurant-data.js';
import { Prisma } from '../generated/prisma/client.js';
import { HttpError } from '../http/errors.js';
import { parseBody, parseId, text } from '../http/input.js';

export const reviewFields = {
  rating: z.int().min(1).max(5),
  comment: text(500).default(''),
};
export const REVIEW_HELP = 'Choose 1 to 5 stars. A comment can have up to 500 letters.';

const LATEST = 6;
const PER_PAGE = 100;

type Visit = { billId: string } | { stayId: string };

/** Saves what someone thinks of a visit. The database allows one review for each. */
export async function addReview(
  { review, restaurantId }: RestaurantData,
  visit: Visit,
  { rating, comment }: { rating: number; comment: string },
) {
  try {
    await review.create({ data: { restaurantId, ...visit, rating, comment } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new HttpError(409, 'REVIEWED', 'You have already reviewed this visit.');
    }
    throw error;
  }
}

/**
 * What the public sees. Hiding a comment never changes the average, so a restaurant can
 * remove rude words but can't buy itself a better score.
 */
export async function readReviews({ review }: RestaurantData) {
  const [all, latest] = await Promise.all([
    review.aggregate({ _avg: { rating: true }, _count: true }),
    review.findMany({
      where: { hiddenAt: null, comment: { not: '' } },
      orderBy: { createdAt: 'desc' },
      take: LATEST,
      select: { id: true, rating: true, comment: true, createdAt: true, stayId: true },
    }),
  ]);
  return {
    average: all._avg.rating,
    count: all._count,
    latest: latest.map(({ stayId, ...rest }) => ({ ...rest, isStay: stayId !== null })),
  };
}

const noReview = () => new HttpError(404, 'NOT_FOUND', 'This review no longer exists.');

/** Reading and hiding reviews, for the restaurant's own admins. */
export function createReviewRoutes(allow: RoleGuard) {
  const router = Router();
  const admin = allow('RESTAURANT_ADMIN');

  router.get('/', admin, async (_req, res) => {
    const { review } = restaurantData(res);
    const [all, reviews] = await Promise.all([
      review.aggregate({ _avg: { rating: true }, _count: true }),
      review.findMany({
        orderBy: { createdAt: 'desc' },
        take: PER_PAGE,
        select: {
          id: true,
          rating: true,
          comment: true,
          createdAt: true,
          hiddenAt: true,
          stayId: true,
        },
      }),
    ]);
    res.json({
      average: all._avg.rating,
      count: all._count,
      reviews: reviews.map(({ stayId, hiddenAt, ...rest }) => ({
        ...rest,
        isHidden: hiddenAt !== null,
        isStay: stayId !== null,
      })),
    });
  });

  router.patch('/:id', admin, async (req, res) => {
    const id = parseId(req.params.id, noReview());
    const { isHidden } = parseBody(
      z.strictObject({ isHidden: z.boolean() }),
      req.body,
      'Choose whether to show this comment.',
    );
    const { count } = await restaurantData(res).review.updateMany({
      where: { id },
      data: { hiddenAt: isHidden ? new Date() : null },
    });
    if (count === 0) throw noReview();
    res.status(204).end();
  });

  return router;
}
