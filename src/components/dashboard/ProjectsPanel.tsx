import React, { useMemo, useState } from 'react';
import { Eye, FolderKanban, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  createProject,
  deleteProject,
  recordAuditLog,
  updateProject,
} from '../../lib/firestoreService';
import { DEFAULT_PLATFORM_SETTINGS } from '../../lib/plans';
import type { ProjectRecord } from '../../types/saas';
import { AlertBanner, Button, EmptyState, Input, Modal, Surface, TextArea } from '../ui/DesignSystem';

export function ProjectsPanel({
  onOpenWizard,
  onSendToBuildCentre,
}: {
  onOpenWizard: () => void;
  onSendToBuildCentre: (projectId: string) => void;
}) {
  const { firebaseUser, projects, refreshWorkspace } = useAuth();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'configured' | 'draft' | 'archived'>('all');
  const [viewingProject, setViewingProject] = useState<ProjectRecord | null>(null);
  const [editingProject, setEditingProject] = useState<ProjectRecord | null>(null);
  const [deletingProject, setDeletingProject] = useState<ProjectRecord | null>(null);

  const [editProjectName, setEditProjectName] = useState('');
  const [editAppName, setEditAppName] = useState('');
  const [editWebsiteUrl, setEditWebsiteUrl] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editStatus, setEditStatus] = useState<ProjectRecord['status']>('configured');

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const filtered = useMemo(() => {
    return projects.filter((p) => {
      const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        p.projectName.toLowerCase().includes(q) ||
        p.appName.toLowerCase().includes(q) ||
        p.websiteUrl.toLowerCase().includes(q) ||
        p.packageIdentifier.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [projects, search, statusFilter]);

  const startEdit = (proj: ProjectRecord) => {
    setEditingProject(proj);
    setEditProjectName(proj.projectName);
    setEditAppName(proj.appName);
    setEditWebsiteUrl(proj.websiteUrl);
    setEditDescription(proj.appDescription);
    setEditStatus(proj.status);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProject || !firebaseUser) return;
    setBusy(true);
    setFeedback(null);
    try {
      await updateProject(editingProject.id, {
        projectName: editProjectName.trim(),
        appName: editAppName.trim(),
        websiteUrl: editWebsiteUrl.trim(),
        appDescription: editDescription.trim(),
        status: editStatus,
      });
      await recordAuditLog({
        actorId: firebaseUser.uid,
        actorEmail: firebaseUser.email || '',
        action: 'project.update',
        targetCollection: 'projects',
        targetId: editingProject.id,
        details: `Updated project ${editProjectName.trim()}`,
      });
      await refreshWorkspace();
      setEditingProject(null);
      setFeedback({ tone: 'success', text: 'Project updated in Firestore.' });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to update project.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingProject || !firebaseUser) return;
    setBusy(true);
    setFeedback(null);
    try {
      await deleteProject(deletingProject.id);
      await recordAuditLog({
        actorId: firebaseUser.uid,
        actorEmail: firebaseUser.email || '',
        action: 'project.delete',
        targetCollection: 'projects',
        targetId: deletingProject.id,
        details: `Deleted project ${deletingProject.projectName}`,
      });
      await refreshWorkspace();
      setDeletingProject(null);
      setFeedback({ tone: 'success', text: 'Project permanently removed.' });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to delete project.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSampleProject = async () => {
    if (!firebaseUser) return;
    setBusy(true);
    setFeedback(null);
    try {
      await createProject(firebaseUser.uid, {
        projectName: 'Sample Storefront (Development Example)',
        websiteUrl: 'https://example.com',
        appName: 'Example App',
        appDescription: 'Development-only sample project created to test wizard and build adapter flows.',
        version: '1.0.0',
        packageIdentifier: 'com.jomach.sampleapp',
        primaryColor: '#2563EB',
        secondaryColor: '#7C3AED',
        selectedPlatforms: ['apk'],
        platformSettings: DEFAULT_PLATFORM_SETTINGS,
        inspectionStatus: 'not_checked',
        status: 'configured',
        isSample: true,
      });
      await refreshWorkspace();
      setFeedback({
        tone: 'success',
        text: 'Development sample project created and labelled.',
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to create sample project.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">My Projects</h2>
          <p className="text-sm text-slate-400">
            Manage website-to-application configurations owned by your account.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {projects.length === 0 && (
            <Button variant="outline" size="sm" onClick={handleCreateSampleProject} disabled={busy}>
              Add Development Sample
            </Button>
          )}
          <Button size="sm" onClick={onOpenWizard}>
            <Plus className="w-4 h-4" />
            New App Project
          </Button>
        </div>
      </div>

      {feedback && (
        <AlertBanner
          tone={feedback.tone}
          message={feedback.text}
          onDismiss={() => setFeedback(null)}
        />
      )}

      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by project name, URL, or package ID..."
            className="w-full rounded-lg bg-[#0D1322] border border-slate-800 pl-10 pr-4 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#0D1322] border border-slate-800 rounded-lg">
          {(['all', 'configured', 'draft', 'archived'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                statusFilter === tab
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="w-5 h-5" />}
          title={projects.length === 0 ? 'No projects yet' : 'No matching projects'}
          description={
            projects.length === 0
              ? 'Launch the 6-step App Creation Wizard to configure your first website-to-app project.'
              : 'Adjust your search query or status filter to view your projects.'
          }
          action={
            <Button onClick={onOpenWizard}>
              <Plus className="w-4 h-4" />
              Create New App
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((proj) => (
            <Surface key={proj.id} className="p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-white">{proj.projectName}</h3>
                    <div className="text-xs text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span className="font-mono">{proj.packageIdentifier}</span>
                      <span>·</span>
                      <span>v{proj.version}</span>
                      {proj.isSample && (
                        <>
                          <span>·</span>
                          <span className="text-amber-400">Development Sample Data</span>
                        </>
                      )}
                    </div>
                  </div>
                  <span className="text-xs font-medium capitalize text-blue-400">{proj.status}</span>
                </div>

                <div className="text-xs font-mono text-slate-400 truncate">{proj.websiteUrl}</div>
                <div className="text-xs text-slate-400">
                  Targets: <span className="text-slate-200 font-mono">{proj.selectedPlatforms.join(', ').toUpperCase()}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" onClick={() => setViewingProject(proj)}>
                    <Eye className="w-3.5 h-3.5" />
                    Details
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => startEdit(proj)}>
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setDeletingProject(proj)}>
                    <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                    Delete
                  </Button>
                </div>

                <Button size="sm" variant="outline" onClick={() => onSendToBuildCentre(proj.id)}>
                  Build Centre
                </Button>
              </div>
            </Surface>
          ))}
        </div>
      )}

      {/* Project Details Modal */}
      <Modal
        open={Boolean(viewingProject)}
        title={viewingProject?.projectName || 'Project Details'}
        onClose={() => setViewingProject(null)}
      >
        {viewingProject && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-xs text-slate-400">App Name</div>
                <div className="text-white font-medium">{viewingProject.appName}</div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Package ID</div>
                <div className="text-white font-mono">{viewingProject.packageIdentifier}</div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Website URL</div>
                <div className="text-blue-400 font-mono break-all">{viewingProject.websiteUrl}</div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Inspection Status</div>
                <div className="text-slate-200 font-mono text-xs">{viewingProject.inspectionStatus}</div>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400 mb-1">Description</div>
              <p className="text-slate-300">{viewingProject.appDescription || 'No description provided.'}</p>
            </div>
            <div>
              <div className="text-xs text-slate-400 mb-1">Platform Settings</div>
              <div className="bg-[#080D1A] border border-slate-800 rounded-lg p-3 font-mono text-xs text-slate-300 space-y-1">
                <div>Android SDK: min {viewingProject.platformSettings.androidMinSdk} / target {viewingProject.platformSettings.androidTargetSdk}</div>
                <div>iOS Target: {viewingProject.platformSettings.iosDeploymentTarget} ({viewingProject.platformSettings.iosOrientation})</div>
                <div>Windows Window: {viewingProject.platformSettings.windowsWindowWidth}x{viewingProject.platformSettings.windowsWindowHeight}</div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Project Modal */}
      <Modal
        open={Boolean(editingProject)}
        title="Edit Project"
        onClose={() => setEditingProject(null)}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <Input
            label="Project Name"
            value={editProjectName}
            onChange={(e) => setEditProjectName(e.target.value)}
            required
          />
          <Input
            label="App Name"
            value={editAppName}
            onChange={(e) => setEditAppName(e.target.value)}
            required
          />
          <Input
            label="Website URL"
            value={editWebsiteUrl}
            onChange={(e) => setEditWebsiteUrl(e.target.value)}
            required
          />
          <TextArea
            label="App Description"
            rows={3}
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
          />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-200">Status</label>
            <select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as ProjectRecord['status'])}
              className="w-full rounded-lg bg-[#080D1A] border border-slate-700/80 px-3 py-2.5 text-sm text-slate-100"
            >
              <option value="configured">Configured</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => setEditingProject(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingProject)}
        title="Confirm Project Deletion"
        onClose={() => setDeletingProject(null)}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-300 leading-relaxed">
            Are you sure you want to permanently delete{' '}
            <span className="font-semibold text-white">{deletingProject?.projectName}</span>? This
            action cannot be undone.
          </p>
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setDeletingProject(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleConfirmDelete} disabled={busy}>
              {busy ? 'Deleting...' : 'Delete Project'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
