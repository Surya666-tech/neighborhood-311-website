# Neighborhood 311 website

What's here:
- **The public website** for residents: a report form with photos, the 12 languages, a 911 banner, and "Your reports", where residents read the coordinator's messages and reply.
- **The coordinator inbox and dashboard,** behind an email sign-in.
- **The intake agent,** which runs on the server with the approved v0.10 instructions and real tools:
  - Boston address and place lookup
  - the city's open 311 cases, refreshed daily
  - the group's own tracker
  - automatic photo cropping and blurring

Everything runs on free plans: Vercel (the website), Supabase (sign-in, database, photo storage) and Gemini's free API tier (the agent).

**Before real residents use it:** on Gemini's free tier, Google may use what's sent and people at Google may read it. Use made-up test reports until you switch on Gemini's paid tier.

## Set it up (about 30 minutes, once)

You'll make three free accounts and copy 6 values into Vercel. Keep the values in a note while you go. Never post them anywhere.

### 1. Gemini API key

1. Go to aistudio.google.com and sign in with a Google account.
2. Click **Get API key**, then **Create API key**. Copy it. This is `GEMINI_API_KEY`.

### 2. Supabase: database, sign-in and photo storage

1. Go to supabase.com, sign up (free), and click **New project**. Name it `neighborhood-311`, pick a strong database password (save it), choose the region **East US**, and click **Create**.
2. When it's ready, open **SQL Editor → New query**. Paste everything from `supabase/schema.sql` and click **Run**. It should say "Success".
3. Open **Project Settings → API** (it may be called **API Keys**) and copy:
   - the **Project URL**: this is `SUPABASE_URL`
   - the **anon / public** key: this is `SUPABASE_ANON_KEY`
   - the **service_role / secret** key: this is `SUPABASE_SERVICE_ROLE_KEY`. **Keep it secret.** It can read everything.

### 3. GitHub: put the website's code online

1. On github.com, click **New repository**. Name it `neighborhood-311-website`, choose **Private**, tick "Add a README file", and click **Create**.
2. Click **Add file → Upload files**. From this `website` folder, drag in everything **except** `node_modules` and `.env.local`:
   - the folders `api`, `lib`, `public`, `supabase`, `dev` and `scripts` (drag the folders themselves, so GitHub keeps them as folders)
   - the files `package.json`, `package-lock.json`, `vercel.json`, `.gitignore` and this `README.md`

   Then click **Commit changes**.

### 4. Vercel: the website itself

1. Go to vercel.com and sign up with your GitHub account (the free Hobby plan).
2. Click **Add New… → Project**, find `neighborhood-311-website`, and click **Import**.
3. Open **Environment Variables** and add each of these:

| Name | Value |
|---|---|
| `GEMINI_API_KEY` | from step 1 |
| `SUPABASE_URL` | from step 2 |
| `SUPABASE_ANON_KEY` | from step 2 |
| `SUPABASE_SERVICE_ROLE_KEY` | from step 2 |
| `COORDINATOR_EMAILS` | the coordinators' emails, separated by commas |
| `CRON_SECRET` | any long random text, like 40 letters and numbers |

   Optional settings:
   - `GEMINI_MODEL`: the model to use. The default is `gemini-flash-latest`; you can pick another from AI Studio's model list.
   - `DAILY_AGENT_RUNS`: agent runs per day for the whole site (default 100).
   - `REPORTS_PER_VISITOR`: reports per visitor per day (default 10).
4. Click **Deploy**. When it's done, copy your website's address, like `https://neighborhood-311-website.vercel.app`.

### 5. Connect the sign-in to your website

1. In Supabase, open **Authentication → URL Configuration**.
2. Set **Site URL** to your Vercel address, and add the same address under **Redirect URLs**. Click **Save**.

### 6. Try it

1. Open your website and send a made-up report, like "Pothole at 1500 Dorchester Ave".
2. Click **Coordinator**, enter a coordinator email, and open the sign-in link from that email **on the same device**.
3. Within a minute the report shows the agent's result. Send it a message using **Resident page**. Then go back to the Resident tab: the message is under "Your reports".

## Good to know

- **The city's 311 data** refreshes every morning on its own (`vercel.json` → `crons`). The **Refresh city 311 data** button refreshes it right away.
- **Changing the instructions or the reference sheet:** edit the files in the main project folder, then run `npm run sync` in this folder. Upload the changed `lib/docs.json` to GitHub, and Vercel redeploys automatically.
- **Free-plan limits:**
  - Gemini's free tier allows only a limited number of requests a day. If you see "Gemini's daily free limit was reached", wait until the next day or switch on billing.
  - Supabase's free sign-in emails are limited to a few per hour, which is enough for a few coordinators.
  - A free Supabase project pauses after a week with no visits. Open the Supabase dashboard to wake it up.
- **Privacy:** the original photo is kept only until the agent finishes; then only the cropped and blurred copy is kept. Residents can see only their own reports, through their private link. Contacts and photos are visible only to signed-in coordinators on the `COORDINATOR_EMAILS` list.

## For developers

- `npm install`, then `npm test`: an end-to-end test with a stand-in for Gemini and an in-memory database.
- `npm run dev`: the website on http://localhost:8766, with a "Sign in (local test)" button. It uses the stand-in for Gemini, unless `.env.local` has `GEMINI_API_KEY=...`, in which case it calls the real Gemini.
- Files:
  - `api/main.js`: every server action
  - `lib/agent.js`: the prompt, the tools and the loop
  - `lib/gemini.js`: the model call
  - `lib/photo.js`: the blur
  - `lib/city311.js`: the 311 data
  - `lib/store.js`: Supabase or memory
  - `public/`: the page
