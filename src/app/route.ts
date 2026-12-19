import { readFile } from 'node:fs/promises';
import path from 'node:path';

// Serve the tested single-file build verbatim. The Windows program never loads
// this route. Documents and tablet traces stay in the local browser profile.
export const dynamic = 'force-static';
export async function GET() {
  const html = await readFile(path.join(process.cwd(), 'release/editor.html'), 'utf8');
  return new Response(html, { headers: {
    'Content-Type': 'text/html; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
  }});
}
