const { paymentQueue, webhookQueue } = require('../queues/config');

exports.getJobStatus = async (req, res) => {
    const pCounts = await paymentQueue.getJobCounts();
    const wCounts = await webhookQueue.getJobCounts();

    res.json({
        pending: pCounts.waiting + wCounts.waiting,
        processing: pCounts.active + wCounts.active,
        completed: pCounts.completed + wCounts.completed,
        failed: pCounts.failed + wCounts.failed,
        worker_status: "running"
    });
};