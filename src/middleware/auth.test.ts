import assert from 'node:assert/strict';
import test from 'node:test';
import { requireAuth, type AuthRequest } from './auth.ts';

test('rejects unauthenticated live interaction requests before route handling', async () => {
  const req = { headers: {} } as unknown as AuthRequest;
  let responseStatus = 0;
  let responseBody: unknown;
  let nextCalled = false;
  const res = {
    status(code: number) {
      responseStatus = code;
      return this;
    },
    json(body: unknown) {
      responseBody = body;
      return this;
    },
  };

  await requireAuth(req, res as never, () => {
    nextCalled = true;
  });

  assert.equal(responseStatus, 401);
  assert.deepEqual(responseBody, { error: 'Unauthorized: Missing authentication token.' });
  assert.equal(nextCalled, false);
});
