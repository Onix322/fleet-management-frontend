/// <reference types="vite/client" />

/**
 * Architectural guard rails for the plugin SDK.
 *
 * The SDK is a developer kit: it ships generic components and the theme, and
 * it must stay independent from the application. Two rules are enforced here:
 *
 * 1. every relative import stays inside `plugin-sdk/` (the SDK is extractable);
 * 2. the SDK never references the fleet domain contracts (`Vehicle`, `Report`,
 *    `Alert`), so a change in the API contract never forces an SDK change.
 */
const sdkSources = import.meta.glob('/src/app/plugin-sdk/**/*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const SDK_ROOT = '/src/app/plugin-sdk';
const DOMAIN_TYPES = /\b(Vehicle|Report|Alert)\b/;
const DOMAIN_MODELS = /models\//;

function normalize(path: string): string {
  const parts: string[] = [];

  for (const part of path.split('/')) {
    if (part === '' || part === '.') {
      continue;
    }
    if (part === '..') {
      parts.pop();
    } else {
      parts.push(part);
    }
  }

  return `/${parts.join('/')}`;
}

function dirname(path: string): string {
  return path.slice(0, path.lastIndexOf('/'));
}

/** Removes comments so documentation wording never trips the type guard. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

/** Spec files describe the rules, so they are not themselves checked. */
const productionSources = Object.entries(sdkSources).filter(([file]) => !file.endsWith('.spec.ts'));

describe('plugin sdk boundaries', () => {
  it('is self-contained: relative imports stay inside the SDK', () => {
    const violations: string[] = [];

    for (const [file, source] of productionSources) {
      for (const match of source.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
        const target = normalize(`${dirname(file)}/${match[1]}`);
        const insideSdk = target === SDK_ROOT || target.startsWith(`${SDK_ROOT}/`);

        if (!insideSdk) {
          violations.push(`${file} imports ${match[1]}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('does not depend on the application domain models', () => {
    const violations: string[] = [];

    for (const [file, source] of productionSources) {
      const code = stripComments(source);

      if (DOMAIN_MODELS.test(code)) {
        violations.push(`${file} references the application models`);
      }
      if (DOMAIN_TYPES.test(code)) {
        violations.push(`${file} references a fleet domain type`);
      }
    }

    expect(violations).toEqual([]);
  });
});
