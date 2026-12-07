const raw = {
  appUrl: process.env.APP_URL ?? "http://127.0.0.1:3000",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  whatsappToken: process.env.WHATSAPP_ACCESS_TOKEN ?? "",
  whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID ?? "",
  whatsappOtpTemplate: process.env.WHATSAPP_OTP_TEMPLATE ?? "authentication_code",
  whatsappOtpTemplateLang: process.env.WHATSAPP_OTP_TEMPLATE_LANG ?? "fr",
  whatsappGraphVersion: process.env.WHATSAPP_GRAPH_VERSION ?? "v23.0",
  sendSmsHookSecret: process.env.SEND_SMS_HOOK_SECRET ?? "",
  yabetooKey: process.env.YABETOO_SECRET_KEY ?? "",
  yabetooBase: (process.env.YABETOO_BASE_URL ?? "https://pay.sandbox.yabetoopay.com").replace(/\/+$/, ""),
  yabetooWebhookSecret: process.env.YABETOO_WEBHOOK_SECRET ?? "",
  yabetooCountry: (process.env.YABETOO_COUNTRY ?? "cg").toLowerCase(),
  demoSecret: process.env.DEMO_SESSION_SECRET ?? "boula-dev-secret",
  cronSecret: process.env.CRON_SECRET ?? "",
  currency: (process.env.CURRENCY ?? "XAF").toUpperCase(),
  minDeposit: Math.max(100, Number(process.env.MIN_DEPOSIT ?? 500) || 500),
  minWithdrawal: Math.max(500, Number(process.env.MIN_WITHDRAWAL ?? 1000) || 1000),
};

export const env = raw;

/** Supabase est considéré configuré quand les trois clés sont présentes. */
export const supabaseConfigured = Boolean(
  raw.supabaseUrl && raw.supabaseAnonKey && raw.supabaseServiceKey,
);

/** True quand le wallet parle réellement à Yabetoo Pay. */
export const yabetooConfigured = Boolean(raw.yabetooKey);

/** Mode démo : aucune base Supabase, données en mémoire. */
export const demoMode = !supabaseConfigured;

export const isProduction = process.env.NODE_ENV === "production";
