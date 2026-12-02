import { useEffect } from 'react';
import { supabase, isSupabaseConfigured } from '../utils/supabase';

interface RealtimeOptions {
  channelName: string;
  table: string;
  event?: '*' | 'INSERT' | 'UPDATE' | 'DELETE';
  filter?: string;
  onChange: () => void;
  enabled?: boolean;
}

export function useRealtimeSubscription({
  channelName,
  table,
  event = '*',
  filter,
  onChange,
  enabled = true,
}: RealtimeOptions) {
  useEffect(() => {
    if (!isSupabaseConfigured || !enabled) return;

    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event,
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
      supabase.removeChannel(channel);
    };
  }, [channelName, table, event, filter, onChange, enabled]);
}
