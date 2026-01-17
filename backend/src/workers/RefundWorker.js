const db = require('../db');
const { webhookQueue } = require('../queues/config');

const RefundWorker = async (job) => {
    const { refundId } = job.data;
    
    // 1. Fetch Refund
    const refundRes = await db.query('SELECT * FROM refunds WHERE id = $1', [refundId]);
    if (refundRes.rows.length === 0) {
        throw new Error(`Refund ${refundId} not found`);
    }
    const refund = refundRes.rows[0];

    // Verify payment state logic was done in Controller, but good to be safe.
    // However, specs say: "Verify payment is in refundable state" in Job too? 
    // Spec says: "Verify payment is in refundable state: Payment status must be 'success'"
    // This implies we should re-check or it's a double check.
    
    const paymentRes = await db.query('SELECT * FROM payments WHERE id = $1', [refund.payment_id]);
    const payment = paymentRes.rows[0];
    
    if (payment.status !== 'success') {
         // Fail the job? Or just log? marking as failed essentially.
         throw new Error(`Payment ${payment.id} is not successful`);
    }

    // 2. Simulate Delay (3-5s)
    const delay = Math.floor(Math.random() * (5000 - 3000 + 1) + 3000);
    await new Promise(resolve => setTimeout(resolve, delay));

    // 3. Update Refund Status
    const processedAt = new Date();
    await db.query(
        'UPDATE refunds SET status = $1, processed_at = $2 WHERE id = $3',
        ['processed', processedAt, refundId]
    );
    
    // Check if full refund
    // "If refund amount equals payment amount (full refund): Optionally update payment record"
    // We'll calculate total including this one.
    const allRefunds = await db.query('SELECT SUM(amount) as total FROM refunds WHERE payment_id = $1 AND status = \'processed\'', [payment.id]);
    const totalRefunded = parseInt(allRefunds.rows[0].total || 0);
    
    // If we want to support full refund status on payment, we can add it, but it's optional and not in Schema. 
    // skipping payment status update for now as it wasn't mandatory in schema Update.

    // 4. Enqueue Webhook
    // "Enqueue webhook delivery job for 'refund.processed' event"
    const webhookPayload = {
        event: 'refund.processed',
        timestamp: Math.floor(Date.now() / 1000),
        data: {
          refund: {
            id: refund.id,
            payment_id: refund.payment_id,
            amount: refund.amount,
            reason: refund.reason,
            status: 'processed',
            created_at: refund.created_at,
            processed_at: processedAt
          }
        }
    };

    await webhookQueue.add('deliver-webhook', {
        merchantId: refund.merchant_id,
        eventType: 'refund.processed',
        payload: webhookPayload
    });

    return { status: 'processed', refundId };
};

module.exports = RefundWorker;
