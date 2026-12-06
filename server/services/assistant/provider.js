/**
 * Day 9 — AI provider abstraction.
 *
 * KhataAI's assistant is a deterministic RULES ENGINE first: the financial
 * figures are always computed by the backend's verified query services and
 * phrased from templates. No paid API and no API key are required.
 *
 * This module exists purely so a future external model (Gemini / Groq /
 * OpenRouter…, all of which expose an OpenAI-compatible or simple REST API)
 * can be layered on TOP of the rules engine without touching the rest of the
 * assistant. Because Day 9 ships with no key configured, `describe()` always
 * reports the rules engine and `externalModelConnected: false` — the UI must
 * never claim an external model is connected when it is not.
 *
 * Env (all optional, only read here — never hardcode a key):
 *   AI_ENABLED  = 'true' to allow an external model to rephrase answers
 *   AI_PROVIDER = 'gemini' | 'groq' | 'openrouter' | ...
 *   AI_API_KEY  = the provider key (kept server-side only)
 *   AI_MODEL    = model identifier
 */
const RULES_ENGINE = 'rules-engine';

const isEnabled = () => {
  const flag = String(process.env.AI_ENABLED || '').trim().toLowerCase();
  return flag === 'true' || flag === '1' || flag === 'yes';
};

const hasCredentials = () => Boolean(String(process.env.AI_API_KEY || '').trim());

const providerName = () => String(process.env.AI_PROVIDER || '').trim().toLowerCase();
const modelName = () => String(process.env.AI_MODEL || '').trim();

/** True only when an external model is genuinely usable. */
const isExternalActive = () => isEnabled() && hasCredentials() && Boolean(providerName());

/**
 * Safe, non-secret description of the current engine. The API key is NEVER
 * included in this object or anywhere in a response.
 */
const describe = () => {
  const external = isExternalActive();
  return {
    engine: external ? providerName() : RULES_ENGINE,
    source: external ? providerName() : RULES_ENGINE,
    externalModelConnected: external,
    provider: external ? providerName() : null,
    model: external ? modelName() || null : null,
    label: external
      ? `KhataAI rules engine (figures) + ${providerName()} (phrasing)`
      : 'KhataAI rules engine — no external AI model connected',
  };
};

/**
 * Future integration point. Returns null while no external provider is
 * configured, which signals callers to use the deterministic rules text.
 * Deliberately does NOT attempt any network call for Day 9.
 */
const complete = async () => null;

module.exports = {
  RULES_ENGINE,
  isEnabled,
  hasCredentials,
  isExternalActive,
  providerName,
  modelName,
  describe,
  complete,
};
