import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const BASE_URL = 'http://localhost:8787';

async function run() {
  const { data: q } = await supabase.from('cases').select('id, organization_id').limit(1).single();
  if(!q) return console.log('no cases');
  
  const cid = q.id;
  const { data: rep } = await supabase.from('case_reports').select('id').eq('case_id', cid).limit(1).single();
  if(!rep) return console.log('no reports');
  
  const rid = rep.id;
  
  // We need an auth token to hit the endpoint
  // Let's just create a dummy admin token
  // Actually, we can fetch from the DB directly what loadReportContext fetches
  const { data, error } = await supabase
    .from("case_reports")
    .select(
      `
      id,
      type,
      content,
      created_at,
      case:cases!inner(
        id,
        organization_id,
        service_type,
        referred_by,
        amount,
        payment_mode,
        created_at,
        patient:patients (
          id,
          name,
          age_years,
          age_months,
          address_line_1,
          city,
          pincode,
          guardian_name,
          phone
        )
      )
    `
    )
    .eq("id", rid)
    .eq("case_id", cid)
    .single();
    
    console.log('DB Query Error:', error?.message);
    console.log('Data Case Patient:', data?.case?.patient);
}
run();
