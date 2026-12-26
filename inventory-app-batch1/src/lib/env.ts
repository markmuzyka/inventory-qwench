import 'server-only';

// Reads a required environment variable. The error message tells the
// administrator exactly which one is missing.
function need(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value.trim();
}

export const env = {
  supabaseUrl: () => need('SUPABASE_URL'),
  serviceRoleKey: () => need('SUPABASE_SERVICE_ROLE_KEY'),
  employeeCodeHash: () => need('EMPLOYEE_ACCESS_CODE_HASH'),
  adminCodeHash: () => need('ADMIN_CODE_HASH'),
  // Optional: without it there is simply no test profile.
  testCodeHash: () => process.env.TEST_ACCESS_CODE_HASH?.trim() || null,
  // Optional: without it there are no Telegram reminders.
  telegramBotToken: () => process.env.TELEGRAM_BOT_TOKEN?.trim() || null,
};
