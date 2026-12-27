const { test } = require('node:test');
const assert = require('node:assert/strict');
const bloom = require('../bloom');
const { digest } = require('./bloom-validation');

const senderId = '7566740b-b28a-4af1-87cb-d715425b8f6c';
const slug = 'sampleBloomSlug16';
const fixed = new Date('2026-12-26T12:00:00Z');
const base = { slug, flower_type: 'rose', message_type: 'birthday', animation_style: 'classic_rose' };

function setup(rows = {}, rpcResults = {}) {
  const calls = [];
  const supabase = {
    auth: { async getUser(token) {
      calls.push(['auth', 'getUser', token]);
      return token === 'verified.access.token' ? { data: { user: { id: senderId, email: 'sender@example.invalid', email_confirmed_at: '2026-01-01' } } } : { error: 'invalid' };
    } },
    storage: { from(bucket) {
      return { createSignedUploadUrl(path, options) {
        calls.push(['upload', bucket, path, options]);
        return { data: { token: 'fixture-storage-token' } };
      } };
    } },
    from(table) {
      calls.push(['table', table]);
      const filters = [];
      let patch;
      const query = {
        select() { return query; },
        eq(key, value) { filters.push(['eq', key, value]); return query; },
        is(key, value) { filters.push(['is', key, value]); return query; },
        not(key, operator, value) { filters.push([`not.${operator}`, key, value]); return query; },
        update(value) { patch = value; return query; },
        maybeSingle() {
          const row = rows[table];
          if (!patch) return { data: row || null };
          calls.push(['update', table, patch, filters]);
          if (!row || !filters.every(([op, key, value]) => op === 'not.is' ? row[key] !== value : row[key] === value)) return { data: null };
          Object.assign(row, patch);
          return { data: row };
        },
        insert(row) { calls.push(['insert', table, row]); return { data: null }; },
      };
      return query;
    },
    rpc(fn, args) {
      calls.push(['rpc', fn, args]);
      return { data: Object.hasOwn(rpcResults, fn) ? rpcResults[fn] : true };
    },
  };
  const handler = bloom.createHandler({ getSupabase: () => supabase, now: () => fixed });
  async function request(method, action, body, headers = {}) {
    const response = { headers: {}, setHeader(key, value) { this.headers[key] = value; }, end(data) { this.data = JSON.parse(data); } };
    await handler({ method, url: `/api/bloom?action=${action}`, body, headers }, response);
    return response;
  }
  return { calls, request };
}

test('metadata read does not open or return private fields', async () => {
  const { request, calls } = setup({ bloom_shares: { slug, recipient_name: 'private', pin_hash: 'pin', pin_hint: 'Hint', expires_at: '2027-01-02T12:00:00Z' } });
  const res = await request('GET', `read&slug=${slug}`);
  assert.equal(res.statusCode, 200);
  assert.equal(res.data.state, 'locked');
  assert.equal(res.data.pin_hint, 'Hint');
  assert.equal(res.data.recipient_name, undefined);
  assert.match(res.headers['Cache-Control'], /no-store/);
  assert.ok(calls.every((call) => call[1] !== 'bloom_open'));
});

test('scheduled gift does not reveal PIN hint or register an open', async () => {
  const { request, calls } = setup({ bloom_shares: { slug, pin_hash: 'pin', pin_hint: 'Hint', reveal_at: '2026-12-28T12:00:00Z', expires_at: '2027-01-02T12:00:00Z' } });
  const res = await request('POST', 'open', { slug });
  assert.equal(res.statusCode, 403);
  assert.equal(res.data.code, 'scheduled');
  assert.equal(res.data.pin_hint, undefined);
  assert.ok(calls.every((call) => call[1] !== 'bloom_open'));
});

test('cleanup has no anonymous fallback and finish requires an access token', async () => {
  const { request, calls } = setup();
  assert.equal((await request('GET', 'cleanup')).statusCode, 401);
  assert.equal(calls.length, 0);
  assert.equal((await request('POST', 'finish', { slug })).statusCode, 400);
  assert.deepEqual(calls.map((call) => call[1]), ['bloom_rate']);
});

