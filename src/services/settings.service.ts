import { supabase } from '../utils/supabase';
import type { AppSettings } from '../types/models';

export const settingsService = {
  async get(): Promise<AppSettings> {
    const { data, error } = await supabase
      .from('app_settings')
      .select('*')
      .eq('id', 1)
      .single();
    if (error) throw new Error(error.message);
    return data as AppSettings;
  },

  async update(payload: {
    company_name: string;
    workday_start_time: string;
  }): Promise<AppSettings> {
    const { data, error } = await supabase
      .from('app_settings')
      .update({
        company_name: payload.company_name.trim(),
        workday_start_time: payload.workday_start_time,
      })
      .eq('id', 1)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as AppSettings;
  },
};
