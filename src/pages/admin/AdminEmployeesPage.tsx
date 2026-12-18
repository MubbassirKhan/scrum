import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Edit2,
  Search,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import { employeesService } from '../../services/employees.service';
import { tasksService } from '../../services/tasks.service';
import { attendanceService } from '../../services/attendance.service';
import type { CheckinRecord, EmployeeRecord, TaskRecord } from '../../types/models';
import { TaskPriorityBadge, TaskStatusBadge } from '../../components/ui/Badges';
import { DropdownSelect } from '../../components/ui/DropdownSelect';
import { formatAttendanceRange, formatShortDate } from '../../utils/format';

export function AdminEmployeesPage() {
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');

  // Add / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<EmployeeRecord | null>(null);
  const [name, setName] = useState('');
  const [mail, setMail] = useState('');
  const [pswd, setPswd] = useState('');
  const [phone, setPhone] = useState('');
  const [designation, setDesignation] = useState('');
  const [department, setDepartment] = useState('Engineering');
  const [joiningDate, setJoiningDate] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nextEmployeeCodePreview = () => {
    const highestSavedCode = employees.reduce((highest, employee) => {
      const suffix = employee.employee_code?.match(/^EMP-(\d+)$/i)?.[1];
      return suffix ? Math.max(highest, Number(suffix)) : highest;
    }, 0);
    return `EMP-${String(highestSavedCode + 1).padStart(3, '0')}`;
  };

  // Detail Drawer
  const [detailEmp, setDetailEmp] = useState<EmployeeRecord | null>(null);
  const [detailTasks, setDetailTasks] = useState<TaskRecord[]>([]);
  const [detailCheckins, setDetailCheckins] = useState<CheckinRecord[]>([]);

  const loadEmployees = useCallback(async () => {
    try {
      const list = await employeesService.listAll();
      setEmployees(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  const openAddModal = () => {
    setEditingEmp(null);
    setName('');
    setMail('');
    setPswd('');
    setPhone('');
    setDesignation('');
    setDepartment('Engineering');
    setJoiningDate('');
    setEmployeeCode(nextEmployeeCodePreview());
    setError(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
  };

  const openEditModal = (emp: EmployeeRecord) => {
    setEditingEmp(emp);
    setName(emp.name);
    setMail(emp.mail);
    setPswd('');
    setPhone(emp.phone || '');
    setDesignation(emp.designation || '');
    setDepartment(emp.department || '');
    setJoiningDate(emp.joining_date || '');
    setEmployeeCode(emp.employee_code || '');
    setError(null);
    setModalOpen(true);
  };

  const openDetails = async (emp: EmployeeRecord) => {
    setDetailEmp(emp);
    const [t, c] = await Promise.all([
      tasksService.listByEmployee(emp.id),
      attendanceService.listByEmployee(emp.id),
    ]);
    setDetailTasks(t);
    setDetailCheckins(c);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      if (editingEmp) {
        await employeesService.update(editingEmp.id, {
          name: name.trim(),
          phone: phone.trim() || null,
          designation: designation.trim() || null,
          department: department.trim() || null,
          joining_date: joiningDate || null,
          employee_code: employeeCode.trim() || null,
          ...(pswd.trim().length >= 6 ? { pswd: pswd.trim() } : {}),
        });
      } else {
        await employeesService.create({
          name: name.trim(),
          mail: mail.trim(),
          pswd: pswd,
          phone,
          designation,
          department,
          joining_date: joiningDate || undefined,
          employee_code: employeeCode || undefined,
        });
      }
      setModalOpen(false);
      await loadEmployees();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (emp: EmployeeRecord) => {
    await employeesService.update(emp.id, { is_active: !emp.is_active });
    await loadEmployees();
  };

  const departments = Array.from(
    new Set(employees.map((e) => e.department).filter(Boolean) as string[])
  );

  const filtered = employees.filter((e) => {
    if (deptFilter !== 'ALL' && e.department !== deptFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        e.name.toLowerCase().includes(q) ||
        e.mail.toLowerCase().includes(q) ||
        (e.employee_code || '').toLowerCase().includes(q) ||
        (e.designation || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="section-line"><h2>Directory</h2><span>{filtered.length} of {employees.length} employees</span></div>
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, code..."
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md"
            />
          </div>
          <DropdownSelect ariaLabel="Department filter" value={deptFilter} onChange={setDeptFilter}
            className="task-filter-select" options={[
              { value: 'ALL', label: 'All Departments' },
              ...departments.map(department => ({ value: department, label: department })),
            ]} />
        </div>

        <button
          type="button"
          onClick={openAddModal}
          disabled={loading}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
        >
          <UserPlus className="w-4 h-4" />
          Add Employee
        </button>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Loading employees...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No employees found. Click &quot;Add Employee&quot; to create one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <tr>
                  <th className="py-3 px-4 font-semibold">Employee</th>
                  <th className="py-3 px-4 font-semibold">Code</th>
                  <th className="py-3 px-4 font-semibold">Designation</th>
                  <th className="py-3 px-4 font-semibold">Department</th>
                  <th className="py-3 px-4 font-semibold">Joined</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => openDetails(emp)}
                        className="text-left font-semibold text-slate-900 hover:text-blue-600"
                      >
                        {emp.name}
                      </button>
                      <p className="text-[11px] text-slate-500">{emp.mail}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {emp.employee_code || '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {emp.designation || '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {emp.department || '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {formatShortDate(emp.joining_date)}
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
                    <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openDetails(emp)}
                        className="text-slate-700 hover:underline font-medium"
                      >
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(emp)}
                        className="inline-flex items-center gap-1 text-blue-600 hover:underline font-medium"
                      >
                        <Edit2 className="w-3 h-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(emp)}
                        className="text-amber-700 hover:underline font-medium"
                      >
                        {emp.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Employee Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingEmp ? 'Edit Employee' : 'Add Employee'}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-3.5 max-h-[82vh] overflow-y-auto">
              {error && (
                <div className="p-2.5 rounded bg-red-50 border border-red-200 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Employee Code
                  </label>
                  <input
                    type="text"
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(e.target.value)}
                    readOnly
                    placeholder="Generated automatically"
                              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md read-only:bg-slate-50 read-only:text-slate-600"
                  />
                  {!editingEmp && <p className="mt-1 text-[10px] text-slate-500">Preview only. The final code is assigned when saved.</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    disabled={Boolean(editingEmp)}
                    value={mail}
                    onChange={(e) => setMail(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    {editingEmp ? 'New Password (optional)' : 'Password *'}
                  </label>
                  <input
                    type="password"
                    required={!editingEmp}
                    minLength={6}
                    value={pswd}
                    onChange={(e) => setPswd(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Designation
                  </label>
                  <input
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="Software Engineer"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Department
                  </label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Engineering"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Joining Date
                  </label>
                  <input
                    type="date"
                    value={joiningDate}
                    onChange={(e) => setJoiningDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingEmp ? 'Save Changes' : 'Create Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Employee Details Drawer */}
      {detailEmp && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
          <div className="w-full max-w-xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-start justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {detailEmp.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {detailEmp.employee_code || 'No Code'} · {detailEmp.designation || '—'} ·{' '}
                  {detailEmp.department || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailEmp(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-lg border border-slate-200">
                <div>
                  <span className="text-slate-500">Email:</span>{' '}
                  <strong className="text-slate-800">{detailEmp.mail}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Phone:</span>{' '}
                  <strong className="text-slate-800">{detailEmp.phone || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Joined:</span>{' '}
                  <strong className="text-slate-800">
                    {formatShortDate(detailEmp.joining_date)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Status:</span>{' '}
                  <strong className="text-slate-800">
                    {detailEmp.is_active ? 'Active' : 'Inactive'}
                  </strong>
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-slate-900 mb-2">
                  Tasks ({detailTasks.length})
                </h4>
                {detailTasks.length === 0 ? (
                  <p className="text-slate-500">No tasks assigned.</p>
                ) : (
                  <div className="space-y-2">
                    {detailTasks.map((t) => (
                      <div
                        key={t.id}
                        className="p-3 border border-slate-200 rounded-md flex items-center justify-between gap-2"
                      >
                        <span className="font-medium text-slate-800 truncate">
                          {t.task_name}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <TaskPriorityBadge priority={t.priority} />
                          <TaskStatusBadge status={t.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="font-semibold text-slate-900 mb-2">
                  Attendance History ({detailCheckins.length})
                </h4>
                {detailCheckins.length === 0 ? (
                  <p className="text-slate-500">No attendance records.</p>
                ) : (
                  <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                    {detailCheckins.slice(0, 15).map((c) => (
                      <div key={c.id} className="p-2.5 flex items-center justify-between">
                        <span className="font-medium text-slate-800">
                          {formatShortDate(c.date)}
                        </span>
                        <span className="text-slate-600 tabular-nums">
                          {formatAttendanceRange(c.intime, c.outtime, c.total_time)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
