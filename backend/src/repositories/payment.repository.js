import { db } from '../config/database.js';

export const paymentRepository = {
  recordPaymentAttempt: (data) => {
    return db.recordPaymentAttempt(data);
  },
  getPayment: (paymentId) => {
    return db.getPayment(paymentId);
  },
  processGatewayCallback: async (callbackData) => {
    return db.processGatewayCallback(callbackData);
  }
};
