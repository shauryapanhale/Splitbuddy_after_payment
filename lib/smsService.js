import { NativeModules, NativeEventEmitter } from 'react-native';
import { supabase } from './supabase';
import { extractAmountFromSMS, isPaymentSMS } from './upiUtils';

const SmsListener = NativeModules.SmsListener;
const smsEmitter = new NativeEventEmitter(SmsListener);

let subscription = null;

/**
 * Start listening for incoming SMS messages
 * Automatically matches them with pending transactions and verifies payments
 */
export const startSMSListener = async () => {
  try {
    if (!SmsListener) {
      console.warn('SMS Listener not available on this platform');
      return;
    }

    // Subscribe to incoming SMS
    subscription = smsEmitter.addListener('IncomingSMS', async (event) => {
      console.log('SMS received:', event);
      await processSMS(event);
    });

    console.log('SMS Listener started');
  } catch (error) {
    console.error('Error starting SMS listener:', error);
  }
};

/**
 * Stop listening for SMS messages
 */
export const stopSMSListener = () => {
  if (subscription) {
    subscription.remove();
    subscription = null;
    console.log('SMS Listener stopped');
  }
};

/**
 * Process incoming SMS and verify payments
 */
const processSMS = async (event) => {
  try {
    const { body, originatingAddress } = event;

    // Check if it's a payment SMS
    if (!isPaymentSMS(body)) {
      console.log('SMS does not contain payment keywords, skipping');
      return;
    }

    // Extract amount from SMS
    const amount = extractAmountFromSMS(body);
    if (!amount) {
      console.log('Could not extract amount from SMS');
      return;
    }

    // Get current user
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      console.log('User not authenticated');
      return;
    }

    // Find pending transactions for this user
    const { data: pendingTransactions, error } = await supabase
      .from('transactions')
      .select('*')
      .eq('receiver_id', user.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(1);

    if (error) {
      console.error('Error fetching pending transactions:', error);
      return;
    }

    if (!pendingTransactions || pendingTransactions.length === 0) {
      console.log('No pending transactions found');
      return;
    }

    // Check if amount matches any pending transaction (within tolerance)
    const tolerance = 1.0;
    const matchingTransaction = pendingTransactions.find(
      (tx) => Math.abs(tx.amount - amount) <= tolerance
    );

    if (!matchingTransaction) {
      console.log('No matching transaction found for this amount');
      // Log SMS for later review
      await logSMSAttempt(null, user.id, body, amount, false);
      return;
    }

    // Log SMS attempt
    await logSMSAttempt(matchingTransaction.id, user.id, body, amount, true);

    // Update transaction as completed via SMS verification
    const { error: updateError } = await supabase
      .from('transactions')
      .update({
        status: 'completed',
        sms_verified_at: new Date().toISOString(),
        receiver_sms_content: body,
        updated_at: new Date().toISOString(),
      })
      .eq('id', matchingTransaction.id);

    if (updateError) {
      console.error('Error updating transaction:', updateError);
      return;
    }

    // Update bill settlement status
    await supabase
      .from('bills')
      .update({
        settlement_status: 'fully_settled',
        updated_at: new Date().toISOString(),
      })
      .eq('id', matchingTransaction.bill_id);

    // Create notification for receiver
    await supabase
      .from('notifications')
      .insert({
        user_id: matchingTransaction.receiver_id,
        transaction_id: matchingTransaction.id,
        title: 'Payment Received',
        message: `Payment of ₹${amount.toFixed(2)} has been received and verified`,
        type: 'payment_received',
      });

    // Create notification for sender
    await supabase
      .from('notifications')
      .insert({
        user_id: matchingTransaction.sender_id,
        transaction_id: matchingTransaction.id,
        title: 'Payment Confirmed',
        message: `Your payment of ₹${amount.toFixed(2)} has been confirmed`,
        type: 'payment_sent',
      });

    console.log('Transaction verified successfully via SMS');
  } catch (error) {
    console.error('Error processing SMS:', error);
  }
};

/**
 * Log SMS verification attempts for debugging
 */
const logSMSAttempt = async (transactionId, receiverId, smsContent, amount, matched) => {
  try {
    if (transactionId) {
      await supabase
        .from('sms_logs')
        .insert({
          transaction_id: transactionId,
          receiver_id: receiverId,
          sms_content: smsContent,
          amount_detected: amount,
          matched: matched,
        });
    }
  } catch (error) {
    console.error('Error logging SMS attempt:', error);
  }
};

/**
 * Initialize SMS listener when user logs in
 * Call this in your LoginScreen or HomeScreen after authentication
 */
export const initializeSMSListener = async () => {
  try {
    // Request SMS permissions first (implement this with react-native-permissions)
    // const permissionResult = await requestSMSPermissions();
    // if (permissionResult !== 'granted') {
    //   console.warn('SMS permissions not granted');
    //   return false;
    // }

    startSMSListener();
    return true;
  } catch (error) {
    console.error('Error initializing SMS listener:', error);
    return false;
  }
};

export default {
  startSMSListener,
  stopSMSListener,
  initializeSMSListener,
};