test('gift validation uses the reveal time, allowed expiry options, and explicit phrases', async () => {
  const { giftPayload } = require('./bloom-validation');
  const reveal_at = '2027-01-01T00:00:00.000Z';
  assert.equal(giftPayload({ ...base, reveal_at }, fixed).expires_at, '2027-01-31T00:00:00.000Z');
  assert.equal(giftPayload({ ...base, reveal_at, expiry_option: '48h' }, fixed).expires_at, '2027-01-03T00:00:00.000Z');
  assert.throws(() => giftPayload({ ...base, photo_url: 'https://example.com/example' }, fixed));
  assert.throws(() => giftPayload({ ...base, reveal_at: '2027-02-30T00:00:00.000Z' }, fixed));
  assert.throws(() => giftPayload({ ...base, expiry_option: '72h' }, fixed));
  assert.throws(() => giftPayload({ ...base, message_type: 'custom' }, fixed));
  assert.equal(giftPayload({ ...base, message_type: 'custom', message_phrase: 'Félicitations', message_language: 'fr' }, fixed).message_language, 'fr');
});

test('legacy media can only resolve to an object in the expected private bucket and slug', () => {
  const { legacyPath } = require('./bloom-media');
  const origin = 'https://bloom.example';
  const path = `/storage/v1/object/public/bloom-assets/${slug}/photo.jpg`;
  assert.equal(legacyPath(origin + path, slug, origin), `${slug}/photo.jpg`);
  assert.equal(legacyPath('https://other.example' + path, slug, origin), null);
  assert.equal(legacyPath(origin + path, 'anotherBloom', origin), null);
});

test('explicit open returns only recipient-safe data and binds completion to its token', async () => {
  const record = { slug, expires_at: '2027-01-01T00:00:00Z', view_token: 'private', pin_hash: 'private', sender_id: 'private', custom_note: 'Hello' };
  const { request, calls } = setup({ bloom_shares: record }, { bloom_open: { record }, bloom_complete: { ok: true, burned: false } });
  delete record.pin_hash;
  const response = await request('POST', 'open', { slug });
  assert.equal(response.statusCode, 200);
  assert.equal(response.data.record.custom_note, 'Hello');
  assert.equal(response.data.record.view_token, undefined);
  assert.equal(response.data.record.sender_id, undefined);
  assert.match(response.data.access_token, /^[0-9a-f]{64}$/);
  const finished = await request('POST', 'finish', { slug, access_token: response.data.access_token });
  assert.equal(finished.data.burned, false);
  const openArgs = calls.find((entry) => entry[1] === 'bloom_open')[2];
  const finishArgs = calls.find((entry) => entry[1] === 'bloom_complete')[2];
  assert.equal(openArgs.p_token, finishArgs.p_token);
  assert.notEqual(openArgs.p_token, response.data.access_token);
});

test('creation uses verified Supabase ownership and passes only grant/path assertions to SQL', async () => {
  const { request, calls } = setup({}, { bloom_create_share: { slug, expires_at: '2027-01-25T12:00:00Z' } });
  const grant = 'a'.repeat(64);
  const path = `${slug}/${'b'.repeat(32)}/photo.jpg`;
  const response = await request('POST', 'create', { ...base, uploadGrant: grant, media_paths: { photo: path } }, { authorization: 'Bearer verified.access.token' });
  assert.equal(response.statusCode, 200);
  assert.equal(response.data.bookmarked, true);
  assert.match(response.data.view_token, /^[0-9a-f]{64}$/);
  const args = calls.find((entry) => entry[1] === 'bloom_create_share')[2];
  assert.equal(args.p_payload.sender_id, '7566740b-b28a-4af1-87cb-d715425b8f6c');
  assert.equal(args.p_payload.requested_paths.photo, path);
  assert.equal(args.p_payload.media_assets, undefined);
  assert.notEqual(args.p_upload, grant);
  assert.notEqual(args.p_payload.view_token, response.data.view_token);
});

