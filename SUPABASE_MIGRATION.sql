-- ============================================================================
-- SPLITBUDDY UPI PAYMENT & SMS VERIFICATION SCHEMA
-- ============================================================================
-- Execute this entire file in your Supabase SQL Editor
-- This will set up all necessary tables, columns, and security policies
-- ============================================================================

-- ============================================================================
-- 1. CREATE/ALTER PROFILES TABLE
-- ============================================================================
-- This table stores user profile information including UPI details

CREATE TABLE IF NOT EXISTS profiles (
  id UUID REFERENCES auth.users(id) PRIMARY KEY ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT,
  upi_id VARCHAR(50), -- User's VPA (e.g., name@okaxis)
  upi_setup_complete BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Add columns if table already exists
ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS email TEXT UNIQUE;

ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS full_name TEXT;

ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS upi_id VARCHAR(50);

ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS upi_setup_complete BOOLEAN DEFAULT FALSE;

ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT now();

ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT now();

-- Enable RLS on profiles
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON profiles;

-- Create RLS policies for profiles
CREATE POLICY "Users can view own profile" 
ON profiles FOR SELECT 
USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" 
ON profiles FOR UPDATE 
USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile" 
ON profiles FOR INSERT 
WITH CHECK (auth.uid() = id);

-- ============================================================================
-- 2. CREATE TRANSACTIONS TABLE
-- ============================================================================
-- This table tracks all UPI transactions and their verification status

CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id UUID REFERENCES bills(id) ON DELETE CASCADE NOT NULL,
  sender_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  receiver_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  status VARCHAR(20) DEFAULT 'pending', -- pending, completed, failed, cancelled
  upi_uri TEXT, -- Generated UPI deep link
  qr_code_url TEXT, -- Stored QR code image URL
  sms_verified_at TIMESTAMP WITH TIME ZONE,
  manual_confirmed_at TIMESTAMP WITH TIME ZONE,
  receiver_utr VARCHAR(50), -- UTR provided by payer for manual confirmation
  receiver_sms_content TEXT, -- Entire SMS message for records
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_transactions_bill_id ON transactions(bill_id);
CREATE INDEX IF NOT EXISTS idx_transactions_sender_id ON transactions(sender_id);
CREATE INDEX IF NOT EXISTS idx_transactions_receiver_id ON transactions(receiver_id);
CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions(status);
CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON transactions(created_at);

-- Enable RLS on transactions
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;

-- Drop existing policies
DROP POLICY IF EXISTS "Users can view their transactions" ON transactions;
DROP POLICY IF EXISTS "Users can create transactions" ON transactions;
DROP POLICY IF EXISTS "Users can update their transactions" ON transactions;

-- Create RLS policies for transactions
CREATE POLICY "Users can view their transactions" 
ON transactions FOR SELECT 
USING (auth.uid() = sender_id OR auth.uid() = receiver_id);

CREATE POLICY "Users can create transactions" 
ON transactions FOR INSERT 
WITH CHECK (auth.uid() = sender_id);

CREATE POLICY "Users can update their transactions" 
ON transactions FOR UPDATE 
USING (auth.uid() = receiver_id OR auth.uid() = sender_id);

-- ============================================================================
-- 3. CREATE DEBTS TABLE
-- ============================================================================
-- This table tracks mutual debts between users in a group

CREATE TABLE IF NOT EXISTS debts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID REFERENCES groups(id) ON DELETE CASCADE NOT NULL,
  debtor_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  creditor_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  UNIQUE(group_id, debtor_id, creditor_id)
);

-- Create indexes for debts
CREATE INDEX IF NOT EXISTS idx_debts_group_id ON debts(group_id);
CREATE INDEX IF NOT EXISTS idx_debts_debtor_id ON debts(debtor_id);
CREATE INDEX IF NOT EXISTS idx_debts_creditor_id ON debts(creditor_id);

-- Enable RLS on debts
ALTER TABLE debts ENABLE ROW LEVEL SECURITY;

-- Drop existing policies
DROP POLICY IF EXISTS "Users can view debts in their groups" ON debts;
DROP POLICY IF EXISTS "Users can update group debts" ON debts;

