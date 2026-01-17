# Production Ready Payment Gateway

## Overview
A robust payment gateway system with asynchronous processing, webhook delivery, refund support, and an embeddable SDK.

## Artifacts
- **Backend API**: Node.js/Express
- **Worker Service**: BullMQ/Redis for async jobs
- **Dashboard**: React application for webhook configuration
- **Checkout Widget**: JS SDK
- **Database**: PostgreSQL (Dockerized)

## Setup Instructions

### Prerequisites
- Docker & Docker Compose
- Node.js (v18+)

### Installation
1. Clone the repository.
2. Install dependencies:
   ```bash
   npm install
   cd backend && npm install
   cd ../dashboard && npm install
   cd ../checkout-widget && npm install
   cd ..
   ```
3. Start Infrastructure:
   ```bash
   docker-compose up -d
   ```
   *Note: Redis is configured on port 6379 and Postgres on 5433 to avoid conflicts.*

## API Documentation
The API runs on `http://localhost:8000/api/v1`.

### Endpoints
- **POST /payments**: Create payment
- **POST /payments/:id/refunds**: Create refund
- **GET /refunds/:id**: Get refund status
- **GET /webhooks**: List webhooks

## Testing
Run the included verification script:
```bash
cd backend
node test/test_refund.js
```

## Features
- **Async Processing**: Payments and Refunds are processed via Redis queues.
- **Webhooks**: Automated delivery with exponential backoff and HMAC signatures.
- **Refunds**: Full support for partial/full refunds.
