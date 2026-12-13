const { failure } = require('./pdfTextService');

// Shared transport for manuscript suggestions and grammar validation. Never log manuscript text or provider payloads.
async function generateJson({ name, schema, instructions, content, unavailableMessage, maxTokens = 1200, timeoutMs = 30000, includeUsage = false }, fetchApi = fetch) {
  if (!process.env.OPENAI_API_KEY || !process.env.OPENAI_MODEL) {
    throw failure('AI suggestions are not configured. You can still enter manuscript metadata manually.', 503);
  }
  let response;
  try {
    response = await fetchApi('https://api.openai.com/v1/chat/completions', {
      method: 'POST', signal: AbortSignal.timeout(Math.max(1, Math.floor(timeoutMs))),
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL, max_completion_tokens: maxTokens,
        messages: [{ role: 'system', content: instructions }, { role: 'user', content: JSON.stringify(content) }],
        response_format: { type: 'json_schema', json_schema: { name, strict: true, schema } },
      }),
    });
  } catch { throw failure(unavailableMessage, 503); }
  if (!response.ok) throw failure(unavailableMessage, response.status === 429 ? 429 : 503);
  try {
    const payload = await response.json();
    const choice = payload.choices?.[0];
    if (choice?.finish_reason !== 'stop' || choice.message?.refusal) throw new Error('Incomplete response');
    const value = JSON.parse(choice.message.content);
    return includeUsage ? { value, usage: { inputTokens: Number(payload.usage?.prompt_tokens || 0), outputTokens: Number(payload.usage?.completion_tokens || 0) } } : value;
  } catch { throw failure('AI returned an unreadable or incomplete suggestion. Please try again.', 502); }
}

module.exports = { generateJson };
