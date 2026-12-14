/**
 * Phase 4 — Vision OCR provider abstraction.
 *
 * Mirrors services/assistant/provider.js: KhataAI's document recognition is a
 * deterministic TEXT-RULES engine first (services/ocr/ocrService.js) which needs
 * no key and consumes no AI credits. This module only wraps an OPTIONAL external
 * vision model that can be layered on top.
 *
 * When no provider is configured `recognize()` returns
 * `{ ok:false, configured:false }` and callers MUST fall back to manual entry —
 * never to invented values.
 *
 * Reuses the existing `axios` dependency (no new packages) and the same env
 * block as the assistant, plus two OCR-only knobs:
 *   AI_ENABLED   = 'true'  to allow the external vision model
 *   AI_PROVIDER  = 'openai' | 'gemini' | 'groq' | 'openrouter' | ...
 *   AI_API_KEY   = provider key (server-side only, never returned)
 *   AI_MODEL     = model id (defaults to a vision-capable model)
 *   AI_BASE_URL  = optional OpenAI-compatible base URL override
 *   AI_OCR_MODEL = optional OCR-specific model override
 */
const axios = require('axios');

const RULES_ENGINE = 'text-rules';

const PROVIDER_BASE_URLS = {
  openai: 'https://api.openai.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai',
  groq: 'https://api.groq.com/openai/v1',
  openrouter: 'https://openrouter.ai/api/v1',
};

const DEFAULT_VISION_MODEL = 'gpt-4o-mini';

const str = (value) => String(value == null ? '' : value).trim();

const isEnabled = () => {
  const flag = str(process.env.AI_ENABLED).toLowerCase();
  return flag === 'true' || flag === '1' || flag === 'yes';
};

const hasCredentials = () => Boolean(str(process.env.AI_API_KEY));
const providerName = () => str(process.env.AI_PROVIDER).toLowerCase();
const modelName = () => str(process.env.AI_OCR_MODEL) || str(process.env.AI_MODEL) || DEFAULT_VISION_MODEL;
const baseUrl = () => str(process.env.AI_BASE_URL) || PROVIDER_BASE_URLS[providerName()] || '';

/** True only when an external vision model is genuinely usable. */
const isExternalActive = () => isEnabled() && hasCredentials() && Boolean(providerName()) && Boolean(baseUrl());

/** Safe, non-secret description. The API key is never included. */
const describe = () => {
  const external = isExternalActive();
  return {
    engine: external ? providerName() : RULES_ENGINE,
    source: external ? providerName() : RULES_ENGINE,
    externalModelConnected: external,
    provider: external ? providerName() : null,
    model: external ? modelName() : null,
    label: external
      ? `KhataAI text recognition + ${providerName()} (${modelName()})`
      : 'KhataAI text recognition — no external AI model connected',
  };
};

const SYSTEM_PROMPT = [
  'You extract structured data from Indian shop, agricultural and equipment-rental bills and from payment screenshots.',
  'Return ONLY a single JSON object. Never guess or invent values: use null when a field is not clearly readable.',
  'Amounts are Indian Rupees. Dates are dd/mm/yyyy unless the document says otherwise.',
  'Reply with this exact shape:',
  '{"documentKind":"bill"|"payment",',
  '"language":"en"|"hi"|"hinglish",',
  '"fields":{"customerName":string|null,"customerPhone":string|null,"invoiceNumber":string|null,',
  '"billDate":string|null,"dueDate":string|null,"subtotal":number|null,"discountAmount":number|null,',
  '"taxAmount":number|null,"grandTotal":number|null,"paymentStatus":"unpaid"|"partial"|"paid"|null,',
  '"paymentMethod":string|null,"amount":number|null,"transactionDate":string|null,"referenceId":string|null,',
  '"senderName":string|null,"recipientName":string|null,"status":"success"|"pending"|"failed"|null},',
  '"lineItems":[{"name":string,"quantity":number|null,"rate":number|null,"total":number|null}],',
  '"confidence":{"<fieldName>":0..1}}',
].join(' ');

/**
 * Run the optional external vision model over an image.
 * Never throws and never fabricates output.
 * @param {{ dataUrl: string, documentType?: string, timeoutMs?: number }} params
 * @returns {Promise<{ok:boolean, configured:boolean, reason?:string, data?:object, error?:string}>}
 */
const recognize = async ({ dataUrl, documentType = '', timeoutMs = 45000 } = {}) => {
  if (!isExternalActive()) return { ok: false, configured: false, reason: 'not_configured' };
  if (!dataUrl) return { ok: false, configured: true, error: 'No image supplied.' };

  try {
    const response = await axios.post(
      `${baseUrl()}/chat/completions`,
      {
        model: modelName(),
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `Extract the data from this ${documentType || 'document'} image.`,
              },
              { type: 'image_url', image_url: { url: dataUrl } },
            ],
          },
        ],
      },
      {
        headers: {
          Authorization: `Bearer ${str(process.env.AI_API_KEY)}`,
          'Content-Type': 'application/json',
        },
        timeout: timeoutMs,
      }
    );

    const content = response?.data?.choices?.[0]?.message?.content;
    if (!content) return { ok: false, configured: true, error: 'Empty response from OCR provider.' };

    const parsed = typeof content === 'string' ? JSON.parse(content) : content;
    return { ok: true, configured: true, data: parsed };
  } catch (err) {
    const message =
      err?.response?.data?.error?.message ||
      err?.response?.data?.message ||
      err?.message ||
      'OCR provider request failed.';
    return { ok: false, configured: true, error: String(message).slice(0, 300) };
  }
};

module.exports = {
  RULES_ENGINE,
  isEnabled,
  hasCredentials,
  isExternalActive,
  providerName,
  modelName,
  baseUrl,
  describe,
  recognize,
};
