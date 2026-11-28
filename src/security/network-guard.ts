import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { BadGatewayError, BadRequestError } from '../errors.js';

export type Resolver = (hostname: string) => Promise<string[]>;

const NON_PUBLIC_IPV4: [network: string, prefix: number][] = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];

const NON_PUBLIC_IPV6: [network: string, prefix: number][] = [
  ['::', 128],
  ['::1', 128],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
];

const blockList = new BlockList();
for (const [network, prefix] of NON_PUBLIC_IPV4) blockList.addSubnet(network, prefix, 'ipv4');
for (const [network, prefix] of NON_PUBLIC_IPV6) blockList.addSubnet(network, prefix, 'ipv6');

const systemResolver: Resolver = async (hostname) => {
  const records = await lookup(hostname, { all: true, verbatim: true });
  return records.map((record) => record.address);
};

export function isNonPublicAddress(address: string): boolean {
  switch (isIP(address)) {
    case 4:
      return blockList.check(address, 'ipv4');
    case 6:
      return blockList.check(address, 'ipv6');
    default:
      return true;
  }
}

export async function isPublicHost(hostname: string, resolve: Resolver = systemResolver): Promise<boolean> {
  const host = hostname.replace(/^\[(.*)\]$/, '$1');
  const addresses = isIP(host) ? [host] : await resolve(host);
  return addresses.length > 0 && addresses.every((address) => !isNonPublicAddress(address));
}

export async function assertPublicUrl(url: string, resolve: Resolver = systemResolver): Promise<void> {
  const { hostname } = new URL(url);

  let isPublic: boolean;
  try {
    isPublic = await isPublicHost(hostname, resolve);
  } catch {
    throw new BadGatewayError('Target host could not be resolved', [
      { path: 'url', message: `Cannot resolve "${hostname}"` },
    ]);
  }

  if (!isPublic) {
    throw new BadRequestError('URL points to a private or reserved network address', [
      { path: 'url', message: `"${hostname}" is not a public internet address` },
    ]);
  }
}
