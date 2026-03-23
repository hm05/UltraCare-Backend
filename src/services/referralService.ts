import type { SupabaseClient } from "@supabase/supabase-js";
import { generateHtml } from "../utils/pdfExport";
import { generateReferralDashboardExcel, generateReferralDoctorExcel } from "../utils/excelExport";

export interface ServiceResult<T> {
  data?: T;
  error?: string;
  status?: number;
}

export const registerReferralDoctorService = async (
  supabase: SupabaseClient,
  userId: string,
  body: any,
): Promise<ServiceResult<any>> => {
  const { doctorName, hospitalName, designation, phone, referralPercentage } = body;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", userId)
    .single();

  if (profileError || !profile?.organization_id) {
    return { error: "Unable to resolve organization", status: 500 };
  }

  const { data: existing } = await supabase
    .from("referral_doctors")
    .select("id")
    .eq("organization_id", profile.organization_id)
    .eq("doctor_name", doctorName)
    .eq("hospital_name", hospitalName)
    .maybeSingle();

  if (existing) {
    const { data, error } = await supabase
      .from("referral_doctors")
      .update({
        designation,
        phone: phone ?? null,
        referral_percentage: referralPercentage,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
      .select()
      .single();

    if (error) {
      console.error("Update referral doctor error:", error);
      return { error: "Unable to update referral doctor", status: 500 };
    }

    return { data: { message: "Referral doctor updated successfully", doctor: data } };
  }

  const { data, error } = await supabase
    .from("referral_doctors")
    .insert({
      organization_id: profile.organization_id,
      doctor_name: doctorName,
      hospital_name: hospitalName,
      designation,
      phone: phone ?? null,
      referral_percentage: referralPercentage,
    })
    .select()
    .single();

  if (error) {
    console.error("Create referral doctor error:", error);
    return { error: "Unable to create referral doctor", status: 500 };
  }

  return { data: { message: "Referral doctor registered successfully", doctor: data }, status: 201 };
};

export const listReferralDoctorsService = async (
  supabase: SupabaseClient,
  userId: string,
): Promise<ServiceResult<any>> => {
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", userId)
    .single();

  if (profileError || !profile?.organization_id) {
    return { error: "Unable to resolve organization", status: 500 };
  }

  const { data: doctors, error: doctorsError } = await supabase
    .from("referral_doctors")
    .select("*")
    .eq("organization_id", profile.organization_id);

  if (doctorsError) {
    console.error("List referral doctors error:", doctorsError);
    return { error: "Unable to fetch referral doctors", status: 500 };
  }

  const doctorsWithCounts = await Promise.all(
    (doctors || []).map(async (doctor) => {
      const { data: refCases, count } = await supabase
        .from("cases")
        .select("amount", { count: "exact" })
        .eq("organization_id", profile.organization_id)
        .or(`referral_doctor_id.eq.${doctor.id},and(referral_doctor_id.is.null,referred_by.eq.${doctor.doctor_name})`);

      const totalAmount = (refCases || []).reduce((sum, c) => sum + Number(c.amount ?? 0), 0);

      return {
        id: doctor.id,
        doctor_name: doctor.doctor_name,
        hospital_name: doctor.hospital_name,
        designation: doctor.designation,
        phone: doctor.phone,
        referral_percentage: doctor.referral_percentage,
        case_count: count || 0,
        total_amount: totalAmount,
        created_at: doctor.created_at,
        updated_at: doctor.updated_at,
      };
    }),
  );

  doctorsWithCounts.sort((a, b) => b.case_count - a.case_count);

  return { data: { doctors: doctorsWithCounts } };
};

export const getReferralReportService = async (
  supabase: SupabaseClient,
  userId: string,
  doctorId: string,
  startDate?: string,
  endDate?: string,
): Promise<ServiceResult<any>> => {
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", userId)
    .single();

  if (profileError || !profile?.organization_id) {
    return { error: "Unable to resolve organization", status: 500 };
  }

  const { data: doctor, error: doctorError } = await supabase
    .from("referral_doctors")
    .select("*")
    .eq("id", doctorId)
    .eq("organization_id", profile.organization_id)
    .single();

  if (doctorError || !doctor) {
    return { error: "Referral doctor not found", status: 404 };
  }

  let casesQuery = supabase
    .from("cases")
    .select(`
      id,
      case_number,
      service_type,
      amount,
      payment_mode,
      created_at,
      patient:patients (
        name
      )
    `)
    .eq("organization_id", profile.organization_id)
    .eq("referred_by", doctor.doctor_name);

  if (startDate) casesQuery = casesQuery.gte("created_at", `${startDate}T00:00:00.000Z`);
  if (endDate)   casesQuery = casesQuery.lte("created_at", `${endDate}T23:59:59.999Z`);

  const { data: cases, error: casesError } = await casesQuery;

  if (casesError) {
    console.error("Get referral report cases error:", casesError);
    return { error: "Unable to fetch referral data", status: 500 };
  }

  const totalAmount    = (cases || []).reduce((sum, c) => sum + (c.amount || 0), 0);
  const referralAmount = (totalAmount * doctor.referral_percentage) / 100;

  const patients = (cases || []).map((caseItem) => {
    const patientData: any = Array.isArray(caseItem.patient) ? caseItem.patient[0] : caseItem.patient;
    return {
      caseNumber:  caseItem.case_number || "—",
      patientName: patientData?.name    || "Unknown",
      serviceType: caseItem.service_type,
      paymentMode: caseItem.payment_mode,
      amount:      caseItem.amount || 0,
      date:        caseItem.created_at,
    };
  });

  return {
    data: {
      doctor: {
        id:                 doctor.id,
        name:               doctor.doctor_name,
        hospitalName:       doctor.hospital_name,
        designation:        doctor.designation,
        referralPercentage: doctor.referral_percentage,
      },
      dateRange: {
        startDate: startDate || "Beginning",
        endDate:   endDate   || "Now",
      },
      patients,
      totalAmount,
      referralAmount,
      patientCount: patients.length,
    },
  };
};

export const exportReferralDoctorPDFService = async (
  supabase: SupabaseClient,
  userId: string,
  doctorId: string,
  startDate?: string,
  endDate?: string,
): Promise<ServiceResult<{ html: string; filename: string }>> => {
  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", userId)
    .single();

  if (!profile?.organization_id) {
    return { error: "Unable to resolve organization", status: 500 };
  }

  const { data: doctor } = await supabase
    .from("referral_doctors")
    .select("*")
    .eq("id", doctorId)
    .eq("organization_id", profile.organization_id)
    .single();

  if (!doctor) {
    return { error: "Referral doctor not found", status: 404 };
  }

  let casesQuery = supabase
    .from("cases")
    .select(`
      id,
      case_number,
      service_type,
      amount,
      created_at,
      patient:patients (name)
    `)
    .eq("organization_id", profile.organization_id)
    .eq("referred_by", doctor.doctor_name);

  if (startDate) casesQuery = casesQuery.gte("created_at", `${startDate}T00:00:00.000Z`);
  if (endDate)   casesQuery = casesQuery.lte("created_at", `${endDate}T23:59:59.999Z`);

  const { data: cases } = await casesQuery;

  const totalAmount    = (cases || []).reduce((sum, c) => sum + (c.amount || 0), 0);
  const referralAmount = (totalAmount * doctor.referral_percentage) / 100;

  const patients = (cases || []).map((caseItem, index) => {
    const patientData: any = Array.isArray(caseItem.patient) ? caseItem.patient[0] : caseItem.patient;
    return {
      index:       index + 1,
      caseNumber:  caseItem.case_number || "—",
      patientName: patientData?.name    || "Unknown",
      serviceType: caseItem.service_type,
      amount:      caseItem.amount || 0,
      date:        caseItem.created_at,
    };
  });

  const html = generateHtml("referral-doctor-report.hbs", {
    doctorName:         doctor.doctor_name,
    hospitalName:       doctor.hospital_name,
    designation:        doctor.designation,
    referralPercentage: doctor.referral_percentage,
    dateRange: {
      startDate: startDate || new Date(0).toISOString(),
      endDate:   endDate   || new Date().toISOString(),
    },
    patients,
    totalAmount,
    referralAmount,
  });

  return {
    data: {
      html,
      filename: `referral-${doctor.doctor_name.replace(/\s+/g, "-")}.html`,
    },
  };
};

export const exportReferralDashboardService = async (
  supabase: SupabaseClient,
  userId: string,
  format: string,
  startDate?: string,
  endDate?: string,
): Promise<ServiceResult<{ content: string | Buffer; contentType: string; filename: string }>> => {
  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", userId)
    .single();

  if (!profile?.organization_id) {
    return { error: "Unable to resolve organization", status: 500 };
  }

  const { data: doctors } = await supabase
    .from("referral_doctors")
    .select("*")
    .eq("organization_id", profile.organization_id);

  const doctorsWithStats = await Promise.all(
    (doctors || []).map(async (doctor) => {
      let casesQuery = supabase
        .from("cases")
        .select("amount", { count: "exact" })
        .eq("organization_id", profile.organization_id)
        .eq("referred_by", doctor.doctor_name);

      if (startDate) casesQuery = casesQuery.gte("created_at", `${startDate}T00:00:00.000Z`);
      if (endDate)   casesQuery = casesQuery.lte("created_at", `${endDate}T23:59:59.999Z`);

      const { data: cases, count } = await casesQuery;

      const collectionAmount = (cases || []).reduce((sum, c) => sum + (c.amount || 0), 0);
      const shareAmount      = (collectionAmount * doctor.referral_percentage) / 100;

      return {
        doctorName:      doctor.doctor_name,
        hospitalName:    doctor.hospital_name,
        patientCount:    count || 0,
        collectionAmount,
        sharePercentage: doctor.referral_percentage,
        shareAmount,
      };
    }),
  );

  doctorsWithStats.sort((a, b) => b.patientCount - a.patientCount);

  const totals = {
    totalPatients:   doctorsWithStats.reduce((sum, d) => sum + d.patientCount,     0),
    totalCollection: doctorsWithStats.reduce((sum, d) => sum + d.collectionAmount, 0),
    totalShare:      doctorsWithStats.reduce((sum, d) => sum + d.shareAmount,      0),
  };

  if (format === "xlsx") {
    const buffer = await generateReferralDashboardExcel(doctorsWithStats);

    return {
      data: {
        content:     buffer,
        contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        filename:    "referral-dashboard.xlsx",
      },
    };
  }

  const html = generateHtml("referral-dashboard.hbs", {
    doctors:   doctorsWithStats,
    dateRange: startDate && endDate ? { startDate, endDate } : null,
    totals,
  });

  return {
    data: {
      content:     html,
      contentType: "text/html; charset=utf-8",
      filename:    "referral-dashboard.html",
    },
  };
};

export const deleteReferralDoctorService = async (
  supabase: SupabaseClient,
  doctorId: string,
): Promise<ServiceResult<any>> => {
  const { data, error } = await supabase
    .from("referral_doctors")
    .delete()
    .eq("id", doctorId)
    .select("id, doctor_name")
    .single();

  if (error || !data) {
    console.error("deleteReferralDoctor error:", error);
    return { error: error?.message ?? "Unable to delete referral doctor", status: 500 };
  }

  return { data: { message: "Referral doctor deleted", doctor: data } };
};