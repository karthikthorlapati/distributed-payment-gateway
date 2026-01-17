const axios = require('axios');
const { Pool } = require('pg');
const { v4: uuidv4 } = require('uuid');

// Configuration
const API_URL = 'http://localhost:8000/api/v1';
// Hardcoded merchant from controller
const MERCHANT_ID = '550e8400-e29b-41d4-a716-446655440000';
const DB_CONFIG = {
    user: process.env.POSTGRES_USER || 'gateway_user',
    host: process.env.POSTGRES_HOST || 'localhost',
    database: process.env.POSTGRES_DB || 'payment_gateway',
    password: process.env.POSTGRES_PASSWORD || 'gateway_pass',
    port: process.env.POSTGRES_PORT || 5433,
};

const pool = new Pool(DB_CONFIG);

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function runTest() {
    console.log('🚀 Starting Refund API Test...');

    let client;
    try {
        client = await pool.connect();

        // 1. Create a successful payment directly in DB to refund
        const paymentId = 'pay_' + uuidv4().replace(/-/g, '').substring(0, 24);
        const amount = 5000; // 50.00

        const orderId = 'ord_' + uuidv4().substring(0, 8);
        console.log(`📝 Inserting test payment: ${paymentId}`);
        await client.query(
            `INSERT INTO payments (id, merchant_id, order_id, amount, status)
             VALUES ($1, $2, $3, $4, 'success')`,
            [paymentId, MERCHANT_ID, orderId, amount]
        );

        // 2. Request Refund
        console.log('🔄 Requesting Refund...');
        const refundAmount = 1000; // 10.00
        try {
            const res = await axios.post(`${API_URL}/payments/${paymentId}/refunds`, {
                amount: refundAmount,
                reason: 'Customer requested return'
            }, {
                headers: {
                    'x-api-key': 'test-key',
                    'x-api-secret': 'test-secret'
                }
            });

            console.log(`✅ Refund Created: ${res.data.id} (Status: ${res.data.status})`);

            if (res.data.status !== 'pending') {
                throw new Error(`Expected status 'pending', got '${res.data.status}'`);
            }

            const refundId = res.data.id;

            // 3. Wait for Worker Processing
            console.log('⏳ Waiting 6s for worker to process...');
            await sleep(6000);

            // 4. Verify Status
            console.log('🔍 Verifying Refund Status...');
            const getRes = await axios.get(`${API_URL}/refunds/${refundId}`, {
                headers: {
                    'x-api-key': 'test-key',
                    'x-api-secret': 'test-secret'
                }
            });

            console.log(`📄 Current Status: ${getRes.data.status}`);

            if (getRes.data.status === 'processed') {
                console.log('✅ Test PASSED: Refund processed successfully.');
            } else {
                console.error(`❌ Test FAILED: Expected 'processed', got '${getRes.data.status}'`);
                process.exit(1);
            }

        } catch (apiError) {
            console.error('❌ API Request Failed:', apiError.response ? apiError.response.data : apiError.message);
            process.exit(1);
        }

    } catch (err) {
        console.error('❌ Database/Script Error:', err);
        process.exit(1);
    } finally {
        if (client) client.release();
        await pool.end();
    }
}

runTest();
