import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CARD_TEMPLATES,
  DEFAULT_CARD_TEMPLATE_ID,
  buildCardFileName,
  computeTemplateQrPlacement,
  getCardTemplateById,
  isValidCardTemplateId,
} from './cardTemplates';

test('cardTemplates defines all 3 physical card templates with valid inner mask bounds', () => {
  assert.equal(CARD_TEMPLATES.length, 3);
  assert.equal(DEFAULT_CARD_TEMPLATE_ID, 'google-review');
  assert.equal(getCardTemplateById('none'), null);

  for (const tpl of CARD_TEMPLATES) {
    assert.ok(isValidCardTemplateId(tpl.id));
    assert.equal(getCardTemplateById(tpl.id)?.id, tpl.id);
    assert.ok(tpl.imageUrl.startsWith('/assets/aistudio/'));
    assert.ok(tpl.maskBox.x >= 0 && tpl.maskBox.y >= 0);
    assert.ok(tpl.maskBox.x + tpl.maskBox.width <= tpl.naturalWidth);
    assert.ok(tpl.maskBox.y + tpl.maskBox.height <= tpl.naturalHeight);
  }
});

test('computeTemplateQrPlacement produces strictly square centered QR clear of rounded corners', () => {
  for (const tpl of CARD_TEMPLATES) {
    const native = computeTemplateQrPlacement(tpl, tpl.naturalWidth, tpl.naturalHeight);
    assert.equal(native.qrRect.width, native.qrRect.height);
    assert.ok(native.qrRect.width >= 200, `${tpl.id} QR should be >= 200px at native print size`);
    assert.ok(native.qrRect.x > native.maskRect.x);
    assert.ok(native.qrRect.y > native.maskRect.y);
    assert.ok(
      native.qrRect.x + native.qrRect.width < native.maskRect.x + native.maskRect.width
    );
    assert.ok(
      native.qrRect.y + native.qrRect.height < native.maskRect.y + native.maskRect.height
    );

    // Corner clearance: diagonal inset of rounded rect is r * (1 - 1/sqrt(2)) ~ 0.293 * r
    const cornerInset = native.maskRect.radius * (1 - Math.SQRT1_2);
    const leftPad = native.qrRect.x - native.maskRect.x;
    const topPad = native.qrRect.y - native.maskRect.y;
    assert.ok(leftPad > cornerInset, `${tpl.id} horizontal padding must clear rounded corners`);
    assert.ok(topPad > cornerInset, `${tpl.id} vertical padding must clear rounded corners`);

    // Scaling check: half-resolution preview scales linearly
    const scaled = computeTemplateQrPlacement(
      tpl,
      tpl.naturalWidth / 2,
      tpl.naturalHeight / 2
    );
    assert.ok(Math.abs(scaled.qrRect.width - native.qrRect.width / 2) < 0.01);
  }
});

test('buildCardFileName sanitizes serial and code cleanly for print manufacturers', () => {
  assert.equal(
    buildCardFileName('7K2M9Q', 'TPF-0007', 'google-review'),
    'TPF-0007_7K2M9Q_google-review_card.png'
  );
  assert.equal(
    buildCardFileName('7K2M9Q', null, 'instagram-follow'),
    '7K2M9Q_instagram-follow_card.png'
  );
  assert.equal(
    buildCardFileName('AB 12/3', 'S#1', 'connect-all'),
    'S-1_AB-12-3_connect-all_card.png'
  );
});
