# Hope, Inc. ERP: Student Setup

## What you need
- Node.js 20.6 or newer
- VS Code with the Live Server extension
- A free Supabase account

## 1. Create your database
1. In Supabase, create a **New project**. Save the database password.
2. Click **Connect** and copy the **Session pooler** connection string.

## 2. Add your connection string
1. In the `database` folder, copy `.env.example` and name the copy `.env`.
2. Paste your connection string and replace the password placeholder.
   If the password has symbols such as `@` or `#`, they must be URL-encoded (`@` is `%40`, `#` is `%23`).

Never upload `.env` to GitHub.

## 3. Run the migrations
Open a terminal in the `database` folder:

    npm install
    npm run migrate

You should see `applied` for each file, then `Done.`

**Already have the tables?** (for example, the original team database) Do not run them again. Use:

    npm run migrate -- --baseline

## 4. Connect the website
1. In Supabase, copy your **Project URL** and **publishable key**.
2. In `script.js`, replace `SUPABASE_URL` and `SUPABASE_ANON_KEY`.
   Never put the secret or `service_role` key there.
3. In **Authentication > URL Configuration**, add `http://localhost:3000/**` to Redirect URLs.

## 5. Run the website
Right-click `Index.html` and choose **Open with Live Server**.

## 6. First superadmin
Register on the website, then run this in the Supabase **SQL Editor** using your email:

    update public.profiles
    set role = 'superadmin', status = 'approved'
    where email = 'you@example.com';

## Common errors
| Error | Fix |
|---|---|
| `DATABASE_URL is missing` | Create the `.env` file (step 2). |
| `password authentication failed` | Check the password in `.env`. |
| `already exists` | The database already has the tables. See step 3. |
