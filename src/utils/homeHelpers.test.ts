import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_KM_STATE } from '../data/seedData';
import { buildBriefScheduleRows, collectHomeActivityPhotos } from './homeHelpers';

test('buildBriefScheduleRows pivots teaching slots across Monday to Friday', () => {
  const rows = buildBriefScheduleRows(INITIAL_KM_STATE.schedule, 3);
  assert.ok(rows.length > 0 && rows.length <= 3);
  assert.ok('จันทร์' in rows[0].days);
  assert.ok('ศุกร์' in rows[0].days);
});

test('collectHomeActivityPhotos returns deduplicated image attachments up to maxItems', () => {
  const photos = collectHomeActivityPhotos(INITIAL_KM_STATE.topics, 4);
  assert.ok(photos.length <= 4);
  const uniqueUrls = new Set(photos.map((p) => p.url));
  assert.equal(uniqueUrls.size, photos.length);
  for (const photo of photos) {
    assert.ok(photo.topicId.length > 0);
  }
});
