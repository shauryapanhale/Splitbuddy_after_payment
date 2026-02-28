-- ================================================================================
-- COPY THIS ENTIRE CODE TO SUPABASE SQL EDITOR AND CLICK RUN
-- ================================================================================

CREATE TABLE IF NOT EXISTS profiles (id UUID REFERENCES auth.users(id) PRIMARY KEY ON DELETE CASCADE, email TEXT UNIQUE NOT NULL, full_name TEXT, upi_id VARCHAR(50), upi_setup_complete BOOLEAN DEFAULT FALSE, created_at TIMESTAMP WITH TIME ZONE DEFAULT now(), updated_at TIMESTAMP WITH TIME ZONE DEFAULT now());
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS "Users can view own profile" ON profiles; DROP POLICY IF EXISTS "Users can update own profile" ON profiles; DROP POLICY IF EXISTS "Users can insert own profile" ON profiles; CREATE POLICY "Users can view own profile" ON profiles FOR SELECT USING (auth.uid() = id); CREATE POLICY "Users can update own profile" ON profiles FOR UPDATE USING (auth.uid() = id); CREATE POLICY "Users can insert own profile" ON profiles FOR INSERT WITH CHECK (auth.uid() = id);

CREATE TABLE IF NOT EXISTS transactions (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), bill_id UUID REFERENCES bills(id) ON DELETE CASCADE NOT NULL, sender_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL, receiver_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL, amount DECIMAL(10, 2) NOT NULL, status VARCHAR(20) DEFAULT 'pending', upi_uri TEXT, qr_code_url TEXT, sms_verified_at TIMESTAMP WITH TIME ZONE, manual_confirmed_at TIMESTAMP WITH TIME ZONE, receiver_utr VARCHAR(50), receiver_sms_content TEXT, created_at TIMESTAMP WITH TIME ZONE DEFAULT now(), updated_at TIMESTAMP WITH TIME ZONE DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_tx_bill ON transactions(bill_id); CREATE INDEX IF NOT EXISTS idx_tx_sender ON transactions(sender_id); CREATE INDEX IF NOT EXISTS idx_tx_receiver ON transactions(receiver_id); CREATE INDEX IF NOT EXISTS idx_tx_status ON transactions(status);
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS "Users can view their transactions" ON transactions; DROP POLICY IF EXISTS "Users can create transactions" ON transactions; DROP POLICY IF EXISTS "Users can update their transactions" ON transactions; CREATE POLICY "Users can view their transactions" ON transactions FOR SELECT USING (auth.uid() = sender_id OR auth.uid() = receiver_id); CREATE POLICY "Users can create transactions" ON transactions FOR INSERT WITH CHECK (auth.uid() = sender_id); CREATE POLICY "Users can update their transactions" ON transactions FOR UPDATE USING (auth.uid() = receiver_id OR auth.uid() = sender_id);

CREATE TABLE IF NOT EXISTS debts (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), group_id UUID REFERENCES groups(id) ON DELETE CASCADE NOT NULL, debtor_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL, creditor_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL, amount DECIMAL(10, 2) NOT NULL DEFAULT 0, created_at TIMESTAMP WITH TIME ZONE DEFAULT now(), updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(), UNIQUE(group_id, debtor_id, creditor_id));
CREATE INDEX IF NOT EXISTS idx_debts_group ON debts(group_id); CREATE INDEX IF NOT EXISTS idx_debts_debtor ON debts(debtor_id); CREATE INDEX IF NOT EXISTS idx_debts_creditor ON debts(creditor_id);
ALTER TABLE debts ENABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS "Users can view debts in their groups" ON debts; DROP POLICY IF EXISTS "Users can insert debts in their groups" ON debts; DROP POLICY IF EXISTS "Users can update group debts" ON debts; CREATE POLICY "Users can view debts in their groups" ON debts FOR SELECT USING (EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = debts.group_id AND gm.user_id = auth.uid())); CREATE POLICY "Users can insert debts in their groups" ON debts FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = debts.group_id AND gm.user_id = auth.uid())); CREATE POLICY "Users can update group debts" ON debts FOR UPDATE USING (EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = debts.group_id AND gm.user_id = auth.uid()));

CREATE TABLE IF NOT EXISTS sms_logs (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), transaction_id UUID REFERENCES transactions(id) ON DELETE CASCADE NOT NULL, receiver_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL, sms_content TEXT NOT NULL, amount_detected DECIMAL(10, 2), matched BOOLEAN DEFAULT FALSE, created_at TIMESTAMP WITH TIME ZONE DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_sms_tx ON sms_logs(transaction_id); CREATE INDEX IF NOT EXISTS idx_sms_receiver ON sms_logs(receiver_id);
ALTER TABLE sms_logs ENABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS "Users can view their SMS logs" ON sms_logs; CREATE POLICY "Users can view their SMS logs" ON sms_logs FOR SELECT USING (auth.uid() = receiver_id);

CREATE TABLE IF NOT EXISTS notifications (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL, transaction_id UUID REFERENCES transactions(id) ON DELETE CASCADE, title TEXT NOT NULL, message TEXT NOT NULL, type VARCHAR(50) DEFAULT 'payment', is_read BOOLEAN DEFAULT FALSE, created_at TIMESTAMP WITH TIME ZONE DEFAULT now(), read_at TIMESTAMP WITH TIME ZONE);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id); CREATE INDEX IF NOT EXISTS idx_notif_read ON notifications(is_read);
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS "Users can view their notifications" ON notifications; DROP POLICY IF EXISTS "Users can update their notifications" ON notifications; CREATE POLICY "Users can view their notifications" ON notifications FOR SELECT USING (auth.uid() = user_id); CREATE POLICY "Users can update their notifications" ON notifications FOR UPDATE USING (auth.uid() = user_id);

ALTER TABLE bills ADD COLUMN IF NOT EXISTS settlement_status VARCHAR(20) DEFAULT 'pending'; ALTER TABLE bills ADD COLUMN IF NOT EXISTS has_upi_payment BOOLEAN DEFAULT FALSE;

CREATE OR REPLACE FUNCTION update_updated_at_column() RETURNS TRIGGER AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS update_profiles_updated_at ON profiles; DROP TRIGGER IF EXISTS update_transactions_updated_at ON transactions; DROP TRIGGER IF EXISTS update_debts_updated_at ON debts;
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION update_updated_at_column(); CREATE TRIGGER update_transactions_updated_at BEFORE UPDATE ON transactions FOR EACH ROW EXECUTE FUNCTION update_updated_at_column(); CREATE TRIGGER update_debts_updated_at BEFORE UPDATE ON debts FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;

-- ================================================================================
-- DONE! All tables created with RLS policies, indexes, and triggers
-- ================================================================================
