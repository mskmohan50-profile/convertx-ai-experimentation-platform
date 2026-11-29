import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { PagePreview } from '@/components/pages/PagePreview';
import { ImageLibraryModal } from '@/components/images/ImageLibraryModal';
import {
  Alert,
  Badge,
  Button,
  Card,
  DataBoundary,
  Input,
  PageHeader,
  SectionHeading,
  SegmentedControl,
  Select,
  Textarea,
} from '@/components/ui';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import { useApiResource } from '@/lib/useApiResource';
import {
  DEFAULT_LANDING_PAGE_THEME,
  type AiGenerateResponse,
  type AiSuggestion,
  type LandingPage,
  type LandingPageTheme,
  type PageVariant,
} from '@/types';

interface Draft {
  name: string;
  slug: string;
  headline: string;
  description: string;
  cta_text: string;
  image_url: string;
  theme: LandingPageTheme;
}

const emptyDraft: Draft = {
  name: 'Untitled landing page',
  slug: '',
  headline: 'A headline that makes the value obvious',
  description: 'Describe the transformation your visitors get in one clear sentence.',
  cta_text: 'Get started',
  image_url: '',
  theme: DEFAULT_LANDING_PAGE_THEME,
};

type SuggestionKind = 'headline' | 'description' | 'cta' | 'full';

