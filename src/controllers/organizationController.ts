import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabase } from "../db";
import { organizationPricingSchema } from "../schemas/organization";

type AppContext = Context<AppBindings>;

function validationErrorResponse(c: AppContext, error: any) {
  const errors = error.flatten().fieldErrors;
  return c.json(
    {
      error: "Validation failed",
      details: errors,
    },
    400,
  );
}

async function getOrganizationId(c: AppContext, supabase = getSupabase(c.env)) {
  const user = c.get("user");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", user.id)
    .single();

  if (error || !profile?.organization_id) {
    console.error("organizationController: profile/org lookup error", error);
    return {
      organizationId: null as string | null,
      errorResponse: c.json(
        { error: error?.message ?? "Unable to resolve organization" },
        500,
      ),
    };
  }

  return { organizationId: profile.organization_id as string, errorResponse: null };
}

export const getOrganizationPricingHandler = async (c: AppContext) => {
  try {
    const supabase = getSupabase(c.env);
    const { organizationId, errorResponse } = await getOrganizationId(c, supabase);

    if (errorResponse) {
      return errorResponse;
    }

    const { data, error } = await supabase
      .from("organization_settings")
      .select("xray_price, ct_price, mri_price, ultrasound_price")
      .eq("organization_id", organizationId)
      .single();

    if (error) {
      // If no row yet, just return nulls so UI can prompt admin to set them.
      if (error.code === "PGRST116") {
        return c.json({
          xrayPrice: null,
          ctPrice: null,
          mriPrice: null,
          ultrasoundPrice: null,
        });
      }

      console.error("getOrganizationPricing: query error", error);
      return c.json(
        { error: error.message ?? "Unable to fetch organization pricing" },
        500,
      );
    }

    return c.json({
      xrayPrice: data?.xray_price ?? null,
      ctPrice: data?.ct_price ?? null,
      mriPrice: data?.mri_price ?? null,
      ultrasoundPrice: data?.ultrasound_price ?? null,
    });
  } catch (err) {
    console.error("getOrganizationPricing handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const upsertOrganizationPricingHandler = async (c: AppContext) => {
  try {
    const supabase = getSupabase(c.env);
    const { organizationId, errorResponse } = await getOrganizationId(c, supabase);

    if (errorResponse) {
      return errorResponse;
    }

    const json = await c.req.json().catch(() => ({}));
    const parsed = organizationPricingSchema.safeParse(json);

    if (!parsed.success) {
      return validationErrorResponse(c, parsed.error);
    }

    const { xrayPrice, ctPrice, mriPrice, ultrasoundPrice } = parsed.data;

    // Upsert pricing row for this organization.
    const { data, error } = await supabase
      .from("organization_settings")
      .upsert(
        {
          organization_id: organizationId,
          xray_price: xrayPrice,
          ct_price: ctPrice,
          mri_price: mriPrice,
          ultrasound_price: ultrasoundPrice,
        },
        { onConflict: "organization_id" },
      )
      .select("organization_id, xray_price, ct_price, mri_price, ultrasound_price")
      .single();

    if (error || !data) {
      console.error("upsertOrganizationPricing: upsert error", error);
      return c.json(
        { error: error?.message ?? "Unable to save organization pricing" },
        500,
      );
    }

    return c.json(
      {
        message: "Organization pricing updated successfully",
        pricing: {
          xrayPrice: data.xray_price,
          ctPrice: data.ct_price,
          mriPrice: data.mri_price,
          ultrasoundPrice: data.ultrasound_price,
        },
      },
      200,
    );
  } catch (err) {
    console.error("upsertOrganizationPricing handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

