-- ================================================================================
-- SPLITBUDDY UPI PAYMENT SYSTEM - CORRECTED FOR EXISTING SCHEMA
-- This version works with your existing users, bills, and groups tables
-- ================================================================================

-- ============================================================================
-- 1. UPDATE USERS TABLE (Add UPI setup flag if not exists)
-- ============================================================================
BEGIN;
ALTER TABLE users ADD COLUMN IF NOT EXISTS upi_setup_complete BOOLEAN DEFAULT FALSE;
COMMIT;

-- ============================================================================
-- 2. CREATE TRANSACTIONS TABLE (References existing tables)
-- ============================================================================
DROP TABLE IF EXISTS transactions CASCADE;

CREATE TABLE transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id UUID NOT NULL,
  sender_id UUID NOT NULL,
  receiver_id UUID NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  status VARCHAR(20) DEFAULT 'pending',
  upi_uri TEXT,
  qr_code_url TEXT,
  sms_verified_at TIMESTAMP WITH TIME ZONE,
  manual_confirmed_at TIMESTAMP WITH TIME ZONE,
  receiver_utr VARCHAR(50),
  receiver_sms_content TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  CONSTRAINT fk_transactions_bill FOREIGN KEY (bill_id) REFERENCES bills(id) ON DELETE CASCADE,
  CONSTRAINT fk_transactions_sender FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_transactions_receiver FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_transactions_bill_id ON transactions(bill_id);
CREATE INDEX idx_transactions_sender_id ON transactions(sender_id);
CREATE INDEX idx_transactions_receiver_id ON transactions(receiver_id);
CREATE INDEX idx_transactions_status ON transactions(status);
CREATE INDEX idx_transactions_created_at ON transactions(created_at);

-- ============================================================================
-- 3. CREATE SMS_LOGS TABLE
-- ============================================================================
DROP TABLE IF EXISTS sms_logs CASCADE;

CREATE TABLE sms_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL,
  receiver_id UUID NOT NULL,
  sms_content TEXT NOT NULL,
  amount_detected DECIMAL(10, 2),
  matched BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  CONSTRAINT fk_sms_logs_transaction FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE,
  CONSTRAINT fk_sms_logs_receiver FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_sms_logs_transaction_id ON sms_logs(transaction_id);
CREATE INDEX idx_sms_logs_receiver_id ON sms_logs(receiver_id);
CREATE INDEX idx_sms_logs_created_at ON sms_logs(created_at);

-- ============================================================================
-- 4. CREATE NOTIFICATIONS TABLE
-- ============================================================================
DROP TABLE IF EXISTS notifications CASCADE;

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  transaction_id UUID,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type VARCHAR(50) DEFAULT 'payment',
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  read_at TIMESTAMP WITH TIME ZONE,
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_notifications_transaction FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE
);

CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_is_read ON notifications(is_read);
CREATE INDEX idx_notifications_created_at ON notifications(created_at);

-- ============================================================================
-- 5. ADD COLUMNS TO EXISTING BILLS TABLE
-- ============================================================================
BEGIN;
ALTER TABLE bills ADD COLUMN IF NOT EXISTS settlement_status VARCHAR(20) DEFAULT 'pending';
ALTER TABLE bills ADD COLUMN IF NOT EXISTS has_upi_payment BOOLEAN DEFAULT FALSE;
COMMIT;

-- ============================================================================
-- 6. CREATE TIMESTAMP UPDATE FUNCTION
-- ============================================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 7. CREATE TRIGGERS FOR AUTO TIMESTAMP UPDATE
-- ============================================================================
BEGIN;
DROP TRIGGER IF EXISTS update_transactions_updated_at ON transactions;

CREATE TRIGGER update_transactions_updated_at 
BEFORE UPDATE ON transactions 
FOR EACH ROW 
EXECUTE FUNCTION update_updated_at_column();
COMMIT;

-- ============================================================================
-- 8. ENABLE ROW LEVEL SECURITY (RLS) ON TABLES
-- ============================================================================
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE sms_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 9. DROP EXISTING POLICIES
-- ============================================================================
DROP POLICY IF EXISTS "Users can insert own transactions" ON transactions;
DROP POLICY IF EXISTS "Users can view own transactions" ON transactions;
DROP POLICY IF EXISTS "Users can update own transactions" ON transactions;

DROP POLICY IF EXISTS "Users can view own sms logs" ON sms_logs;
DROP POLICY IF EXISTS "Users can insert sms logs" ON sms_logs;

DROP POLICY IF EXISTS "Users can view own notifications" ON notifications;
DROP POLICY IF EXISTS "Users can insert own notifications" ON notifications;

-- ============================================================================
-- 10. CREATE RLS POLICIES FOR TRANSACTIONS
-- ============================================================================
CREATE POLICY "Users can insert own transactions" ON transactions
FOR INSERT WITH CHECK (
  auth.uid() = sender_id OR auth.uid() = receiver_id
);

CREATE POLICY "Users can view own transactions" ON transactions
FOR SELECT USING (
  auth.uid() = sender_id OR auth.uid() = receiver_id
);

CREATE POLICY "Users can update own transactions" ON transactions
FOR UPDATE USING (
  auth.uid() = receiver_id
);

-- ============================================================================
-- 11. CREATE RLS POLICIES FOR SMS_LOGS
-- ============================================================================
CREATE POLICY "Users can view own sms logs" ON sms_logs
FOR SELECT USING (
  auth.uid() = receiver_id
);

CREATE POLICY "Users can insert sms logs" ON sms_logs
FOR INSERT WITH CHECK (
  auth.uid() = receiver_id
);

-- ============================================================================
-- 12. CREATE RLS POLICIES FOR NOTIFICATIONS
-- ============================================================================
CREATE POLICY "Users can view own notifications" ON notifications
FOR SELECT USING (
  auth.uid() = user_id
);

CREATE POLICY "Users can insert own notifications" ON notifications
FOR INSERT WITH CHECK (
  auth.uid() = user_id
);

-- ============================================================================
-- 8. VERIFICATION QUERY (Run this separately to verify setup)
-- ============================================================================
-- After running this file, run this to verify all tables exist:
-- SELECT table_name FROM information_schema.tables 
-- WHERE table_schema = 'public' 
-- AND table_name IN ('transactions', 'sms_logs', 'notifications')
-- ORDER BY table_name;
--
-- Expected result: Should show 3 tables
-- ============================================================================
-- SETUP COMPLETE!
-- ============================================================================
