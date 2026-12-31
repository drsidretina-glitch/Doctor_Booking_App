// Gives an existing Supabase login access to the staff page.
// Usage: npm run staff:add -- person@example.com "Their Name"
import { createClient } from "@supabase/supabase-js";

async function addStaff(email, name) {
  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) throw new Error("Set SUPABASE_URL and SUPABASE_SECRET_KEY in .env first.");
  if (!email || !name) throw new Error('Usage: npm run staff:add -- person@example.com "Their Name"');
  const db = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

  let user;
  for (let page = 1; !user; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    user = data.users.find((item) => item.email?.toLowerCase() === email.toLowerCase());
    if (!user && data.users.length < 200) {
      throw new Error(`No Supabase login for ${email}. Create it first under Authentication > Users.`);
    }
  }

  const { error } = await db.from("staff").upsert({ id: user.id, name });
  if (error) throw error;
  console.log(`${name} (${email}) can now sign in at /staff.`);
}

try {
  await addStaff(process.argv[2]?.trim(), process.argv[3]?.trim());
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
