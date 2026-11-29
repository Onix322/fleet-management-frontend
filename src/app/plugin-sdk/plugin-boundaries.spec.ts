/// <reference types="vite/client" />

/**
 * Architectural guard rail for the "plugin is an independent application"
 * rule: a plugin may import its own files and the SDK, nothing else.
 *
 * Sources are read through Vite's raw glob so the check runs in the same
 * test pipeline as the app, without Node type definitions.
 */
const pluginSources = import.meta.glob('/src/app/plugins/**/*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const SDK_ROOT = '/src/app/plugin-sdk';
const MODELS_ROOT = '/src/app/models';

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

describe('plugin boundaries', () => {
  it('imports only the plugin own files, the SDK or the domain models', () => {
    const violations: string[] = [];

    for (const [file, source] of Object.entries(pluginSources)) {
      // /src/app/plugins/<owner>/...
      const owner = file.split('/')[4];
      const ownerRoot = `/src/app/plugins/${owner}`;

      for (const match of source.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
        const target = normalize(`${dirname(file)}/${match[1]}`);
        const insideOwnPlugin = target === ownerRoot || target.startsWith(`${ownerRoot}/`);
        const insideSdk = target === SDK_ROOT || target.startsWith(`${SDK_ROOT}/`);
        const insideModels = target === MODELS_ROOT || target.startsWith(`${MODELS_ROOT}/`);

        if (!insideOwnPlugin && !insideSdk && !insideModels) {
          violations.push(`${file} imports ${match[1]}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
