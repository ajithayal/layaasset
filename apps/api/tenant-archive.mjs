// Run inside the API image. No restore into an existing database.
import mongoose from 'mongoose';
import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import assert from 'node:assert/strict';

const [operation, code, file] = process.argv.slice(2);
assert.match(code, /^[A-Z][A-Z0-9-]{2,29}$/);
assert.match(process.env.ARCHIVE_KEY || '', /^[a-f0-9]{64}$/);
assert(['backup', 'recover'].includes(operation));
const key = Buffer.from(process.env.ARCHIVE_KEY, 'hex');
const EJSON = mongoose.mongo.BSON.EJSON;
const excluded = new Set(['sessions', 'invitations', 'mail_queue', 'mail_settings', 'expiry_notices']);
await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;
try {
  if (operation === 'backup') {
    const collections = await db.listCollections({ type: 'collection' }).toArray();
    const snapshot = await mongoose.connection.transaction(
      async (session) => {
        const tenant = await db.collection('organizations').findOne({ code }, { session });
        assert(tenant, 'Organization unavailable');
        const parts = [];
        for (const { name } of collections) {
          if (!/^[a-zA-Z0-9_-]+$/.test(name) || excluded.has(name)) continue;
          const rows = await db.collection(name).find({ org: tenant.org }, { session }).toArray();
          if (rows.length) parts.push({ name, rows });
        }
        return { org: tenant.org, code, parts, created: new Date() };
      },
      { readConcern: { level: 'snapshot' } },
    );
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from('LayaAsset-v1:' + code));
    const body = gzipSync(EJSON.stringify(snapshot, { relaxed: false }));
    writeFileSync(file, Buffer.concat([iv, cipher.update(body), cipher.final(), cipher.getAuthTag()]), {
      flag: 'wx',
      mode: 0o600,
    });
    console.log('Encrypted tenant snapshot', code, snapshot.parts.length, 'collections');
  } else {
    const buffer = readFileSync(file);
    const cipher = createDecipheriv('aes-256-gcm', key, buffer.subarray(0, 12));
    cipher.setAAD(Buffer.from('LayaAsset-v1:' + code));
    cipher.setAuthTag(buffer.subarray(-16));
    const content = Buffer.concat([cipher.update(buffer.subarray(12, -16)), cipher.final()]);
    const snapshot = EJSON.parse(gunzipSync(content).toString());
    assert.equal(snapshot.code, code);
    assert.match(snapshot.org, /^org-[a-f0-9]{32}$/);
    const target = 'recovery_' + randomBytes(12).toString('hex');
    const database = mongoose.connection.getClient().db(target);
    assert(!(await database.listCollections().hasNext()));
    let count = 0;
    for (const { name, rows } of snapshot.parts) {
      assert.match(name, /^[a-zA-Z0-9_-]+$/);
      assert(!excluded.has(name));
      assert(rows.every((row) => row.org === snapshot.org));
      const collection = database.collection(name);
      await collection.insertMany(rows);
      const recovered = await collection.find().toArray();
      assert.equal(recovered.length, rows.length);
      const byId = new Map(recovered.map((row) => [String(row._id), row]));
      for (const row of rows) assert(isDeepStrictEqual(byId.get(String(row._id)), row), 'Recovery mismatch');
      count += rows.length;
    }
    console.log('Verified isolated recovery', target, count, 'records');
  }
} finally {
  await mongoose.disconnect();
}
