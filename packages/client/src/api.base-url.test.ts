// @vitest-environment jsdom

import { afterEach, expect, it, vi } from 'vitest';

const key = 'emax_api_url';
const oldAddress = 'http://175.123.252.228:3001';
const newAddress = 'https://msg.thiraartrobo.com';

function mockLocalStorage() {
  const entries = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (name: string) => entries.get(name) ?? null,
    setItem: (name: string, value: string) => entries.set(name, value),
  });
}


afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

it('uses HTTPS for new installs built with the old deployment setting', async () => {
  mockLocalStorage();

  vi.stubEnv('VITE_API_URL', oldAddress);
  const { getBaseUrl } = await import('./api');
  expect(getBaseUrl()).toBe(newAddress);
});

it('migrates the old saved address once and preserves custom addresses', async () => {
  mockLocalStorage();

  vi.stubEnv('DEV', false);
  const { getBaseUrl } = await import('./api');
  localStorage.setItem(key, oldAddress + '/');
  expect(getBaseUrl()).toBe(newAddress);
  expect(localStorage.getItem(key)).toBe(newAddress);

  const customAddress = 'https://example.test';
  localStorage.setItem(key, customAddress);
  expect(getBaseUrl()).toBe(customAddress);
  expect(localStorage.getItem(key)).toBe(customAddress);
});
