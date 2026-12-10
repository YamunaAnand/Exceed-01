import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import type { AdminProblem, AdminTestCase, AuthUser } from '../types';
import {
  formatCredentialsCsv,
  formatCredentialsText,
  generateBatchMemberDrafts,
  generateNextMemberId,
  generateNumericPin,
  type CohortMemberRole,
  type IssuedCredential,
} from '../utils/memberId';
import { TeacherAnalyticsPanel } from './TeacherView';
import { TopBar } from './TopBar';

interface AdminViewProps {
  token: string;
  user: AuthUser;
  envAdminConfigured?: boolean;
  onSessionRefreshed?: (token: string, user: AuthUser) => void;
  onSignOut: () => void;
}

const DEFAULT_STARTER_TEMPLATE = `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        // Write your Java solution here
    }
}`;

export function AdminView({
  token,
  user,
  envAdminConfigured = false,
  onSessionRefreshed,
  onSignOut,
}: AdminViewProps) {
  const [activeTab, setActiveTab] = useState<'analytics' | 'members' | 'problems'>(
    'members'
  );

  // Members state
  const [members, setMembers] = useState<AuthUser[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [provisionMode, setProvisionMode] = useState<'single' | 'batch'>('single');

  // Single member generator state
  const [newMemberRole, setNewMemberRole] = useState<CohortMemberRole>('student');
  const [newMemberId, setNewMemberId] = useState('STU-101');
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberPin, setNewMemberPin] = useState(() => generateNumericPin(4));
  const [showSinglePin, setShowSinglePin] = useState(true);
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [savingMember, setSavingMember] = useState(false);
  const [memberNotice, setMemberNotice] = useState<string | null>(null);
  const newMemberRoleRef = useRef<CohortMemberRole>('student');
  const userEditedMemberIdRef = useRef(false);

  // Batch generator state
  const [batchRole, setBatchRole] = useState<CohortMemberRole>('student');
  const [batchCount, setBatchCount] = useState(5);
  const [batchPinMode, setBatchPinMode] = useState<'random' | 'shared'>('random');
  const [batchSharedPin, setBatchSharedPin] = useState(() =>
    generateNumericPin(4)
  );
  const [batchNamesText, setBatchNamesText] = useState('');
  const [batchPinSeedKey, setBatchPinSeedKey] = useState(0);
  const [savingBatch, setSavingBatch] = useState(false);

  // Newly issued credentials receipt
  const [issuedCredentials, setIssuedCredentials] = useState<IssuedCredential[]>(
    []
  );
  const [copiedCredentials, setCopiedCredentials] = useState(false);

  // Directory filters, PIN reset, and deletion
  const [memberSearch, setMemberSearch] = useState('');
  const [memberRoleFilter, setMemberRoleFilter] = useState<
    'all' | 'student' | 'teacher'
  >('all');
  const [resetTargetId, setResetTargetId] = useState<number | null>(null);
  const [resetPinValue, setResetPinValue] = useState('');
  const [savingResetPin, setSavingResetPin] = useState(false);
  const [editingAdminId, setEditingAdminId] = useState<number | null>(null);
  const [adminIdDraft, setAdminIdDraft] = useState('');
  const [adminPinDraft, setAdminPinDraft] = useState('');
  const [savingAdminAccount, setSavingAdminAccount] = useState(false);
  const [adminAccountNotice, setAdminAccountNotice] = useState<string | null>(
    null
  );
  const [adminAccountError, setAdminAccountError] = useState<string | null>(
    null
  );
  const [confirmDeleteMemberId, setConfirmDeleteMemberId] = useState<number | null>(
    null
  );

  // Problems state
  const [problems, setProblems] = useState<AdminProblem[]>([]);
  const [loadingProblems, setLoadingProblems] = useState(false);
  const [problemError, setProblemError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Easy');
  const [topic, setTopic] = useState('');
  const [description, setDescription] = useState('');
  const [starterCode, setStarterCode] = useState(DEFAULT_STARTER_TEMPLATE);
  const [testCases, setTestCases] = useState<AdminTestCase[]>([
    { input: '', expectedOutput: '', isHidden: false },
    { input: '', expectedOutput: '', isHidden: true },
  ]);
  const [savingProblem, setSavingProblem] = useState(false);
  const [confirmDeleteProblemId, setConfirmDeleteProblemId] = useState<number | null>(
    null
  );

  const existingMemberIds = useMemo(
    () => members.map((m) => m.memberId),
    [members]
  );

  const loadMembers = useCallback(async () => {
    setLoadingMembers(true);
    setMemberError(null);
    try {
      const res = await apiRequest<{ members: AuthUser[] }>('/api/admin/members', {
        token,
      });
      setMembers(res.members);
      if (!userEditedMemberIdRef.current) {
        const ids = res.members.map((m) => m.memberId);
        setNewMemberId(generateNextMemberId(newMemberRoleRef.current, ids));
      }
    } catch (err) {
      setMemberError(
        err instanceof ApiError ? err.message : 'Failed to load members.'
      );
    } finally {
      setLoadingMembers(false);
    }
  }, [token]);

  const loadProblems = useCallback(async () => {
    setLoadingProblems(true);
    setProblemError(null);
    try {
      const res = await apiRequest<{ problems: AdminProblem[] }>(
        '/api/admin/problems',
        { token }
      );
      setProblems(res.problems);
    } catch (err) {
      setProblemError(
        err instanceof ApiError ? err.message : 'Failed to load problems.'
      );
    } finally {
      setLoadingProblems(false);
    }
  }, [token]);

  useEffect(() => {
    if (activeTab === 'members') {
      void loadMembers();
    } else if (activeTab === 'problems') {
      void loadProblems();
    }
  }, [activeTab, loadMembers, loadProblems]);

  const handleSingleRoleSelect = (role: CohortMemberRole) => {
    newMemberRoleRef.current = role;
    userEditedMemberIdRef.current = false;
    setNewMemberRole(role);
    setNewMemberId(generateNextMemberId(role, existingMemberIds));
  };

  // Memoized random PINs per batch preview slot so typing names doesn't reshuffle PINs
  const batchRandomPins = useMemo(() => {
    void batchPinSeedKey;
    return Array.from({ length: 50 }, () => generateNumericPin(4));
  }, [batchPinSeedKey]);

  const batchPreviewDrafts = useMemo(() => {
    const baseDrafts = generateBatchMemberDrafts({
      role: batchRole,
      count: batchCount,
      existingMemberIds,
      namesText: batchNamesText,
      pinMode: batchPinMode,
      sharedPin: batchSharedPin,
    });
    if (batchPinMode === 'random') {
      return baseDrafts.map((draft, idx) => ({
        ...draft,
        pin: batchRandomPins[idx] || draft.pin,
      }));
    }
    return baseDrafts;
  }, [
    batchRole,
    batchCount,
    existingMemberIds,
    batchNamesText,
    batchPinMode,
    batchSharedPin,
    batchRandomPins,
  ]);

  const filteredMembers = useMemo(() => {
    const query = memberSearch.trim().toLowerCase();
    return members.filter((member) => {
      if (memberRoleFilter !== 'all' && member.role !== memberRoleFilter) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        member.memberId.toLowerCase().includes(query) ||
        member.name.toLowerCase().includes(query)
      );
    });
  }, [members, memberRoleFilter, memberSearch]);

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    setMemberError(null);
    setMemberNotice(null);
    const trimmedId = newMemberId.trim().toUpperCase();
    const trimmedName = newMemberName.trim();
    const trimmedPin = newMemberPin
      .replace(/[\u200B-\u200D\uFEFF\u2060]/g, '')
      .replace(/\u00A0/g, ' ')
      .trim();

    if (trimmedId.length < 3) {
      setMemberError('Member ID must be at least 3 characters.');
      return;
    }
    if (trimmedName.length < 2) {
      setMemberError('Enter the member full name.');
      return;
    }
    if (trimmedPin.length < 4) {
      setMemberError('PIN must be at least 4 characters.');
      return;
    }

    setSavingMember(true);
    try {
      const res = await apiRequest<{ member: AuthUser }>('/api/admin/members', {
        method: 'POST',
        token,
        body: {
          memberId: trimmedId,
          name: trimmedName,
          pin: trimmedPin,
          role: newMemberRole,
          email: newMemberEmail.trim() || undefined,
        },
      });

      const updatedRoster = [...members, res.member];
      setMembers(updatedRoster);
      setIssuedCredentials((prev) => [
        {
          memberId: res.member.memberId,
          name: res.member.name,
          role: newMemberRole,
          pin: trimmedPin,
          action: 'created',
        },
        ...prev,
      ]);
      setCopiedCredentials(false);
      setMemberNotice(
        `Created ${res.member.memberId} (${res.member.name}) with PIN ${trimmedPin}.`
      );
      userEditedMemberIdRef.current = false;
      setNewMemberId(
        generateNextMemberId(
          newMemberRole,
          updatedRoster.map((m) => m.memberId)
        )
      );
      setNewMemberName('');
      setNewMemberPin(generateNumericPin(4));
      setNewMemberEmail('');
    } catch (err) {
      setMemberError(
        err instanceof ApiError ? err.message : 'Unable to add member.'
      );
    } finally {
      setSavingMember(false);
    }
  };

  const handleBatchGenerate = async (e: FormEvent) => {
    e.preventDefault();
    setMemberError(null);

    if (batchPinMode === 'shared' && batchSharedPin.trim().length < 4) {
      setMemberError('Shared cohort PIN must be at least 4 characters.');
      return;
    }
    if (batchPreviewDrafts.length === 0) {
      setMemberError('Choose at least 1 ID to generate.');
      return;
    }

    setSavingBatch(true);
    try {
      const res = await apiRequest<{ members: AuthUser[] }>(
        '/api/admin/members/batch',
        {
          method: 'POST',
          token,
          body: { members: batchPreviewDrafts },
        }
      );

      const updatedRoster = [...members, ...res.members];
      setMembers(updatedRoster);
      const createdReceipts: IssuedCredential[] = batchPreviewDrafts.map(
        (draft) => ({
          memberId: draft.memberId,
          name: draft.name,
          role: draft.role,
          pin: draft.pin,
          action: 'created',
        })
      );
      setIssuedCredentials((prev) => [...createdReceipts, ...prev]);
      setCopiedCredentials(false);
      setBatchNamesText('');
      setBatchPinSeedKey((k) => k + 1);
      setNewMemberId(
        generateNextMemberId(
          newMemberRole,
          updatedRoster.map((m) => m.memberId)
        )
      );
    } catch (err) {
      setMemberError(
        err instanceof ApiError ? err.message : 'Unable to generate batch IDs.'
      );
    } finally {
      setSavingBatch(false);
    }
  };

  const handleResetMemberPin = async (member: AuthUser) => {
    setMemberError(null);
    const trimmed = resetPinValue
      .replace(/[\u200B-\u200D\uFEFF\u2060]/g, '')
      .replace(/\u00A0/g, ' ')
      .trim();
    if (trimmed.length < 4) {
      setMemberError('Reset PIN must be at least 4 characters.');
      return;
    }

    setSavingResetPin(true);
    try {
      const res = await apiRequest<{ member: AuthUser }>(
        `/api/admin/members/${member.id}/pin`,
        {
          method: 'PATCH',
          token,
          body: { pin: trimmed },
        }
      );
      setMembers((prev) =>
        prev.map((m) => (m.id === member.id ? res.member : m))
      );
      setIssuedCredentials((prev) => [
        {
          memberId: res.member.memberId,
          name: res.member.name,
          role: res.member.role === 'teacher' ? 'teacher' : 'student',
          pin: trimmed,
          action: 'reset',
        },
        ...prev,
      ]);
      setCopiedCredentials(false);
      setResetTargetId(null);
      setResetPinValue('');
    } catch (err) {
      setMemberError(
        err instanceof ApiError ? err.message : 'Unable to reset member PIN.'
      );
    } finally {
      setSavingResetPin(false);
    }
  };

  const handleSaveAdminAccount = async (e: FormEvent) => {
    e.preventDefault();
    setMemberError(null);
    setAdminAccountNotice(null);
    setAdminAccountError(null);

    const trimmedId = adminIdDraft.trim().toUpperCase();
    const trimmedPin = adminPinDraft.trim();
    if (trimmedId.length < 3) {
      setAdminAccountError('Admin Member ID must be at least 3 characters.');
      return;
    }
    if (trimmedPin.length > 0 && trimmedPin.length < 4) {
      setAdminAccountError('New Admin PIN must be at least 4 characters.');
      return;
    }

    setSavingAdminAccount(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>(
        '/api/admin/account',
        {
          method: 'PATCH',
          token,
          body: {
            memberId: trimmedId,
            pin: trimmedPin || undefined,
          },
        }
      );
      setMembers((prev) =>
        prev.map((m) => (m.id === res.user.id ? res.user : m))
      );
      onSessionRefreshed?.(res.token, res.user);
      setEditingAdminId(null);
      setAdminPinDraft('');
      setAdminAccountNotice(
        `Admin Member ID updated to ${res.user.memberId}.`
      );
    } catch (err) {
      setAdminAccountError(
        err instanceof ApiError
          ? err.message
          : 'Unable to reset Admin Member ID.'
      );
    } finally {
      setSavingAdminAccount(false);
    }
  };

  const handleCopyIssuedCredentials = async () => {
    if (issuedCredentials.length === 0) return;
    try {
      await navigator.clipboard.writeText(
        formatCredentialsText(issuedCredentials)
      );
      setCopiedCredentials(true);
      setTimeout(() => setCopiedCredentials(false), 2200);
    } catch {
      setMemberError('Clipboard copy unavailable; use Download CSV instead.');
    }
  };

  const handleDownloadIssuedCsv = () => {
    if (issuedCredentials.length === 0) return;
    const csv = formatCredentialsCsv(issuedCredentials);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `exceed-credentials-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const handleDeleteMember = async (id: number) => {
    setMemberError(null);
    try {
      await apiRequest(`/api/admin/members/${id}`, {
        method: 'DELETE',
        token,
      });
      setMembers((prev) => prev.filter((m) => m.id !== id));
      setConfirmDeleteMemberId(null);
      if (resetTargetId === id) {
        setResetTargetId(null);
      }
    } catch (err) {
      setMemberError(
        err instanceof ApiError ? err.message : 'Unable to remove member.'
      );
    }
  };

  const handleCreateProblem = async (e: FormEvent) => {
    e.preventDefault();
    setProblemError(null);

    if (title.trim().length < 3 || topic.trim().length < 2) {
      setProblemError('Enter a valid problem title and topic.');
      return;
    }
    if (description.trim().length < 10) {
      setProblemError('Problem description must be at least 10 characters.');
      return;
    }
    if (!starterCode.includes('class Main')) {
      setProblemError('Starter code must include public class Main.');
      return;
    }
    if (
      testCases.length === 0 ||
      testCases.some((tc) => !tc.expectedOutput.trim())
    ) {
      setProblemError('Every test case requires an expected output.');
      return;
    }

    setSavingProblem(true);
    try {
      const res = await apiRequest<{ problem: AdminProblem }>(
        '/api/admin/problems',
        {
          method: 'POST',
          token,
          body: {
            title: title.trim(),
            difficulty,
            topic: topic.trim(),
            description: description.trim(),
            starterCode,
            testCases,
          },
        }
      );
      setProblems((prev) => [...prev, res.problem]);
      setTitle('');
      setTopic('');
      setDescription('');
      setStarterCode(DEFAULT_STARTER_TEMPLATE);
      setTestCases([
        { input: '', expectedOutput: '', isHidden: false },
        { input: '', expectedOutput: '', isHidden: true },
      ]);
    } catch (err) {
      setProblemError(
        err instanceof ApiError ? err.message : 'Unable to create problem.'
      );
    } finally {
      setSavingProblem(false);
    }
  };

  const handleDeleteProblem = async (id: number) => {
    setProblemError(null);
    try {
      await apiRequest(`/api/admin/problems/${id}`, {
        method: 'DELETE',
        token,
      });
      setProblems((prev) => prev.filter((p) => p.id !== id));
      setConfirmDeleteProblemId(null);
    } catch (err) {
      setProblemError(
        err instanceof ApiError ? err.message : 'Unable to delete problem.'
      );
    }
  };

  return (
    <div className="relative z-10 min-h-screen flex flex-col">
      <TopBar
        user={user}
        navItems={[
          { id: 'analytics', label: 'Analytics' },
          { id: 'members', label: 'Members' },
          { id: 'problems', label: 'Problems' },
        ]}
        activeNavId={activeTab}
        onSelectNav={(id) =>
          setActiveTab(id as 'analytics' | 'members' | 'problems')
        }
        onSignOut={onSignOut}
      />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-6 py-7">
        {activeTab === 'analytics' && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-2xl font-semibold text-slate-50">
                Administrator Control Center
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                Inspect student analytics and submitted Java code, or switch to
                Members and Problems to manage the cohort.
              </p>
            </div>
            <TeacherAnalyticsPanel token={token} />
          </div>
        )}

        {activeTab === 'members' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            {/* ID & PIN Generator Workbench */}
            <section
              aria-label="Generate student or teacher IDs"
              className="cosmic-panel rounded-xl p-6 lg:col-span-5"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-medium text-sky-300">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>ID &amp; PIN Generator</span>
                </div>
                <span className="text-xs text-slate-400 tabular-nums">
                  {members.filter((m) => m.role === 'student').length} students
                  {' · '}
                  {members.filter((m) => m.role === 'teacher').length} teachers
                </span>
              </div>

              <h2 className="mt-2 font-display text-lg font-semibold text-slate-100">
                Provision Cohort Access
              </h2>

              {/* Mode Switcher */}
              <div
                role="tablist"
                aria-label="Member provisioning mode"
                className="mt-4 grid grid-cols-2 rounded-lg border border-slate-800 bg-slate-950/70 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={provisionMode === 'single'}
                  onClick={() => setProvisionMode('single')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    provisionMode === 'single'
                      ? 'bg-indigo-500 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Single ID</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={provisionMode === 'batch'}
                  onClick={() => setProvisionMode('batch')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    provisionMode === 'batch'
                      ? 'bg-indigo-500 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Batch Generate IDs</span>
                </button>
              </div>

              {provisionMode === 'single' ? (
                <form onSubmit={handleAddMember} className="mt-5 space-y-4">
                  <div>
                    <span className="block text-xs font-medium text-slate-300">
                      Role
                    </span>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      {(['student', 'teacher'] as const).map((role) => (
                        <button
                          key={role}
                          type="button"
                          onClick={() => handleSingleRoleSelect(role)}
                          className={`rounded-lg border px-3 py-2 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                            newMemberRole === role
                              ? 'border-indigo-400/70 bg-indigo-500/20 text-indigo-200'
                              : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                          }`}
                        >
                          {role}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="admin-member-id"
                        className="block text-xs font-medium text-slate-300"
                      >
                        Member ID
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          userEditedMemberIdRef.current = false;
                          setNewMemberId(
                            generateNextMemberId(newMemberRole, existingMemberIds)
                          );
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-300 hover:text-sky-200 whitespace-nowrap"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                        <span>Next {newMemberRole === 'teacher' ? 'TCH' : 'STU'} ID</span>
                      </button>
                    </div>
                    <input
                      id="admin-member-id"
                      type="text"
                      value={newMemberId}
                      onChange={(e) => {
                        userEditedMemberIdRef.current = true;
                        setNewMemberId(e.target.value.toUpperCase());
                      }}
                      placeholder={newMemberRole === 'student' ? 'STU-104' : 'TCH-102'}
                      className="cosmic-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm uppercase"
                      required
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-member-name"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Full Name
                    </label>
                    <input
                      id="admin-member-name"
                      type="text"
                      value={newMemberName}
                      onChange={(e) => setNewMemberName(e.target.value)}
                      placeholder={
                        newMemberRole === 'teacher'
                          ? 'Prof. Sora Takahashi'
                          : 'Sora Takahashi'
                      }
                      className="cosmic-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm"
                      required
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="admin-member-pin"
                        className="block text-xs font-medium text-slate-300"
                      >
                        Access PIN
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setNewMemberPin(generateNumericPin(4));
                          setShowSinglePin(true);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-300 hover:text-sky-200 whitespace-nowrap"
                      >
                        <KeyRound className="h-3 w-3" aria-hidden="true" />
                        <span>Generate PIN</span>
                      </button>
                    </div>
                    <div className="relative mt-1.5">
                      <input
                        id="admin-member-pin"
                        type={showSinglePin ? 'text' : 'password'}
                        value={newMemberPin}
                        onChange={(e) => setNewMemberPin(e.target.value)}
                        placeholder="Minimum 4 characters"
                        className="cosmic-input w-full rounded-lg py-2 pl-3 pr-10 font-mono text-sm"
                        required
                      />
                      <button
                        type="button"
                        aria-label={showSinglePin ? 'Hide PIN' : 'Show PIN'}
                        onClick={() => setShowSinglePin((prev) => !prev)}
                        className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-200"
                      >
                        {showSinglePin ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-member-email"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Google Email (optional)
                    </label>
                    <input
                      id="admin-member-email"
                      type="email"
                      value={newMemberEmail}
                      onChange={(e) => setNewMemberEmail(e.target.value)}
                      placeholder="member@school.edu"
                      className="cosmic-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm"
                    />
                  </div>

                  {memberError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200"
                    >
                      {memberError}
                    </div>
                  )}

                  {memberNotice && (
                    <div
                      role="status"
                      className="rounded-lg border border-emerald-500/35 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-200"
                    >
                      {memberNotice}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={savingMember}
                    className="w-full rounded-lg bg-indigo-500 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-400 disabled:opacity-60 whitespace-nowrap"
                  >
                    {savingMember
                      ? 'Creating ID...'
                      : `Create ${newMemberRole === 'teacher' ? 'Teacher' : 'Student'} ID`}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleBatchGenerate} className="mt-5 space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <span className="block text-xs font-medium text-slate-300">
                        Batch Role
                      </span>
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                        {(['student', 'teacher'] as const).map((role) => (
                          <button
                            key={role}
                            type="button"
                            onClick={() => setBatchRole(role)}
                            className={`rounded-lg border px-2.5 py-2 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                              batchRole === role
                                ? 'border-indigo-400/70 bg-indigo-500/20 text-indigo-200'
                                : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                            }`}
                          >
                            {role}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="batch-count"
                        className="block text-xs font-medium text-slate-300"
                      >
                        Number of IDs (1–50)
                      </label>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <input
                          id="batch-count"
                          type="number"
                          min={1}
                          max={50}
                          value={batchCount}
                          onChange={(e) =>
                            setBatchCount(
                              Math.max(1, Math.min(50, Number(e.target.value) || 1))
                            )
                          }
                          className="cosmic-input w-full rounded-lg px-3 py-2 font-mono text-sm tabular-nums"
                        />
                        {[5, 10, 20].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setBatchCount(preset)}
                            className={`rounded-md border px-2 py-2 font-mono text-xs tabular-nums transition-colors shrink-0 ${
                              batchCount === preset
                                ? 'border-indigo-400/70 bg-indigo-500/20 text-indigo-200'
                                : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <span className="block text-xs font-medium text-slate-300">
                        PIN Generation
                      </span>
                      {batchPinMode === 'random' && (
                        <button
                          type="button"
                          onClick={() => setBatchPinSeedKey((k) => k + 1)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-300 hover:text-sky-200 whitespace-nowrap"
                        >
                          <RefreshCw className="h-3 w-3" aria-hidden="true" />
                          <span>Re-roll PINs</span>
                        </button>
                      )}
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setBatchPinMode('random')}
                        className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                          batchPinMode === 'random'
                            ? 'border-indigo-400/70 bg-indigo-500/20 text-indigo-200'
                            : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Unique PIN Each
                      </button>
                      <button
                        type="button"
                        onClick={() => setBatchPinMode('shared')}
                        className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                          batchPinMode === 'shared'
                            ? 'border-indigo-400/70 bg-indigo-500/20 text-indigo-200'
                            : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Shared Cohort PIN
                      </button>
                    </div>

                    {batchPinMode === 'shared' && (
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          type="text"
                          aria-label="Shared batch PIN"
                          value={batchSharedPin}
                          onChange={(e) => setBatchSharedPin(e.target.value)}
                          placeholder="Min 4 chars"
                          className="cosmic-input w-full rounded-lg px-3 py-2 font-mono text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setBatchSharedPin(generateNumericPin(4))}
                          className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-200 hover:border-indigo-400/50 whitespace-nowrap shrink-0"
                        >
                          Random
                        </button>
                      </div>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="batch-names"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Names List (optional, one per line)
                    </label>
                    <textarea
                      id="batch-names"
                      rows={3}
                      value={batchNamesText}
                      onChange={(e) => setBatchNamesText(e.target.value)}
                      placeholder={'Riya Sharma\nKenji Sato\nNoah Brooks'}
                      className="cosmic-input mt-1.5 w-full rounded-lg px-3 py-2 text-xs"
                    />
                  </div>

                  {/* Live Preview */}
                  <div className="rounded-lg border border-slate-800/90 bg-[#070913]/80 p-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Preview Queue</span>
                      <span className="font-mono tabular-nums text-sky-300">
                        {batchPreviewDrafts[0]?.memberId}
                        {batchPreviewDrafts.length > 1
                          ? ` .. ${batchPreviewDrafts[batchPreviewDrafts.length - 1]?.memberId}`
                          : ''}
                      </span>
                    </div>
                    <div className="mt-2 space-y-1">
                      {batchPreviewDrafts.slice(0, 4).map((draft) => (
                        <div
                          key={draft.memberId}
                          className="flex items-center justify-between text-xs text-slate-300"
                        >
                          <span className="truncate pr-2">
                            <span className="font-mono text-slate-100">
                              {draft.memberId}
                            </span>
                            <span className="mx-1.5 text-slate-600">·</span>
                            <span>{draft.name}</span>
                          </span>
                          <span className="font-mono text-[11px] text-amber-300 shrink-0 tabular-nums">
                            PIN {draft.pin}
                          </span>
                        </div>
                      ))}
                      {batchPreviewDrafts.length > 4 && (
                        <div className="pt-0.5 text-[11px] text-slate-500">
                          +{batchPreviewDrafts.length - 4} more{' '}
                          {batchRole === 'teacher' ? 'teachers' : 'students'} queued
                        </div>
                      )}
                    </div>
                  </div>

                  {memberError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200"
                    >
                      {memberError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={savingBatch}
                    className="w-full rounded-lg bg-indigo-500 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-400 disabled:opacity-60 whitespace-nowrap"
                  >
                    {savingBatch
                      ? 'Generating Roster...'
                      : `Generate & Create ${batchPreviewDrafts.length} ${
                          batchRole === 'teacher' ? 'Teacher' : 'Student'
                        } ID${batchPreviewDrafts.length > 1 ? 's' : ''}`}
                  </button>
                </form>
              )}
            </section>

            {/* Right Column: Credentials Receipt + Member Directory */}
            <div className="space-y-6 lg:col-span-7">
              {issuedCredentials.length > 0 && (
                <section
                  aria-label="Newly issued member credentials"
                  className="cosmic-panel rounded-xl border-sky-400/35 p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3.5">
                    <div>
                      <h2 className="font-display text-base font-semibold text-slate-50">
                        Issued Credentials ({issuedCredentials.length})
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Share or export these IDs and PINs now. Plaintext PINs
                        clear when dismissed.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyIssuedCredentials()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-indigo-400/50 whitespace-nowrap shrink-0"
                      >
                        {copiedCredentials ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{copiedCredentials ? 'Copied' : 'Copy All'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadIssuedCsv}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-400/50 whitespace-nowrap shrink-0"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Download CSV</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIssuedCredentials([])}
                        className="rounded-lg px-2.5 py-1.5 text-xs text-slate-400 hover:text-slate-200 whitespace-nowrap shrink-0"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 max-h-56 overflow-y-auto divide-y divide-slate-800/60">
                    {issuedCredentials.map((cred, idx) => (
                      <div
                        key={`${cred.memberId}-${idx}`}
                        className="flex items-center justify-between gap-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono font-medium text-sky-300 shrink-0">
                            {cred.memberId}
                          </span>
                          <span className="truncate text-slate-200">
                            {cred.name}
                          </span>
                          <span className="text-slate-500 capitalize shrink-0">
                            {cred.role}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-[11px] text-slate-400">
                            {cred.action === 'reset' ? 'PIN Reset' : 'Created'}
                          </span>
                          <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-amber-300 tabular-nums border border-slate-800">
                            {cred.pin}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Member Directory */}
              <section
                aria-label="Member ID directory"
                className="cosmic-panel rounded-xl p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-slate-100">
                      Authorized Members ({filteredMembers.length})
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Only listed Member IDs can access the platform.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        aria-label="Search member ID or name"
                        value={memberSearch}
                        onChange={(e) => setMemberSearch(e.target.value)}
                        placeholder="Search ID or name..."
                        className="cosmic-input w-44 rounded-lg py-1.5 pl-8 pr-2.5 text-xs"
                      />
                    </div>
                    <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950/70 p-0.5">
                      {(['all', 'student', 'teacher'] as const).map((filter) => (
                        <button
                          key={filter}
                          type="button"
                          onClick={() => setMemberRoleFilter(filter)}
                          className={`rounded-md px-2.5 py-1 text-xs capitalize transition-colors whitespace-nowrap ${
                            memberRoleFilter === filter
                              ? 'bg-indigo-500 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {filter === 'all' ? 'All' : `${filter}s`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {adminAccountNotice && (
                  <div
                    role="status"
                    className="mt-4 rounded-lg border border-emerald-500/35 bg-emerald-950/30 px-3.5 py-2 text-xs text-emerald-200"
                  >
                    {adminAccountNotice}
                  </div>
                )}

                {editingAdminId !== null && (
                  <form
                    onSubmit={handleSaveAdminAccount}
                    className="mt-4 rounded-xl border border-indigo-400/35 bg-slate-950/75 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-semibold text-slate-100">
                          Reset Admin Member ID
                        </h3>
                        {envAdminConfigured && (
                          <p className="mt-0.5 text-[11px] text-amber-200/90">
                            Updates your database Admin ID immediately; also update or
                            clear <span className="font-mono">ADMIN_MEMBER_ID</span> in
                            Secrets so Secrets match.
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAdminId(null);
                          setAdminPinDraft('');
                          setAdminAccountError(null);
                        }}
                        className="text-xs text-slate-400 hover:text-slate-200 whitespace-nowrap"
                      >
                        Cancel
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="reset-admin-id-input"
                          className="block text-[11px] font-medium text-slate-300"
                        >
                          New Admin Member ID
                        </label>
                        <input
                          id="reset-admin-id-input"
                          type="text"
                          value={adminIdDraft}
                          onChange={(e) => setAdminIdDraft(e.target.value)}
                          placeholder="ADM-002"
                          className="cosmic-input mt-1 w-full rounded-lg px-3 py-1.5 font-mono text-xs uppercase"
                          required
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="reset-admin-pin-input"
                          className="block text-[11px] font-medium text-slate-300"
                        >
                          New PIN (optional)
                        </label>
                        <input
                          id="reset-admin-pin-input"
                          type="text"
                          value={adminPinDraft}
                          onChange={(e) => setAdminPinDraft(e.target.value)}
                          placeholder="Leave blank to keep current"
                          className="cosmic-input mt-1 w-full rounded-lg px-3 py-1.5 font-mono text-xs"
                        />
                      </div>
                    </div>
                    {adminAccountError && (
                      <div
                        role="alert"
                        className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200"
                      >
                        {adminAccountError}
                      </div>
                    )}
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingAdminAccount}
                        className="rounded-lg bg-indigo-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-60 whitespace-nowrap"
                      >
                        {savingAdminAccount ? 'Saving...' : 'Save Admin ID'}
                      </button>
                    </div>
                  </form>
                )}

                {loadingMembers ? (
                  <div className="py-10 text-center text-sm text-slate-400">
                    Loading roster...
                  </div>
                ) : filteredMembers.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-400">
                    No matching members in the roster.
                  </div>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-800/80 text-xs text-slate-400">
                          <th className="py-2.5 pr-4 font-medium">Member ID</th>
                          <th className="py-2.5 px-4 font-medium">Name</th>
                          <th className="py-2.5 px-4 font-medium">Role</th>
                          <th className="py-2.5 px-4 font-medium text-right">
                            Streak
                          </th>
                          <th className="py-2.5 pl-4 font-medium text-right">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {filteredMembers.map((member) => (
                          <tr key={member.id} className="hover:bg-slate-800/30">
                            <td className="py-3 pr-4 font-mono text-xs text-slate-200 whitespace-nowrap">
                              {member.memberId}
                            </td>
                            <td className="py-3 px-4 font-medium text-slate-100">
                              {member.name}
                            </td>
                            <td className="py-3 px-4 capitalize text-xs text-indigo-300">
                              {member.role}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-amber-300">
                              {member.role === 'student'
                                ? `${member.streakCount}d`
                                : '—'}
                            </td>
                            <td className="py-3 pl-4 text-right whitespace-nowrap">
                              {member.role === 'admin' ? (
                                member.id === user.id ? (
                                  <button
                                    type="button"
                                    aria-label={`Reset Admin ID for ${member.memberId}`}
                                    onClick={() => {
                                      setResetTargetId(null);
                                      setConfirmDeleteMemberId(null);
                                      setAdminAccountNotice(null);
                                      setAdminAccountError(null);
                                      setEditingAdminId(member.id);
                                      setAdminIdDraft(member.memberId);
                                      setAdminPinDraft('');
                                    }}
                                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-sky-300 transition-colors hover:bg-sky-950/50 hover:text-sky-200"
                                  >
                                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Reset Admin ID</span>
                                  </button>
                                ) : (
                                  <span className="text-xs text-slate-500">
                                    Protected
                                  </span>
                                )
                              ) : resetTargetId === member.id ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    aria-label={`New PIN for ${member.memberId}`}
                                    value={resetPinValue}
                                    onChange={(e) => setResetPinValue(e.target.value)}
                                    className="cosmic-input w-20 rounded-md px-2 py-1 font-mono text-xs"
                                    placeholder="PIN"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setResetPinValue(generateNumericPin(4))
                                    }
                                    title="Generate new random PIN"
                                    className="rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:border-indigo-400/50"
                                  >
                                    Auto
                                  </button>
                                  <button
                                    type="button"
                                    disabled={savingResetPin}
                                    onClick={() => void handleResetMemberPin(member)}
                                    className="rounded-md bg-indigo-500 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-400 disabled:opacity-60"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setResetTargetId(null);
                                      setResetPinValue('');
                                    }}
                                    className="px-1.5 py-1 text-xs text-slate-400 hover:text-slate-200"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : confirmDeleteMemberId === member.id ? (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteMember(member.id)}
                                    className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-500"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteMemberId(null)}
                                    className="rounded-md px-2 py-1 text-xs text-slate-400 hover:text-slate-200"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    aria-label={`Reset PIN for ${member.memberId}`}
                                    onClick={() => {
                                      setConfirmDeleteMemberId(null);
                                      setResetTargetId(member.id);
                                      setResetPinValue(generateNumericPin(4));
                                    }}
                                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-sky-300 transition-colors hover:bg-sky-950/50 hover:text-sky-200"
                                  >
                                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Reset PIN</span>
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Remove ${member.memberId}`}
                                    onClick={() => {
                                      setResetTargetId(null);
                                      setConfirmDeleteMemberId(member.id);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-rose-300 transition-colors hover:bg-rose-950/50 hover:text-rose-200"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Remove</span>
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {activeTab === 'problems' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            {/* Create Java Problem Form */}
            <section
              aria-label="Create new Java problem"
              className="cosmic-panel rounded-xl p-6 lg:col-span-7"
            >
              <h2 className="font-display text-lg font-semibold text-slate-100">
                Create New Java Problem
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Define starter code with <span className="font-mono">public class Main</span>{' '}
                and input/output test cases for Judge0 CE grading.
              </p>

              <form onSubmit={handleCreateProblem} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="sm:col-span-1">
                    <label
                      htmlFor="prob-title"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Problem Title
                    </label>
                    <input
                      id="prob-title"
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Sum of Two Numbers"
                      className="cosmic-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm"
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prob-difficulty"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Difficulty
                    </label>
                    <select
                      id="prob-difficulty"
                      value={difficulty}
                      onChange={(e) =>
                        setDifficulty(
                          e.target.value as 'Easy' | 'Medium' | 'Hard'
                        )
                      }
                      className="cosmic-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm"
                    >
                      <option value="Easy">Easy</option>
                      <option value="Medium">Medium</option>
                      <option value="Hard">Hard</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="prob-topic"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Topic
                    </label>
                    <input
                      id="prob-topic"
                      type="text"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      placeholder="Loops & Arithmetic"
                      className="cosmic-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="prob-description"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Problem Description
                  </label>
                  <textarea
                    id="prob-description"
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Read two integers from standard input and print their sum."
                    className="cosmic-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="prob-starter"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Starter Java Code
                  </label>
                  <textarea
                    id="prob-starter"
                    rows={5}
                    value={starterCode}
                    onChange={(e) => setStarterCode(e.target.value)}
                    className="cosmic-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-xs"
                    required
                  />
                </div>

                <div className="space-y-3 border-t border-slate-800/80 pt-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-200">
                      Test Cases ({testCases.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setTestCases((prev) => [
                          ...prev,
                          { input: '', expectedOutput: '', isHidden: true },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-200 hover:border-indigo-400/50"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Test Case</span>
                    </button>
                  </div>

                  {testCases.map((tc, index) => (
                    <div
                      key={index}
                      className="rounded-lg border border-slate-800/90 bg-[#070913]/80 p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-300">
                          Case #{index + 1}
                        </span>
                        <div className="flex items-center gap-3">
                          <label className="inline-flex items-center gap-1.5 text-slate-400 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={tc.isHidden}
                              onChange={(e) =>
                                setTestCases((prev) =>
                                  prev.map((item, idx) =>
                                    idx === index
                                      ? { ...item, isHidden: e.target.checked }
                                      : item
                                  )
                                )
                              }
                            />
                            <span>Hidden test</span>
                          </label>
                          {testCases.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setTestCases((prev) =>
                                  prev.filter((_, idx) => idx !== index)
                                )
                              }
                              className="text-rose-300 hover:text-rose-200"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor={`tc-in-${index}`}
                            className="block text-[11px] text-slate-400"
                          >
                            Standard Input (stdin)
                          </label>
                          <textarea
                            id={`tc-in-${index}`}
                            rows={2}
                            value={tc.input}
                            onChange={(e) =>
                              setTestCases((prev) =>
                                prev.map((item, idx) =>
                                  idx === index
                                    ? { ...item, input: e.target.value }
                                    : item
                                )
                              )
                            }
                            placeholder="3 5"
                            className="cosmic-input mt-1 w-full rounded-md px-2.5 py-1.5 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`tc-out-${index}`}
                            className="block text-[11px] text-slate-400"
                          >
                            Expected Output (stdout)
                          </label>
                          <textarea
                            id={`tc-out-${index}`}
                            rows={2}
                            value={tc.expectedOutput}
                            onChange={(e) =>
                              setTestCases((prev) =>
                                prev.map((item, idx) =>
                                  idx === index
                                    ? { ...item, expectedOutput: e.target.value }
                                    : item
                                )
                              )
                            }
                            placeholder="8"
                            className="cosmic-input mt-1 w-full rounded-md px-2.5 py-1.5 font-mono text-xs"
                            required
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {problemError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200"
                  >
                    {problemError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={savingProblem}
                  className="rounded-lg bg-indigo-500 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-400 disabled:opacity-60 whitespace-nowrap"
                >
                  {savingProblem ? 'Publishing Problem...' : 'Publish Java Problem'}
                </button>
              </form>
            </section>

            {/* Existing Problems Bank */}
            <section
              aria-label="Published Java problems"
              className="cosmic-panel rounded-xl p-6 lg:col-span-5"
            >
              <div className="border-b border-slate-800/80 pb-4">
                <h2 className="font-display text-lg font-semibold text-slate-100">
                  Problem Bank ({problems.length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  All active coding challenges visible to students.
                </p>
              </div>

              {loadingProblems ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  Loading problem bank...
                </div>
              ) : (
                <div className="mt-4 divide-y divide-slate-800/60">
                  {problems.map((problem) => (
                    <div
                      key={problem.id}
                      className="flex items-start justify-between gap-3 py-3.5"
                    >
                      <div>
                        <div className="font-medium text-slate-100">
                          {problem.title}
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                          <span>{problem.difficulty}</span>
                          <span aria-hidden="true">·</span>
                          <span>{problem.topic}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {problem.testCases.length} cases
                          </span>
                        </div>
                      </div>

                      {confirmDeleteProblemId === problem.id ? (
                        <div className="inline-flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleDeleteProblem(problem.id)}
                            className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-500"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProblemId(null)}
                            className="px-2 py-1 text-xs text-slate-400 hover:text-slate-200"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete ${problem.title}`}
                          onClick={() => setConfirmDeleteProblemId(problem.id)}
                          className="rounded-md px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-950/50 shrink-0"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
