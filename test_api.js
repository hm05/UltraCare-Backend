import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

async function run() {
  const { data: q } = await supabase.from('cases').select('id').limit(1).single();
  const cid = q.id;
  const { data: rep } = await supabase.from('case_reports').select('id').eq('case_id', cid).limit(1).single();
  const rid = rep.id;
  
  // We need an auth token. The easiest way is to sign in with an email if we know a password,
  // or just sign a JWT using SUPABASE_JWT_SECRET. But we don't have SUPABASE_JWT_SECRET in .env.
  // Wait, we have the Supabase Anon Key. We can login. But we don't know the password.
  // Instead, let me temporarily disable auth in caseRouter for this endpoint just to test, then revert it.
  console.log(cid, rid);
}
run();
