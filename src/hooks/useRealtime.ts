import { useEffect } from 'react';
import { isSupabaseConfigured, supabase } from '../utils/supabase';

interface UseRealtimeParams {
  channel: string;
  table: string;
  filter?: string;
  enabled?: boolean;
  onChange: () => void;
}

export function useRealtime({
  channel,
  table,
  filter,
  enabled = true,
  onChange,
}: UseRealtimeParams) {
  useEffect(() => {
    if (!isSupabaseConfigured || !enabled) return;

    const sub = supabase
      .channel(channel)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table,
          ...(filter ? { filter } : {}),
        },
        () => {
          onChange();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(sub);
    };
  }, [channel, table, filter, enabled, onChange]);
}
