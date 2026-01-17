const db = require('../db');
const crypto = require('crypto');
const { paymentQueue } = require('../queues/config');

// Hardcoded merchant for this deliverable as per prompt's auth assumption or lack thereof in provided code snippets
// Ideally this comes from req.merchantId via middleware
const MERCHANT_ID = '550e8400-e29b-41d4-a716-446655440000';

exports.createPayment = async (req, res) => {
    try {
        const { order_id, method, amount, vpa } = req.body;
        const idempotencyKey = req.headers['idempotency-key'];

        // 1. Idempotency Check
        if (idempotencyKey) {
            const cached = await db.query(
                'SELECT * FROM idempotency_keys WHERE key = $1 AND merchant_id = $2',
                [idempotencyKey, MERCHANT_ID]
            );

            if (cached.rows.length > 0) {
                const record = cached.rows[0];
                const now = new Date();
                if (new Date(record.expires_at) > now) {
                    return res.status(201).json(record.response);
                } else {
                    // Expired - delete and continue
                    await db.query('DELETE FROM idempotency_keys WHERE key = $1 AND merchant_id = $2', [idempotencyKey, MERCHANT_ID]);
                }
            }
        }

        // 2. Create Payment Record (Pending)
        const paymentId = 'pay_' + crypto.randomBytes(8).toString('hex');
        const queryText = `
            INSERT INTO payments (id, order_id, amount, status, method, vpa, merchant_id, created_at, updated_at) 
            VALUES ($1, $2, $3, 'pending', $4, $5, $6, NOW(), NOW()) 
            RETURNING *`;

        const newPayment = await db.query(queryText, [
            paymentId, order_id, amount, method, vpa, MERCHANT_ID
        ]);
        const paymentData = newPayment.rows[0];

        // 3. Queue the Job
        await paymentQueue.add('process-payment', { paymentId });

        // 4. Save to Idempotency table
        if (idempotencyKey) {
            await db.query(
                `INSERT INTO idempotency_keys (key, merchant_id, response, expires_at) 
                 VALUES ($1, $2, $3, NOW() + interval '24 hours')`,
                [idempotencyKey, MERCHANT_ID, paymentData]
            );
        }

        res.status(201).json(paymentData);
    } catch (error) {
        console.error("CRITICAL_PAYMENT_ERROR:", error);
        res.status(500).json({ error: "Internal Server Error", detail: error.message });
    }
};

exports.capturePayment = async (req, res) => {
    try {
        const { payment_id } = req.params;
        const { amount } = req.body;

        // 1. Verify Payment
        const result = await db.query(
            'SELECT * FROM payments WHERE id = $1 AND merchant_id = $2',
            [payment_id, MERCHANT_ID]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: { code: "NOT_FOUND", description: "Payment not found" } });
        }

        const payment = result.rows[0];

        // 2. Validate State (Must be success to capture)
        if (payment.status !== 'success') {
            return res.status(400).json({ error: { code: "BAD_REQUEST_ERROR", description: "Payment not in capturable state" } });
        }

        if (payment.is_captured) { // checking boolean, assuming column exists
            return res.status(400).json({ error: { code: "BAD_REQUEST_ERROR", description: "Payment already captured" } });
        }

        // 3. Update Payment
        const updated = await db.query(
            'UPDATE payments SET captured = true, updated_at = NOW() WHERE id = $1 RETURNING *',
            [payment_id]
        );

        const responseCtx = {
            ...updated.rows[0],
            captured: true // Ensure explicit true in response or rely on DB return
        };

        res.status(200).json(responseCtx);
    } catch (error) {
        console.error("CAPTURE_ERROR:", error);
        res.status(500).json({ error: "Internal Server Error", detail: error.message });
    }
};
