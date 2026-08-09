'use client';

import styles from './UnavailableModule.module.css';

interface UnavailableModuleProps {
  moduleName: string;
  reason: string;
  requiredAction?: string;
  onActionClick?: () => void;
  actionText?: string;
}

export default function UnavailableModule({
  moduleName,
  reason,
  requiredAction,
  onActionClick,
  actionText = 'Jalankan Ingesti',
}: UnavailableModuleProps) {
  return (
    <div className={styles.container}>
      <span className={styles.badgeLabel}>INFO</span>
      <h3 className={styles.title}>Modul {moduleName} Belum Tersedia</h3>
      <p className={styles.reason}>{reason}</p>
      {requiredAction && (
        <p className={styles.requiredAction}>
          <strong>SOLUSI:</strong> {requiredAction}
        </p>
      )}
      {onActionClick && (
        <button className={styles.actionBtn} onClick={onActionClick}>
          {actionText}
        </button>
      )}
    </div>
  );
}
