import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'node:crypto';
import { ServiceUnavailableException } from '@nestjs/common';
import mongoose from 'mongoose';
import nodemailer from 'nodemailer';
import { table, tenants, type Tenant } from './tenant.js';

const sender = 'ajithlayatech@gmail.com';
export const sandbox = () =>
  process.env.MAIL_MODE === 'sandbox' &&
  ['localhost', '127.0.0.1'].includes(new URL(process.env.APP_ORIGIN!).hostname);
const secret = () => {
  const key = process.env.MAIL_ENCRYPTION_KEY || '';
  if (!/^[a-f0-9]{64}$/.test(key)) throw new ServiceUnavailableException('Set up server mail encryption');
  return Buffer.from(key, 'hex');
};
export function seal(data: string, context: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', secret(), iv);
  cipher.setAAD(Buffer.from(context));
  return Buffer.concat([iv, cipher.update(data), cipher.final(), cipher.getAuthTag()]).toString('base64');
}
function open(data: string, context: string) {
  const buf = Buffer.from(data, 'base64'),
    cipher = createDecipheriv('aes-256-gcm', secret(), buf.subarray(0, 12));
  cipher.setAAD(Buffer.from(context));
  cipher.setAuthTag(buf.subarray(-16));
  return Buffer.concat([cipher.update(buf.subarray(12, -16)), cipher.final()]).toString();
}
export async function transport() {
  if (sandbox() && (await table('mail_settings').findOne({ type: 'default', enabled: false })))
    throw new ServiceUnavailableException('Delivery disabled');
  if (sandbox()) return nodemailer.createTransport({ streamTransport: true, buffer: true });
  const config = await table('mail_settings').findOne({ type: 'default', enabled: true });
  if (!config || !process.env.APP_ORIGIN?.startsWith('https://') || process.env.MAIL_MODE !== 'smtp')
    throw new ServiceUnavailableException('Mail delivery unavailable');
  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 587,
    requireTLS: true,
    secure: false,
    auth: { user: sender, pass: open(config.secret, 'smtp') },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}
export const hash = (value: string) => createHash('sha256').update(value).digest('hex');
export async function queue(
  session: mongoose.ClientSession,
  org: string,
  to: string,
  subject: string,
  text: string,
  invite = false,
) {
  await table('mail_queue').insertOne(
    {
      org,
      to,
      subject,
      payload: seal(text, org + ':' + to),
      invite,
      status: 'Queued',
      attempts: 0,
      next: new Date(),
      created: new Date(),
    },
    { session },
  );
}
export async function cancel(session: mongoose.ClientSession, org: string, to: string) {
  await table('invitations').deleteMany({ org, to }, { session });
  await table('mail_queue').updateMany(
    { org, to, invite: true, status: { $ne: 'Sent' } },
    { $set: { status: 'Cancelled' }, $unset: { payload: '' } },
    { session },
  );
}
export async function invite(session: mongoose.ClientSession, t: Tenant, to: string) {
  await cancel(session, t.org, to);
  const token = randomBytes(32).toString('hex'),
    expires = new Date(Date.now() + 86400000);
  await table('invitations').insertOne({ org: t.org, to, hash: hash(token), expires }, { session });
  const origin = process.env.APP_ORIGIN;
  await queue(
    session,
    t.org,
    to,
    'Activate your LayaAsset account',
    [
      'Welcome to ' + t.name,
      'Organization code: ' + t.code,
      'Plan: ' + t.plan + ' through ' + t.expires,
      'Set your password within 24 hours:',
      origin + '/enterprise/activate#' + token,
      'Sign in: ' + origin + '/org/' + t.code + '/login',
      'If you did not expect this invitation, contact your administrator.',
    ].join('\n'),
    true,
  );
}
export async function sandboxInvitation(to: string) {
  if (!sandbox()) throw Error('Sandbox only');
  const row = await table('mail_queue').findOne(
    { to, status: 'Sandbox', invite: true },
    { sort: { created: -1 } },
  );
  return row && open(row.payload, row.org + ':' + row.to).match(/activate#([a-f0-9]{64})/)?.[1];
}
async function dispatch() {
  const jobs = table('mail_queue');
  const job = await jobs.findOneAndUpdate(
    { status: { $in: ['Queued', 'Retrying'] }, next: { $lte: new Date() } },
    { $set: { status: 'Sending', started: new Date() }, $inc: { attempts: 1 } },
    { sort: { next: 1 }, returnDocument: 'after' },
  );
  if (!job) return false;
  const filter = { _id: job._id, status: 'Sending' };
  try {
    const client = await transport();
    if (
      job.invite &&
      !(await table('invitations').findOne({ org: job.org, to: job.to, expires: { $gt: new Date() } }))
    ) {
      await jobs.updateOne(filter, { $set: { status: 'Cancelled' }, $unset: { payload: '' } });
      return true;
    }
    await client.sendMail({
      from: sender,
      to: job.to,
      subject: job.subject,
      messageId: '<' + job._id + '@layaasset.local>',
      text: open(job.payload, job.org + ':' + job.to),
    });
  } catch {
    await jobs.updateOne(filter, {
      $set: {
        status: job.attempts >= 4 ? 'Failed' : 'Retrying',
        next: new Date(Date.now() + 30000 * 2 ** job.attempts),
      },
    });
    return true;
  }
  await jobs.updateOne(filter, {
    $set: { status: sandbox() ? 'Sandbox' : 'Sent', processed: new Date() },
    ...(!sandbox() && { $unset: { payload: '' } }),
  });
  return true;
}
async function reminders() {
  for (const days of [90, 60, 30, 7, 1, 0, -1]) {
    const expires = new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
    for await (const tenant of tenants().find({ expires, state: 'Active' })) {
      const match = { org: tenant.org, expires, days };
      await mongoose.connection.transaction(async (session) => {
        const result = await table('expiry_notices').updateOne(
          match,
          { $setOnInsert: { ...match, created: new Date() } },
          { session, upsert: true },
        );
        if (result.upsertedCount)
          await queue(
            session,
            tenant.org,
            tenant.admin,
            'LayaAsset license reminder',
            tenant.name + ' • Subscription ' + (days < 0 ? 'expired on ' : 'expires on ') + expires,
          );
      });
    }
  }
}
export function startDelivery() {
  let nextReminder = 0;
  let active = false;
  setInterval(async () => {
    if (active) return;
    active = true;
    try {
      if (Date.now() >= nextReminder) {
        nextReminder = Date.now() + 3600000;
        await reminders();
      }
      await table('mail_queue').updateMany(
        { status: 'Sending', started: { $lt: new Date(Date.now() - 600000) } },
        { $set: { status: 'Check delivery' } },
      );
      for (let count = 0; count < 20 && (await dispatch()); count++) {}
    } catch {
      console.error('Mail queue unavailable');
    } finally {
      active = false;
    }
  }, 1000).unref();
}
export async function notifyPlatform(session: mongoose.ClientSession, t: Tenant) {
  await queue(
    session,
    t.org,
    sender,
    'LayaAsset organization created',
    t.name + ' (' + t.code + ') was provisioned for ' + t.admin,
  );
}
