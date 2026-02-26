import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

async function run() {
  const { data, error } = await supabase.rpc('get_constraint', {}) // wait we might not have RPC. Let's just insert 'other' and 'Other' and see.
  // Actually, we can just insert a case and report, then delete it.
  // Or we can query information_schema if we have access, but postgrest doesn't expose it.
  
  // Let's just create a dummy case and test 'other' and 'Other'
  const { data: q } = await supabase.from('cases').select('id').limit(1).single();
  if(!q) return console.log('no cases');
  
  const cid = q.id;
  const t1 = await supabase.from('case_reports').insert({ case_id: cid, type: 'other' });
  console.log('other:', t1.error?.message);
  
  const t2 = await supabase.from('case_reports').insert({ case_id: cid, type: 'Other' });
  console.log('Other:', t2.error?.message);

  const t3 = await supabase.from('case_reports').insert({ case_id: cid, type: 'N.A.' });
  console.log('N.A.:', t3.error?.message);
}
run();
