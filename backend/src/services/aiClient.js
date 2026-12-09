import axios from 'axios';
import fs from 'node:fs';
import { getEnv } from '../config/env.js';

export class AIConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AIConfigurationError';
    this.code = 'AI_NOT_CONFIGURED';
  }
}

export class AIProviderError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = 'AIProviderError';
    this.statusCode = statusCode;
  }
}

let testOverride = null;

/**
 * Used strictly by automated unit/integration tests to inject deterministic stubs.
 */
export function setAiClientOverride(overrideClient) {
  testOverride = overrideClient;
}

export function isAiConfigured() {
  if (testOverride) return true;
  const env = getEnv();
  if (env.aiProvider === 'openai') {
    return Boolean(env.openaiApiKey);
  }
  return Boolean(env.geminiApiKey);
}

function extractJsonFromText(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new AIProviderError('Empty response received from AI provider.');
  }
  const trimmed = rawText.trim();
  // Strip optional markdown code fences if provider adds them
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch (err) {
    throw new AIProviderError(`AI returned malformed JSON: ${err.message}`);
  }
}

async function withRetries(fn, attempts = 3) {
  let lastErr;
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = err?.response?.status;
      const retryable = status === 429 || status === 503 || status === 500 || err.code === 'ECONNRESET';
      if (!retryable || i === attempts - 1) break;
      await new Promise((r) => setTimeout(r, 600 * Math.pow(2, i)));
    }
  }
  if (lastErr instanceof AIConfigurationError || lastErr instanceof AIProviderError) {
    throw lastErr;
  }
  const msg = lastErr?.response?.data?.error?.message || lastErr?.message || 'AI request failed';
  throw new AIProviderError(msg, lastErr?.response?.status || 502);
}

async function callGeminiGenerate({ systemPrompt, userPrompt, images = [], temperature = 0.2 }) {
  const env = getEnv();
  if (!env.geminiApiKey) {
    throw new AIConfigurationError('GEMINI_API_KEY is not configured in backend/.env.');
  }

  const model = images.length > 0 ? env.geminiVisionModel : env.geminiTextModel;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;

  const parts = [{ text: userPrompt }];
  for (const img of images) {
    const bytes = fs.readFileSync(img.path);
    parts.push({
      inlineData: {
        mimeType: img.mimeType || 'image/jpeg',
        data: bytes.toString('base64')
      }
    });
  }

  const response = await axios.post(
    url,
    {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature,
        responseMimeType: 'application/json'
      }
    },
    { timeout: 45000 }
  );

  const text = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
  return extractJsonFromText(text);
}

async function callGeminiEmbed(text) {
  const env = getEnv();
  if (!env.geminiApiKey) {
    throw new AIConfigurationError('GEMINI_API_KEY is not configured in backend/.env.');
  }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.geminiEmbeddingModel)}:embedContent?key=${encodeURIComponent(env.geminiApiKey)}`;
  const response = await axios.post(
    url,
    {
      content: { parts: [{ text: text.slice(0, 6000) }] }
    },
    { timeout: 30000 }
  );
  const values = response.data?.embedding?.values;
  if (!Array.isArray(values) || values.length === 0) {
    throw new AIProviderError('Gemini embedding response did not contain values.');
  }
  return values;
}

async function callOpenAiGenerate({ systemPrompt, userPrompt, images = [], temperature = 0.2 }) {
  const env = getEnv();
  if (!env.openaiApiKey) {
    throw new AIConfigurationError('OPENAI_API_KEY is not configured in backend/.env.');
  }

  const model = images.length > 0 ? env.openaiVisionModel : env.openaiTextModel;
  const userContent = [{ type: 'text', text: userPrompt }];
  for (const img of images) {
    const b64 = fs.readFileSync(img.path).toString('base64');
    userContent.push({
      type: 'image_url',
      image_url: { url: `data:${img.mimeType || 'image/jpeg'};base64,${b64}` }
    });
  }

  const response = await axios.post(
    `${env.openaiBaseUrl}/chat/completions`,
    {
      model,
      temperature,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent }
      ]
    },
    {
      headers: { Authorization: `Bearer ${env.openaiApiKey}` },
      timeout: 45000
    }
  );

  const text = response.data?.choices?.[0]?.message?.content;
  return extractJsonFromText(text);
}

async function callOpenAiEmbed(text) {
  const env = getEnv();
  if (!env.openaiApiKey) {
    throw new AIConfigurationError('OPENAI_API_KEY is not configured in backend/.env.');
  }
  const response = await axios.post(
    `${env.openaiBaseUrl}/embeddings`,
    {
      model: env.openaiEmbeddingModel,
      input: text.slice(0, 6000)
    },
    {
      headers: { Authorization: `Bearer ${env.openaiApiKey}` },
      timeout: 30000
    }
  );
  const values = response.data?.data?.[0]?.embedding;
  if (!Array.isArray(values) || values.length === 0) {
    throw new AIProviderError('OpenAI embedding response did not contain values.');
  }
  return values;
}

export const aiClient = {
  async generateJson({ systemPrompt, userPrompt, images = [], temperature = 0.2 }) {
    if (testOverride?.generateJson) {
      return testOverride.generateJson({ systemPrompt, userPrompt, images, temperature });
    }
    const env = getEnv();
    return withRetries(() =>
      env.aiProvider === 'openai'
        ? callOpenAiGenerate({ systemPrompt, userPrompt, images, temperature })
        : callGeminiGenerate({ systemPrompt, userPrompt, images, temperature })
    );
  },

  async embedText(text) {
    if (!text || !text.trim()) return null;
    if (testOverride?.embedText) {
      return testOverride.embedText(text);
    }
    const env = getEnv();
    return withRetries(() =>
      env.aiProvider === 'openai' ? callOpenAiEmbed(text) : callGeminiEmbed(text)
    );
  }
};
