import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://egkigaxrllnaqgbmtntk.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVna2lnYXhybGxuYXFnYm10bnRrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk0MTU5NDcsImV4cCI6MjA4NDk5MTk0N30.GuYOnsHzyQaJUVR1sX5Ilr_8wMh8wOKTcJrQj_ZZgJg';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});
