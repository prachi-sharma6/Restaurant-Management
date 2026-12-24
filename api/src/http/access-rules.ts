import type { Express, RequestHandler } from 'express';

const accessRules = new WeakSet<RequestHandler>();

/** Marks a handler as the one that decides who may use a route. */
export function markAsAccessRule(handler: RequestHandler) {
  accessRules.add(handler);
  return handler;
}

interface Layer {
  handle: RequestHandler & { stack?: Layer[] };
  route?: { path: string; stack: (Layer & { method?: string })[] };
}

/**
 * Stops the API from starting if any route could be used without an access rule. The rule
 * must come first, before a handler can read or change anything.
 */
export function requireAccessRules(app: Express) {
  const visit = (layers: Layer[]) => {
    for (const { handle, route } of layers) {
      if (route) {
        const first = new Map<string, Layer>();
        for (const layer of route.stack) {
          const method = (layer.method ?? 'all').toUpperCase();
          if (!first.has(method)) first.set(method, layer);
        }
        for (const [method, layer] of first) {
          if (!accessRules.has(layer.handle)) {
            throw new Error(
              `${method} ${route.path} needs an access rule first: allow(...) or allowAnyone.`,
            );
          }
        }
      } else if (handle.stack) {
        visit(handle.stack);
      }
    }
  };
  visit((app.router as unknown as { stack: Layer[] }).stack);
}
