import test from 'node:test';
import assert from 'node:assert/strict';
import { File } from 'node:buffer';
import {
  create_user_file,
  get_active_user_file,
  list_user_files,
  my_files_limits,
  sanitize_filename,
  user_file_usage,
} from '../functions/_lib/files_repository.mjs';
import { onRequestGet as listFiles, onRequestPost as uploadFile } from '../functions/api/my-files/index.js';
import { onRequestDelete as deleteFile, onRequestGet as getFile } from '../functions/api/my-files/[id].js';
import { FakeD1 } from './fake_d1.mjs';

class FakeR2Bucket {
  constructor() {
    this.objects = new Map();
    this.deleted = [];
  }

  async put(key, body, options = {}) {
    const bytes = await new Response(body).arrayBuffer();
    this.objects.set(key, {
      key,
      bytes,
      size: bytes.byteLength,
      httpEtag: `"${key.length}-${bytes.byteLength}"`,
      httpMetadata: options.httpMetadata || {},
      customMetadata: options.customMetadata || {},
    });
  }

  async get(key) {
    const object = this.objects.get(key);
    if (!object) return null;
    return {
      key,
      size: object.size,
      httpEtag: object.httpEtag,
      body: new Blob([object.bytes]).stream(),
      writeHttpMetadata(headers) {
        if (object.httpMetadata.contentType) headers.set('Content-Type', object.httpMetadata.contentType);
      },
    };
  }

  async delete(key) {
    this.deleted.push(key);
    this.objects.delete(key);
  }
}

function env(db = new FakeD1(), bucket = new FakeR2Bucket(), overrides = {}) {
  return {
    DB: db,
    FILE_BUCKET: bucket,
    DEFAULT_USER_ID: 'default',
    ...overrides,
  };
}

function context({ db = new FakeD1(), bucket = new FakeR2Bucket(), user_id = 'user-a', request, params = {}, env_overrides = {} } = {}) {
  return {
    request: request || new Request('https://example.com/api/my-files'),
    env: env(db, bucket, env_overrides),
    data: { current_user: { id: user_id } },
    params,
  };
}

function text_file(name = 'note.txt', text = 'hello world', type = 'text/plain') {
  return new File([text], name, { type });
}

test('filename sanitization removes paths and unsafe characters', () => {
  assert.equal(sanitize_filename('../bad\\path/<script>.txt'), 'script-.txt');
  assert.equal(sanitize_filename('   ...   '), 'upload');
  assert.equal(sanitize_filename('café receipt?.txt'), 'cafe receipt-.txt');
});

