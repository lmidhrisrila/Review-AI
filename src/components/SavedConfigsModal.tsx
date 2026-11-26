import React, { useState } from 'react';
import { Settings, X, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { ReviewProject } from '../types/review';

interface SavedConfigsModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: ReviewProject;
  onUpdateProject: (project: ReviewProject) => void;
}

export const SavedConfigsModal: React.FC<SavedConfigsModalProps> = ({
  isOpen,
  onClose,
  project,
  onUpdateProject,
}) => {
  const [newInclusion, setNewInclusion] = useState('');
  const [newExclusion, setNewExclusion] = useState('');

  if (!isOpen) return null;

  const handleAddInclusion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInclusion.trim()) return;
    onUpdateProject({
      ...project,
      inclusionCriteria: [...project.inclusionCriteria, newInclusion.trim()],
    });
    setNewInclusion('');
  };

  const handleAddExclusion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExclusion.trim()) return;
    onUpdateProject({
      ...project,
      exclusionCriteria: [...project.exclusionCriteria, newExclusion.trim()],
    });
    setNewExclusion('');
  };

  const removeInclusion = (idx: number) => {
    onUpdateProject({
      ...project,
      inclusionCriteria: project.inclusionCriteria.filter((_, i) => i !== idx),
    });
  };

  const removeExclusion = (idx: number) => {
    onUpdateProject({
      ...project,
      exclusionCriteria: project.exclusionCriteria.filter((_, i) => i !== idx),
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto titles-side-scrollbar">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center space-x-2">
            <Settings className="w-5 h-5 text-teal-700" />
            <h3 className="font-bold text-base text-slate-900">Review Protocol &amp; PICO Criteria</h3>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-6 text-xs">
          {/* Inclusion Criteria */}
          <div className="space-y-2">
            <span className="font-bold text-emerald-800 uppercase tracking-wider block">Inclusion Criteria</span>
            <div className="space-y-1.5">
              {project.inclusionCriteria.map((c, i) => (
                <div key={i} className="flex items-center justify-between p-2 bg-emerald-50/70 border border-emerald-200 rounded-lg">
                  <span className="text-slate-800">{c}</span>
                  <button onClick={() => removeInclusion(i)} className="text-slate-400 hover:text-rose-600 cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddInclusion} className="flex gap-2 pt-1">
              <input
                type="text"
                placeholder="Add new inclusion criterion..."
                value={newInclusion}
                onChange={(e) => setNewInclusion(e.target.value)}
                className="flex-1 p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none"
              />
              <button type="submit" className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold">
                Add
              </button>
            </form>
          </div>

          {/* Exclusion Criteria */}
          <div className="space-y-2">
            <span className="font-bold text-rose-800 uppercase tracking-wider block">Exclusion Criteria</span>
            <div className="space-y-1.5">
              {project.exclusionCriteria.map((c, i) => (
                <div key={i} className="flex items-center justify-between p-2 bg-rose-50/70 border border-rose-200 rounded-lg">
                  <span className="text-slate-800">{c}</span>
                  <button onClick={() => removeExclusion(i)} className="text-slate-400 hover:text-rose-600 cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddExclusion} className="flex gap-2 pt-1">
              <input
                type="text"
                placeholder="Add new exclusion criterion..."
                value={newExclusion}
                onChange={(e) => setNewExclusion(e.target.value)}
                className="flex-1 p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none"
              />
              <button type="submit" className="px-3 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-bold">
                Add
              </button>
            </form>
          </div>
        </div>

        <div className="flex justify-end pt-3 border-t border-slate-100">
          <button onClick={onClose} className="px-5 py-2 bg-teal-700 text-white font-bold rounded-xl cursor-pointer">
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
