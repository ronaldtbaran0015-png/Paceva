// Supabase Edge Function: delete-account
// Deploy with: supabase functions deploy delete-account
// Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Edge Function secrets.

import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', {headers: corsHeaders});
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({error: 'Method not allowed'}), {
      status: 405,
      headers: {...corsHeaders, 'Content-Type': 'application/json'},
    });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const authHeader = req.headers.get('Authorization');

    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({error: 'Server configuration missing SUPABASE_SERVICE_ROLE_KEY.'}),
        {status: 500, headers: {...corsHeaders, 'Content-Type': 'application/json'}}
      );
    }

    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({error: 'Missing authorization token.'}), {
        status: 401,
        headers: {...corsHeaders, 'Content-Type': 'application/json'},
      });
    }

    const token = authHeader.slice(7);
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {autoRefreshToken: false, persistSession: false},
    });

    const {data: userData, error: userErr} = await admin.auth.getUser(token);
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({error: 'Invalid or expired session.'}), {
        status: 401,
        headers: {...corsHeaders, 'Content-Type': 'application/json'},
      });
    }

    const userId = userData.user.id;

    // Clean up user media objects in all storage buckets
    const buckets = ['avatars', 'covers', 'activity-photos'];
    for (const bucket of buckets) {
      const {data: files} = await admin.storage.from(bucket).list(userId, {limit: 1000});
      if (files && files.length > 0) {
        const paths = files.map((f) => `${userId}/${f.name}`);
        await admin.storage.from(bucket).remove(paths);
      }
    }

    // Deleting auth.users cascades cleanly to profiles and all user-owned tables
    const {error: delErr} = await admin.auth.admin.deleteUser(userId);
    if (delErr) {
      return new Response(JSON.stringify({error: delErr.message}), {
        status: 500,
        headers: {...corsHeaders, 'Content-Type': 'application/json'},
      });
    }

    return new Response(JSON.stringify({deleted: true}), {
      status: 200,
      headers: {...corsHeaders, 'Content-Type': 'application/json'},
    });
  } catch (err) {
    return new Response(
      JSON.stringify({error: err instanceof Error ? err.message : 'Account deletion failed'}),
      {status: 500, headers: {...corsHeaders, 'Content-Type': 'application/json'}}
    );
  }
});
