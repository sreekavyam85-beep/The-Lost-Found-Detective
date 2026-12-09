/**
 * Strips accidental personal identifiable information (PII) from public text fields
 * and relay chat messages so user contact info is never leaked publicly.
 */
const EMAIL_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE_REGEX = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}\b/g;
const SSN_ID_REGEX = /\b\d{3}-\d{2}-\d{4}\b/g;
const LONG_CARD_OR_ID_REGEX = /\b(?:\d[ -]*?){12,19}\b/g;

export function redactPII(input) {
  if (!input || typeof input !== 'string') {
    return { cleanText: '', redactions: [] };
  }

  const redactions = [];
  let cleanText = input;

  const replaceWithLog = (regex, label, replacement) => {
    cleanText = cleanText.replace(regex, (match) => {
      redactions.push({ type: label, sampleLength: match.length });
      return replacement;
    });
  };

  replaceWithLog(EMAIL_REGEX, 'EMAIL', '[REDACTED_EMAIL]');
  replaceWithLog(PHONE_REGEX, 'PHONE', '[REDACTED_PHONE]');
  replaceWithLog(SSN_ID_REGEX, 'GOV_ID', '[REDACTED_ID]');
  replaceWithLog(LONG_CARD_OR_ID_REGEX, 'CARD_OR_SERIAL', '[REDACTED_NUMBER]');

  return { cleanText: cleanText.trim(), redactions };
}
