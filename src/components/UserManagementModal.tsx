import React, { useEffect, useState } from 'react';
import { X, Users, UserPlus, Key, Trash2, Check, AlertCircle, Edit2, FolderCheck } from 'lucide-react';
import { AppUser, UserRole } from '../types/user';
import { ReviewProject } from '../types/review';

interface UserManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: AppUser;
  authToken: string;
  projects?: ReviewProject[];
  onAssignUserToProjects?: (user: AppUser, projectIds: string[]) => Promise<void> | void;
}

export const UserManagementModal: React.FC<UserManagementModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  authToken,
  projects = [],
  onAssignUserToProjects,
}) => {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('Reviewer');
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editPassword, setEditPassword] = useState('');

  useEffect(() => {
    if (!isOpen || !authToken) return;
    let active = true;
    const fetchUsers = async () => {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const res = await fetch('/api/users', {
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
        });
        const data = await res.json();
        if (!res.ok) {
          if (active) setErrorMessage(data?.error || 'Failed to load user accounts.');
          return;
        }
        if (active && Array.isArray(data.users)) {
          setUsers(data.users);
        }
      } catch {
        if (active) setErrorMessage('Unable to connect to user management service.');
      } finally {
        if (active) setIsLoading(false);
      }
    };
    fetchUsers();
    return () => {
      active = false;
    };
  }, [isOpen, authToken]);

  if (!isOpen) return null;

  const toggleProjectSelection = (projectId: string) => {
    setSelectedProjectIds((prev) =>
      prev.includes(projectId) ? prev.filter((id) => id !== projectId) : [...prev, projectId]
    );
  };

  const getUserAssignedReviews = (user: AppUser): ReviewProject[] => {
    if (user.role === 'Owner / Admin') return projects;
    const cleanUsername = user.username.trim().toLowerCase();
    const cleanEmail = (user.email || '').trim().toLowerCase();
    return projects.filter((proj) =>
      (proj.collaborators || []).some(
        (c) =>
          c.userId === user.id ||
          (c.username && c.username.toLowerCase() === cleanUsername) ||
          (cleanEmail && c.email && c.email.toLowerCase() === cleanEmail)
      )
    );
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const cleanUsername = newUsername.trim().toLowerCase();
    const cleanPassword = newPassword.trim();
    const cleanName = newName.trim();

    if (!cleanUsername || !cleanPassword || !cleanName) {
      setErrorMessage('Please fill in full name, username, and password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          username: cleanUsername,
          password: cleanPassword,
          name: cleanName,
          email: newEmail.trim() || undefined,
          role: newRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data?.error || 'Failed to create user.');
        return;
      }

      const createdUser = data.user as AppUser;
      if (selectedProjectIds.length > 0 && onAssignUserToProjects) {
        await onAssignUserToProjects(createdUser, selectedProjectIds);
      }

      setUsers((prev) => [...prev, createdUser]);
      setSuccessMessage(
        selectedProjectIds.length > 0
          ? `User "${createdUser.name}" (@${createdUser.username}) created and assigned to ${selectedProjectIds.length} review(s).`
          : `User "${createdUser.name}" (@${createdUser.username}) created successfully.`
      );
      setNewUsername('');
      setNewPassword('');
      setNewName('');
      setNewEmail('');
      setNewRole('Reviewer');
      setSelectedProjectIds([]);
      setTimeout(() => setSuccessMessage(null), 3500);
    } catch {
      setErrorMessage('Network error while creating user.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteUser = async (delId: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);

    if (delId === currentUser.id) {
      setErrorMessage('You cannot delete your own active administrator account.');
      return;
    }

    try {
      const res = await fetch(`/api/users/${encodeURIComponent(delId)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data?.error || 'Failed to delete user.');
        return;
      }
      setUsers((prev) => prev.filter((u) => u.id !== delId));
      setSuccessMessage('User account removed.');
      setTimeout(() => setSuccessMessage(null), 2500);
    } catch {
      setErrorMessage('Network error while deleting user.');
    }
  };

  const handleSaveEditPassword = async (userId: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    const cleanPassword = editPassword.trim();
    if (cleanPassword.length < 3) {
      setErrorMessage('New password must be at least 3 characters.');
      return;
    }

    try {
      const res = await fetch(`/api/users/${encodeURIComponent(userId)}/password`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ password: cleanPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data?.error || 'Failed to update password.');
        return;
      }
      setEditingUserId(null);
      setEditPassword('');
      setSuccessMessage('Password updated successfully.');
      setTimeout(() => setSuccessMessage(null), 2500);
    } catch {
      setErrorMessage('Network error while updating password.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-3xl w-full overflow-hidden my-6">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center shadow-xs shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">User &amp; Password Management</h3>
              <p className="text-xs text-slate-500">
                Create reviewer accounts with passwords and assign them to specific systematic reviews.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto text-xs">
          {successMessage && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 font-semibold flex items-center space-x-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 font-semibold flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Form: Create New User */}
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex items-center space-x-2 text-slate-800 font-bold">
              <UserPlus className="w-4 h-4 text-teal-700" />
              <span>Create New User Login &amp; Password</span>
            </div>

            <form onSubmit={handleAddUser} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Dr. Jane Smith"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">Username</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. janesmith"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">Password</label>
                  <input
                    type="password"
                    required
                    placeholder="Create password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">Role</label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as UserRole)}
                    className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                  >
                    <option value="Reviewer">Reviewer (Screening)</option>
                    <option value="Extractor">Extractor (PDF Data)</option>
                    <option value="Lead Researcher">Lead Researcher</option>
                    <option value="Owner / Admin">Owner / Admin</option>
                    <option value="Viewer">Viewer (Read Only)</option>
                  </select>
                </div>
              </div>

              {projects.length > 0 && newRole !== 'Owner / Admin' && (
                <div className="p-3 bg-white border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center space-x-1.5 text-[11px] font-semibold text-slate-700">
                    <FolderCheck className="w-3.5 h-3.5 text-teal-700" />
                    <span>Assign to Systematic Review(s) (optional — can also be added in Review Collaborators):</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {projects.map((proj) => {
                      const checked = selectedProjectIds.includes(proj.id);
                      return (
                        <label
                          key={proj.id}
                          className={`inline-flex items-center space-x-2 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                            checked
                              ? 'bg-teal-50 border-teal-400 text-teal-900'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleProjectSelection(proj.id)}
                            className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                          />
                          <span className="truncate max-w-[220px]">{proj.title}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-3">
                  <input
                    type="email"
                    placeholder="Optional email (e.g. jane@institution.edu)"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2 px-3 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white font-bold rounded-lg text-xs transition-colors flex items-center justify-center space-x-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{isSubmitting ? 'Creating...' : 'Create User'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>

          {/* List of Existing Users */}
          <div className="space-y-3">
            <span className="font-bold text-xs text-slate-800 block">
              Active Users ({users.length})
            </span>

            {isLoading ? (
              <div className="p-6 text-center text-slate-500 border border-slate-200 rounded-xl">
                Loading accounts...
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                {users.map((u) => {
                  const isCurrent = u.id === currentUser.id;
                  const isPrimaryAdmin = u.id === 'user_admin';
                  const isEditing = editingUserId === u.id;
                  const assignedReviews = getUserAssignedReviews(u);

                  return (
                    <div
                      key={u.id}
                      className="p-3.5 flex flex-wrap items-center justify-between gap-3 bg-white hover:bg-slate-50/60 transition-colors"
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-full text-white flex items-center justify-center font-bold text-xs shrink-0 ${
                            u.avatarBg || 'bg-teal-700'
                          }`}
                        >
                          {u.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center space-x-2">
                            <span className="font-bold text-slate-900">{u.name}</span>
                            {isCurrent && (
                              <span className="text-[11px] font-semibold text-teal-700">
                                · Current Session
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 mt-0.5">
                            <span className="font-mono text-slate-700 font-semibold">@{u.username}</span>
                            <span>·</span>
                            <span className="text-slate-600">{u.role}</span>
                            {u.email && (
                              <>
                                <span>·</span>
                                <span>{u.email}</span>
                              </>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 truncate max-w-md">
                            {u.role === 'Owner / Admin'
                              ? 'Access: All systematic reviews'
                              : assignedReviews.length > 0
                              ? `Assigned reviews (${assignedReviews.length}): ${assignedReviews
                                  .map((r) => r.title)
                                  .join(', ')}`
                              : 'Assigned reviews: None yet (add as collaborator in Review Settings)'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center space-x-2">
                        {isEditing ? (
                          <div className="flex items-center space-x-1.5">
                            <input
                              type="password"
                              value={editPassword}
                              onChange={(e) => setEditPassword(e.target.value)}
                              placeholder="New password"
                              className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono w-36"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveEditPassword(u.id)}
                              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUserId(null);
                                setEditPassword('');
                              }}
                              className="px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-[11px] font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center space-x-2">
                            <div className="px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg font-mono text-[11px] text-slate-600 flex items-center space-x-1.5">
                              <Key className="w-3 h-3 text-slate-400" />
                              <span>Password configured</span>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                setEditingUserId(u.id);
                                setEditPassword('');
                              }}
                              className="p-1.5 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                              title="Reset password"
                              aria-label={`Reset password for ${u.username}`}
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>

                            {!isCurrent && !isPrimaryAdmin && (
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                title="Delete user"
                                aria-label={`Delete user ${u.username}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold shadow-xs cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
