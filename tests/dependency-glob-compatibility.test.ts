import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

describe('dependency glob compatibility', () => {
  it('preserves brace matching through the installed ESLint dependency', () => {
    const localRequire = createRequire(import.meta.url);
    const eslintRequire = createRequire(localRequire.resolve('eslint/package.json'));
    const minimatch = eslintRequire('minimatch') as (file: string, pattern: string) => boolean;

    expect(minimatch('example.ts', '*.{ts,js}')).toBe(true);
    expect(minimatch('example.md', '*.{ts,js}')).toBe(false);
  });
});
