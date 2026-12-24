import { Prisma } from '../generated/prisma/client.js';
import type { Database } from './client.js';

/** Every table that belongs to one restaurant, with the columns that may be written. */
const COLUMNS: Record<string, object> = {
  User: Prisma.UserScalarFieldEnum,
  Category: Prisma.CategoryScalarFieldEnum,
  MenuItem: Prisma.MenuItemScalarFieldEnum,
  DishPhoto: Prisma.DishPhotoScalarFieldEnum,
  DiningTable: Prisma.DiningTableScalarFieldEnum,
};

const FILTERED = new Set([
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
  'update',
  'updateMany',
  'updateManyAndReturn',
  'upsert',
  'delete',
  'deleteMany',
]);
const CREATES = new Set(['create', 'createMany', 'createManyAndReturn']);

type Row = Record<string, unknown>;
interface Args {
  where?: Row;
  data?: Row | Row[];
  create?: Row;
  update?: Row;
}

/** Writing through a relation could reach rows this file never checks, so it is refused. */
function onlyColumns(model: string, row: Row) {
  for (const key of Object.keys(row)) {
    if (!(key in COLUMNS[model]!)) {
      throw new Error(`${model}.${key} cannot be written through restaurant data.`);
    }
  }
}

function checkNewRow(model: string, row: Row, restaurantId: string) {
  onlyColumns(model, row);
  if (row.restaurantId !== restaurantId) {
    throw new Error(`A new ${model} must use the current restaurantId.`);
  }
}

function checkChanges(model: string, row: Row) {
  onlyColumns(model, row);
  if ('restaurantId' in row) {
    throw new Error(`A ${model} cannot move to another restaurant.`);
  }
}

/**
 * The only way staff features should read or change restaurant data. Every query is limited
 * to one restaurant here, so a feature that forgets to filter still cannot reach another
 * restaurant. Another restaurant's id behaves exactly like an id that does not exist.
 */
export function forRestaurant(db: Database, restaurantId: string) {
  // An empty id would make Prisma skip the filter, so stop instead.
  if (!restaurantId) throw new Error('Restaurant data needs a restaurant.');

  const scoped = db.$extends({
    query: {
      $allModels: {
        $allOperations({ model, operation, args, query }) {
          if (!(model in COLUMNS)) {
            throw new Error(`${model} is not restaurant data.`);
          }
          const input = (args ?? {}) as Args;

          if (CREATES.has(operation)) {
            for (const row of [input.data ?? {}].flat()) {
              checkNewRow(model, row, restaurantId);
            }
            return query(args);
          }

          // Anything Prisma adds in future is refused until it is reviewed here.
          if (!FILTERED.has(operation)) {
            throw new Error(`${operation} is not allowed on restaurant data.`);
          }
          if (input.create) checkNewRow(model, input.create, restaurantId);
          if (input.update) checkChanges(model, input.update);
          for (const row of [input.data ?? {}].flat()) checkChanges(model, row);

          const where = input.where ?? {};
          const conditions = [where.AND ?? []].flat();
          return query({
            ...input,
            where: { ...where, AND: [...conditions, { restaurantId }] },
          } as typeof args);
        },
      },
    },
  });

  // Raw SQL and tables without a restaurant are left out on purpose.
  return {
    restaurantId,
    user: scoped.user,
    category: scoped.category,
    menuItem: scoped.menuItem,
    dishPhoto: scoped.dishPhoto,
    diningTable: scoped.diningTable,
  };
}

export type RestaurantData = ReturnType<typeof forRestaurant>;
