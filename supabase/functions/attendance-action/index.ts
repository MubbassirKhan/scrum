// Supabase Edge Function: attendance-action
// Verifies employee existence/active status before inserting/updating public.checkins.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    const body = await req.json().catch(() => ({}));
    const action = body?.action as 'checkin' | 'checkout' | undefined;
    const employeeId = body?.employeeId as string | undefined;

    if (!action || !['checkin', 'checkout'].includes(action)) {
      return new Response(JSON.stringify({ error: 'Invalid action' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!employeeId) {
      return new Response(JSON.stringify({ error: 'Missing employeeId' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: employee } = await adminClient
      .from('employees')
      .select('id, is_active')
      .eq('id', employeeId)
      .maybeSingle();

    if (!employee || !employee.is_active) {
      return new Response(
        JSON.stringify({ error: 'Active employee profile not found.' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const nowIso = new Date().toISOString();
    const todayDate = nowIso.slice(0, 10);

    if (action === 'checkin') {
      const { data: active } = await adminClient
        .from('checkins')
        .select('id')
        .eq('e_id', employeeId)
        .is('outtime', null)
        .maybeSingle();

      if (active) {
        return new Response(
          JSON.stringify({ error: 'You already have an active check-in session.' }),
          { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const { data: inserted, error: insertErr } = await adminClient
        .from('checkins')
        .insert({
          e_id: employeeId,
          intime: nowIso,
          date: todayDate,
        })
        .select('*')
        .single();

      if (insertErr) {
        return new Response(JSON.stringify({ error: insertErr.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ checkin: inserted }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: activeSession } = await adminClient
      .from('checkins')
      .select('*')
      .eq('e_id', employeeId)
      .is('outtime', null)
      .order('intime', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!activeSession) {
      return new Response(
        JSON.stringify({ error: 'No active check-in session found to check out.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { data: updated, error: updateErr } = await adminClient
      .from('checkins')
      .update({ outtime: nowIso })
      .eq('id', activeSession.id)
      .select('*')
      .single();

    if (updateErr) {
      return new Response(JSON.stringify({ error: updateErr.message }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ checkin: updated }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
