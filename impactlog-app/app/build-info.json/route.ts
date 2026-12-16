export const dynamic = "force-static";

// GITHUB_SHA is set by GitHub Actions; the client polls this file to know when a commit is live.
export function GET() {
  return Response.json({ sha: process.env.GITHUB_SHA ?? null });
}
