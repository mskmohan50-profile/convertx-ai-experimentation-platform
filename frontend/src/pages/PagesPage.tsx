import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  DataBoundary,
  Input,
  Modal,
  PageHeader,
} from '@/components/ui';
import { PagePreview } from '@/components/pages/PagePreview';
import { apiGet, apiPost } from '@/lib/api';
import { formatDate, slugify } from '@/lib/format';
import { useApiResource } from '@/lib/useApiResource';
import type { LandingPage } from '@/types';

export function PagesPage() {
  const resource = useApiResource<LandingPage[]>(() => apiGet<LandingPage[]>('/pages'), []);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [realPage, setRealPage] = useState<LandingPage | null>(null);

  async function createPage() {
    setBusy(true);
    setError(null);
    try {
      await apiPost('/pages', {
        name,
        slug: slug || slugify(name),
        headline: 'Your headline goes here',
        description: 'Describe the outcome your visitors care about.',
        cta_text: 'Get started',
      });
      setOpen(false);
      setName('');
      setSlug('');
      resource.reload();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not create the page.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Content"
        title="Landing pages"
        description="Draft, version, and turn your pages into measurable experiments."
        actions={<Button onClick={() => setOpen(true)}>New page</Button>}
      />

      <DataBoundary
        state={resource}
        loadingLabel="Loading landing pages…"
        emptyTitle="No landing pages yet"
        emptyMessage="Create a page to start drafting variants and experiments."
        emptyAction={<Button onClick={() => setOpen(true)}>Create a page</Button>}
      >
        {(pages) => (
          <div className="grid gap-6 lg:grid-cols-2">
            {pages.map((page) => (
              <Card key={page.id} className="flex flex-col">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-semibold text-white">{page.name}</h2>
                    <p className="mt-1 text-xs text-slate-400">/p/{page.slug} · updated {formatDate(page.updated_at ?? page.created_at)}</p>
                  </div>
                  <Badge tone={page.status === 'published' ? 'green' : 'neutral'}>{page.status ?? 'draft'}</Badge>
                </div>
                <div className="mt-5">
                  <PagePreview
                    variant={{
                      headline: page.headline ?? '',
                      description: page.description ?? '',
                      cta_text: page.cta_text ?? '',
                      image_url: page.image_url ?? '',
                    }}
                    theme={page.theme}
                    className="rounded-2xl"
                  />
                </div>
                <div className="mt-5 flex flex-wrap justify-end gap-3">
                  <Button variant="secondary" size="sm" onClick={() => setRealPage(page)}>
                    Show real page
                  </Button>
                  <Link to={`/p/${page.slug}`} target="_blank" rel="noreferrer">
                    <Button variant="ghost" size="sm">Open new tab</Button>
                  </Link>
                  <Link to={`/pages/${page.id}/edit`}>
                    <Button size="sm">Edit & version</Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </DataBoundary>

      <Modal
        open={Boolean(realPage)}
        onClose={() => setRealPage(null)}
        title={realPage ? `Real page: ${realPage.name}` : 'Real page'}
        className="max-w-6xl"
      >
        {realPage && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-300">
                Live public URL: <code className="rounded bg-white/[0.08] px-2 py-1 text-violet-200">/p/{realPage.slug}</code>
              </p>
              <Link to={`/p/${realPage.slug}`} target="_blank" rel="noreferrer">
                <Button size="sm" variant="ghost">Open in new tab ↗</Button>
              </Link>
            </div>
            <iframe
              title={`Real landing page: ${realPage.name}`}
              src={`/p/${realPage.slug}`}
              className="h-[70vh] w-full rounded-xl border border-white/10 bg-navy-950"
              loading="lazy"
            />
          </div>
        )}
      </Modal>

      <Modal open={open} onClose={() => setOpen(false)} title="Create a landing page">
        <div className="space-y-5">
          {error && <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</p>}
          <Input label="Page name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Signup page v2" />
          <Input
            label="Slug"
            value={slug}
            onChange={(event) => setSlug(slugify(event.target.value))}
            placeholder="signup-page-v2"
            hint="Public URL will be /p/<slug>"
          />
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={createPage} loading={busy} disabled={!name.trim()}>Create page</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
