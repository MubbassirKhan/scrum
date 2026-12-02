import { supabase } from '../utils/supabase';
import type {
  CheckinAuditLog,
  CheckinRecord,
  LanStatusResponse,
} from '../types/models';

const CHECKIN_SELECT =
  '*, employee:employees!checkins_e_id_fkey(id, name, mail, department, designation, employee_code)';

export const attendanceService = {
  async listByEmployee(employeeId: string): Promise<CheckinRecord[]> {
    const { data, error } = await supabase
      .from('checkins')
      .select(CHECKIN_SELECT)
      .eq('e_id', employeeId)
      .order('date', { ascending: false })
      .order('intime', { ascending: false })
      .limit(120);
    if (error) throw new Error(error.message);
    return (data as unknown as CheckinRecord[]) || [];
  },

  async listAll(): Promise<CheckinRecord[]> {
    const { data, error } = await supabase
      .from('checkins')
      .select(CHECKIN_SELECT)
      .order('date', { ascending: false })
      .order('intime', { ascending: false })
      .limit(300);
    if (error) throw new Error(error.message);
    return (data as unknown as CheckinRecord[]) || [];
  },

  async getLanStatus(): Promise<LanStatusResponse> {
    const { data, error } = await supabase.functions.invoke('attendance-action', {
      body: { action: 'status' },
    });

    if (error) {
      return {
        authorized: false,
        clientIp: 'unavailable',
        configuredCount: 0,
        message:
          'Attendance is only available through the authorized office network. Please connect to the office LAN.',
      };
    }

    return data as LanStatusResponse;
  },

  async checkIn(employeeId: string): Promise<CheckinRecord> {
    const { data, error } = await supabase.functions.invoke('attendance-action', {
      body: { action: 'checkin', employeeId },
    });

    if (error) {
      throw new Error(error.message || 'Check-in failed.');
    }
    if (data?.error) {
      throw new Error(data.error);
    }
    return data.checkin as CheckinRecord;
  },

  async checkOut(employeeId: string): Promise<CheckinRecord> {
    const { data, error } = await supabase.functions.invoke('attendance-action', {
      body: { action: 'checkout', employeeId },
    });

    if (error) {
      throw new Error(error.message || 'Check-out failed.');
    }
    if (data?.error) {
      throw new Error(data.error);
    }
    return data.checkin as CheckinRecord;
  },

  async correctCheckin(params: {
    checkin: CheckinRecord;
    adminId: string;
    newIntime: string;
    newOuttime: string | null;
    reason: string;
  }): Promise<void> {
    const { checkin, adminId, newIntime, newOuttime, reason } = params;

    const { error: updateErr } = await supabase
      .from('checkins')
      .update({
        intime: newIntime,
        outtime: newOuttime,
        date: newIntime.slice(0, 10),
      })
      .eq('id', checkin.id);

    if (updateErr) throw new Error(updateErr.message);

    const { error: auditErr } = await supabase.from('checkin_audit_logs').insert({
      checkin_id: checkin.id,
      edited_by: adminId,
      previous_intime: checkin.intime,
      previous_outtime: checkin.outtime,
      new_intime: newIntime,
      new_outtime: newOuttime,
      reason: reason.trim(),
    });

    if (auditErr) throw new Error(auditErr.message);
  },

  async listAuditLogs(): Promise<CheckinAuditLog[]> {
    const { data, error } = await supabase
      .from('checkin_audit_logs')
      .select('*, admin:admin!checkin_audit_logs_edited_by_fkey(id, name, mail)')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return (data as unknown as CheckinAuditLog[]) || [];
  },
};
