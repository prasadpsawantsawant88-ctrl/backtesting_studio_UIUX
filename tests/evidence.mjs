import assert from 'node:assert/strict';
import {priceNote,survivorNote} from '../lib/evidence.ts';
assert.match(priceNote({provider:'synthetic_demo'}),/random test data/);
assert.equal(priceNote({provider:'csv',price_convention:'as supplied'},{corporate_actions:'Not adjusted.'}),'Price convention: as supplied. Not adjusted.');
assert.match(priceNote(undefined),/not recorded/);
assert.match(survivorNote('2026-11'),/as of 2026-11/);
assert.doesNotMatch(survivorNote(),/as of/);
console.log('Evidence note tests passed');
