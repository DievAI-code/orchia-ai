import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const GEMINI_DEFAULT_MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-2.5-flash';
const MAX_PAYLOAD_SIZE = 10 * 1024 * 1024; // 10MB limit
const MAX_PROMPT_LENGTH = 15000;

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const startTime = Date.now();

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY') || Deno.env.get('GOOGLE_API_KEY');

    if (!geminiApiKey) {
      return new Response(
        JSON.stringify({
          success: false,
          error: {
            status: 500,
            code: 'AI_UNCONFIGURED',
            message: 'AI service temporarily unavailable.',
          },
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Read payload securely with strict size bounds
    const bodyText = await req.text();
    if (bodyText.length > MAX_PAYLOAD_SIZE) {
      return new Response(
        JSON.stringify({
          success: false,
          error: {
            status: 413,
            code: 'PAYLOAD_TOO_LARGE',
            message: 'Request too large',
          },
        }),
        { status: 413, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    let payload: any;
    try {
      payload = JSON.parse(bodyText);
    } catch {
      return new Response(
        JSON.stringify({
          success: false,
          error: { status: 400, code: 'INVALID_REQUEST', message: 'Invalid request' },
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { action, model: requestedModel, contents, systemInstruction, generationConfig } = payload;
    const model = requestedModel || GEMINI_DEFAULT_MODEL;

    // Optional user validation via Authorization token
    let authenticatedUser: { id: string } | null = null;
    const authHeader = req.headers.get('Authorization');
    if (authHeader && supabaseUrl && (supabaseAnonKey || supabaseServiceKey)) {
      const token = authHeader.replace(/^Bearer\s+/i, '');
      if (token && token !== supabaseAnonKey) {
        try {
          const authClient = createClient(supabaseUrl, supabaseAnonKey);
          const { data: { user }, error: authErr } = await authClient.auth.getUser(token);
          if (!authErr && user) {
            authenticatedUser = { id: user.id };
          }
        } catch {
          // Token expired or anonymous request
        }
      }
    }

    // Check usage limits if user is authenticated and database is available
    if (authenticatedUser && supabaseUrl && supabaseServiceKey && action !== 'test-connection') {
      try {
        const adminDb = createClient(supabaseUrl, supabaseServiceKey);
        const period = new Date().toISOString().slice(0, 7);

        // Fetch user plan
        const { data: profile } = await adminDb
          .from('profiles')
          .select('plan')
          .eq('id', authenticatedUser.id)
          .maybeSingle();

        const isPro = profile?.plan === 'pro' || profile?.plan === 'master_pro';

        // Check usage in current period for free tier
        if (!isPro) {
          const { data: usage } = await adminDb
            .from('ai_usage')
            .select('scan_count, chat_count')
            .eq('user_id', authenticatedUser.id)
            .eq('period', period)
            .maybeSingle();

          const totalScans = usage?.scan_count || 0;
          if (action === 'analyze' && totalScans >= 15) {
            return new Response(
              JSON.stringify({
                success: false,
                error: {
                  status: 429,
                  code: 'LIMIT_REACHED',
                  message: 'AI usage limit reached for current billing cycle.',
                },
              }),
              { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          }
        }
      } catch {
        // Continue safely without blocking on non-critical usage metrics
      }
    }

    // Action 1: Diagnostic test
    if (action === 'test-connection') {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiApiKey}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Reply with exactly ORCHIA_OK' }] }],
          generationConfig: { temperature: 0.1, maxOutputTokens: 20 },
        }),
      });

      const latency_ms = Date.now() - startTime;
      const data = await res.json();

      if (!res.ok) {
        return new Response(
          JSON.stringify({
            success: false,
            provider: 'gemini',
            model,
            latency_ms,
            error: {
              status: res.status,
              code: `HTTP_${res.status}`,
              message: 'AI service temporarily unavailable',
            },
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
      return new Response(
        JSON.stringify({
          success: true,
          provider: 'gemini',
          model,
          latency_ms,
          text,
          response: text,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Action 2: Vision test
    if (action === 'test-vision') {
      const { imageBase64, mimeType = 'image/jpeg' } = contents || {};
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiApiKey}`;
      const sampleImage = imageBase64 || 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { inline_data: { mime_type: mimeType, data: sampleImage.replace(/^data:image\/\w+;base64,/, '') } },
                { text: 'Describe what you see in 5 words.' },
              ],
            },
          ],
          generationConfig: { temperature: 0.2, maxOutputTokens: 60 },
        }),
      });

      const latency_ms = Date.now() - startTime;
      const data = await res.json();

      if (!res.ok) {
        return new Response(
          JSON.stringify({
            success: false,
            provider: 'gemini',
            model,
            latency_ms,
            error: {
              status: res.status,
              code: `HTTP_${res.status}`,
              message: 'Vision processing failed',
            },
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
      return new Response(
        JSON.stringify({
          success: true,
          provider: 'gemini',
          model,
          latency_ms,
          text,
          response: text,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Action 3: General generateContent (Text / Multimodal Vision / JSON)
    if (!contents || (Array.isArray(contents) && contents.length === 0)) {
      return new Response(
        JSON.stringify({
          success: false,
          error: { status: 400, code: 'EMPTY_PROMPT', message: 'Invalid request' },
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiApiKey}`;
    const requestBody: any = { contents };

    if (systemInstruction) {
      requestBody.systemInstruction = {
        parts: [{ text: typeof systemInstruction === 'string' ? systemInstruction.slice(0, MAX_PROMPT_LENGTH) : systemInstruction }],
      };
    }

    if (generationConfig) {
      requestBody.generationConfig = generationConfig;
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    });

    const latency_ms = Date.now() - startTime;
    const data = await res.json();

    if (!res.ok) {
      return new Response(
        JSON.stringify({
          success: false,
          provider: 'gemini',
          model,
          latency_ms,
          error: {
            status: res.status,
            code: res.status === 429 ? 'RATE_LIMITED' : 'AI_ERROR',
            message: res.status === 429 ? 'AI usage limit reached' : 'AI service temporarily unavailable',
          },
        }),
        {
          status: res.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const outputText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    
    return new Response(
      JSON.stringify({
        success: true,
        provider: 'gemini',
        model,
        latency_ms,
        text: outputText,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch {
    const latency_ms = Date.now() - startTime;
    return new Response(
      JSON.stringify({
        success: false,
        provider: 'gemini',
        latency_ms,
        error: {
          status: 500,
          code: 'SERVER_ERROR',
          message: 'AI service temporarily unavailable',
        },
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});