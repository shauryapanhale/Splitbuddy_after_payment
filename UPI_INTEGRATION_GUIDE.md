# 🚀 SplitBuddy UPI Payment Integration Guide

Complete implementation guide for integrating peer-to-peer UPI payments and SMS verification into your SplitBuddy app.

## 📋 Table of Contents

1. [Supabase Setup](#supabase-setup)
2. [File Structure](#file-structure)
3. [Installation & Dependencies](#installation--dependencies)
4. [Integration Steps](#integration-steps)
5. [Usage Guide](#usage-guide)
6. [API Reference](#api-reference)
7. [Testing](#testing)
8. [Troubleshooting](#troubleshooting)

---

## 🗄️ Supabase Setup

### Step 1: Execute SQL Migration

1. Go to your Supabase Dashboard
2. Navigate to **SQL Editor**
3. Click **New Query**
4. Copy and paste the entire contents of `SUPABASE_MIGRATION.sql`
5. Click **Run** to execute

This will create:
- ✅ `profiles` table (with UPI ID field)
- ✅ `transactions` table (tracks all payments)
- ✅ `debts` table (mutual debt tracking)
- ✅ `sms_logs` table (SMS verification logs)
- ✅ `notifications` table (in-app notifications)

### Step 2: Verify Tables

After running the migration, verify in the Supabase Dashboard under **Database** → **Tables** that all tables exist.

---

## 📁 File Structure

```
SplitBuddy/
├── screens/
│   ├── UPISetupScreen.js           [NEW] - One-time UPI ID setup
│   ├── PaymentScreen.js             [NEW] - QR code & payment initiation
│   ├── PaymentHistoryScreen.js      [NEW] - Transaction history
│   ├── LoginScreen.js               [MODIFIED] - Added UPI setup check
│   └── ... (other existing screens)
├── lib/
│   ├── supabase.js                  [EXISTING] - Supabase client
│   ├── upiUtils.js                  [NEW] - UPI utilities & validation
│   ├── smsService.js                [NEW] - Android SMS listener service
│   └── ... (other existing utilities)
├── App.tsx                          [MODIFIED] - Added new screen routes
├── SUPABASE_MIGRATION.sql           [NEW] - Database schema setup
└── package.json                     [MODIFIED] - Added dependencies
```

---

## 📦 Installation & Dependencies

### Already Installed ✅

Run from your project root:

```bash
npm install react-native-qrcode-svg react-native-svg uuid react-native-android-sms-listener
```

### Verify Installation

```bash
npm list react-native-qrcode-svg react-native-svg uuid
```

---

## 🔧 Integration Steps

### Step 1: Verify All Files Created

Check that these files exist:

```bash
✅ screens/UPISetupScreen.js
✅ screens/PaymentScreen.js
✅ screens/PaymentHistoryScreen.js
✅ lib/upiUtils.js
✅ lib/smsService.js
✅ SUPABASE_MIGRATION.sql
```

### Step 2: Review Modified Files

- **App.tsx**: Added 3 new routes (UPISetup, Payment, PaymentHistory)
- **LoginScreen.js**: Now checks for UPI setup after login
- **AndroidManifest.xml**: Added SMS and network permissions
- **Info.plist**: Added UPI app schemes

### Step 3: Initialize in HomeScreen (Optional - Recommended)

Add this to your `HomeScreen.js` after the user logs in:

```javascript
import { initializeSMSListener } from '../lib/smsService';

useEffect(() => {
  // Initialize SMS listener for Android
  const setupSMS = async () => {
    // This will request permissions and start listening
    await initializeSMSListener();
  };
  
  setupSMS();
}, []);
```

### Step 4: Add Payment Button to BillDetailsScreen

Add this to your `BillDetailsScreen.js` to enable payments:

```javascript
// Add import at top
import { supabase } from '../lib/supabase';

// Add this function in your component
const handlePayment = async (receiverId) => {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    
    // Get receiver UPI
    const { data: receiverData } = await supabase
      .from('profiles')
      .select('upi_id, full_name')
      .eq('id', receiverId)
      .single();

    if (!receiverData?.upi_id) {
      Alert.alert('Error', 'Receiver has not set up UPI');
      return;
    }

    navigation.navigate('Payment', {
      billId: billId,
      receiverId: receiverId,
      amount: bill.total_amount,
      receiverName: receiverData.full_name,
      receiverUPI: receiverData.upi_id,
    });
  } catch (error) {
    Alert.alert('Error', error.message);
  }
};

// Add button in your render
<TouchableOpacity 
  style={styles.payButton}
  onPress={() => handlePayment(bill.created_by)}
>
  <Text style={styles.payButtonText}>💳 Pay via UPI</Text>
</TouchableOpacity>
```

---

## 📖 Usage Guide

### User Flow

#### 1. **First Login - UPI Setup**
```
User Login → Check profiles table
    ↓
If upi_setup_complete = FALSE
    ↓
Show UPISetupScreen → User enters VPA (e.g., john@okaxis)
    ↓
Save to profiles table → Redirect to Home
```

#### 2. **Making a Payment**
```
User views bill → Clicks "Pay Now"
    ↓
App generates UPI deep link
    ↓
User chooses:
    a) QR Code Scanner → Payer scans & makes payment
    b) Direct UPI App → Opens GPay/PhonePe automatically
    c) Manual Entry → Enter UTR manually
    ↓
Payment created in transactions table with status='pending'
```

#### 3. **Payment Verification**
```
Receiver gets SMS from bank
    ↓
SMS Service detects payment keyword
    ↓
Extracts amount and matches with pending transaction
    ↓
Automatically updates transaction to completed
    ↓
Both users get notifications
```

---

## 🔌 API Reference

### Supabase Tables

#### **profiles**
```sql
- id (UUID, Primary Key)
- email (Text, Unique)
- full_name (Text)
- upi_id (VARCHAR 50) -- User's VPA
- upi_setup_complete (Boolean)
- created_at (Timestamp)
- updated_at (Timestamp)
```

#### **transactions**
```sql
- id (UUID, Primary Key)
- bill_id (UUID, Foreign Key → bills)
- sender_id (UUID, Foreign Key → auth.users)
- receiver_id (UUID, Foreign Key → auth.users)
- amount (Decimal)
- status (VARCHAR) -- pending, completed, failed, cancelled
- upi_uri (Text) -- UPI deep link
- qr_code_url (Text)
- sms_verified_at (Timestamp)
- manual_confirmed_at (Timestamp)
- receiver_utr (VARCHAR)
- receiver_sms_content (Text)
- created_at (Timestamp)
- updated_at (Timestamp)
```

#### **debts**
```sql
- id (UUID, Primary Key)
- group_id (UUID, Foreign Key → groups)
- debtor_id (UUID, Foreign Key → auth.users)
- creditor_id (UUID, Foreign Key → auth.users)
- amount (Decimal)
- created_at (Timestamp)
- updated_at (Timestamp)
```

### JavaScript Functions

#### **upiUtils.js**

```javascript
// Generate UPI deep link
generateUPILink(vpa, name, amount, transactionId)
// Returns: "upi://pay?pa=john@okaxis&pn=John&am=500&cu=INR&tn=123"

// Validate VPA format
validateVPA(vpa)
// Returns: true/false

// Extract amount from SMS
extractAmountFromSMS(smsText)
// Returns: 500.00

// Check if SMS is payment related
isPaymentSMS(smsText)
// Returns: true/false
```

#### **smsService.js**

```javascript
// Start listening for SMS
startSMSListener()

// Stop listening
stopSMSListener()

// Initialize (call after login)
initializeSMSListener()
```

---

## 🧪 Testing

### Manual Testing Steps

#### Test 1: UPI Setup
1. Uninstall app (clear app data)
2. Login with test account
3. Should redirect to UPISetupScreen
4. Enter UPI ID (e.g., `testuser@okaxis`)
5. Verify saved in Supabase: Dashboard → SQL Editor
   ```sql
   SELECT upi_id, upi_setup_complete FROM profiles WHERE id = 'your-user-id';
   ```

#### Test 2: Create Payment
1. Create a bill in the app
2. View bill details
3. Click "Pay Now"
4. See QR code and payment options
5. Check Supabase `transactions` table - new record with `status='pending'`

#### Test 3: SMS Verification
1. Create pending transaction
2. Send test SMS with "credited ₹500"
3. App should detect and auto-verify
4. Check Supabase `transactions` table - `status` changed to `completed`

### Debug Logging

Add this to see detailed logs:

```javascript
// In HomeScreen.js
useEffect(() => {
  // Enable Supabase debug logging
  console.log('SplitBuddy initialized');
  
  return () => {
    console.log('SplitBuddy cleanup');
  };
}, []);
```

---

## 🐛 Troubleshooting

### Issue: UPISetup screen doesn't show after login

**Solution:**
1. Verify `profiles` table exists in Supabase
2. Check RLS policies are enabled
3. Manually insert test profile:
   ```sql
   INSERT INTO profiles (id, email, upi_setup_complete) 
   VALUES ('your-user-id', 'test@example.com', false);
   ```

### Issue: QR code not generating

**Solution:**
1. Verify `react-native-qrcode-svg` is installed: `npm list react-native-qrcode-svg`
2. Check UPI string format: should be like `upi://pay?pa=...`
3. Verify `react-native-svg` is installed as dependency

### Issue: SMS not being detected

**Solution:**
1. On Android: Check permissions in Settings → SplitBuddy → Permissions → SMS
2. Verify SMS is from bank shortcode (typical: +91-BANK-SMS)
3. Check `sms_logs` table for SMS attempts
4. Ensure `react-native-android-sms-listener` is installed

### Issue: Transactions table shows permission denied

**Solution:**
1. Run `SUPABASE_MIGRATION.sql` again to reset RLS policies
2. Verify `auth.uid()` in RLS policies matches your user ID
3. Check Supabase JWT token is fresh

### Issue: iOS UPI not working

**Solution:**
1. Verify all schemes in `Info.plist` are present
2. Add your UPI app schemes (tez, phonepe, gpay, paytm)
3. App must be installed on device to test linking

---

## 🔐 Security Considerations

### 1. **UPI ID Privacy**
- UPI ID is stored encrypted in Supabase
- Only visible to authenticated users in the same group
- RLS policies prevent cross-user access

### 2. **SMS Verification**
- SMS is scanned locally on device
- Only receiver can trigger SMS verification
- Amount must match within ₹1 tolerance

### 3. **Transaction Integrity**
- UTR number can be manually verified via banking app
- All transactions are logged
- Sender cannot claim payment was made without verification

---

## 📝 Environment Variables

No additional environment variables needed - all uses existing Supabase credentials.

---

## 🆘 Support

For issues:

1. Check Supabase Dashboard → Logs for backend errors
2. Enable React Native debugger in Metro bundler
3. Check browser console in Supabase editor for SQL errors
4. Review RLS policy configurations

---

## ✅ Checklist Before Going Live

- [ ] All Supabase tables created (run SUPABASE_MIGRATION.sql)
- [ ] RLS policies verified in Supabase Dashboard
- [ ] Android permissions added to AndroidManifest.xml
- [ ] iOS UPI schemes added to Info.plist
- [ ] All 3 new screens created (UPISetup, Payment, PaymentHistory)
- [ ] LoginScreen modified to check UPI setup
- [ ] App.tsx updated with new routes
- [ ] Dependencies installed (npm install completed)
- [ ] Tested SMS detection on Android device
- [ ] Tested UPI payment flow end-to-end
- [ ] Verified profiles table gets populated with UPI ID

---

**Last Updated:** February 2026  
**Version:** 1.0.0
