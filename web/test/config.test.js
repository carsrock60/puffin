import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const webRoot = process.cwd();
const read = (file) => readFileSync(path.join(webRoot, file), 'utf8');

describe('Vite configuration', () => {
  it('uses the Tailwind CSS v4 plugin and proxies API routes', () => {
    const config = read('vite.config.js');
    expect(config).toContain("import tailwindcss from '@tailwindcss/vite'");
    expect(config).toContain('tailwindcss()');

    expect(config).toMatch(/'\/api\/discover'/);
    expect(config).toContain('http://127.0.0.1:8001');
    expect(config).toMatch(/'\/api\/smart-fill'/);
    expect(config).toContain('http://127.0.0.1:8002');
    expect(config).toContain('changeOrigin: true');
  });

  it('configures vitest with jsdom and the test glob', () => {
    const config = read('vitest.config.js');
    expect(config).toContain("environment: 'jsdom'");
    expect(config).toContain("'test/**/*.test.js'");
  });

  it('uses styles.css with Tailwind, DaisyUI themes disabled, and Puffin tokens', () => {
    const css = read('src/styles.css');
    expect(css).toMatch(/^@import "tailwindcss";/);
    expect(css).toMatch(/@plugin "daisyui"/);
    expect(css).toContain('themes: false');
    expect(css).toContain('--color-base-100: var(--surface)');
    expect(css).toContain('--z-theater: 70');
  });
});