function Builder({
  page,
  isNew,
  onChanged,
}: {
  page: LandingPage | null;
  isNew: boolean;
  onChanged?: () => void;
}) {
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Draft>(() => ({
    name: page?.name ?? emptyDraft.name,
    slug: page?.slug ?? emptyDraft.slug,
    headline: page?.headline ?? emptyDraft.headline,
    description: page?.description ?? emptyDraft.description,
    cta_text: page?.cta_text ?? emptyDraft.cta_text,
    image_url: page?.image_url ?? emptyDraft.image_url,
    theme: { ...DEFAULT_LANDING_PAGE_THEME, ...page?.theme },
  }));
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [prompt, setPrompt] = useState('');
  const [kind, setKind] = useState<SuggestionKind>('full');
  const [suggestions, setSuggestions] = useState<AiSuggestion[]>([]);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [mocked, setMocked] = useState(false);

  const [variantForm, setVariantForm] = useState({ key: 'treatment', headline: '', description: '', cta_text: '', image_url: '' });
  const [variantError, setVariantError] = useState<string | null>(null);
  const [variantBusy, setVariantBusy] = useState(false);
  const [imageLibraryTarget, setImageLibraryTarget] = useState<'hero' | 'variant' | null>(null);

  function update(field: keyof Draft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function updateTheme<K extends keyof LandingPageTheme>(field: K, value: LandingPageTheme[K]) {
    setDraft((current) => ({ ...current, theme: { ...current.theme, [field]: value } }));
  }

  async function saveDraft(nextDraft: Draft = draft) {
    setSaving(true);
    setSaveError(null);
    try {
      if (isNew || !page) {
        const created = await apiPost<LandingPage>('/pages', nextDraft);
        navigate(`/pages/${created.id}/edit`, { replace: true });
      } else {
        // PATCH records a new immutable version on the backend.
        await apiPatch(`/pages/${page.id}`, nextDraft);
        onChanged?.();
      }
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save this version.');
      throw error;
    } finally {
      setSaving(false);
    }
  }

  async function generate() {
    setAiBusy(true);
    setAiError(null);
    try {
      const response = await apiPost<AiGenerateResponse>('/ai/generate', {
        prompt,
        page_id: isNew ? undefined : page?.id,
        kind,
      });
      setSuggestions(response.suggestions ?? []);
      setMocked(Boolean(response.mocked));
    } catch (error) {
      setAiError(error instanceof Error ? error.message : 'Generation failed.');
    } finally {
      setAiBusy(false);
    }
  }

  function applySuggestion(suggestion: AiSuggestion) {
    setDraft((current) => ({
      ...current,
      headline: suggestion.headline || current.headline,
      description: suggestion.description || current.description,
      cta_text: suggestion.cta_text || current.cta_text,
      image_url: suggestion.image_url || current.image_url,
    }));
  }

  async function addVariant() {
    if (!page) return;
    setVariantBusy(true);
    setVariantError(null);
    try {
      await apiPost(`/pages/${page.id}/variants`, variantForm);
      setVariantForm((current) => ({ ...current, key: `${current.key}-copy`, headline: '' }));
      onChanged?.();
    } catch (error) {
      setVariantError(error instanceof Error ? error.message : 'Could not add the variant.');
    } finally {
      setVariantBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow={isNew ? 'New landing page' : 'Page builder'}
        title={isNew ? 'Draft a new page' : draft.name}
        description="Edit the draft, generate ideas, then save an explicit version when you are happy with it."
        actions={
          <>
            {!isNew && page?.versions && page.versions.length > 0 && (
              <Badge tone="violet">{page.versions.length} versions</Badge>
            )}
            <Button onClick={() => void saveDraft().catch(() => undefined)} loading={saving}>Save as new version</Button>
          </>
        }
      />

      {saveError && <div className="mb-6"><Alert tone="red" title="Save failed">{saveError}</Alert></div>}

      <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
        <div className="space-y-6">
          <Card>
            <SectionHeading title="Page content" description="These fields become the control variant." />
            <div className="space-y-4">
              <Input label="Internal name" value={draft.name} onChange={(event) => update('name', event.target.value)} />
              {isNew && (
                <Input label="Slug" value={draft.slug} onChange={(event) => update('slug', event.target.value)} hint="Public URL will be /p/<slug>" />
              )}
              <Input label="Headline" value={draft.headline} onChange={(event) => update('headline', event.target.value)} />
              <Textarea label="Description" value={draft.description} onChange={(event) => update('description', event.target.value)} />
              <Input label="CTA text" value={draft.cta_text} onChange={(event) => update('cta_text', event.target.value)} />
              <div className="space-y-2">
                <label className="block text-sm font-medium text-slate-200">Hero image</label>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setImageLibraryTarget('hero')}>
                    {draft.image_url ? 'Replace image' : 'Choose image'}
                  </Button>
                  {draft.image_url && (
                    <Button size="sm" variant="ghost" onClick={() => update('image_url', '')}>
                      Remove image
                    </Button>
                  )}
                </div>
                <Input
                  label="Image URL"
                  type="url"
                  value={draft.image_url}
                  onChange={(event) => update('image_url', event.target.value)}
                  placeholder="https://..."
                  hint="Choose from the real image library, upload your own, or paste a URL."
                />
              </div>
            </div>
          </Card>

          <Card>
            <SectionHeading
              title="Real-time style"
              description="Colors and layout update the preview instantly and are saved with the next version. Public pages use this theme."
              action={
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setDraft((current) => ({ ...current, theme: DEFAULT_LANDING_PAGE_THEME }))}
                >
                  Reset
                </Button>
              }
            />
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Input
                  label="Main accent"
                  type="color"
                  value={draft.theme.accent_color}
                  onChange={(event) => updateTheme('accent_color', event.target.value)}
                />
                <Input
                  label="Second accent"
                  type="color"
                  value={draft.theme.accent_secondary_color}
                  onChange={(event) => updateTheme('accent_secondary_color', event.target.value)}
                />
                <Input
                  label="Background"
                  type="color"
                  value={draft.theme.background_color}
                  onChange={(event) => updateTheme('background_color', event.target.value)}
                />
                <Input
                  label="Text color"
                  type="color"
                  value={draft.theme.text_color}
                  onChange={(event) => updateTheme('text_color', event.target.value)}
                />
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <p className="mb-2 text-sm font-medium text-slate-200">Layout</p>
                  <SegmentedControl
                    label="Page layout"
                    value={draft.theme.layout}
                    onChange={(value) => updateTheme('layout', value)}
                    options={[
                      { value: 'split', label: 'Split hero' },
                      { value: 'centered', label: 'Centered' },
                    ]}
                  />
                </div>
                {draft.theme.layout === 'split' && (
                  <div>
                    <p className="mb-2 text-sm font-medium text-slate-200">Image position</p>
                    <SegmentedControl
                      label="Image position"
                      value={draft.theme.image_position}
                      onChange={(value) => updateTheme('image_position', value)}
                      options={[
                        { value: 'right', label: 'Right' },
                        { value: 'left', label: 'Left' },
                      ]}
                    />
                  </div>
                )}
                <Select
                  label="Font"
                  value={draft.theme.font_family}
                  onChange={(event) => updateTheme('font_family', event.target.value as LandingPageTheme['font_family'])}
                >
                  <option value="inter">Inter</option>
                  <option value="geist">Geist</option>
                </Select>
              </div>
            </div>
          </Card>

          <Card>
            <SectionHeading title="AI suggestion studio" description="Generate ideas, edit them in place, then apply or save. Nothing is saved automatically." />
            <div className="space-y-4">
              <Textarea
                label="What should the copy achieve?"
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                placeholder="Make the value of a two-minute onboarding flow unmistakable."
              />
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[180px] flex-1">
                  <Select label="Suggestion type" value={kind} onChange={(event) => setKind(event.target.value as SuggestionKind)}>
                    <option value="full">Full hero copy</option>
                    <option value="headline">Headline</option>
                    <option value="description">Description</option>
                    <option value="cta">Call to action</option>
                  </Select>
                </div>
                <Button onClick={() => void generate()} loading={aiBusy} disabled={!prompt.trim()}>Generate ideas</Button>
              </div>
              {aiError && <Alert tone="red" title="Generation failed">{aiError}</Alert>}
              {mocked && <Alert tone="amber" title="Mocked AI provider">Suggestions came from the deterministic mock provider, not a live model.</Alert>}
              {suggestions.length > 0 && (
                <div className="space-y-4">
                  {suggestions.map((suggestion, index) => (
                    <div key={index} className="rounded-xl border border-white/10 bg-navy-950/50 p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <Badge tone="blue">Suggestion {index + 1}</Badge>
                        <div className="flex gap-2">
                          <Button size="sm" variant="ghost" onClick={() => applySuggestion(suggestion)}>Apply to editor</Button>
                          <Button size="sm" onClick={() => {
                            applySuggestion(suggestion);
                            const applied: Draft = {
                              ...draft,
                              headline: suggestion.headline || draft.headline,
                              description: suggestion.description || draft.description,
                              cta_text: suggestion.cta_text || draft.cta_text,
                              image_url: suggestion.image_url || draft.image_url,
                            };
                            void saveDraft(applied).catch(() => undefined);
                          }}>Save as version</Button>
                        </div>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Input
                          label="Editable headline"
                          value={suggestion.headline ?? ''}
                          onChange={(event) => setSuggestions((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, headline: event.target.value } : item))}
                        />
                        <Input
                          label="Editable CTA"
                          value={suggestion.cta_text ?? ''}
                          onChange={(event) => setSuggestions((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, cta_text: event.target.value } : item))}
                        />
                        <Textarea
                          label="Editable description"
                          value={suggestion.description ?? ''}
                          onChange={(event) => setSuggestions((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, description: event.target.value } : item))}
                        />
                        <Input
                          label="Editable image URL"
                          value={suggestion.image_url ?? ''}
                          onChange={(event) => setSuggestions((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, image_url: event.target.value } : item))}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>

          {!isNew && page && (
            <Card>
              <SectionHeading title="Variants" description="Treatment variants available to experiments." />
              {(page.variants ?? []).length === 0 ? (
                <p className="text-sm text-slate-400">No treatment variants yet. Add one below or create one during experiment setup.</p>
              ) : (
                <ul className="space-y-2">
                  {(page.variants ?? []).map((variant: PageVariant) => (
                    <li key={variant.id ?? variant.key} className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3">
                      <span className="text-sm font-medium text-white">{variant.key}</span>
                      <span className="truncate text-xs text-slate-400">{variant.headline}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <Input label="Variant key" value={variantForm.key} onChange={(event) => setVariantForm((current) => ({ ...current, key: event.target.value }))} />
                <Input label="Variant headline" value={variantForm.headline} onChange={(event) => setVariantForm((current) => ({ ...current, headline: event.target.value }))} />
                <Input label="Variant description" value={variantForm.description} onChange={(event) => setVariantForm((current) => ({ ...current, description: event.target.value }))} />
                <Input label="Variant CTA" value={variantForm.cta_text} onChange={(event) => setVariantForm((current) => ({ ...current, cta_text: event.target.value }))} />
              </div>
              <div className="mt-3 space-y-2">
                <label className="block text-sm font-medium text-slate-200">Variant image</label>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setImageLibraryTarget('variant')}>
                    {variantForm.image_url ? 'Replace image' : 'Choose image'}
                  </Button>
                  {variantForm.image_url && (
                    <Button size="sm" variant="ghost" onClick={() => setVariantForm((c) => ({ ...c, image_url: '' }))}>Remove image</Button>
                  )}
                </div>
                <Input label="Variant image URL" type="url" value={variantForm.image_url} onChange={(event) => setVariantForm((current) => ({ ...current, image_url: event.target.value }))} placeholder="https://..." />
              </div>
              {variantError && <p role="alert" className="mt-3 text-sm text-red-300">{variantError}</p>}
              <Button className="mt-4" size="sm" variant="secondary" onClick={() => void addVariant()} loading={variantBusy} disabled={!variantForm.key.trim() || !variantForm.headline.trim()}>
                Add variant
              </Button>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <SectionHeading title="Live preview" description="Updates as you type." />
            <PagePreview
              variant={{ headline: draft.headline, description: draft.description, cta_text: draft.cta_text, image_url: draft.image_url }}
              theme={draft.theme}
              onImageClick={() => setImageLibraryTarget('hero')}
            />
          </Card>

          {!isNew && page?.versions && page.versions.length > 0 && (
            <Card>
              <SectionHeading title="Version history" description="Saved snapshots of this page." />
              <ol className="space-y-2">
                {[...page.versions].reverse().map((version) => (
                  <li key={version.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-white">Version {version.version}</p>
                      <p className="truncate text-xs text-slate-400">{version.headline}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDraft((current) => ({
                        ...current,
                        headline: version.headline ?? current.headline,
                        description: version.description ?? current.description,
                        cta_text: version.cta_text ?? current.cta_text,
                        image_url: version.image_url ?? current.image_url,
                      }))}
                    >
                      Load
                    </Button>
                  </li>
                ))}
              </ol>
            </Card>
          )}
        </div>
      </div>

      <ImageLibraryModal
        open={imageLibraryTarget !== null}
        onClose={() => setImageLibraryTarget(null)}
        onSelect={(url) => {
          if (imageLibraryTarget === 'hero') update('image_url', url);
          if (imageLibraryTarget === 'variant') setVariantForm((c) => ({ ...c, image_url: url }));
        }}
        title="Choose a real image"
      />
    </div>
  );
}

export function PageBuilderPage() {
  const { id } = useParams<{ id: string }>();
  const isNew = !id;
  const resource = useApiResource<LandingPage>(() => apiGet<LandingPage>(`/pages/${id}`), [id], { enabled: !isNew });

  if (isNew) return <Builder page={null} isNew />;

  return (
    <DataBoundary state={resource} loadingLabel="Loading page builder…" emptyTitle="Page not found" emptyMessage="This page may have been deleted.">
      {(page) => (
        <Builder
          key={`${page.id}-${page.updated_at ?? ''}`}
          page={page}
          isNew={false}
          onChanged={resource.reload}
        />
      )}
    </DataBoundary>
  );
}
