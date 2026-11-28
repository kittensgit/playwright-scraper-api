import { expect, test } from '@playwright/test';
import {
  assertPublicUrl,
  isNonPublicAddress,
  isPublicHost,
  type Resolver,
} from '../../src/security/network-guard.js';

test.describe('isNonPublicAddress', () => {
  const nonPublic = [
    '127.0.0.1',
    '127.255.255.254',
    '10.1.2.3',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '255.255.255.255',
    '::1',
    '::',
    'fd12:3456::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    'not-an-ip',
  ];

  const isPublic = [
    '8.8.8.8',
    '1.1.1.1',
    '172.32.0.1',
    '93.184.216.34',
    '2606:4700:4700::1111',
    '::ffff:8.8.8.8',
  ];

  for (const address of nonPublic) {
    test(`${address} is not public`, () => {
      expect(isNonPublicAddress(address)).toBe(true);
    });
  }

  for (const address of isPublic) {
    test(`${address} is public`, () => {
      expect(isNonPublicAddress(address)).toBe(false);
    });
  }
});

test.describe('isPublicHost', () => {
  const resolverFor =
    (records: Record<string, string[]>): Resolver =>
    async (hostname) => {
      const addresses = records[hostname];
      if (!addresses) throw new Error(`ENOTFOUND ${hostname}`);
      return addresses;
    };

  test('accepts a hostname that resolves only to public addresses', async () => {
    const resolve = resolverFor({ 'example.com': ['93.184.216.34', '2606:2800:220:1::1'] });
    expect(await isPublicHost('example.com', resolve)).toBe(true);
  });

  test('rejects a hostname that resolves to a private address', async () => {
    const resolve = resolverFor({ 'evil.example': ['127.0.0.1'] });
    expect(await isPublicHost('evil.example', resolve)).toBe(false);
  });

  test('rejects a hostname if ANY of its addresses is private', async () => {
    const resolve = resolverFor({ 'mixed.example': ['93.184.216.34', '10.0.0.5'] });
    expect(await isPublicHost('mixed.example', resolve)).toBe(false);
  });

  test('checks IP literals without DNS, including bracketed IPv6', async () => {
    const resolve = resolverFor({});
    expect(await isPublicHost('8.8.8.8', resolve)).toBe(true);
    expect(await isPublicHost('[::1]', resolve)).toBe(false);
  });
});

test.describe('assertPublicUrl', () => {
  const resolve: Resolver = async (hostname) => {
    if (hostname === 'public.example') return ['93.184.216.34'];
    throw new Error(`ENOTFOUND ${hostname}`);
  };

  test('passes for a public host', async () => {
    await expect(assertPublicUrl('https://public.example/page', resolve)).resolves.toBeUndefined();
  });

  test('throws 400 for a private host', async () => {
    await expect(assertPublicUrl('http://192.168.0.1/', resolve)).rejects.toMatchObject({ statusCode: 400 });
  });

  test('throws 502 when the host cannot be resolved', async () => {
    await expect(assertPublicUrl('https://nowhere.example/', resolve)).rejects.toMatchObject({ statusCode: 502 });
  });
});
