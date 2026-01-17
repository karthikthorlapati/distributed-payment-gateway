const db = require('../db');
const crypto = require('crypto');
const { paymentQueue } = require('../queues/config');

// Hardcoded merchant for this deliverable
const MERCHANT_ID = '550e8400-e29b-41d4-a716-446655440000';

exports.createRefund = async (req, res) => {
    try {
        const { payment_id } = req.params;
        const { amount, reason } = req.body;

        // 1. Verify payment belongs to merchant and is successful
        const paymentRes = await db.query(
            'SELECT * FROM payments WHERE id = $1 AND merchant_id = $2',
            [payment_id, MERCHANT_ID]
        );
        if (paymentRes.rows.length === 0) {
            // Not found or not belonging to merchant
            return res.status(404).json({ error: { code: "NOT_FOUND", description: "Payment not found" } });
        }

        const payment = paymentRes.rows[0];
        if (payment.status !== 'success') {
            return res.status(400).json({ error: { code: "BAD_REQUEST_ERROR", description: "Payment not in refundable state" } });
        }

        // 2. Check total already refunded (processed or pending)
        // Spec: "Sum the amount field of all refunds with status 'processed' or 'pending'"
        const refunds = await db.query(
            "SELECT SUM(amount) as total FROM refunds WHERE payment_id = $1 AND status IN ('processed', 'pending')",
            [payment_id]
        );
        const totalRefunded = parseInt(refunds.rows[0].total || 0);

        if (amount > (payment.amount - totalRefunded)) {
            return res.status(400).json({ error: { code: "BAD_REQUEST_ERROR", description: "Refund amount exceeds available amount" } });
        }

        // 3. Create Refund record
        const refundId = 'rfnd_' + crypto.randomBytes(8).toString('hex');
        const createdNow = new Date();

        await db.query(
            'INSERT INTO refunds (id, payment_id, merchant_id, amount, reason, status, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)',
            [refundId, payment_id, MERCHANT_ID, amount, reason, 'pending', createdNow]
        );

        // 4. Enqueue Refund Job
        await paymentQueue.add('process-refund', { refundId });

        res.status(201).json({
            id: refundId,
            payment_id,
            amount,
            reason,
            status: 'pending',
            created_at: createdNow
        });
    } catch (error) {
        console.error("REFUND_ERROR:", error);
        res.status(500).json({ error: "Internal Server Error", detail: error.message });
    }
};

exports.getRefund = async (req, res) => {
    try {
        const { refund_id } = req.params;

        const result = await db.query(
            'SELECT * FROM refunds WHERE id = $1 AND merchant_id = $2',
            [refund_id, MERCHANT_ID]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: { code: "NOT_FOUND", description: "Refund not found" } });
        }

        res.status(200).json(result.rows[0]);
    } catch (error) {
        console.error("GET_REFUND_ERROR:", error);
        res.status(500).json({ error: "Internal Server Error", detail: error.message });
    }
};