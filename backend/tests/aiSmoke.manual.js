import { isAiConfigured, aiClient } from '../src/services/aiClient.js';

async function main() {
  if (!isAiConfigured()) {
    console.error('AI provider key not configured in backend/.env. Set GEMINI_API_KEY or OPENAI_API_KEY to run live smoke test.');
    process.exit(1);
  }

  const jsonResult = await aiClient.generateJson({
    systemPrompt: 'Return ONLY JSON with {"status":"ok","item":"wallet"}',
    userPrompt: 'Ping test for Lost & Found Detective.',
    temperature: 0
  });
  console.log('Live LLM JSON response:', jsonResult);

  const vec = await aiClient.embedText('Black leather bifold wallet lost near library');
  console.log('Live Embedding dimensions:', vec.length);
}

main().catch((err) => {
  console.error('Live AI smoke test failed:', err.message);
  process.exit(1);
});