-- Create RLS policies for debts
CREATE POLICY "Users can view debts in their groups" 
ON debts FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM group_members gm 
    WHERE gm.group_id = debts.group_id 
    AND gm.user_id = auth.uid()
  )
);

CREATE POLICY "Users can insert debts in their groups" 
ON debts FOR INSERT 
WITH CHECK (
  EXISTS (
    SELECT 1 FROM group_members gm 
    WHERE gm.group_id = debts.group_id 
    AND gm.user_id = auth.uid()
  )
);

CREATE POLICY "Users can update group debts" 
ON debts FOR UPDATE 
USING (
  EXISTS (
    SELECT 1 FROM group_members gm 
    WHERE gm.group_id = debts.group_id 
    AND gm.user_id = auth.uid()
  )
);

-- ============================================================================
-- 4. CREATE SMS_LOGS TABLE
-- ============================================================================
-- This table tracks SMS verification attempts for transactions

CREATE TABLE IF NOT EXISTS sms_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID REFERENCES transactions(id) ON DELETE CASCADE NOT NULL,
  receiver_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  sms_content TEXT NOT NULL,
  amount_detected DECIMAL(10, 2),
  matched BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create indexes for sms_logs
CREATE INDEX IF NOT EXISTS idx_sms_logs_transaction_id ON sms_logs(transaction_id);
CREATE INDEX IF NOT EXISTS idx_sms_logs_receiver_id ON sms_logs(receiver_id);
CREATE INDEX IF NOT EXISTS idx_sms_logs_created_at ON sms_logs(created_at);

-- Enable RLS on sms_logs
ALTER TABLE sms_logs ENABLE ROW LEVEL SECURITY;

-- Drop existing policies
DROP POLICY IF EXISTS "Users can view their SMS logs" ON sms_logs;

-- Create RLS policies for sms_logs
CREATE POLICY "Users can view their SMS logs" 
ON sms_logs FOR SELECT 
USING (auth.uid() = receiver_id);

-- ============================================================================
-- 5. ADD COLUMNS TO EXISTING BILLS TABLE
-- ============================================================================
-- Add UPI payment related columns to bills table

ALTER TABLE bills 
ADD COLUMN IF NOT EXISTS settlement_status VARCHAR(20) DEFAULT 'pending';
-- possible values: pending, partially_paid, fully_settled

ALTER TABLE bills 
ADD COLUMN IF NOT EXISTS has_upi_payment BOOLEAN DEFAULT FALSE;

-- ============================================================================
-- 6. CREATE TABLE FOR IN-APP NOTIFICATIONS (Optional but recommended)
-- ============================================================================

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  transaction_id UUID REFERENCES transactions(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type VARCHAR(50) DEFAULT 'payment', -- payment_received, payment_sent, payment_reminder
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  read_at TIMESTAMP WITH TIME ZONE
);

-- Create indexes for notifications
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications(is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at);

-- Enable RLS on notifications
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- Drop existing policies
DROP POLICY IF EXISTS "Users can view their notifications" ON notifications;

-- Create RLS policies for notifications
CREATE POLICY "Users can view their notifications" 
ON notifications FOR SELECT 
USING (auth.uid() = user_id);

CREATE POLICY "Users can update their notifications" 
ON notifications FOR UPDATE 
USING (auth.uid() = user_id);

-- ============================================================================
-- 7. CREATE FUNCTION TO UPDATE MODIFIED TIMESTAMP
-- ============================================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Drop triggers if they exist
DROP TRIGGER IF EXISTS update_profiles_updated_at ON profiles;
DROP TRIGGER IF EXISTS update_transactions_updated_at ON transactions;
DROP TRIGGER IF EXISTS update_debts_updated_at ON debts;

-- Create triggers for auto-updating timestamps
CREATE TRIGGER update_profiles_updated_at
BEFORE UPDATE ON profiles
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_transactions_updated_at
BEFORE UPDATE ON transactions
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_debts_updated_at
BEFORE UPDATE ON debts
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- 8. CREATE FUNCTION FOR PAYMENT VERIFICATION
-- ============================================================================
-- This function updates transaction status and settlement when payment is verified

