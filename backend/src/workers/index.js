const { Worker } = require('bullmq');
const { connection } = require('../queues/config');
const PaymentWorker = require('./PaymentWorker');
const WebhookWorker = require('./WebhookWorker');
const RefundWorker = require('./RefundWorker');

// Payment & Refund Queue Worker
const paymentWorker = new Worker('payment-processing', async (job) => {
    switch (job.name) {
        case 'process-payment':
            return await PaymentWorker(job);
        case 'process-refund':
            return await RefundWorker(job);
        default:
            console.warn(`Unknown job type: ${job.name}`);
    }
}, { connection });

paymentWorker.on('completed', job => console.log(`✅ Payment/Refund Job ${job.id} completed`));
paymentWorker.on('failed', (job, err) => console.error(`❌ Payment/Refund Job ${job.id} failed: ${err.message}`));

// Webhook Queue Worker
const webhookWorker = new Worker('webhook-delivery', async (job) => {
    if (job.name === 'deliver-webhook') {
        return await WebhookWorker(job);
    }
}, { connection });

webhookWorker.on('completed', job => console.log(`✅ Webhook Job ${job.id} completed`));
webhookWorker.on('failed', (job, err) => console.error(`❌ Webhook Job ${job.id} failed: ${err.message}`));

console.log('👷 Workers started and listening for jobs...');
