import { describe, expect, it } from 'vitest';
import { readConfig } from './config.js';

const required = { DATABASE_URL: 'postgresql://user:pass@localhost:5432/dineflow' };

describe('Settings', () => {
  it('uses port 4000 in development, even when another tool sets PORT', () => {
    expect(readConfig({ ...required, PORT: '5173' }).port).toBe(4000);
  });

  it('uses the port chosen by the hosting service in production', () => {
    const env = { ...required, NODE_ENV: 'production', PORT: '8080' };
    expect(readConfig(env).port).toBe(8080);
  });

  it('lets API_PORT override everything', () => {
    const env = { ...required, NODE_ENV: 'production', PORT: '8080', API_PORT: '4100' };
    expect(readConfig(env).port).toBe(4100);
  });

  it('gives out demo passwords in production only when asked to', () => {
    const production = { ...required, NODE_ENV: 'production' };
    expect(readConfig(required).demoPasswords).toBe(true);
    expect(readConfig(required).isDemo).toBe(false);
    expect(readConfig(production).demoPasswords).toBe(false);
    expect(readConfig({ ...production, DEMO_MODE: 'false' }).demoPasswords).toBe(false);
    expect(readConfig({ ...production, DEMO_MODE: 'true' }).demoPasswords).toBe(true);
  });

  it('names the setting that is invalid', () => {
    expect(() => readConfig({ ...required, API_PORT: 'abc' })).toThrow(/API_PORT/);
  });

  it('explains how to set up a missing database', () => {
    expect(() => readConfig({})).toThrow(/npm run db:setup/);
  });
});
