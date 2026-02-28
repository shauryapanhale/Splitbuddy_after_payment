// lib/smsPaymentVerifier.js

import { PermissionsAndroid, Platform } from 'react-native';
import SmsListener from 'react-native-android-sms-listener';
import SmsAndroid from 'react-native-get-sms-android';
import { supabase } from './supabase';

// ─────────────────────────────────────────────────────────────────────────────
// REQUEST SMS PERMISSIONS
// ─────────────────────────────────────────────────────────────────────────────
export const requestSmsPermission = async () => {
  if (Platform.OS !== 'android') return false;
  try {
    const results = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.READ_SMS,
      PermissionsAndroid.PERMISSIONS.RECEIVE_SMS,
    ]);
    return (
      results[PermissionsAndroid.PERMISSIONS.READ_SMS]    === 'granted' &&
      results[PermissionsAndroid.PERMISSIONS.RECEIVE_SMS] === 'granted'
    );
  } catch {
    return false;
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// PARSE A SINGLE SMS BODY
// Returns { amount, upiId } if it's a UPI credit SMS, else null
// ─────────────────────────────────────────────────────────────────────────────
export const parseUpiCreditSms = (body) => {
  if (!body) return null;
  const lower = body.toLowerCase();

  const isCreditSms =
    lower.includes('credited') || lower.includes('received') ||
    lower.includes('credit')   || lower.includes('added')    ||
    lower.includes('deposited');
  if (!isCreditSms) return null;

  const isUpiSms =
    lower.includes('upi') || lower.includes('vpa') ||
    lower.includes('@')   || lower.includes('bhim');
  if (!isUpiSms) return null;

  const amountMatch = body.match(/(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (!amountMatch) return null;
  const amount = parseFloat(amountMatch[1].replace(/,/g, ''));
  if (!amount || amount <= 0) return null;

  const upiMatch = body.match(/([a-zA-Z0-9.\-_]+@[a-zA-Z0-9]+)/);
  const upiId = upiMatch ? upiMatch[1].toLowerCase() : null;

  return { amount, upiId };
};

// ─────────────────────────────────────────────────────────────────────────────
// MATCH PARSED SMS AGAINST PENDING SPLITS IN SUPABASE
// ─────────────────────────────────────────────────────────────────────────────
const matchAndVerifyPayment = async (parsedSms, currentUserId) => {
  if (!parsedSms) return;

  const { amount, upiId } = parsedSms;
  console.log(`💬 UPI SMS detected → ₹${amount} from UPI: ${upiId}`);

  try {
    // Step 1: Get all bills created by current user
    const { data: myBills, error: billsError } = await supabase
      .from('bills')
      .select('id')
      .eq('created_by', currentUserId);

    if (billsError) {
      console.error('❌ Bills fetch error:', billsError.message);
      return;
    }

    if (!myBills || myBills.length === 0) {
      console.log('ℹ️ No bills found for current user');
      return;
    }

    const myBillIds = myBills.map(b => b.id);
    console.log(`📋 Found ${myBills.length} bills, checking splits...`);

    // Step 2: Get all unpaid splits on those bills (excluding current user's own split)
    const { data: pendingSplits, error: splitsError } = await supabase
      .from('bill_splits')
      .select(`
        id,
        amount,
        paid,
        user_id,
        bill_id,
        users ( id, name, upi_id, phone )
      `)
      .eq('paid', false)
      .in('bill_id', myBillIds)
      .neq('user_id', currentUserId);

    if (splitsError) {
      console.error('❌ Splits fetch error:', splitsError.message);
      return;
    }

    if (!pendingSplits || pendingSplits.length === 0) {
      console.log('ℹ️ No pending splits found');
      return;
    }

    console.log(`🔍 Checking ${pendingSplits.length} pending splits against ₹${amount}...`);

    for (const split of pendingSplits) {
      // Check 1: Amount matches within ±1 rupee tolerance
      const amountMatches = Math.abs(split.amount - amount) <= 1;
      if (!amountMatches) continue;

      // Check 2: UPI ID match if stored (optional — still works without it)
      // Check 2: Multi-strategy matching — UPI ID, phone number, or name
const payerUpiId = split.users?.upi_id?.toLowerCase();
const payerPhone = split.users?.phone?.toLowerCase();
const payerName  = split.users?.name?.toLowerCase().replace(/\s+/g, '');

const smsUpiId   = upiId?.toLowerCase();

// Strategy 1: Direct UPI ID match (Google Pay style — name@bank)
const upiIdMatches =
  payerUpiId && smsUpiId && (
    payerUpiId === smsUpiId ||
    smsUpiId.includes(payerUpiId) ||
    payerUpiId.includes(smsUpiId)
  );

// Strategy 2: Phone number in UPI ID (PhonePe/Paytm style — 9136549202@ybl)
const phoneMatches =
  payerPhone && smsUpiId &&
  smsUpiId.includes(payerPhone);

// Strategy 3: Name in UPI ID (some banks — shaurya@okhdfc)
const nameMatches =
  payerName && smsUpiId &&
  smsUpiId.includes(payerName);

// Pass if ANY strategy matches, OR if we have no data to compare (amount-only match)
const upiMatches =
  (!payerUpiId && !payerPhone) || // no data stored — rely on amount only
  upiIdMatches ||
  phoneMatches ||
  nameMatches;

if (!upiMatches) continue;


      // ✅ Match found — mark split as paid
      const { error: updateError } = await supabase
        .from('bill_splits')
        .update({
          paid:           true,
          paid_at:        new Date().toISOString(),
          payment_method: 'upi_sms_verified',
        })
        .eq('id', split.id);

      if (updateError) {
        console.error('❌ Update error:', updateError.message);
      } else {
        console.log(`✅ Payment auto-verified: ₹${amount} from ${split.users?.name}`);
      }
      break;
    }

  } catch (err) {
    console.error('❌ SMS match error:', err.message);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// SCAN SMS INBOX — runs on app startup to catch missed payments
// ─────────────────────────────────────────────────────────────────────────────
export const scanInboxForMissedPayments = async (currentUserId) => {
  const hasPermission = await requestSmsPermission();
  if (!hasPermission) return;

  const twoDaysAgo = Date.now() - (48 * 60 * 60 * 1000);

  const filter = {
    box:      'inbox',
    minDate:  twoDaysAgo,
    maxCount: 200,
  };

  SmsAndroid.list(
    JSON.stringify(filter),
    (fail) => console.error('📭 SMS inbox read failed:', fail),
    async (_count, smsList) => {
      const messages = JSON.parse(smsList);
      console.log(`📥 Scanning ${messages.length} SMS for missed payments...`);
      for (const sms of messages) {
        const parsed = parseUpiCreditSms(sms.body);
        if (parsed) {
          await matchAndVerifyPayment(parsed, currentUserId);
        }
      }
    }
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// REAL-TIME LISTENER — catches new SMS while app is open or in background
// ─────────────────────────────────────────────────────────────────────────────
export const startSmsListener = (currentUserId) => {
  const subscription = SmsListener.addListener(async (message) => {
    console.log('📩 New SMS from:', message.originatingAddress);
    const parsed = parseUpiCreditSms(message.body);
    if (parsed) {
      await matchAndVerifyPayment(parsed, currentUserId);
    }
  });
  console.log('👂 Real-time SMS listener started');
  return subscription;
};
