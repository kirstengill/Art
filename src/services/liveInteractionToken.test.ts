import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getLiveInteractionPublishSources,
  mintLiveKitToken,
} from './livekitToken.ts';

test('audio interactions receive microphone-only publish permission', async () => {
  const originalKey = process.env.LIVEKIT_API_KEY;
  const originalSecret = process.env.LIVEKIT_API_SECRET;
  process.env.LIVEKIT_API_KEY = 'test-key';
  process.env.LIVEKIT_API_SECRET = 'test-secret';
  try {
    const token = await mintLiveKitToken({
      identity: 'viewer-1',
      room: 'class-room',
      canPublish: true,
      canPublishData: false,
      publishSources: getLiveInteractionPublishSources('audio'),
    });
    const claims = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'));
    assert.deepEqual(claims.video.canPublishSources, ['microphone']);
  } finally {
    if (originalKey === undefined) delete process.env.LIVEKIT_API_KEY;
    else process.env.LIVEKIT_API_KEY = originalKey;
    if (originalSecret === undefined) delete process.env.LIVEKIT_API_SECRET;
    else process.env.LIVEKIT_API_SECRET = originalSecret;
  }
});

test('video interactions receive camera and microphone publish permission', async () => {
  const originalKey = process.env.LIVEKIT_API_KEY;
  const originalSecret = process.env.LIVEKIT_API_SECRET;
  process.env.LIVEKIT_API_KEY = 'test-key';
  process.env.LIVEKIT_API_SECRET = 'test-secret';
  try {
    const token = await mintLiveKitToken({
      identity: 'viewer-1',
      room: 'class-room',
      canPublish: true,
      canPublishData: false,
      publishSources: getLiveInteractionPublishSources('video'),
    });
    const claims = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'));
    assert.deepEqual(claims.video.canPublishSources, ['camera', 'microphone']);
  } finally {
    if (originalKey === undefined) delete process.env.LIVEKIT_API_KEY;
    else process.env.LIVEKIT_API_KEY = originalKey;
    if (originalSecret === undefined) delete process.env.LIVEKIT_API_SECRET;
    else process.env.LIVEKIT_API_SECRET = originalSecret;
  }
});
