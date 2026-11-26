import React, { useState } from 'react';
import { Plus, X, Layers, CheckCircle2, XCircle, Sparkles } from 'lucide-react';
import { ReviewProject } from '../types/review';
import { AppUser } from '../types/user';
import {
  REVIEW_ARTICLE_TYPES,
  QUESTION_FRAMEWORKS,
  getReviewTypeDef,
  getFrameworkDef,
} from '../data/reviewTaxonomy';
import { mergeInclusionKeywordGroups } from '../utils/keywordMatcher';

interface CreateReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateProject: (project: ReviewProject) => void;
  currentUser?: AppUser;
}

const PROTOCOL_CATEGORIES = [
  'Intervention & Quantitative',
  'Scoping & Mapping',
  'Qualitative & Synthesis',
  'Etiology & Prognosis',
  'Specialized & Methodological',
] as const;

export const CreateReviewModal: React.FC<CreateReviewModalProps> = ({
  isOpen,
  onClose,
  onCreateProject,
  currentUser,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [reviewType, setReviewType] = useState<string>('systematic_intervention');
  const [framework, setFramework] = useState<string>('PICO');

  const [inclusionGroupA, setInclusionGroupA] = useState<string[]>([]);
  const [inclusionGroupB, setInclusionGroupB] = useState<string[]>([]);
  const [booleanOperator, setBooleanOperator] = useState<'AND' | 'OR'>('AND');
  const [exclusionKeywords, setExclusionKeywords] = useState<string[]>([]);
  const [groupAInput, setGroupAInput] = useState('');
  const [groupBInput, setGroupBInput] = useState('');
  const [exclusionInput, setExclusionInput] = useState('');

  // Structured Protocol Eligibility Criteria
  const [showEligibilityFields, setShowEligibilityFields] = useState(true);
  const [population, setPopulation] = useState('');
  const [interventionConcept, setInterventionConcept] = useState('');
  const [comparator, setComparator] = useState('');
  const [outcomes, setOutcomes] = useState('');
  const [studyDesigns, setStudyDesigns] = useState<string[]>([
    'Randomized Controlled Trial (RCT)',
    'Cohort / Longitudinal Study',
    'Cross-Sectional / Observational',
    'Qualitative / Mixed-Methods',
  ]);
  const [publicationTypes, setPublicationTypes] = useState<string[]>([
    'Peer-Reviewed Journal Articles',
  ]);
  const [language, setLanguage] = useState('English only');
  const [startYear, setStartYear] = useState('');
  const [endYear, setEndYear] = useState('');
  const [dateJustification, setDateJustification] = useState('');
  const [geographySetting, setGeographySetting] = useState('');

  if (!isOpen) return null;

  const selectedTypeDef = getReviewTypeDef(reviewType);
  const allReviewTypes = Object.values(REVIEW_ARTICLE_TYPES);
  const allFrameworks = Object.values(QUESTION_FRAMEWORKS);

  const parseKeywordTokens = (raw: string): string[] =>
    raw
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);

  const addGroupKeywords = (
    raw: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    clearInput: React.Dispatch<React.SetStateAction<string>>
  ) => {
    const tokens = parseKeywordTokens(raw);
    if (tokens.length === 0) return;
    setter((prev) => {
      const existing = new Set(prev.map((k) => k.toLowerCase()));
      const merged = [...prev];
      for (const token of tokens) {
        if (!existing.has(token.toLowerCase())) {
          existing.add(token.toLowerCase());
          merged.push(token);
        }
      }
      return merged;
    });
    clearInput('');
  };

  const handleReviewTypeChange = (nextTypeId: string) => {
    setReviewType(nextTypeId);
    const def = getReviewTypeDef(nextTypeId);
    if (def && def.recommendedFramework) {
      const resolvedFw = getFrameworkDef(def.recommendedFramework)?.id || def.recommendedFramework;
      setFramework(resolvedFw);
    }
  };

  const toggleSelection = (list: string[], setter: React.Dispatch<React.SetStateAction<string[]>>, value: string) => {
    setter(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  };

  const appendUniqueTokens = (base: string[], raw: string): string[] => {
    const next = [...base];
    for (const token of parseKeywordTokens(raw)) {
      if (!next.some((k) => k.toLowerCase() === token.toLowerCase())) {
        next.push(token);
      }
    }
    return next;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    // Commit any pending typed keywords even if the user didn't click "Add" yet
    const finalGroupA = appendUniqueTokens(inclusionGroupA, groupAInput);
    const finalGroupB = appendUniqueTokens(inclusionGroupB, groupBInput);
    const finalExc = appendUniqueTokens(exclusionKeywords, exclusionInput);
    const finalMergedInc = mergeInclusionKeywordGroups(finalGroupA, finalGroupB);

    const typeDef = getReviewTypeDef(reviewType);
    const fwDef = getFrameworkDef(framework);

    const dynamicIncCriteria: string[] = [];
    if (population.trim()) dynamicIncCriteria.push(`Population: ${population.trim()}`);
    if (interventionConcept.trim()) dynamicIncCriteria.push(`Intervention / Concept: ${interventionConcept.trim()}`);
    if (comparator.trim()) dynamicIncCriteria.push(`Comparator: ${comparator.trim()}`);
    if (outcomes.trim()) dynamicIncCriteria.push(`Outcomes: ${outcomes.trim()}`);
    if (studyDesigns.length > 0) dynamicIncCriteria.push(`Study Design: ${studyDesigns.join(', ')}`);
    if (geographySetting.trim()) dynamicIncCriteria.push(`Setting / Geography: ${geographySetting.trim()}`);

    const newProj: ReviewProject = {
      id: `proj-${Date.now()}`,
      title: title.trim(),
      description:
        description.trim() ||
        `${typeDef?.label || 'Systematic Review'} protocol adhering to ${typeDef?.referenceStandard || 'Cochrane PRISMA 2020'} standards.`,
      protocolType: reviewType,
      reviewType,
      reviewTypeLabel: typeDef?.label || reviewType,
      framework,
      frameworkLabel: fwDef?.label || framework,
      dedupRemovedCount: 0,
      eligibilityCriteria: {
        population: population.trim() || undefined,
        interventionConcept: interventionConcept.trim() || undefined,
        comparator: comparator.trim() || undefined,
        outcomes: outcomes.trim() || undefined,
        studyDesigns,
        publicationTypes,
        language: language.trim() || 'English only',
        dateRange:
          startYear || endYear || dateJustification
            ? {
                startYear: startYear ? parseInt(startYear, 10) : undefined,
                endYear: endYear ? parseInt(endYear, 10) : undefined,
                justification: dateJustification.trim() || undefined,
              }
            : undefined,
        geographySetting: geographySetting.trim() || undefined,
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ownerUserId: currentUser?.id,
      collaborators: currentUser
        ? [
            {
              id: `collab-owner-${currentUser.id}`,
              userId: currentUser.id,
              username: currentUser.username,
              name: currentUser.name,
              email: currentUser.email || '',
              initials:
                currentUser.name
                  .split(/\s+/)
                  .map((n) => n[0])
                  .join('')
                  .toUpperCase()
                  .slice(0, 2) || 'AD',
              role: 'Owner',
              addedBy: currentUser.name,
              addedAt: new Date().toISOString(),
            },
          ]
        : [],
      studies: [],
      inclusionCriteria:
        dynamicIncCriteria.length > 0
          ? dynamicIncCriteria
          : [
              'Matches target population and primary protocol concepts',
              'Empirical peer-reviewed study reporting relevant outcomes',
            ],
      exclusionCriteria:
        finalExc.length > 0
          ? [
              `Contains excluded keyword(s): ${finalExc.join(', ')}`,
              'Topic, population, or study type outside protocol eligibility',
            ]
          : ['Topic, population, or study type outside protocol eligibility'],
      inclusionKeywords: finalMergedInc,
      inclusionKeywordGroupA: finalGroupA,
      inclusionKeywordGroupB: finalGroupB,
      inclusionBooleanOperator: booleanOperator,
      exclusionKeywords: finalExc,
      objectiveQuestions: [],
      customColumns: [],
      savedSearchConfigs: [],
    };

    onCreateProject(newProj);
    setTitle('');
    setDescription('');
    setInclusionGroupA([]);
    setInclusionGroupB([]);
    setExclusionKeywords([]);
    setBooleanOperator('AND');
    setGroupAInput('');
    setGroupBInput('');
    setExclusionInput('');
    setPopulation('');
    setInterventionConcept('');
    setComparator('');
    setOutcomes('');
    setGeographySetting('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
          <div className="flex items-center space-x-2.5">
            <Layers className="w-5 h-5 text-teal-700" />
            <div>
              <h3 className="font-bold text-base text-slate-900">Create New Review Protocol</h3>
              <p className="text-[11px] text-slate-500">
                Select any methodology type and configure AI Title/Abstract &amp; Full-Text screening keywords
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 text-xs overflow-y-auto titles-side-scrollbar">
          {/* Protocol Title */}
          <div>
            <label className="font-bold text-slate-800 block mb-1.5">Review Protocol Title:</label>
            <input
              type="text"
              required
              placeholder="e.g. Transitional Care Interventions and Hospital Readmissions in Older Adults"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-700 font-medium text-slate-900"
            />
          </div>

          {/* Protocol Type (ALL 32 taxonomy types) & Framework */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="font-bold text-slate-800 block mb-1.5">
                Protocol Type ({allReviewTypes.length} Types Available):
              </label>
              <select
                value={reviewType}
                onChange={(e) => handleReviewTypeChange(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-700 font-semibold text-slate-800 cursor-pointer"
              >
                {PROTOCOL_CATEGORIES.map((category) => (
                  <optgroup key={category} label={`── ${category} ──`}>
                    {allReviewTypes
                      .filter((t) => t.category === category)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
              {selectedTypeDef && (
                <p className="text-[11px] text-slate-500 mt-1.5 leading-snug">
                  <span className="font-semibold text-teal-800">{selectedTypeDef.referenceStandard}:</span>{' '}
                  {selectedTypeDef.objective}
                </p>
              )}
            </div>

            <div>
              <label className="font-bold text-slate-800 block mb-1.5">
                Question Model Framework ({allFrameworks.length} Frameworks):
              </label>
              <select
                value={framework}
                onChange={(e) => setFramework(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-700 font-semibold text-slate-800 cursor-pointer"
              >
                {allFrameworks.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label} — {f.fullForm}
                  </option>
                ))}
                <option value="CUSTOM">CUSTOM — Flexible / Unstructured Research Question</option>
              </select>
              <p className="text-[11px] text-slate-500 mt-1.5 leading-snug">
                {getFrameworkDef(framework)?.bestSuitedFor ||
                  'Tailored conceptual or thematic research structure.'}
              </p>
            </div>
          </div>

          {/* Protocol Description */}
          <div>
            <label className="font-bold text-slate-800 block mb-1.5">Protocol Description / Review Question:</label>
            <textarea
              rows={2}
              placeholder="Describe review question, population, interventions/concepts, and primary outcomes..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-700 text-slate-800"
            />
          </div>

          {/* Structured Eligibility Criteria (Stage 1 & Stage 2) */}
          <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-bold text-slate-900 text-xs">
                  Protocol Eligibility Criteria (Stage 1 Liberal &rarr; Stage 2 Strict Checklist)
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Define PICO / concept boundaries checked strictly during Full-Text PDF screening.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowEligibilityFields((v) => !v)}
                className="text-[11px] font-bold text-teal-700 hover:underline cursor-pointer"
              >
                {showEligibilityFields ? 'Collapse' : 'Expand'}
              </button>
            </div>

            {showEligibilityFields && (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Population / Participants:
                    </label>
                    <input
                      type="text"
                      value={population}
                      onChange={(e) => setPopulation(e.target.value)}
                      placeholder="e.g. Older adults >= 65 yrs, or public library patrons"
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:ring-1 focus:ring-teal-700"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Intervention / Exposure / Concept:
                    </label>
                    <input
                      type="text"
                      value={interventionConcept}
                      onChange={(e) => setInterventionConcept(e.target.value)}
                      placeholder="e.g. Transitional care, AI literacy training"
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:ring-1 focus:ring-teal-700"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Comparator (if applicable):
                    </label>
                    <input
                      type="text"
                      value={comparator}
                      onChange={(e) => setComparator(e.target.value)}
                      placeholder="e.g. Usual care, no training, or N/A"
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:ring-1 focus:ring-teal-700"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Outcomes (Primary &amp; Secondary):
                    </label>
                    <input
                      type="text"
                      value={outcomes}
                      onChange={(e) => setOutcomes(e.target.value)}
                      placeholder="e.g. 30-day readmission, misinformation detection accuracy"
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:ring-1 focus:ring-teal-700"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Geography / Setting:
                    </label>
                    <input
                      type="text"
                      value={geographySetting}
                      onChange={(e) => setGeographySetting(e.target.value)}
                      placeholder="e.g. Inpatient hospital, public/academic libraries"
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:ring-1 focus:ring-teal-700"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Language Restriction:
                    </label>
                    <input
                      type="text"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      placeholder="e.g. English only"
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:ring-1 focus:ring-teal-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">Start Year:</label>
                    <input
                      type="number"
                      value={startYear}
                      onChange={(e) => setStartYear(e.target.value)}
                      placeholder="e.g. 2015"
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:ring-1 focus:ring-teal-700"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">End Year:</label>
                    <input
                      type="number"
                      value={endYear}
                      onChange={(e) => setEndYear(e.target.value)}
                      placeholder="e.g. 2026"
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:ring-1 focus:ring-teal-700"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">Date Justification:</label>
                    <input
                      type="text"
                      value={dateJustification}
                      onChange={(e) => setDateJustification(e.target.value)}
                      placeholder="e.g. Post-LLM era"
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:ring-1 focus:ring-teal-700"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-700 block">
                    Eligible Study Designs:
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Randomized Controlled Trial (RCT)',
                      'Cohort / Longitudinal Study',
                      'Cross-Sectional / Observational',
                      'Qualitative / Mixed-Methods',
                      'Quasi-Experimental',
                    ].map((design) => {
                      const active = studyDesigns.includes(design);
                      return (
                        <button
                          key={design}
                          type="button"
                          onClick={() => toggleSelection(studyDesigns, setStudyDesigns, design)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                            active
                              ? 'bg-teal-50 border-teal-300 text-teal-800'
                              : 'bg-slate-50 border-slate-200 text-slate-500'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {design}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-700 block">
                    Permitted Publication Types:
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Peer-Reviewed Journal Articles',
                      'Preprints',
                      'Conference Abstracts',
                      'Grey Literature / Reports',
                    ].map((pubType) => {
                      const active = publicationTypes.includes(pubType);
                      return (
                        <button
                          key={pubType}
                          type="button"
                          onClick={() => toggleSelection(publicationTypes, setPublicationTypes, pubType)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                            active
                              ? 'bg-teal-50 border-teal-300 text-teal-800'
                              : 'bg-slate-50 border-slate-200 text-slate-500'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {pubType}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* AI Screening Boolean Keywords Section */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
            <div className="flex items-start space-x-2">
              <Sparkles className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-bold text-slate-900 text-xs">
                  Boolean Operator Keywords (Stage 1 Title/Abstract &amp; Stage 2 Full-Text PDF)
                </h4>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                  Enter keywords into <strong>Inclusion Area 1</strong> and <strong>Inclusion Area 2</strong> linked by{' '}
                  <span className="font-mono font-bold text-teal-800">{booleanOperator}</span>. Any article meeting both
                  Boolean operators follows the <span className="font-bold text-emerald-700">Inclusion</span> process unless
                  matched by <span className="font-bold text-rose-700">Exclusion (NOT)</span> keywords.
                </p>
              </div>
            </div>

            {/* Inclusion Keyword Area 1 */}
            <div className="p-3 bg-white border border-emerald-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-bold text-emerald-800 flex items-center space-x-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Inclusion Keyword Area 1 — Concept / Group A ({inclusionGroupA.length})</span>
                </label>
                {inclusionGroupA.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setInclusionGroupA([])}
                    className="text-[11px] font-semibold text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    Clear Area 1
                  </button>
                )}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={groupAInput}
                  onChange={(e) => setGroupAInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addGroupKeywords(groupAInput, setInclusionGroupA, setGroupAInput);
                    }
                  }}
                  placeholder="Enter Group A keywords separated by comma (e.g. library, academic library)"
                  className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-emerald-600 text-slate-800"
                />
                <button
                  type="button"
                  onClick={() => addGroupKeywords(groupAInput, setInclusionGroupA, setGroupAInput)}
                  className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg flex items-center space-x-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>

              {inclusionGroupA.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {inclusionGroupA.map((kw) => (
                    <span
                      key={kw}
                      className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg text-[11px] font-semibold"
                    >
                      <span>{kw}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setInclusionGroupA((prev) => prev.filter((item) => item !== kw))
                        }
                        className="text-emerald-600 hover:text-rose-600 cursor-pointer"
                        title={`Remove ${kw}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400 italic">No predefined keywords — add your Area 1 terms above.</p>
              )}
            </div>

            {/* Boolean Operator Selector */}
            <div className="flex flex-wrap items-center justify-center gap-2 py-0.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Boolean Operator:
              </span>
              <div className="inline-flex rounded-xl border border-slate-300 bg-white p-0.5 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setBooleanOperator('AND')}
                  className={`px-3.5 py-1 rounded-lg font-mono font-bold text-xs cursor-pointer transition-all ${
                    booleanOperator === 'AND'
                      ? 'bg-teal-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  AND (Meet Both Areas)
                </button>
                <button
                  type="button"
                  onClick={() => setBooleanOperator('OR')}
                  className={`px-3.5 py-1 rounded-lg font-mono font-bold text-xs cursor-pointer transition-all ${
                    booleanOperator === 'OR'
                      ? 'bg-teal-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  OR (Meet Either Area)
                </button>
              </div>
            </div>

            {/* Inclusion Keyword Area 2 */}
            <div className="p-3 bg-white border border-teal-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-bold text-teal-800 flex items-center space-x-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
                  <span>Inclusion Keyword Area 2 — Concept / Group B ({inclusionGroupB.length})</span>
                </label>
                {inclusionGroupB.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setInclusionGroupB([])}
                    className="text-[11px] font-semibold text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    Clear Area 2
                  </button>
                )}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={groupBInput}
                  onChange={(e) => setGroupBInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addGroupKeywords(groupBInput, setInclusionGroupB, setGroupBInput);
                    }
                  }}
                  placeholder="Enter Group B keywords separated by comma (e.g. artificial intelligence, llm, deepfake)"
                  className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-teal-600 text-slate-800"
                />
                <button
                  type="button"
                  onClick={() => addGroupKeywords(groupBInput, setInclusionGroupB, setGroupBInput)}
                  className="px-3 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-lg flex items-center space-x-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>

              {inclusionGroupB.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {inclusionGroupB.map((kw) => (
                    <span
                      key={kw}
                      className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-teal-50 border border-teal-200 text-teal-900 rounded-lg text-[11px] font-semibold"
                    >
                      <span>{kw}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setInclusionGroupB((prev) => prev.filter((item) => item !== kw))
                        }
                        className="text-teal-600 hover:text-rose-600 cursor-pointer"
                        title={`Remove ${kw}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400 italic">No predefined keywords — add your Area 2 terms above.</p>
              )}
            </div>

            {/* Exclusion Keywords (NOT Operator) */}
            <div className="p-3 bg-white border border-rose-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-bold text-rose-800 flex items-center space-x-1.5">
                  <XCircle className="w-3.5 h-3.5 text-rose-600" />
                  <span>Exclusion Keywords — NOT Operator ({exclusionKeywords.length})</span>
                </label>
                {exclusionKeywords.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setExclusionKeywords([])}
                    className="text-[11px] font-semibold text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    Clear all
                  </button>
                )}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={exclusionInput}
                  onChange={(e) => setExclusionInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addGroupKeywords(exclusionInput, setExclusionKeywords, setExclusionInput);
                    }
                  }}
                  placeholder="Optional exclusion keywords separated by comma (articles matching these are excluded)"
                  className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-rose-500 text-slate-800"
                />
                <button
                  type="button"
                  onClick={() => addGroupKeywords(exclusionInput, setExclusionKeywords, setExclusionInput)}
                  className="px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg flex items-center space-x-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>

              {exclusionKeywords.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {exclusionKeywords.map((kw) => (
                    <span
                      key={kw}
                      className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-rose-50 border border-rose-200 text-rose-900 rounded-lg text-[11px] font-semibold"
                    >
                      <span>{kw}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setExclusionKeywords((prev) => prev.filter((item) => item !== kw))
                        }
                        className="text-rose-600 hover:text-rose-800 cursor-pointer"
                        title={`Remove ${kw}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400 italic">No predefined exclusion keywords.</p>
              )}
            </div>
          </div>

          {/* Modal Footer */}
          <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl shadow-xs cursor-pointer"
            >
              Initialize Review
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
