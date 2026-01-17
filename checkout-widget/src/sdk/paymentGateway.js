import './styles.css';

class PaymentGateway {
  constructor(options) {
    // options: {
    //   key: 'key_test_abc123',
    //   orderId: 'order_xyz',
    //   onSuccess: function(response) { },
    //   onFailure: function(error) { },
    //   onClose: function() { }
    // }

    if (!options.key || !options.orderId) {
      throw new Error("PaymentGateway: 'key' and 'orderId' are required.");
    }

    this.options = options;
    this.modal = null;
    this.handleMessage = this.handleMessage.bind(this);
  }

  open() {
    // 1. Create modal overlay
    this.modal = document.createElement('div');
    this.modal.id = 'payment-gateway-modal';
    this.modal.setAttribute('data-test-id', 'payment-modal');

    // Using innerHTML for structure as per requirement
    this.modal.innerHTML = `
      <div class="modal-overlay">
        <div class="modal-content">
          <iframe 
            data-test-id="payment-iframe"
            src="http://localhost:3001/checkout?order_id=${this.options.orderId}&embedded=true"
            style="width: 100%; height: 100%; border: none;"
          ></iframe>
          <button 
            data-test-id="close-modal-button" 
            class="close-button"
          >
            ×
          </button>
        </div>
      </div>
    `;

    // 2. Append modal to document body
    document.body.appendChild(this.modal);

    // 3. Set up listeners
    const closeBtn = this.modal.querySelector('.close-button');
    closeBtn.addEventListener('click', () => this.close());

    // 4. Set up postMessage listener
    window.addEventListener('message', this.handleMessage);

    // 5. Show modal (CSS handles visibility usually, but here we appended it)
  }

  handleMessage(event) {
    // Security check: In production, check event.origin
    // if (event.origin !== 'http://localhost:3001') return;

    if (event.data.type === 'payment_success') {
      if (this.options.onSuccess) {
        this.options.onSuccess(event.data.data);
      }
      this.close();
    } else if (event.data.type === 'payment_failed') {
      if (this.options.onFailure) {
        this.options.onFailure(event.data.data);
      }
    } else if (event.data.type === 'close_modal') {
      this.close();
    }
  }

  close() {
    if (this.modal) {
      window.removeEventListener('message', this.handleMessage);
      document.body.removeChild(this.modal);
      this.modal = null;
      if (this.options.onClose) {
        this.options.onClose();
      }
    }
  }
}

// Ensure it's available globally as requested
if (typeof window !== 'undefined') {
  window.PaymentGateway = PaymentGateway;
}

export default PaymentGateway;