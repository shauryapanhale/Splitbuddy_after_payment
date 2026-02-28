-- ================================================================================
-- SPLITBUDDY UPI PAYMENT SYSTEM - CORRECTED SQL SETUP
-- Copy and paste this entire file into Supabase SQL Editor and click RUN
-- ================================================================================

-- ============================================================================
-- 1. CREATE PROFILES TABLE (Add UPI fields)
-- ============================================================================
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT,
  upi_id VARCHAR(50),
  upi_setup_complete BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON profiles;

CREATE POLICY "Users can view own profile" ON profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile" ON profiles FOR INSERT WITH CHECK (auth.uid() = id);

-- ============================================================================
-- 2. CREATE TRANSACTIONS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id UUID NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount DECIMAL(10, 2) NOT NULL,
  status VARCHAR(20) DEFAULT 'pending',
  upi_uri TEXT,
  qr_code_url TEXT,
  sms_verified_at TIMESTAMP WITH TIME ZONE,
  manual_confirmed_at TIMESTAMP WITH TIME ZONE,
  receiver_utr VARCHAR(50),
  receiver_sms_content TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_transactions_bill_id ON transactions(bill_id);
CREATE INDEX IF NOT EXISTS idx_transactions_sender_id ON transactions(sender_id);
CREATE INDEX IF NOT EXISTS idx_transactions_receiver_id ON transactions(receiver_id);
CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions(status);
CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON transactions(created_at);

ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their transactions" ON transactions;
DROP POLICY IF EXISTS "Users can create transactions" ON transactions;
DROP POLICY IF EXISTS "Users can update their transactions" ON transactions;

CREATE POLICY "Users can view their transactions" ON transactions FOR SELECT 
USING (auth.uid() = sender_id OR auth.uid() = receiver_id);

CREATE POLICY "Users can create transactions" ON transactions FOR INSERT 
WITH CHECK (auth.uid() = sender_id);

CREATE POLICY "Users can update their transactions" ON transactions FOR UPDATE 
USING (auth.uid() = receiver_id OR auth.uid() = sender_id);

-- ============================================================================
-- 3. CREATE DEBTS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS debts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  debtor_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  creditor_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  UNIQUE(group_id, debtor_id, creditor_id)
);

CREATE INDEX IF NOT EXISTS idx_debts_group_id ON debts(group_id);
CREATE INDEX IF NOT EXISTS idx_debts_debtor_id ON debts(debtor_id);
CREATE INDEX IF NOT EXISTS idx_debts_creditor_id ON debts(creditor_id);

ALTER TABLE debts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view debts in their groups" ON debts;
DROP POLICY IF EXISTS "Users can insert debts in their groups" ON debts;
DROP POLICY IF EXISTS "Users can update group debts" ON debts;

CREATE POLICY "Users can view debts in their groups" ON debts FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM group_members gm 
    WHERE gm.group_id = debts.group_id 
    AND gm.user_id = auth.uid()
  )
);

CREATE POLICY "Users can insert debts in their groups" ON debts FOR INSERT 
WITH CHECK (
  EXISTS (
    SELECT 1 FROM group_members gm 
    WHERE gm.group_id = debts.group_id 
    AND gm.user_id = auth.uid()
  )
);

CREATE POLICY "Users can update group debts" ON debts FOR UPDATE 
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
CREATE TABLE IF NOT EXISTS sms_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sms_content TEXT NOT NULL,
  amount_detected DECIMAL(10, 2),
  matched BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sms_logs_transaction_id ON sms_logs(transaction_id);
CREATE INDEX IF NOT EXISTS idx_sms_logs_receiver_id ON sms_logs(receiver_id);
CREATE INDEX IF NOT EXISTS idx_sms_logs_created_at ON sms_logs(created_at);

ALTER TABLE sms_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their SMS logs" ON sms_logs;

CREATE POLICY "Users can view their SMS logs" ON sms_logs FOR SELECT 
USING (auth.uid() = receiver_id);

-- ============================================================================
-- 5. CREATE NOTIFICATIONS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  transaction_id UUID REFERENCES transactions(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type VARCHAR(50) DEFAULT 'payment',
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  read_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications(is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their notifications" ON notifications;
DROP POLICY IF EXISTS "Users can update their notifications" ON notifications;

CREATE POLICY "Users can view their notifications" ON notifications FOR SELECT 
USING (auth.uid() = user_id);

CREATE POLICY "Users can update their notifications" ON notifications FOR UPDATE 
USING (auth.uid() = user_id);

-- ============================================================================
-- 6. ADD COLUMNS TO EXISTING BILLS TABLE
-- ============================================================================
ALTER TABLE bills ADD COLUMN IF NOT EXISTS settlement_status VARCHAR(20) DEFAULT 'pending';
ALTER TABLE bills ADD COLUMN IF NOT EXISTS has_upi_payment BOOLEAN DEFAULT FALSE;

-- ============================================================================
-- 7. CREATE TIMESTAMP UPDATE FUNCTION
-- ============================================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 8. CREATE TRIGGERS FOR AUTO TIMESTAMP UPDATE
-- ============================================================================
DROP TRIGGER IF EXISTS update_profiles_updated_at ON profiles;
DROP TRIGGER IF EXISTS update_transactions_updated_at ON transactions;
DROP TRIGGER IF EXISTS update_debts_updated_at ON debts;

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
-- 9. GRANT PERMISSIONS
-- ============================================================================
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;

-- ============================================================================
-- 10. VERIFICATION QUERY (Run this separately to verify setup)
-- ============================================================================
-- After running this file, run this to verify all tables exist:
-- SELECT table_name FROM information_schema.tables 
-- WHERE table_schema = 'public' 
-- AND table_name IN ('transactions', 'debts', 'sms_logs', 'notifications', 'profiles')
-- ORDER BY table_name;
--
-- Expected result: Should show 5 tables
-- ============================================================================
-- SETUP COMPLETE!
-- ============================================================================
