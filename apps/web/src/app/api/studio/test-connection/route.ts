import { NextResponse } from 'next/server';

function isLocalAuthorized(req: Request): boolean {
  const host = req.headers.get('host') || '';
  if (
    process.env.NODE_ENV !== 'production' &&
    (host.startsWith('localhost') || host.startsWith('127.0.0.1'))
  ) {
    return true;
  }
  const secret = process.env.STUDIO_ADMIN_SECRET;
  if (secret && req.headers.get('x-studio-secret') === secret) {
    return true;
  }
  return false;
}

export async function POST(req: Request) {
  if (!isLocalAuthorized(req)) {
    return NextResponse.json(
      { ok: false, error: '仅限本地开发环境或已授权管理员访问' },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      apiKey?: string;
      baseUrl?: string;
      model?: string;
    };

    const apiKey = (body.apiKey || '').trim();
    const baseUrl = (body.baseUrl || 'https://api.deepseek.com/v1')
      .trim()
      .replace(/\/$/, '');
    const model = (body.model || 'deepseek-chat').trim();

    if (!apiKey) {
      return NextResponse.json(
        { ok: false, error: '请先填入 API Key' },
        { status: 400 }
      );
    }

    const start = Date.now();
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        max_tokens: 4,
        messages: [{ role: 'user', content: 'hi' }],
      }),
    });

    const latencyMs = Date.now() - start;

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      let detail = `HTTP ${res.status}`;
      try {
        const parsed = JSON.parse(errText) as { error?: { message?: string } };
        if (parsed.error?.message) detail = `${detail}: ${parsed.error.message}`;
      } catch {
        if (errText) detail = `${detail}: ${errText.slice(0, 120)}`;
      }
      return NextResponse.json({ ok: false, error: detail, latencyMs });
    }

    return NextResponse.json({
      ok: true,
      latencyMs,
      model,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : '连接超时或地址无效',
      },
      { status: 500 }
    );
  }
}