CREATE OR REPLACE FUNCTION verify_payment_via_sms(
  p_transaction_id UUID,
  p_sms_content TEXT,
  p_amount DECIMAL
) RETURNS JSON AS $$
DECLARE
  v_transaction RECORD;
  v_bill RECORD;
  v_tolerance DECIMAL := 1.0;
BEGIN
  -- Get transaction details
  SELECT * INTO v_transaction FROM transactions WHERE id = p_transaction_id;
  
  IF NOT FOUND THEN
    RETURN JSON_BUILD_OBJECT('success', FALSE, 'error', 'Transaction not found');
  END IF;

  -- Verify amount matches (within tolerance)
  IF ABS(p_amount - v_transaction.amount) > v_tolerance THEN
    RETURN JSON_BUILD_OBJECT('success', FALSE, 'error', 'Amount mismatch');
  END IF;

  -- Update transaction status
  UPDATE transactions 
  SET 
    status = 'completed',
    sms_verified_at = NOW(),
    receiver_sms_content = p_sms_content,
    updated_at = NOW()
  WHERE id = p_transaction_id;

  -- Get bill details
  SELECT * INTO v_bill FROM bills WHERE id = v_transaction.bill_id;

  -- Update bill settlement status
  UPDATE bills
  SET settlement_status = 'fully_settled', updated_at = NOW()
  WHERE id = v_transaction.bill_id;

  -- Insert notification for receiver
  INSERT INTO notifications (user_id, transaction_id, title, message, type)
  VALUES (
    v_transaction.receiver_id,
    p_transaction_id,
    'Payment Received',
    'Your payment of ₹' || v_transaction.amount::text || ' has been received',
    'payment_received'
  );

  -- Insert notification for sender
  INSERT INTO notifications (user_id, transaction_id, title, message, type)
  VALUES (
    v_transaction.sender_id,
    p_transaction_id,
    'Payment Confirmed',
    'Your payment of ₹' || v_transaction.amount::text || ' has been confirmed',
    'payment_sent'
  );

  RETURN JSON_BUILD_OBJECT('success', TRUE, 'message', 'Payment verified successfully');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- 9. CREATE FUNCTION FOR UPDATING DEBTS AFTER PAYMENT
-- ============================================================================

CREATE OR REPLACE FUNCTION update_debts_after_payment(
  p_transaction_id UUID
) RETURNS JSON AS $$
DECLARE
  v_transaction RECORD;
  v_debt RECORD;
  v_new_amount DECIMAL;
BEGIN
  -- Get transaction details
  SELECT * INTO v_transaction FROM transactions WHERE id = p_transaction_id;
  
  IF NOT FOUND THEN
    RETURN JSON_BUILD_OBJECT('success', FALSE, 'error', 'Transaction not found');
  END IF;

  -- Get existing debt between sender and receiver
  SELECT * INTO v_debt FROM debts 
  WHERE debtor_id = v_transaction.sender_id 
  AND creditor_id = v_transaction.receiver_id 
  AND group_id = (SELECT group_id FROM bills WHERE id = v_transaction.bill_id);

  IF FOUND THEN
    -- Update existing debt
    v_new_amount := GREATEST(0, v_debt.amount - v_transaction.amount);
    UPDATE debts 
    SET amount = v_new_amount, updated_at = NOW()
    WHERE id = v_debt.id;
  END IF;

  RETURN JSON_BUILD_OBJECT('success', TRUE, 'message', 'Debts updated successfully');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- 10. VERIFY SETUP
-- ============================================================================
-- Run this to verify tables were created successfully

SELECT 
  'profiles' as table_name,
  COUNT(*) as row_count
FROM information_schema.tables 
WHERE table_name IN ('profiles', 'transactions', 'debts', 'sms_logs', 'notifications')
  AND table_schema = 'public';

GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;

-- ============================================================================
-- END OF SCHEMA SETUP
-- ============================================================================
-- All tables are now ready for use!
-- You can start integrating the UPI payment features into your app
