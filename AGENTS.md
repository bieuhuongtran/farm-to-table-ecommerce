# Repository Guidelines

## Project Structure

The root README and `docs/` contain the project brief, team assignments, and integration notes. Khoa's traceability and analytics module is in `khoa/`: Flask API (`app.py`), MySQL schema (`schema.mysql.sql`), templates, static dashboard assets, and source-backed catalog snapshot (`data/ocop_sonla_public.csv`). Keep secrets in an untracked `khoa/.env`; `.env.example` contains placeholders only.

## Setup and Development

Run these commands from `khoa/` on Windows PowerShell:

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
python app.py
```

MySQL is the default. Create the target database first, then configure its connection in `.env`; the app creates only the `khoa_*` tables on first request. For isolated local development only, set `DB_ENGINE=sqlite` and `DATABASE_PATH=data/local.sqlite3`. Never point development at a managed database without its owner’s schema and access rules.

## Style and Data Rules

Use four spaces in Python, descriptive `snake_case` names, parameterized SQL, and small Flask route helpers. Keep dashboard JavaScript readable and escape user supplied text before inserting HTML. Preserve the `khoa_` table prefix and MySQL `utf8mb4`/InnoDB settings. Do not create product, batch, order, event, or incident history to fill gaps. Keep source URL and extraction date with imported records; leave unsupported fields empty. An OCOP listing alone is not proof of organic certification.

## Verification

Before handoff, run `python -m py_compile app.py`, `node --check static/dashboard.js`, and `git diff --check`. Smoke-test `/api/health`, catalog, batches, dashboard, and invalid QR behavior against a disposable SQLite database. MySQL deployment is only verified after testing against an authorized MySQL instance; do not claim it works based only on SQLite.

## Commits and Reviews

Recent history uses short conventional subjects such as `feat: ...`, `fix: ...`, and `docs: ...`. Keep commits focused. In pull requests, describe behavior and schema changes, list verification results, disclose missing data or integrations, and include screenshots for dashboard or trace-page changes.
