import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

vi.mock('conf', () => ({
  default: class {
    set = vi.fn();
    clear = vi.fn();
    path = 'unit-test-only';
  },
}));

vi.mock('../src/utils/secure-config.js', async importOriginal => {
  const actual = await importOriginal<typeof import('../src/utils/secure-config.js')>();
  return { ...actual, loadSecureConfig: () => ({}) };
});

import { getConfig, setConfig } from '../src/config.js';
import { loadEnvConfig } from '../src/utils/env-loader.js';
import {
  validateExportParams,
  validateInput,
  validateSearchParams,
  validateWorkId,
} from '../src/utils/validation.js';

beforeEach(() => {
  for (const key of [
    'NZ_LEGISLATION_API_KEY',
    'NZ_LEGISLATION_BASE_URL',
    'NZ_LEGISLATION_TIMEOUT',
    'NZ_LEGISLATION_VERBOSE',
  ]) {
    vi.stubEnv(key, undefined);
  }
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('Zod compatibility at application boundaries', () => {
  it.each([
    {
      name: 'generic input',
      validate: () => validateInput(z.object({ value: z.string() }), { value: 42 }),
      field: 'value',
    },
    {
      name: 'search parameters',
      validate: () => validateSearchParams({ query: '' }),
      field: 'query',
    },
    { name: 'work ID', validate: () => validateWorkId(''), field: 'workId' },
    {
      name: 'export parameters',
      validate: () => validateExportParams({ query: 'example search', output: 'output.txt' }),
      field: 'output',
    },
  ])('returns structured errors for invalid $name', ({ validate, field }) => {
    const result = validate();
    expect(result).toMatchObject({
      valid: false,
      errors: expect.arrayContaining([
        expect.objectContaining({ field, message: expect.any(String) }),
      ]),
    });
  });

  it('preserves numeric pagination and format defaults after validation', () => {
    expect(validateSearchParams({ query: 'example search' })).toEqual({
      valid: true,
      data: { query: 'example search', limit: 25, offset: 0, format: 'table' },
    });
  });

  it('preserves the existing pagination bounds', () => {
    expect(validateSearchParams({ query: 'example search', limit: '999', offset: '-2' })).toEqual({
      valid: true,
      data: { query: 'example search', limit: 100, offset: 0, format: 'table' },
    });
  });

  it('warns and returns defaults for invalid environment values', () => {
    vi.stubEnv('NZ_LEGISLATION_TIMEOUT', 'invalid-timeout');
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(loadEnvConfig()).toEqual({});
    expect(warning).toHaveBeenCalledWith(
      'Warning: Invalid environment variables detected:',
      expect.arrayContaining([
        expect.objectContaining({
          variable: 'NZ_LEGISLATION_TIMEOUT',
          message: expect.any(String),
        }),
      ])
    );
  });

  it('preserves environment value conversion', () => {
    vi.stubEnv('NZ_LEGISLATION_TIMEOUT', '1200');
    vi.stubEnv('NZ_LEGISLATION_VERBOSE', 'false');
    expect(loadEnvConfig()).toEqual({ timeout: 1200, verbose: false });
  });

  it('preserves configuration defaults without accessing a real configuration file', () => {
    expect(getConfig()).toMatchObject({
      apiKey: '',
      baseUrl: 'https://api.legislation.govt.nz',
      timeout: 30000,
      cacheEnabled: true,
      outputFormat: 'table',
    });
  });

  it('rejects invalid configuration with its existing validation message', () => {
    expect(() => setConfig('timeout', -1)).toThrow('Timeout must be positive');
  });
});
