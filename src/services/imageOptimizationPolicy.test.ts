import assert from 'node:assert/strict';
import test from 'node:test';
import { getImageTargetBytes } from './imageOptimizationPolicy.ts';

const MB = 1024 * 1024;

test('uses adaptive targets at the requested original file size boundaries', () => {
  assert.equal(getImageTargetBytes(500 * 1024), 1 * MB);
  assert.equal(getImageTargetBytes(5 * MB), 1 * MB);
  assert.equal(getImageTargetBytes(15 * MB), 1 * MB);
  assert.equal(getImageTargetBytes(20 * MB), 1 * MB);
  assert.equal(getImageTargetBytes(35 * MB), 2.5 * MB);
  assert.equal(getImageTargetBytes(40 * MB), 5 * MB);
  assert.equal(getImageTargetBytes(45 * MB), 5 * MB);
  assert.equal(getImageTargetBytes(60 * MB), 5 * MB);
  assert.equal(getImageTargetBytes(100 * MB), 5 * MB);
});
