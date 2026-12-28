import { NextResponse } from 'next/server';

export const runtime = 'edge';

const DEFAULT_VERSION = '2.3.0';
const DEFAULT_REPO = 'bingomu/DeluluPrompt';

/**
 * Desktop Update Manifest Endpoint (Orca / Magpie style).
 * Priority:
 * 1. Explicit env vars (DELULU_DESKTOP_LATEST_VERSION / DELULU_DESKTOP_DOWNLOAD_URL / DELULU_DESKTOP_RELEASE_NOTES)
 * 2. Live GitHub Releases API for bingomu/DeluluPrompt (cached 5 min)
 * 3. Safe fallback to current version
 */
export async function GET() {
  const envVersion = process.env.DELULU_DESKTOP_LATEST_VERSION?.trim();
  const envUrl = process.env.DELULU_DESKTOP_DOWNLOAD_URL?.trim();
  const envNotes = process.env.DELULU_DESKTOP_RELEASE_NOTES?.trim();

  if (envVersion) {
    return NextResponse.json(
      {
        version: envVersion.replace(/^v/i, ''),
        downloadUrl:
          envUrl || `https://github.com/${DEFAULT_REPO}/releases/latest`,
        notes: envNotes || '体验优化与问题修复。',
        publishedAt: new Date().toISOString(),
        source: 'env',
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=60, s-maxage=120',
        },
      }
    );
  }

  // Optional live GitHub Releases lookup when deployed publicly
  const repo = process.env.DELULU_GITHUB_REPO?.trim() || DEFAULT_REPO;
  try {
    const ghRes = await fetch(
      `https://api.github.com/repos/${repo}/releases/latest`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'DeluluPrompt-Updater',
        },
        next: { revalidate: 300 },
      }
    );
    if (ghRes.ok) {
      const data = (await ghRes.json()) as {
        tag_name?: string;
        html_url?: string;
        body?: string;
        published_at?: string;
        assets?: Array<{ name?: string; browser_download_url?: string }>;
      };
      const tag = (data.tag_name || '').replace(/^v/i, '').trim();
      if (tag) {
        const dmgAsset = data.assets?.find((a) =>
          (a.name || '').toLowerCase().endsWith('.dmg')
        );
        return NextResponse.json(
          {
            version: tag,
            downloadUrl:
              dmgAsset?.browser_download_url ||
              data.html_url ||
              `https://github.com/${repo}/releases/latest`,
            notes: (data.body || '').trim().slice(0, 280) || '新版本已发布，点击立即更新。',
            publishedAt: data.published_at || new Date().toISOString(),
            source: 'github',
          },
          {
            headers: {
              'Cache-Control': 'public, max-age=120, s-maxage=300',
            },
          }
        );
      }
    }
  } catch {
    // Offline or private repo fallback below
  }

  return NextResponse.json(
    {
      version: DEFAULT_VERSION,
      downloadUrl: `https://github.com/${repo}/releases/latest`,
      notes: '当前已是最新版本。',
      publishedAt: new Date().toISOString(),
      source: 'default',
    },
    {
      headers: {
        'Cache-Control': 'public, max-age=60',
      },
    }
  );
}
