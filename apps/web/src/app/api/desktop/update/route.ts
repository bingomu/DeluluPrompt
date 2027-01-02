import { NextResponse } from 'next/server';

const DEFAULT_VERSION = '2.3.5';
const DEFAULT_REPO = 'bingomu/DeluluPrompt';

type DesktopPlatform = 'mac' | 'win';

function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^v/i, '').split('-')[0] || '0.0.0';
}

function compareSemver(aRaw: string, bRaw: string): number {
  const a = normalizeVersion(aRaw).split('.').map((n) => Number.parseInt(n, 10) || 0);
  const b = normalizeVersion(bRaw).split('.').map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(a.length, b.length, 3);
  for (let i = 0; i < len; i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av > bv) return 1;
    if (av < bv) return -1;
  }
  return 0;
}

function resolvePlatform(request: Request, url: URL): DesktopPlatform {
  const explicit = (url.searchParams.get('platform') || '').trim().toLowerCase();
  if (explicit === 'win' || explicit === 'windows' || explicit === 'win32') {
    return 'win';
  }
  if (explicit === 'mac' || explicit === 'macos' || explicit === 'darwin') {
    return 'mac';
  }
  const client = (request.headers.get('x-delulu-client') || '').toLowerCase();
  const ua = (request.headers.get('user-agent') || '').toLowerCase();
  if (client.includes('win') || ua.includes('windows') || ua.includes('win64')) {
    return 'win';
  }
  return 'mac';
}

function pickPlatformAssetUrl(
  assets: Array<{ name?: string; browser_download_url?: string }> | undefined,
  platform: DesktopPlatform,
  fallbackUrl: string
): string {
  if (!assets || assets.length === 0) return fallbackUrl;
  if (platform === 'win') {
    const winAsset =
      assets.find((a) => (a.name || '').toLowerCase().endsWith('.exe')) ||
      assets.find((a) => {
        const n = (a.name || '').toLowerCase();
        return n.includes('win') && n.endsWith('.zip');
      });
    return winAsset?.browser_download_url || fallbackUrl;
  }
  const macAsset = assets.find((a) => (a.name || '').toLowerCase().endsWith('.dmg'));
  return macAsset?.browser_download_url || fallbackUrl;
}

function buildUpdateResponse(params: {
  latestVersion: string;
  currentVersion: string;
  platform: DesktopPlatform;
  downloadUrl: string;
  notes: string;
  publishedAt: string;
  source: 'env' | 'github' | 'default';
  cacheControl: string;
}) {
  const cleanLatest = normalizeVersion(params.latestVersion);
  const cleanCurrent = params.currentVersion
    ? normalizeVersion(params.currentVersion)
    : cleanLatest;
  const hasUpdate = Boolean(
    params.currentVersion && compareSemver(cleanLatest, cleanCurrent) > 0
  );

  return NextResponse.json(
    {
      hasUpdate,
      currentVersion: cleanCurrent,
      latestVersion: cleanLatest,
      // Kept for backwards compatibility with older callers
      version: cleanLatest,
      platform: params.platform,
      downloadUrl: params.downloadUrl,
      notes: params.notes,
      publishedAt: params.publishedAt,
      source: params.source,
    },
    {
      headers: {
        'Cache-Control': params.cacheControl,
      },
    }
  );
}

/**
 * Desktop Update Manifest Endpoint (macOS + Windows).
 * Priority:
 * 1. Explicit env vars (DELULU_DESKTOP_LATEST_VERSION / DELULU_DESKTOP_DOWNLOAD_URL[_WIN] / DELULU_DESKTOP_RELEASE_NOTES)
 * 2. Live GitHub Releases API for bingomu/DeluluPrompt (cached 5 min)
 * 3. Safe fallback to current version
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const currentVersion = (url.searchParams.get('current') || '').trim();
  const platform = resolvePlatform(request, url);
  const repo = process.env.DELULU_GITHUB_REPO?.trim() || DEFAULT_REPO;
  const releasesUrl = `https://github.com/${repo}/releases/latest`;

  const envVersion = process.env.DELULU_DESKTOP_LATEST_VERSION?.trim();
  const envUrl =
    platform === 'win'
      ? process.env.DELULU_DESKTOP_DOWNLOAD_URL_WIN?.trim() ||
        process.env.DELULU_DESKTOP_DOWNLOAD_URL?.trim()
      : process.env.DELULU_DESKTOP_DOWNLOAD_URL?.trim();
  const envNotes = process.env.DELULU_DESKTOP_RELEASE_NOTES?.trim();

  if (envVersion) {
    return buildUpdateResponse({
      latestVersion: envVersion,
      currentVersion,
      platform,
      downloadUrl: envUrl || releasesUrl,
      notes: envNotes || '体验优化与问题修复。',
      publishedAt: new Date().toISOString(),
      source: 'env',
      cacheControl: 'public, max-age=60, s-maxage=120',
    });
  }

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
        const fallbackUrl = data.html_url || releasesUrl;
        return buildUpdateResponse({
          latestVersion: tag,
          currentVersion,
          platform,
          downloadUrl: pickPlatformAssetUrl(data.assets, platform, fallbackUrl),
          notes:
            (data.body || '').trim().slice(0, 280) ||
            '新版本已发布，点击立即更新。',
          publishedAt: data.published_at || new Date().toISOString(),
          source: 'github',
          cacheControl: 'public, max-age=120, s-maxage=300',
        });
      }
    }
  } catch {
    // Offline or GitHub rate-limit fallback below
  }

  return buildUpdateResponse({
    latestVersion: DEFAULT_VERSION,
    currentVersion,
    platform,
    downloadUrl: releasesUrl,
    notes: '当前已是最新版本。',
    publishedAt: new Date().toISOString(),
    source: 'default',
    cacheControl: 'public, max-age=60',
  });
}
