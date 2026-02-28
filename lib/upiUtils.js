import { v4 as uuidv4 } from 'uuid';

// Generate UPI Deep Link
export const generateUPILink = (
  receiverVPA,
  receiverName,
  amount,
  transactionId
) => {
  return `upi://pay?pa=${receiverVPA}&pn=${encodeURIComponent(
    receiverName
  )}&am=${amount}&cu=INR&tn=${transactionId}`;
};

// Validate VPA format
export const validateVPA = (vpa) => {
  const vpaRegex = /^[a-zA-Z0-9.\-_]*@[a-zA-Z]{4,}$/;
  return vpaRegex.test(vpa);
};

// Extract amount from SMS
export const extractAmountFromSMS = (smsContent) => {
  const amountRegex = /₹?\s*([0-9]+(?:\.[0-9]{2})?)/;
  const match = smsContent.match(amountRegex);
  return match ? parseFloat(match[1]) : null;
};

// Check if SMS contains payment keywords
export const isPaymentSMS = (smsContent) => {
  const keywords = [
    'credited',
    'received',
    'deposited',
    'amount',
    'upi',
    'transfer',
  ];
  return keywords.some((keyword) =>
    smsContent.toLowerCase().includes(keyword)
  );
};

// Format transaction data for display
export const formatTransactionAmount = (amount) => {
  return `₹${parseFloat(amount).toFixed(2)}`;
};

// Get transaction status display text
export const getStatusDisplayText = (status) => {
  const statusMap = {
    pending: 'Pending',
    completed: 'Completed',
    failed: 'Failed',
    cancelled: 'Cancelled',
  };
  return statusMap[status] || status;
};

// Generate unique transaction reference
export const generateTransactionRef = () => {
  return uuidv4().split('-')[0].toUpperCase();
};
