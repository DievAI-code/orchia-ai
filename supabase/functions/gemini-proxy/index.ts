import { serve } from "https://deno.land/std@0.190.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const GEMINI_DEFAULT_MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-2.5-flash';

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const startTime = Date.now();

  try {
    const apiKey = Deno.env.get('GEMINI_API_KEY') || Deno.env.get('GOOGLE_API_KEY');
    
    if (!apiKey) {
      return new Response(
        JSON.stringify({
          success: false,
          error: {
            status: 401,
            code: 'API_KEY_MISSING',
            message: 'GEMINI_API_KEY is not configured on the server. Please set GEMINI_API_KEY in server secrets.'
          }
        }),
        {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      );
    }

    const { action, model: requestedModel, contents, systemInstruction, generationConfig } = await req.json();
    const model = requestedModel || GEMINI_DEFAULT_MODEL;

    // Action 1: Text connection test
    if (action === 'test-connection') {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const payload = {
        contents: [
          {
            role: 'user',
            parts: [{ text: 'Reply with exactly ORCHIA_OK' }]
          }
        ],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 20
        }
      };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const latency_ms = Date.now() - startTime;
      const data = await res.json();

      if (!res.ok) {
        console.error('[gemini-proxy] Test connection error', { status: res.status, error: data });
        return new Response(
          JSON.stringify({
            success: false,
            provider: 'gemini',
            model,
            latency_ms,
            error: {
              status: res.status,
              code: data?.error?.status || `HTTP_${res.status}`,
              message: data?.error?.message || 'Gemini API call failed',
              raw: data?.error
            }
          }),
          {
            status: 200, // Return 200 with structured failure payload for diagnostic endpoint
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          }
        );
      }

      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
      console.log('[gemini-proxy] Test connection succeeded', { model, text, latency_ms });

      return new Response(
        JSON.stringify({
          success: true,
          provider: 'gemini',
          model,
          latency_ms,
          text,
          response: text
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Action 2: Vision test
    if (action === 'test-vision') {
      const { imageBase64, mimeType = 'image/jpeg' } = contents || {};
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

      const sampleImage = imageBase64 || 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='; // 1x1 png if not provided

      const payload = {
        contents: [
          {
            role: 'user',
            parts: [
              {
                inline_data: {
                  mime_type: mimeType,
                  data: sampleImage.replace(/^data:image\/\w+;base64,/, '')
                }
              },
              { text: 'Describe what you see in 5 words.' }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 60
        }
      };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const latency_ms = Date.now() - startTime;
      const data = await res.json();

      if (!res.ok) {
        console.error('[gemini-proxy] Vision test error', { status: res.status, error: data });
        return new Response(
          JSON.stringify({
            success: false,
            provider: 'gemini',
            model,
            latency_ms,
            error: {
              status: res.status,
              code: data?.error?.status || `HTTP_${res.status}`,
              message: data?.error?.message || 'Gemini Vision call failed',
              raw: data?.error
            }
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
      console.log('[gemini-proxy] Vision test succeeded', { model, text, latency_ms });

      return new Response(
        JSON.stringify({
          success: true,
          provider: 'gemini',
          model,
          latency_ms,
          text,
          response: text
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Action 3: Generic generateContent (Text, Chat, Vision, Structured analysis)
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    
    const requestBody: any = {
      contents: contents,
    };

    if (systemInstruction) {
      requestBody.systemInstruction = {
        parts: [{ text: systemInstruction }]
      };
    }

    if (generationConfig) {
      requestBody.generationConfig = generationConfig;
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody)
    });

    const latency_ms = Date.now() - startTime;
    const data = await res.json();

    if (!res.ok) {
      console.error('[gemini-proxy] API error', { status: res.status, error: data });
      return new Response(
        JSON.stringify({
          success: false,
          provider: 'gemini',
          model,
          latency_ms,
          error: {
            status: res.status,
            code: data?.error?.status || `HTTP_${res.status}`,
            message: data?.error?.message || 'Gemini generateContent failed',
            raw: data?.error
          }
        }),
        {
          status: res.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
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
        raw: data
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    const latency_ms = Date.now() - startTime;
    console.error('[gemini-proxy] internal exception', err);
    return new Response(
      JSON.stringify({
        success: false,
        provider: 'gemini',
        latency_ms,
        error: {
          status: 500,
          code: 'SERVER_ERROR',
          message: err.message || 'Internal proxy error',
          raw: String(err)
        }
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});