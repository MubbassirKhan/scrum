import { supabase } from '../utils/supabase';
import type { AppSettings } from '../types/models';

export const settingsService = {
  async get(): Promise<AppSettings> {
    const { data, error } = await supabase
      .from('app_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (data) return data as AppSettings;

    const defaults = {
      id: 1,
      company_name: 'Scrum Master Enterprise',
      workday_start_time: '09:30:00',
    };
    const { data: created, error: createError } = await supabase
      .from('app_settings')
      .insert(defaults)
      .select('*')
      .maybeSingle();

    if (created) return created as AppSettings;
    if (createError?.code === '23505') {
      const { data: existing, error: readError } = await supabase
        .from('app_settings')
        .select('*')
        .eq('id', 1)
        .maybeSingle();
      if (readError) throw new Error(readError.message);
      if (existing) return existing as AppSettings;
    }
    throw new Error(createError?.message || 'Could not initialize application settings.');
  },

  async update(payload: {
    company_name: string;
    workday_start_time: string;
  }): Promise<AppSettings> {
    const { data, error } = await supabase
      .from('app_settings')
      .upsert({
        id: 1,
        company_name: payload.company_name.trim(),
        workday_start_time: payload.workday_start_time,
      }, { onConflict: 'id' })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as AppSettings;
  },
};
