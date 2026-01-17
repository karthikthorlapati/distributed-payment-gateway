console.log("Starting App...");
require('dotenv').config();
console.log("Dotenv loaded");

try {
    const express = require('express');
    console.log("Express loaded");
    const paymentRoutes = require('./routes/paymentRoutes');
    console.log("Routes loaded");

    const app = express();
    app.use(express.json());

    // Health Check
    app.get('/health', (req, res) => res.status(200).send('OK'));

    // Routes
    app.use('/api/v1', paymentRoutes);

    // Error Handling
    app.use((err, req, res, next) => {
        console.error("Global Error:", err);
        res.status(500).json({ error: "Internal Server Error", message: err.message });
    });

    const PORT = process.env.PORT || 8000;
    app.listen(PORT, () => {
        console.log(`🚀 Gateway API running on port ${PORT}`);
    });
} catch (e) {
    console.error("Startup Error:", e);
    process.exit(1);
}
