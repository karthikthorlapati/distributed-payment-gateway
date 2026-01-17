const { Queue } = require('bullmq');
const IORedis = require('ioredis');

const connection = new IORedis(process.env.REDIS_URL || {
  host: process.env.REDIS_HOST || 'redis',
  port: process.env.REDIS_PORT || 6379,
  maxRetriesPerRequest: null,
});

const paymentQueue = new Queue('payment-processing', { connection });
const webhookQueue = new Queue('webhook-delivery', { connection });

module.exports = { paymentQueue, webhookQueue, connection };