test('anonymous creation provides a private claim token and reports not bookmarked', async () => {
  const { request } = setup({}, { bloom_create_share: { slug } });
  const response = await request('POST', 'create', base);
  assert.equal(response.statusCode, 200);
  assert.equal(response.data.bookmarked, false);
  assert.match(response.data.view_token, /^[0-9a-f]{64}$/);
});

test('verified sender claims an anonymous gift with one conditional update', async () => {
  const token = 'e'.repeat(64);
  const row = { slug, view_token: digest(token), sender_id: null, media_assets: {} };
  const { request, calls } = setup({ bloom_shares: row });
  const response = await request('POST', 'sender-claim', { token }, { authorization: 'Bearer verified.access.token' });
  assert.equal(response.statusCode, 200);
  assert.equal(response.data.bookmarked, true);
  assert.equal(response.data.share.slug, slug);
  assert.equal(response.data.share.view_token, undefined);
  assert.deepEqual(calls.filter(([kind]) => kind === 'update'), [[
    'update', 'bloom_shares', { sender_id: senderId }, [['eq', 'view_token', digest(token)], ['is', 'sender_id', null], ['not.is', 'media_assets', null]],
  ]]);
});

test('claim never reassigns a gift and rejects unauthenticated and legacy requests', async () => {
  const token = 'e'.repeat(64);
  const owner = '4f8b7299-e983-4c7d-ba4b-218565d644ac';
  const row = { slug, view_token: digest(token), sender_id: owner, media_assets: {} };
  const { request, calls } = setup({ bloom_shares: row });
  assert.equal((await request('POST', 'sender-claim', { token })).statusCode, 401);
  assert.equal((await request('POST', 'sender-claim', { token: 'e'.repeat(32) }, { authorization: 'Bearer verified.access.token' })).statusCode, 400);
  assert.ok(calls.every(([kind]) => kind !== 'update'));
  assert.equal((await request('POST', 'sender-claim', { token }, { authorization: 'Bearer verified.access.token' })).statusCode, 404);
  assert.equal(row.sender_id, owner);
});

test('new claim-capable tokens are not accepted in status query parameters', async () => {
  const { request, calls } = setup();
  assert.equal((await request('GET', `status&token=${'e'.repeat(64)}`)).statusCode, 400);
  assert.ok(calls.every(([kind]) => kind !== 'table'));
});

test('prepared upload uses a fixed non-overwritable path and records a scoped manifest', async () => {
  const { request, calls } = setup();
  const response = await request('POST', 'prepare-upload', { slug, files: [{ kind: 'voice_note', mime: 'audio/webm;codecs=opus', size: 128 }] });
  assert.equal(response.statusCode, 200);
  assert.equal(response.data.bucket, 'bloom-private-assets');
  const [file] = response.data.uploads;
  assert.equal(file.mime, 'audio/webm');
  assert.equal(file.kind, 'voice_note');
  assert.match(file.path, new RegExp(`^${slug}/[a-f0-9]{32}/voice_note\\.webm$`));
  const [, , stored] = calls.find((entry) => entry[0] === 'insert');
  assert.notEqual(stored.token_hash, response.data.uploadGrant);
  assert.equal(stored.slug, slug);
  assert.deepEqual(stored.assets.voice_note, { content_type: 'audio/webm', size: 128, path: file.path });
  assert.deepEqual(calls.find((entry) => entry[0] === 'upload')[3], { upsert: false });
});

test('PIN records are salted and accept only the configured PIN', async () => {
  const { hashPin, verifyPin } = require('./bloom-validation');
  const first = await hashPin('0471');
  const second = await hashPin('0471');
  assert.notEqual(first, second);
  assert.equal(await verifyPin(first, slug, '0471'), true);
  assert.equal(await verifyPin(first, slug, '0852'), false);
});
