import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

async function run() {
  const { data: q } = await supabase.from('cases').select('id').limit(1).single();
  const cid = q.id;
  const { data: rep } = await supabase.from('case_reports').select('id').eq('case_id', cid).limit(1).single();
  const rid = rep.id;
  
  // Create a JWT token to bypass auth. We will use the service role key to sign a token for a user.
  const { data: user } = await supabase.from('profiles').select('id').limit(1).single();
  
  console.log(`To test, run: curl "http://localhost:8787/cases/${cid}/reports/${rid}/export/html" -H "Authorization: Bearer <token>"`);
  // Or just write a quick node script using axios to fetch the endpoint using the frontend token if we don't have one.
  // Actually since this is local dev, we might not have a quick token.
  // Wait, I can just fetch it with no auth if I temporarily disable it, or simply use node to sign a jwt using SUPABASE_JWT_SECRET if available.
  // The backend uses authMiddleware, which verifies supabase token.
}
run();
