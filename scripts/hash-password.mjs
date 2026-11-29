#!/usr/bin/env node
/**
 * Generates a Web Crypto PBKDF2-SHA256 hash compatible with Cloudflare Workers & Node.js
 * for storing in ADMIN_PASSWORD_HASH (wrangler secret put ADMIN_PASSWORD_HASH).
 *
 * Usage:
 *   node scripts/hash-password.mjs
 */
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const ITERATIONS = 100_000;
const encoder = new TextEncoder();

function toHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function main() {
  const rl = readline.createInterface({ input, output });
  try {
    const password = (await rl.question('Enter admin password (min 8 chars): ')).trim();
    if (password.length < 8) {
      console.error('Error: Password must be at least 8 characters long.');
      process.exit(1);
    }

    const salt = new Uint8Array(16);
    globalThis.crypto.getRandomValues(salt);

    const keyMaterial = await globalThis.crypto.subtle.importKey(
      'raw',
      encoder.encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const derived = await globalThis.crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
      keyMaterial,
      256
    );

    const formatted = `pbkdf2$${ITERATIONS}$${toHex(salt)}$${toHex(new Uint8Array(derived))}`;
    console.log('\nADMIN_PASSWORD_HASH (store in .dev.vars or Cloudflare Worker secrets):');
    console.log(formatted);
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
