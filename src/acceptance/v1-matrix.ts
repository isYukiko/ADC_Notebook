export interface AcceptanceRecord {
  readonly prdId: string;
  readonly title: string;
  readonly status: 'PASS_AUTOMATED' | 'MANUAL_PENDING';
  readonly notes: string;
}

export const V1_MANUAL_PENDING_NOTES: readonly AcceptanceRecord[] = [
  {
    prdId: 'UI-VISUAL',
    title: 'Windows 125% DPI 视觉与物理断网交互窗口目视核验',
    status: 'MANUAL_PENDING',
    notes: '核心状态机、离线拦截与 Electron --smoke-exit 已自动验证；完整桌面窗口人工交互与截图留待物理机核验。',
  },
  {
    prdId: 'INSTALLER',
    title: 'Windows NSIS / 便携包打包产物安装测试',
    status: 'MANUAL_PENDING',
    notes: '离线资源校验与 SHA-256 清单已就绪；实际安装包签名与安装器运行需在打包环境执行。',
  },
];
