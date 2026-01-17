const axios = require('axios');
const db = require('../db');
const { generateWebhookSignature } = require('../utils/crypto');
const { webhookQueue } = require('../queues/config');

const RETRY_INTERVALS = [0, 60, 300, 1800, 7200]; // Production intervals (seconds)
const TEST_INTERVALS = [0, 5, 10, 15, 20];      // Test intervals (seconds)

const WebhookWorker = async (job) => {
    const { merchantId, eventType, payload, webhookLogId, attempt = 1 } = job.data;

    // 1. Fetch Merchant Details (Need secret and URL)
    const merchantRes = await db.query(
        'SELECT webhook_url, webhook_secret FROM merchants WHERE id = $1',
        [merchantId]
    );
    const merchant = merchantRes.rows[0];

    // If no URL, skip delivery but we assume "Log webhook attempt" only meaningful if we try?
    // "Fetch merchant... Retrieve webhook_url (must be configured, skip if NULL)"
    if (!merchant || !merchant.webhook_url) {
        console.log(`Skipping webhook for merchant ${merchantId}: No URL configured`);
        return;
    }

    // 2. Manage Webhook Log Entry
    let currentLogId = webhookLogId;
    if (!currentLogId) {
        const logRes = await db.query(
            `INSERT INTO webhook_logs (merchant_id, event, payload, status, attempts, created_at) 
             VALUES ($1, $2, $3, 'pending', 0, NOW()) RETURNING id`,
            [merchantId, eventType, payload]
        );
        currentLogId = logRes.rows[0].id;
    }

    const signature = generateWebhookSignature(payload, merchant.webhook_secret || '');

    try {
        console.log(`Sending webhook ${eventType} to ${merchant.webhook_url} (Attempt ${attempt})`);

        // 3. Send Request
        const response = await axios.post(merchant.webhook_url, payload, {
            headers: {
                'X-Webhook-Signature': signature,
                'Content-Type': 'application/json'
            },
            timeout: 5000
        });

        // 4. Log Success
        await db.query(
            `UPDATE webhook_logs 
             SET status = 'success', 
                 attempts = $1, 
                 last_attempt_at = NOW(), 
                 response_code = $2, 
                 response_body = $3 
             WHERE id = $4`,
            [attempt, response.status, JSON.stringify(response.data).substring(0, 1000), currentLogId]
        );
        console.log(`✅ Webhook ${currentLogId} delivered successfully`);

    } catch (error) {
        // 5. Build Error Info
        const responseCode = error.response ? error.response.status : 500; // 500 for network err
        const responseBody = error.response ? JSON.stringify(error.response.data) : error.message;

        // 6. Check Retry
        if (attempt < 5) {
            const intervals = process.env.WEBHOOK_RETRY_INTERVALS_TEST === 'true' ? TEST_INTERVALS : RETRY_INTERVALS;
            // Arrays are 0-indexed, attempts 1-indexed. 
            // Attempt 1 (initial) -> failed -> schedule next (attempt 2). 
            // Delay for attempt 2 is at index 1?
            // "Attempt 1: Immediate... Attempt 2: After 1 min"
            // So if attempt=1 just failed, we prepare for attempt=2.
            // valid indices: 0..4.
            // If attempt=1 failed, we want delay for attempt=2.
            // Let's use `attempt` as index directly if we consider attempt 1 as index 0?
            // No, attempt is passed as 1 initially.
            // Retries count: 1..5.
            // Wait, "Attempt 1: Immediate". This job IS Attempt 1. It came in with attempt=1.
            // If it fails, we want Attempt 2.
            // Delay for Attempt 2 is intervals[1]? (if intervals[0] is for attempt 1, which was 0/immediate).
            // Yes.

            const delaySeconds = intervals[attempt] || 60;
            const nextRetryAt = new Date(Date.now() + delaySeconds * 1000);

            await db.query(
                `UPDATE webhook_logs 
                 SET status = 'pending', 
                     attempts = $1, 
                     last_attempt_at = NOW(), 
                     next_retry_at = $2,
                     response_code = $3, 
                     response_body = $4 
                 WHERE id = $5`,
                [attempt, nextRetryAt, responseCode, responseBody.substring(0, 1000), currentLogId]
            );

            console.log(`⚠️ Webhook ${currentLogId} failed. Scheduling retry ${attempt + 1} in ${delaySeconds}s`);

            // Re-enqueue
            await webhookQueue.add('deliver-webhook', {
                merchantId, eventType, payload, webhookLogId: currentLogId, attempt: attempt + 1
            }, { delay: delaySeconds * 1000 });

        } else {
            // Failed Permanently
            await db.query(
                `UPDATE webhook_logs 
                 SET status = 'failed', 
                     attempts = $1, 
                     last_attempt_at = NOW(), 
                     response_code = $2, 
                     response_body = $3 
                 WHERE id = $4`,
                [attempt, responseCode, responseBody.substring(0, 1000), currentLogId]
            );
            console.error(`❌ Webhook ${currentLogId} failed permanently after ${attempt} attempts`);
        }
    }
};

module.exports = WebhookWorker;
