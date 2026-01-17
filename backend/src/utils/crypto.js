const crypto = require('crypto');

const generateWebhookSignature = (payload, secret) => {
    // Exact JSON string as per requirements
    const data = JSON.stringify(payload);
    return crypto
        .createHmac('sha256', secret)
        .update(data)
        .digest('hex');
};

module.exports = { generateWebhookSignature };