// Migration runner: runs the .sql files in ./migrations in filename order,
// and remembers which ones were already run (table: schema_migrations).
//
//   npm run migrate                 run the new files
//   npm run migrate -- --baseline   mark all files as done WITHOUT running them
//                                   (for a database that already has the tables)
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

const DIR = path.join(__dirname, 'migrations');

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is missing. Check your .env file.');

  const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort();
  if (files.length === 0) throw new Error('No .sql files found in the migrations folder.');

  const baseline = process.argv.includes('--baseline');

  // The connection is encrypted, but the server certificate is not verified.
  const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await client.connect();

  try {
    await client.query(`CREATE TABLE IF NOT EXISTS public.schema_migrations (
      filename text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now())`);
    // Hide this table from the website's public API.
    await client.query('ALTER TABLE public.schema_migrations ENABLE ROW LEVEL SECURITY');

    const { rows } = await client.query('SELECT filename FROM public.schema_migrations');
    const done = new Set(rows.map((r) => r.filename));

    for (const file of files) {
      if (done.has(file)) {
        console.log('skip      ', file);
        continue;
      }
      await client.query('BEGIN');
      try {
        if (!baseline) await client.query(fs.readFileSync(path.join(DIR, file), 'utf8'));
        await client.query('INSERT INTO public.schema_migrations (filename) VALUES ($1)', [file]);
        await client.query('COMMIT');
        console.log(baseline ? 'marked    ' : 'applied   ', file);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(file + ' failed: ' + err.message);
      }
    }
    console.log('Done.');
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
