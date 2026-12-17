# Civic report: workshop practice

Take a photo, let AI fill in the report, save it to your own database.

## Before the session
1. Install Node.js 22 or newer: https://nodejs.org
2. Create a free project at https://supabase.com (do this a day or two early).
3. Create a free Gemini API key at https://aistudio.google.com/api-keys (sign in with Google, press **Create API key**, copy it).

## Set up
Get the code, then go into the folder:

    git clone https://github.com/anla-124/civic-report-supabase
    cd civic-report-supabase

1. In Supabase, open **SQL Editor**, paste everything from `setup.sql`, press **Run**.
2. Make your settings file. Mac: `cp env.example .env` then `open -e .env`. Windows: `copy env.example .env` then `notepad .env`.
3. Fill in `.env`:

| Line | Where to find it |
|---|---|
| SUPABASE_URL | Supabase project: Connect button, "Project URL" |
| SUPABASE_SECRET_KEY | Project Settings, API Keys, "Secret key" (starts with sb_secret_) |
| AI_API_KEY | The key from https://aistudio.google.com/api-keys |
| AI_BASE_URL, AI_MODEL | Already filled in, leave as they are |

## Run
Open a terminal in this folder:

    node server.js

Open http://localhost:3000. Press Ctrl+C to stop. Restart after changing `.env`.

Stuck? Paste the error into Claude Code (never paste your keys).

## Rules
- Use test photos only. No faces, homes, number plates or client documents.
- Never share your `.env` file or put it on GitHub.

## Check your result
- [ ] The AI picked a sensible type and severity
- [ ] After pressing Gửi, the report shows under "Đã gửi"
- [ ] You can see the same row in Supabase, Table Editor, `reports`
