import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getAuthCookieOptions } from '../src/utils/jwt.js';

test('production auth cookies default to secure cross-site settings for separate Render origins', () => {
  const keys = [
    'NODE_ENV',
    'MONGO_URI',
    'JWT_SECRET',
    'CLIENT_URL',
    'GEMINI_API_KEY',
    'COOKIE_SAME_SITE',
  ];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

  Object.assign(process.env, {
    NODE_ENV: 'production',
    MONGO_URI: 'mongodb://127.0.0.1:27017/cookie-config-test',
    JWT_SECRET: 'cookie-config-test-secret-with-at-least-32-characters',
    CLIENT_URL: 'https://medicare.example.test',
    GEMINI_API_KEY: 'test-gemini-key',
  });
  delete process.env.COOKIE_SAME_SITE;

  try {
    assert.deepEqual(getAuthCookieOptions(), {
      httpOnly: true,
      sameSite: 'none',
      secure: true,
      path: '/',
      maxAge: 8 * 60 * 60 * 1000,
    });
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
