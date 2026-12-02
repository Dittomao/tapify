import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { buildRedirectUrl, type QrLink } from '@tapify/core';
import { buildBulkQrZipBuffer, generateQrPngDataUrl, generateQrSvg } from './index';

test('generateQrSvg creates valid SVG with optional print caption', async () => {
  const redirectUrl = buildRedirectUrl('https://go.tapify.app', '7K2M9Q');
  const svg = await generateQrSvg(redirectUrl, {
    errorCorrectionLevel: 'Q',
    margin: 2, // should clamp up to >= 4
    captionCode: '7K2M9Q',
    captionSerial: 'TPF-0001',
  });

  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes('</svg>'));
  assert.ok(svg.includes('7K2M9Q · TPF-0001'));
});

test('generateQrPngDataUrl returns a PNG data URL', async () => {
  const redirectUrl = buildRedirectUrl('https://go.tapify.app', '7K2M9Q');
  const dataUrl = await generateQrPngDataUrl(redirectUrl, { errorCorrectionLevel: 'H', width: 512 });
  assert.ok(dataUrl.startsWith('data:image/png;base64,'));
});

test('buildBulkQrZipBuffer packages SVG, PNG, and manifest.csv', async () => {
  const sampleLinks: QrLink[] = [
    {
      id: 1,
      code: '7K2M9Q',
      serial: 'TPF-0001',
      label: 'Test Card',
      destination_url: null,
      destination_type: 'redirect',
      status: 'unassigned',
      redirect_mode: 'direct',
      scan_count: 0,
      last_scan_at: null,
      created_at: '2026-11-28T00:00:00.000Z',
      activated_at: null,
      updated_at: '2026-11-28T00:00:00.000Z',
    },
  ];

  const buffer = await buildBulkQrZipBuffer(sampleLinks, 'https://go.tapify.app', {
    includeCaption: true,
    includePng: true,
  });

  const zip = await JSZip.loadAsync(buffer);
  const manifest = await zip.file('manifest.csv')?.async('string');
  const svg = await zip.file('svg/TPF-0001_7K2M9Q.svg')?.async('string');
  const png = await zip.file('png/TPF-0001_7K2M9Q.png')?.async('nodebuffer');

  assert.ok(manifest && manifest.includes('https://go.tapify.app/q/7K2M9Q'));
  assert.ok(svg && svg.startsWith('<svg'));
  assert.ok(png && png.length > 100);
});
