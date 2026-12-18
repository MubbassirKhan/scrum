import { useEffect, useRef } from 'react';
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
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => {
            void onChange();
          }, 180);
        }
      )
      .subscribe();

    return () => {
      if (timer.current) clearTimeout(timer.current);
      supabase.removeChannel(sub);
    };
  }, [channel, table, filter, enabled, onChange]);
}
