// Supabase Edge Function: attendance-action
// Validates trusted edge client IP against admin-configured CIDR ranges
// and employee existence/active status before inserting/updating public.checkins.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function ipv4ToInt(ip: string): number | null {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    const val = Number(part);
    if (!Number.isInteger(val) || val < 0 || val > 255) return null;
    num = (num << 8) + val;
  }
  return num >>> 0;
}

function isIpInCidr(ip: string, cidrOrIp: string): boolean {
  const trimmed = cidrOrIp.trim();
  if (!trimmed) return false;

  if (!trimmed.includes('/')) {
    return ip.trim() === trimmed;
  }

  const [network, prefixStr] = trimmed.split('/');
  const prefix = Number(prefixStr);
  const ipInt = ipv4ToInt(ip);
  const netInt = ipv4ToInt(network);
  if (ipInt === null || netInt === null || !Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    return false;
  }

  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
  return (ipInt & mask) === (netInt & mask);
}

function getTrustedClientIp(req: Request): string {
  const cfIp = req.headers.get('cf-connecting-ip');
  if (cfIp) return cfIp.trim();

  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp.trim();

  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }

  return 'unknown';
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    const body = await req.json().catch(() => ({}));
    const action = body?.action as 'status' | 'checkin' | 'checkout' | undefined;
    const employeeId = body?.employeeId as string | undefined;

    if (!action || !['status', 'checkin', 'checkout'].includes(action)) {
      return new Response(JSON.stringify({ error: 'Invalid action' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: settings } = await adminClient
      .from('app_settings')
      .select('authorized_cidrs')
      .eq('id', 1)
      .maybeSingle();

    const authorizedCidrs: string[] = settings?.authorized_cidrs || [];
    const clientIp = getTrustedClientIp(req);
    const isAuthorized =
      authorizedCidrs.length > 0 &&
      clientIp !== 'unknown' &&
      authorizedCidrs.some((cidr) => isIpInCidr(clientIp, cidr));

    if (action === 'status') {
      return new Response(
        JSON.stringify({
          authorized: isAuthorized,
          clientIp,
          configuredCount: authorizedCidrs.length,
          message: isAuthorized
            ? 'Connected to authorized office network.'
            : 'Attendance is only available through the authorized office network. Please connect to the office LAN.',
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!isAuthorized) {
      return new Response(
        JSON.stringify({
          error:
            'Attendance is only available through the authorized office network. Please connect to the office LAN.',
          clientIp,
        }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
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
