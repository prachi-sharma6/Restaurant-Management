import { describe, expect, it } from 'vitest';
import { readConfig } from './config.js';

describe('Settings', () => {
  it('uses port 4000 in development, even when another tool sets PORT', () => {
    expect(readConfig({ PORT: '5173' }).port).toBe(4000);
  });

  it('uses the port chosen by the hosting service in production', () => {
    expect(readConfig({ NODE_ENV: 'production', PORT: '8080' }).port).toBe(8080);
  });

  it('lets API_PORT override everything', () => {
    const env = { NODE_ENV: 'production', PORT: '8080', API_PORT: '4100' };
    expect(readConfig(env).port).toBe(4100);
  });

  it('names the setting that is invalid', () => {
    expect(() => readConfig({ API_PORT: 'abc' })).toThrow(/API_PORT/);
  });
});
