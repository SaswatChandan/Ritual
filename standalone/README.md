# Ritual for Vercel

Use Register for email and password access. Existing team members can use Email link and then set a password. Production uses unverified signup. Addresses cannot prove identity, and friends cannot rely on email recovery. Use a custom SMTP provider and verified signup before a wider release. It has its own database and does not import existing habits automatically.

1. Apply schema.sql, headings.sql and covers.sql once to a new Supabase project. Enable email sign-in.
2. Import the repository into Vercel with standalone as the root directory and Vite as the framework.
3. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to the project URL and publishable key. Never use service role or secret keys in browser code.
4. Set the Supabase Auth site URL to the exact production origin. Allow the same redirect URL. For development allow http://localhost:5173 and use npm ci followed by npm run dev with the same settings in .env.local.
5. Sign in on each device with the same email. Open each link on the device requesting it. Verify a completion survives a refresh and is visible on the other device.
