import { AlertSeverity } from './AlertService';
import { logger } from './logger';

const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? 'llama3';

const SYSTEM_PROMPT = [
  'Analyze this property record log for structural anomalies, conflicting ownership data, or slipped PII.',
  'Respond strictly in JSON format.',
  'Use this JSON schema exactly:',
  '{"hasAnomaly":boolean,"severity":"low|medium|high|critical","summary":string,"issues":string[]}',
].join(' ');

export interface AIAnalysisResult {
  hasAnomaly: boolean;
  severity: AlertSeverity;
  summary: string;
  issues: string[];
  raw: unknown;
}

function normalizeSeverity(value: unknown): AlertSeverity {
  if (value === 'low' || value === 'medium' || value === 'high' || value === 'critical') {
    return value;
  }
  return 'medium';
}

function safeJsonParse(input: string): unknown {
  try {
    return JSON.parse(input);
  } catch {
    return null;
  }
}

export const AIService = {
  async analyzeRecordPayload(payload: Record<string, unknown>): Promise<AIAnalysisResult> {
    const response = await fetch(`${OLLAMA_BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        stream: false,
        format: 'json',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: JSON.stringify(payload) },
        ],
      }),
    }).catch((error: unknown) => {
      logger.warn('Ollama request failed', { error: String(error) });
      return null;
    });

    if (!response || !response.ok) {
      return {
        hasAnomaly: false,
        severity: 'low',
        summary: 'AI analysis unavailable',
        issues: [],
        raw: null,
      };
    }

    const result = (await response.json()) as { message?: { content?: string } };
    const parsed = safeJsonParse(result.message?.content ?? '');

    if (!parsed || typeof parsed !== 'object') {
      return {
        hasAnomaly: false,
        severity: 'low',
        summary: 'AI response was not valid JSON',
        issues: [],
        raw: result,
      };
    }

    const body = parsed as Record<string, unknown>;
    const issues = Array.isArray(body.issues)
      ? body.issues.filter((item): item is string => typeof item === 'string')
      : [];

    return {
      hasAnomaly: Boolean(body.hasAnomaly),
      severity: normalizeSeverity(body.severity),
      summary: typeof body.summary === 'string' ? body.summary : 'AI analysis complete',
      issues,
      raw: body,
    };
  },
};
