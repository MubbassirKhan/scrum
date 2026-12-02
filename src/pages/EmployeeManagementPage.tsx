import { useState, useEffect, useCallback, type FormEvent } from 'react';
import { Users, Plus, Shield, UserCheck, UserX } from 'lucide-react';
import { supabase } from '../utils/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { Profile, Team, TeamMember, UserRole } from '../types/database';

export function EmployeeManagementPage() {
  const { user } = useAuth();
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [memberships, setMemberships] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);

  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamDesc, setNewTeamDesc] = useState('');
  const [assignTeamId, setAssignTeamId] = useState('');
  const [assignUserId, setAssignUserId] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    const [empRes, teamRes, memRes] = await Promise.all([
      supabase.from('profiles').select('*').order('full_name'),
      supabase.from('teams').select('*').order('name'),
      supabase.from('team_members').select('*'),
    ]);
    if (empRes.data) setEmployees(empRes.data as Profile[]);
    if (teamRes.data) setTeams(teamRes.data as Team[]);
    if (memRes.data) setMemberships(memRes.data as TeamMember[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRoleChange = async (empId: string, newRole: UserRole) => {
    await supabase.from('profiles').update({ role: newRole }).eq('id', empId);
    loadData();
  };

  const handleToggleActive = async (emp: Profile) => {
    await supabase
      .from('profiles')
      .update({ is_active: !emp.is_active })
      .eq('id', emp.id);
    loadData();
  };

  const handleCreateTeam = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim()) return;
    await supabase.from('teams').insert({
      name: newTeamName.trim(),
      description: newTeamDesc.trim() || null,
      lead_id: user?.id || null,
    });
    setNewTeamName('');
    setNewTeamDesc('');
    loadData();
  };

  const handleAssignToTeam = async (e: FormEvent) => {
    e.preventDefault();
    if (!assignTeamId || !assignUserId) return;
    await supabase
      .from('team_members')
      .upsert(
        { team_id: assignTeamId, user_id: assignUserId },
        { onConflict: 'team_id,user_id' }
      );
    setAssignUserId('');
    loadData();
  };

  const getEmployeeTeams = (empId: string) => {
    const teamIds = memberships
      .filter((m) => m.user_id === empId)
      .map((m) => m.team_id);
    return teams.filter((t) => teamIds.includes(t.id));
  };

  return (
    <div className="space-y-6">
      {/* Teams Creation & Assignment */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleCreateTeam}
          className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-3"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Plus className="w-4 h-4 text-blue-600" />
            Create Team
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={newTeamName}
              onChange={(e) => setNewTeamName(e.target.value)}
              placeholder="Team name (e.g., Core Platform)"
              className="px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
            <input
              type="text"
              value={newTeamDesc}
              onChange={(e) => setNewTeamDesc(e.target.value)}
              placeholder="Description (optional)"
              className="px-3 py-2 text-xs border border-slate-300 rounded-md"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
          >
            Add Team
          </button>
        </form>

        <form
          onSubmit={handleAssignToTeam}
          className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-3"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Users className="w-4 h-4 text-indigo-600" />
            Assign Employee to Team
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              required
              value={assignUserId}
              onChange={(e) => setAssignUserId(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
            >
              <option value="">Select Employee</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.full_name}
                </option>
              ))}
            </select>
            <select
              required
              value={assignTeamId}
              onChange={(e) => setAssignTeamId(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
            >
              <option value="">Select Team</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="px-4 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
          >
            Assign Member
          </button>
        </form>
      </div>

      {/* Employees Table */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            All Employees ({employees.length})
          </h3>
        </div>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <tr>
                  <th className="py-3 px-4 font-semibold">Employee</th>
                  <th className="py-3 px-4 font-semibold">Department / Title</th>
                  <th className="py-3 px-4 font-semibold">Teams</th>
                  <th className="py-3 px-4 font-semibold">Role</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((emp) => {
                  const empTeams = getEmployeeTeams(emp.id);
                  return (
                    <tr key={emp.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{emp.full_name}</p>
                        <p className="text-[11px] text-slate-500">{emp.email}</p>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        <p>{emp.department || '—'}</p>
                        <p className="text-[11px] text-slate-400">{emp.job_title || '—'}</p>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1">
                          {empTeams.length === 0 ? (
                            <span className="text-slate-400">None</span>
                          ) : (
                            empTeams.map((t) => (
                              <span
                                key={t.id}
                                className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[11px] text-slate-700"
                              >
                                {t.name}
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="inline-flex items-center gap-1.5">
                          <Shield className="w-3.5 h-3.5 text-slate-400" />
                          <select
                            value={emp.role}
                            onChange={(e) =>
                              handleRoleChange(emp.id, e.target.value as UserRole)
                            }
                            className="px-2 py-1 border border-slate-300 rounded bg-white text-xs"
                          >
                            <option value="employee">Employee</option>
                            <option value="admin">Team Lead / Admin</option>
                          </select>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {emp.is_active ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-medium">
                            <UserCheck className="w-3 h-3" /> Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-medium">
                            <UserX className="w-3 h-3" /> Inactive
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(emp)}
                          className="text-xs font-medium text-blue-600 hover:underline"
                        >
                          {emp.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
