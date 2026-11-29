import { useEffect, useState } from 'react';
import { Alert, Button, Card, DataBoundary, Input, PageHeader, SectionHeading } from '@/components/ui';
import { apiGet, apiPatch } from '@/lib/api';
import { useApiResource } from '@/lib/useApiResource';
import type { Workspace } from '@/types';

export function SettingsPage() {
  const resource = useApiResource<Workspace>(() => apiGet<Workspace>('/workspaces/current'), []);
  const [name, setName] = useState('');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (resource.data && name === '') setName(resource.data.name);
  }, [resource.data, name]);

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await apiPatch('/workspaces/current', { name });
      setSaved(true);
      resource.reload();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save workspace settings.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader eyebrow="Settings" title="Workspace" description="Manage the workspace used by your experiments and events." />
      <DataBoundary state={resource} loadingLabel="Loading workspace…" emptyTitle="Workspace not found">
        {(workspace) => (
          <div className="max-w-2xl space-y-6">
            <Card>
              <SectionHeading title="General" description="Changes apply to all members of this workspace." />
              <div className="space-y-4">
                <Input label="Workspace name" value={name} onChange={(event) => setName(event.target.value)} />
                <Input label="Workspace ID" value={String(workspace.id)} disabled hint="Read-only identifier." />
                {workspace.plan && <Input label="Plan" value={workspace.plan} disabled />}
                {saved && <Alert tone="green" title="Saved">Workspace settings were updated.</Alert>}
                {error && <Alert tone="red" title="Save failed">{error}</Alert>}
                <Button onClick={() => void save()} loading={busy} disabled={!name.trim()}>Save changes</Button>
              </div>
            </Card>
          </div>
        )}
      </DataBoundary>
    </div>
  );
}
