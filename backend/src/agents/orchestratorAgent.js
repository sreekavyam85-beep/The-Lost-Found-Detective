import crypto from 'node:crypto';
import { getDb } from '../config/db.js';
import { eventBus } from '../services/eventBus.js';
import { runItemAnalysisAgent } from './itemAnalysisAgent.js';
import { runVisualFingerprintAgent } from './visualFingerprintAgent.js';
import { runDuplicateDetectionAgent } from './duplicateDetectionAgent.js';
import { runLocationInvestigationAgent } from './locationAgent.js';
import { runSemanticMatchingAgent } from './semanticMatchingAgent.js';
import { dispatchNotification } from './notificationAgent.js';

const activeItemRuns = new Set();

/**
 * AI Investigation Orchestrator:
 * Coordinates the multi-agent DAG asynchronously, persists every step into
 * investigation_runs + agent_logs, isolates failures, prevents loops, and emits SSE events.
 */
export async function runItemInvestigation(itemId, triggerEvent = 'CREATED') {
  if (activeItemRuns.has(itemId)) {
    return { runId: null, status: 'ALREADY_RUNNING' };
  }
  activeItemRuns.add(itemId);
  try {
    return await executeItemInvestigation(itemId, triggerEvent);
  } finally {
    activeItemRuns.delete(itemId);
  }
}

async function executeItemInvestigation(itemId, triggerEvent = 'CREATED') {
  const db = getDb();
  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
  if (!item) {
    throw new Error(`Item ${itemId} not found for investigation.`);
  }

  const runId = crypto.randomUUID();
  db.prepare(`
    INSERT INTO investigation_runs (id, item_id, trigger_event, status)
    VALUES (?, ?, ?, 'RUNNING')
  `).run(runId, itemId, triggerEvent);

  db.prepare(`UPDATE items SET ai_status = 'RUNNING', updated_at = datetime('now') WHERE id = ?`).run(itemId);
  eventBus.emitUserEvent(item.reporter_id, 'investigation:started', { itemId, runId, triggerEvent });

  const insertLog = db.prepare(`
    INSERT INTO agent_logs (id, run_id, agent_name, step_order, tool_calls_json, summary, status, duration_ms)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let hasErrors = false;
  let hasFallbacks = false;
  let stepOrder = 0;

  async function executeStep(agentName, fn) {
    stepOrder += 1;
    const t0 = Date.now();
    try {
      const currentItem = db.prepare('SELECT * FROM items WHERE id = ?').get(itemId);
      const result = await fn(currentItem);
      const durationMs = Date.now() - t0;
      let status = 'SUCCESS';
      if (result?.skipped) status = 'SKIPPED';
      else if (result?.fallback) {
        status = 'FALLBACK';
        hasFallbacks = true;
      }

      insertLog.run(
        crypto.randomUUID(),
        runId,
        agentName,
        stepOrder,
        JSON.stringify(result?.toolCalls || []),
        result?.summary || 'Completed',
        status,
        durationMs
      );
      eventBus.emitUserEvent(item.reporter_id, 'investigation:step', {
        itemId,
        runId,
        agentName,
        status,
        summary: result?.summary || 'Completed',
        durationMs
      });
      return result;
    } catch (err) {
      hasErrors = true;
      const durationMs = Date.now() - t0;
      insertLog.run(
        crypto.randomUUID(),
        runId,
        agentName,
        stepOrder,
        JSON.stringify([{ error: err.name || 'Error' }]),
        err.message,
        'FAILED',
        durationMs
      );
      eventBus.emitUserEvent(item.reporter_id, 'investigation:step', {
        itemId,
        runId,
        agentName,
        status: 'FAILED',
        summary: err.message,
        durationMs
      });
      return null;
    }
  }

  // Step 1: Item Analysis Agent
  await executeStep('ItemAnalysisAgent', runItemAnalysisAgent);

  // Step 2: Visual Fingerprint Analysis
  await executeStep('VisualFingerprintAgent', runVisualFingerprintAgent);

  // Step 3: Duplicate Detection Agent
  const dupResult = await executeStep('DuplicateDetectionAgent', runDuplicateDetectionAgent);

  // Step 4: Location Investigation Agent
  await executeStep('LocationInvestigationAgent', runLocationInvestigationAgent);

  // Step 5: Semantic Matching Agent (skip only if item was merged as exact duplicate)
  const matchResult = !dupResult?.exactMergedInto
    ? await executeStep('SemanticMatchingAgent', runSemanticMatchingAgent)
    : (() => {
        stepOrder += 1;
        insertLog.run(
          crypto.randomUUID(),
          runId,
          'SemanticMatchingAgent',
          stepOrder,
          '[]',
          'Skipped matching because report was linked into an existing canonical duplicate cluster.',
          'SKIPPED',
          0
        );
        return null;
      })();

  const runFinalStatus = hasErrors ? 'PARTIAL_ERROR' : 'COMPLETED';
  const itemAiStatus = hasErrors ? 'PARTIAL_ERROR' : hasFallbacks ? 'FALLBACK_COMPLETED' : 'COMPLETED';

  db.prepare(`
    UPDATE investigation_runs
    SET status = ?, completed_at = datetime('now')
    WHERE id = ?
  `).run(runFinalStatus, runId);

  db.prepare(`UPDATE items SET ai_status = ?, updated_at = datetime('now') WHERE id = ?`).run(itemAiStatus, itemId);

  await dispatchNotification({
    userId: item.reporter_id,
    type: 'INVESTIGATION_COMPLETED',
    title: 'Investigation Complete',
    body: `Multi-agent investigation finished (${matchResult?.matchesPersisted || 0} candidate match(es) scored).`,
    linkUrl: `/items/${itemId}`,
    dedupeKey: `inv:${runId}`
  });

  eventBus.emitUserEvent(item.reporter_id, 'investigation:completed', {
    itemId,
    runId,
    status: itemAiStatus
  });

  return { runId, status: runFinalStatus, aiStatus: itemAiStatus };
}

export function enqueueItemInvestigation(itemId, triggerEvent = 'CREATED') {
  if (process.env.NODE_ENV === 'test') return;
  setImmediate(() => {
    runItemInvestigation(itemId, triggerEvent).catch((err) => {
      console.error(`[Orchestrator] Unhandled investigation error for ${itemId}:`, err);
    });
  });
}
