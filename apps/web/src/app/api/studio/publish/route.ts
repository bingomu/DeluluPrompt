import { NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { LibraryCategory, LibraryTemplate } from '@/data/libraryData';

type ConcreteCategory = Exclude<LibraryCategory, 'all'>;

const VALID_CATEGORIES = new Set<ConcreteCategory>([
  'skill',
  'design',
  'writing',
  'code',
  'product',
  'career',
  'bot',
]);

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
      { error: 'Studio Publish API is restricted to localhost.' },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as {
      templates?: LibraryTemplate[];
      deleteId?: string;
      category?: ConcreteCategory;
    };

    const promptsDir = path.join(process.cwd(), 'src/data/prompts');

    // Optional single-item delete
    if (body.deleteId && body.category && VALID_CATEGORIES.has(body.category)) {
      const filePath = path.join(promptsDir, `${body.category}.json`);
      const raw = await fs.readFile(filePath, 'utf8');
      const list = JSON.parse(raw) as LibraryTemplate[];
      const next = list.filter((t) => t.id !== body.deleteId);
      await fs.writeFile(filePath, JSON.stringify(next, null, 2) + '\n', 'utf8');
      return NextResponse.json({
        ok: true,
        removed: list.length - next.length,
        category: body.category,
        totalInCategory: next.length,
      });
    }

    const incoming = body.templates || [];
    if (!Array.isArray(incoming) || incoming.length === 0) {
      return NextResponse.json({ error: '没有可上架的模板' }, { status: 400 });
    }

    const now = Date.now();
    const grouped = new Map<ConcreteCategory, LibraryTemplate[]>();
    for (const tpl of incoming) {
      if (!VALID_CATEGORIES.has(tpl.category)) continue;
      if (!tpl.id || !tpl.title || !tpl.fullPrompt) continue;
      const arr = grouped.get(tpl.category) || [];
      arr.push({
        ...tpl,
        publishedAt: tpl.publishedAt || now,
      });
      grouped.set(tpl.category, arr);
    }

    let addedCount = 0;
    const updatedFiles: string[] = [];

    for (const [cat, batch] of grouped.entries()) {
      const filePath = path.join(promptsDir, `${cat}.json`);
      let existing: LibraryTemplate[] = [];
      try {
        existing = JSON.parse(
          await fs.readFile(filePath, 'utf8')
        ) as LibraryTemplate[];
      } catch {
        existing = [];
      }

      const existingIds = new Set(existing.map((t) => t.id));
      const dedupedNew = batch.filter((t) => !existingIds.has(t.id));
      const merged = [...dedupedNew, ...existing];
      await fs.writeFile(
        filePath,
        JSON.stringify(merged, null, 2) + '\n',
        'utf8'
      );
      addedCount += dedupedNew.length;
      updatedFiles.push(`src/data/prompts/${cat}.json`);
    }

    return NextResponse.json({
      ok: true,
      addedCount,
      updatedFiles,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '入库失败' },
      { status: 500 }
    );
  }
}
