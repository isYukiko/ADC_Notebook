import type {
  BlockId,
  PvtMetricRecord,
  SimulationBlock,
  VerificationStatus,
  WorkStage,
} from '../contracts';

export interface PvtEvaluationInput {
  readonly planPointId?: string;
  readonly parameter: string;
  readonly unit: string;
  readonly expectedUnit?: string;
  readonly lowerLimit?: string;
  readonly upperLimit?: string;
  readonly rawValue: string;
  readonly corner: string;
}

export interface VerificationItemInput {
  readonly id: string;
  readonly status: VerificationStatus;
  readonly stage: WorkStage;
  readonly isDuplicateRef?: boolean;
}

export type SummaryBadge = 'ERROR' | 'FAIL' | 'unchecked' | 'PASS' | 'NO_VALID_ITEMS';

export interface VerificationSummary {
  readonly badge: SummaryBadge;
  readonly displayText: string;
  readonly counts: {
    readonly ERROR: number;
    readonly FAIL: number;
    readonly unchecked: number;
    readonly PASS: number;
    readonly NA: number;
  };
}

function parseFiniteNumber(raw: string | undefined): number | null {
  if (raw === undefined) {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

/**
 * Evaluates a single PVT metric record per PRD 4.8:
 * - Preserves rawValue, unit, limits, corner, and error reason.
 * - Never coerces invalid input to 0.
 * - Zero margin counts as PASS.
 */
export function evaluatePvtMetric(input: PvtEvaluationInput): PvtMetricRecord {
  const rawTrimmed = input.rawValue.trim();
  if (!rawTrimmed) {
    return {
      planPointId: input.planPointId,
      parameter: input.parameter,
      unit: input.unit,
      lowerLimit: input.lowerLimit,
      upperLimit: input.upperLimit,
      rawValue: input.rawValue,
      corner: input.corner,
      status: 'unchecked',
      reason: '未填写实测结果',
    };
  }

  if (input.expectedUnit && input.unit.trim() !== input.expectedUnit.trim()) {
    return {
      planPointId: input.planPointId,
      parameter: input.parameter,
      unit: input.unit,
      lowerLimit: input.lowerLimit,
      upperLimit: input.upperLimit,
      rawValue: input.rawValue,
      corner: input.corner,
      status: 'ERROR',
      reason: `单位不符：期望 "${input.expectedUnit}"，实际 "${input.unit}"`,
    };
  }

  const val = parseFiniteNumber(input.rawValue);
  if (val === null) {
    return {
      planPointId: input.planPointId,
      parameter: input.parameter,
      unit: input.unit,
      lowerLimit: input.lowerLimit,
      upperLimit: input.upperLimit,
      rawValue: input.rawValue,
      corner: input.corner,
      status: 'ERROR',
      reason: `非有限数值输入: "${input.rawValue}"`,
    };
  }

  const hasLower = input.lowerLimit !== undefined && input.lowerLimit.trim() !== '';
  const hasUpper = input.upperLimit !== undefined && input.upperLimit.trim() !== '';
  const lower = hasLower ? parseFiniteNumber(input.lowerLimit) : null;
  const upper = hasUpper ? parseFiniteNumber(input.upperLimit) : null;

  if ((hasLower && lower === null) || (hasUpper && upper === null) || (!hasLower && !hasUpper)) {
    return {
      planPointId: input.planPointId,
      parameter: input.parameter,
      unit: input.unit,
      lowerLimit: input.lowerLimit,
      upperLimit: input.upperLimit,
      rawValue: input.rawValue,
      corner: input.corner,
      status: 'ERROR',
      reason: '缺少有效上下限',
    };
  }

  if (lower !== null && upper !== null && lower > upper) {
    return {
      planPointId: input.planPointId,
      parameter: input.parameter,
      unit: input.unit,
      lowerLimit: input.lowerLimit,
      upperLimit: input.upperLimit,
      rawValue: input.rawValue,
      corner: input.corner,
      status: 'ERROR',
      reason: `下限 (${lower}) 大于上限 (${upper})`,
    };
  }

  const lowerMargin = lower !== null ? val - lower : Number.POSITIVE_INFINITY;
  const upperMargin = upper !== null ? upper - val : Number.POSITIVE_INFINITY;
  const rawMargin = Math.min(lowerMargin, upperMargin);
  const margin = Number(rawMargin.toPrecision(12));
  const status: VerificationStatus = margin >= 0 ? 'PASS' : 'FAIL';

  return {
    planPointId: input.planPointId,
    parameter: input.parameter,
    unit: input.unit,
    lowerLimit: input.lowerLimit,
    upperLimit: input.upperLimit,
    rawValue: input.rawValue,
    corner: input.corner,
    margin,
    status,
  };
}

/**
 * Summarizes verification statuses with deduplication and priority ERROR > FAIL > unchecked > PASS.
 * Deprecated items, N/A items, and duplicate references are excluded; all N/A never yields PASS.
 */
export function summarizeVerificationItems(
  items: readonly VerificationItemInput[],
): VerificationSummary {
  const seenIds = new Set<string>();
  const counts = {
    ERROR: 0,
    FAIL: 0,
    unchecked: 0,
    PASS: 0,
    NA: 0,
  };

  for (const item of items) {
    if (item.stage === 'deprecated' || item.isDuplicateRef) {
      continue;
    }
    if (seenIds.has(item.id)) {
      continue;
    }
    seenIds.add(item.id);

    if (item.status === 'N/A') {
      counts.NA += 1;
    } else if (item.status === 'ERROR') {
      counts.ERROR += 1;
    } else if (item.status === 'FAIL') {
      counts.FAIL += 1;
    } else if (item.status === 'unchecked') {
      counts.unchecked += 1;
    } else if (item.status === 'PASS') {
      counts.PASS += 1;
    }
  }

  const totalEffective = counts.ERROR + counts.FAIL + counts.unchecked + counts.PASS;
  if (totalEffective === 0) {
    return { badge: 'NO_VALID_ITEMS', displayText: '暂无验证项', counts };
  }
  if (counts.ERROR > 0) {
    return { badge: 'ERROR', displayText: `ERROR (${counts.ERROR})`, counts };
  }
  if (counts.FAIL > 0) {
    return { badge: 'FAIL', displayText: `FAIL (${counts.FAIL})`, counts };
  }
  if (counts.unchecked > 0) {
    return { badge: 'unchecked', displayText: `未检查 (${counts.unchecked})`, counts };
  }
  return { badge: 'PASS', displayText: `PASS (${counts.PASS})`, counts };
}

/**
 * Clones a SimulationBlock setup for a new run while clearing History and conclusion.
 */
export function cloneSimulationSetup(
  source: SimulationBlock,
  newBlockId: BlockId,
  newCircuitRevision: string,
): SimulationBlock {
  const ts = new Date().toISOString();
  return {
    ...source,
    id: newBlockId,
    revision: 1,
    circuitRevision: newCircuitRevision,
    history: undefined,
    conclusion: [],
    tags: { ...source.tags, stage: 'draft' },
    createdAt: ts,
    updatedAt: ts,
  };
}
