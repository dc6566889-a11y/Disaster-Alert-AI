import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PHOTO_RECOGNITION_PROMPT,
  extractBase64FromDataUrl,
  formatImageSizeLabel,
  isAllowedImageMimeType,
  MAX_IMAGE_BASE64_CHARS,
  sanitizeAttachedImageInput,
} from './imageLogic';

test('isAllowedImageMimeType accepts standard image MIME types and rejects others', () => {
  assert.equal(isAllowedImageMimeType('image/jpeg'), true);
  assert.equal(isAllowedImageMimeType('image/png'), true);
  assert.equal(isAllowedImageMimeType('image/webp'), true);
  assert.equal(isAllowedImageMimeType('image/gif'), true);
  assert.equal(isAllowedImageMimeType('image/svg+xml'), false);
  assert.equal(isAllowedImageMimeType('application/pdf'), false);
  assert.equal(isAllowedImageMimeType(null), false);
});

test('extractBase64FromDataUrl extracts mimeType and clean base64 payload', () => {
  const sample = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const parsed = extractBase64FromDataUrl(sample);
  assert.ok(parsed);
  assert.equal(parsed.mimeType, 'image/png');
  assert.ok(parsed.base64.startsWith('iVBORw0KGgo'));
  assert.equal(extractBase64FromDataUrl('not-a-data-url'), null);
});

test('sanitizeAttachedImageInput validates MIME types, base64 payloads, and size bounds', () => {
  assert.deepEqual(sanitizeAttachedImageInput(undefined), { ok: true, image: null });
  assert.deepEqual(sanitizeAttachedImageInput(null), { ok: true, image: null });

  const validSample = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const okRes = sanitizeAttachedImageInput({ mimeType: 'image/jpg', data: validSample });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.deepEqual(okRes.image, { mimeType: 'image/jpeg', data: validSample });
  }

  const badMime = sanitizeAttachedImageInput({ mimeType: 'image/svg+xml', data: validSample });
  assert.equal(badMime.ok, false);

  const badBase64 = sanitizeAttachedImageInput({ mimeType: 'image/png', data: '<script>alert(1)</script>' });
  assert.equal(badBase64.ok, false);

  const tooLarge = sanitizeAttachedImageInput({
    mimeType: 'image/jpeg',
    data: 'A'.repeat(MAX_IMAGE_BASE64_CHARS + 4),
  });
  assert.equal(tooLarge.ok, false);

  assert.match(DEFAULT_PHOTO_RECOGNITION_PROMPT, /photo/i);
  assert.equal(formatImageSizeLabel(512), '512 B');
  assert.equal(formatImageSizeLabel(4096), '4 KB');
  assert.equal(formatImageSizeLabel(2 * 1024 * 1024), '2.0 MB');
});
