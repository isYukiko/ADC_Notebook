/**
 * Synthetic fixtures for ADC-002 contract tests.
 * All data is 100% synthetic (no real PDKs, netlists, or internal paths).
 */

import { CONTRACT_SCHEMA_VERSION, type Project } from '../../src/contracts/index.js';

export function createSyntheticProject(): Project {
  const now = '2026-12-15T00:00:00.000Z';
  const defaultTags = {
    labels: ['INT1'],
    important: false,
    stage: 'draft' as const,
  };

  return {
    schemaVersion: CONTRACT_SCHEMA_VERSION,
    id: 'proj-adc-a',
    name: 'ADC_A',
    revision: 3,
    documentOrder: ['doc-presim'],
    documents: {
      'doc-presim': {
        id: 'doc-presim',
        projectId: 'proj-adc-a',
        name: 'presim',
        order: 0,
        revision: 3,
        rootSectionIds: ['sec-01', 'sec-02'],
        sections: {
          'sec-01': {
            id: 'sec-01',
            documentId: 'doc-presim',
            parentSectionId: null,
            level: 1,
            title: [{ kind: 'text', text: '仿真条件' }],
            revision: 1,
            childSectionIds: [],
            blockIds: ['blk-para-01'],
            tags: defaultTags,
          },
          'sec-02': {
            id: 'sec-02',
            documentId: 'doc-presim',
            parentSectionId: null,
            level: 1,
            title: [
              { kind: 'text', text: 'INT1 增益 ' },
              { kind: 'math', tex: 'A_0', display: false },
              { kind: 'text', text: ' 与带宽 ' },
              { kind: 'math', tex: 'f_u', display: false },
            ],
            revision: 2,
            childSectionIds: ['sec-02-01'],
            blockIds: ['blk-math-01', 'blk-conc-01'],
            tags: defaultTags,
          },
          'sec-02-01': {
            id: 'sec-02-01',
            documentId: 'doc-presim',
            parentSectionId: 'sec-02',
            level: 2,
            title: [
              { kind: 'text', text: '建立时间 ' },
              { kind: 'math', tex: 't_s', display: false },
            ],
            revision: 1,
            childSectionIds: [],
            blockIds: ['blk-script-01', 'blk-script-02'],
            tags: defaultTags,
          },
        },
        blocks: {
          'blk-para-01': {
            id: 'blk-para-01',
            kind: 'paragraph',
            revision: 1,
            tags: defaultTags,
            createdAt: now,
            updatedAt: now,
            nodes: [
              { kind: 'text', text: '电源电压 ' },
              { kind: 'math', tex: 'V_{DD}=1.2\\text{ V}', display: false },
              { kind: 'text', text: '，采样率 ' },
              { kind: 'math', tex: 'f_s=4\\text{ MHz}', display: false },
            ],
          },
          'blk-math-01': {
            id: 'blk-math-01',
            kind: 'math',
            revision: 1,
            tags: { ...defaultTags, numberEquation: true },
            createdAt: now,
            updatedAt: now,
            tex: 'H(z)=\\frac{1-z^{-1}}{1+\\alpha z^{-1}}',
            caption: [{ kind: 'text', text: '传输函数' }],
          },
          'blk-conc-01': {
            id: 'blk-conc-01',
            kind: 'conclusion',
            revision: 1,
            tags: defaultTags,
            createdAt: now,
            updatedAt: now,
            status: 'PASS',
            nodes: [
              { kind: 'text', text: '结论：直流增益满足 ' },
              { kind: 'math', tex: 'A_0 \\ge 60\\text{ dB}', display: false },
              { kind: 'text', text: '。' },
            ],
          },
          'blk-script-01': {
            id: 'blk-script-01',
            kind: 'script',
            revision: 1,
            tags: defaultTags,
            createdAt: now,
            updatedAt: now,
            fileId: 'file-calc-py-1',
            versionId: 'fver-calc-1-v1',
            language: 'python',
            purpose: '前仿指标提取',
          },
          'blk-script-02': {
            id: 'blk-script-02',
            kind: 'script',
            revision: 1,
            tags: defaultTags,
            createdAt: now,
            updatedAt: now,
            fileId: 'file-calc-py-2',
            versionId: 'fver-calc-2-v1',
            language: 'python',
            purpose: '版图后仿指标提取（同名不同路径）',
          },
        },
        tags: defaultTags,
        createdAt: now,
        updatedAt: now,
      },
    },
    files: {
      'file-calc-py-1': {
        id: 'file-calc-py-1',
        kind: 'copy',
        displayName: 'calc.py',
        originalPath: 'C:/synthetic/adc_a/pre/calc.py',
        accessStatus: 'accessible',
        language: 'python',
        currentVersionId: 'fver-calc-1-v1',
        versions: [
          {
            versionId: 'fver-calc-1-v1',
            fileId: 'file-calc-py-1',
            versionLabel: 'v1',
            sha256: '0000000000000000000000000000000000000000000000000000000000000001',
            byteSize: 256,
            createdAt: now,
          },
        ],
        referencedByBlockIds: ['blk-script-01'],
        registeredAt: now,
      },
      'file-calc-py-2': {
        id: 'file-calc-py-2',
        kind: 'copy',
        displayName: 'calc.py',
        originalPath: 'C:/synthetic/adc_a/post/calc.py',
        accessStatus: 'accessible',
        language: 'python',
        currentVersionId: 'fver-calc-2-v1',
        versions: [
          {
            versionId: 'fver-calc-2-v1',
            fileId: 'file-calc-py-2',
            versionLabel: 'v1',
            sha256: '0000000000000000000000000000000000000000000000000000000000000002',
            byteSize: 312,
            createdAt: now,
          },
        ],
        referencedByBlockIds: ['blk-script-02'],
        registeredAt: now,
      },
    },
    createdAt: now,
    updatedAt: now,
  };
}