test('file repository creates scoped metadata without exposing storage keys in list results', async () => {
  const db = new FakeD1();
  const bucket = new FakeR2Bucket();
  const created = await create_user_file(db, bucket, 'user-a', text_file('../receipt.txt', 'hello'), {
    env: env(db, bucket),
    now: new Date('2026-06-10T12:00:00.000Z'),
  });

  assert.equal(created.name, 'receipt.txt');
  assert.equal(created.size_bytes, 5);
  assert.equal(created.storage_key, undefined);
  assert.equal(bucket.objects.size, 1);

  const listed_a = await list_user_files(db, 'user-a');
  const listed_b = await list_user_files(db, 'user-b');
  assert.equal(listed_a.length, 1);
  assert.equal(listed_a[0].id, created.id);
  assert.equal(listed_a[0].storage_key, undefined);
  assert.deepEqual(listed_b, []);

  const stored = await get_active_user_file(db, 'user-a', created.id);
  assert.match(stored.storage_key, /^users\/user-a\//);
});

test('file repository enforces file size, user quota, and file count limits', async () => {
  const db = new FakeD1();
  const bucket = new FakeR2Bucket();
  await assert.rejects(
    () => create_user_file(db, bucket, 'user-a', text_file('big.txt', '12345'), {
      env: env(db, bucket, { MY_FILES_MAX_FILE_BYTES: '4' }),
    }),
    /single-file size limit/,
  );

  await create_user_file(db, bucket, 'user-a', text_file('one.txt', '1234'), {
    env: env(db, bucket, { MY_FILES_MAX_TOTAL_BYTES: '8', MY_FILES_MAX_FILE_COUNT: '1' }),
  });
  await assert.rejects(
    () => create_user_file(db, bucket, 'user-a', text_file('two.txt', '1'), {
      env: env(db, bucket, { MY_FILES_MAX_TOTAL_BYTES: '8', MY_FILES_MAX_FILE_COUNT: '1' }),
    }),
    /File count limit/,
  );

  const db2 = new FakeD1();
  const bucket2 = new FakeR2Bucket();
  await create_user_file(db2, bucket2, 'user-a', text_file('one.txt', '1234'), {
    env: env(db2, bucket2, { MY_FILES_MAX_TOTAL_BYTES: '5' }),
  });
  await assert.rejects(
    () => create_user_file(db2, bucket2, 'user-a', text_file('two.txt', '12'), {
      env: env(db2, bucket2, { MY_FILES_MAX_TOTAL_BYTES: '5' }),
    }),
    /Storage quota exceeded/,
  );
});

test('my files API uploads, lists usage, streams inline and attachment, and deletes by user-owned id', async () => {
  const db = new FakeD1();
  const bucket = new FakeR2Bucket();
  const form = new FormData();
  form.append('file', text_file('hello.html', '<h1>Hello</h1>', 'text/html'));

  const upload_response = await uploadFile(context({
    db,
    bucket,
    request: new Request('https://example.com/api/my-files', {
      method: 'POST',
      headers: { Origin: 'https://example.com' },
      body: form,
    }),
  }));
  const upload_body = await upload_response.json();
  assert.equal(upload_response.status, 201);
  assert.equal(upload_body.success, true);
  assert.equal(upload_body.data.file.name, 'hello.html');

  const list_response = await listFiles(context({ db, bucket }));
  const list_body = await list_response.json();
  assert.equal(list_body.data.files.length, 1);
  assert.equal(list_body.data.files[0].id, upload_body.data.file.id);
  assert.equal(list_body.data.files[0].storage_key, undefined);
  assert.equal(list_body.data.usage.file_count, 1);
  assert.equal(list_body.data.usage.used_bytes, '<h1>Hello</h1>'.length);

  const inline_response = await getFile(context({
    db,
    bucket,
    request: new Request(`https://example.com/api/my-files/${upload_body.data.file.id}?disposition=inline`),
    params: { id: upload_body.data.file.id },
  }));
  assert.equal(inline_response.status, 200);
  assert.match(inline_response.headers.get('content-disposition'), /^inline; filename="hello\.html"/);
  assert.equal(inline_response.headers.get('x-content-type-options'), 'nosniff');
  assert.match(inline_response.headers.get('content-security-policy'), /sandbox/);
  assert.equal(await inline_response.text(), '<h1>Hello</h1>');

  const attachment_response = await getFile(context({
    db,
    bucket,
    request: new Request(`https://example.com/api/my-files/${upload_body.data.file.id}`),
    params: { id: upload_body.data.file.id },
  }));
  assert.match(attachment_response.headers.get('content-disposition'), /^attachment; filename="hello\.html"/);

  const cross_user_response = await getFile(context({
    db,
    bucket,
    user_id: 'user-b',
    request: new Request(`https://example.com/api/my-files/${upload_body.data.file.id}`),
    params: { id: upload_body.data.file.id },
  }));
  assert.equal(cross_user_response.status, 404);

  const delete_response = await deleteFile(context({
    db,
    bucket,
    request: new Request(`https://example.com/api/my-files/${upload_body.data.file.id}`, {
      method: 'DELETE',
      headers: { Origin: 'https://example.com' },
    }),
    params: { id: upload_body.data.file.id },
  }));
  const delete_body = await delete_response.json();
  assert.equal(delete_response.status, 200);
  assert.equal(delete_body.data.file.status, 'deleted');
  assert.equal((await user_file_usage(db, 'user-a')).file_count, 0);
  assert.equal(bucket.objects.size, 0);
});

test('my files API rejects missing R2 binding and cross-origin mutation requests', async () => {
  const db = new FakeD1();
  const form = new FormData();
  form.append('file', text_file());

  const missing_bucket = await uploadFile({
    request: new Request('https://example.com/api/my-files', {
      method: 'POST',
      headers: { Origin: 'https://example.com' },
      body: form,
    }),
    env: { DB: db, DEFAULT_USER_ID: 'default' },
    data: { current_user: { id: 'user-a' } },
  });
  assert.equal(missing_bucket.status, 503);
  assert.match((await missing_bucket.json()).error, /bucket/);

  const wrong_origin = await uploadFile(context({
    db,
    request: new Request('https://example.com/api/my-files', {
      method: 'POST',
      headers: { Origin: 'https://evil.example' },
      body: form,
    }),
  }));
  assert.equal(wrong_origin.status, 403);
});

test('my files API does not fall back to default user without authenticated context', async () => {
  const db = new FakeD1();
  const response = await listFiles({
    request: new Request('https://example.com/api/my-files'),
    env: env(db, new FakeR2Bucket()),
    data: {},
  });
  assert.equal(response.status, 401);
  assert.match((await response.json()).error, /Authentication required/);
});

test('my files limits expose documented defaults', () => {
  assert.equal(my_files_limits().max_file_bytes, 26214400);
  assert.equal(my_files_limits().max_total_bytes, 2147483648);
  assert.equal(my_files_limits().max_file_count, 500);
  assert.equal(my_files_limits().global_max_total_bytes, 5368709120);
});
