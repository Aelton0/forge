import { buildBackupFileName, type ForgeBackupFile } from '../domain/backup';

export type BackupShareOutcome =
  | { status: 'shared'; fileName: string }
  | { status: 'cancelled'; fileName: string }
  | { status: 'downloaded_fallback'; fileName: string }
  | { status: 'error'; fileName: string; message: string };

export function downloadBackupTxt(
  backup: ForgeBackupFile,
  prefix = 'forge-backup',
): string {
  const fileName = buildBackupFileName(new Date(), prefix);
  const content = JSON.stringify(backup, null, 2);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
  return fileName;
}

export async function shareOrDownloadBackupTxt(
  backup: ForgeBackupFile,
  prefix = 'forge-backup',
): Promise<BackupShareOutcome> {
  const fileName = buildBackupFileName(new Date(), prefix);
  const content = JSON.stringify(backup, null, 2);
  const file = new File([content], fileName, { type: 'text/plain' });

  if (
    typeof navigator !== 'undefined' &&
    navigator.canShare &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        files: [file],
        title: 'Forge — Backup',
        text: 'Backup dos treinos do Forge (text/plain com JSON).',
      });
      return { status: 'shared', fileName };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { status: 'cancelled', fileName };
      }
      return {
        status: 'error',
        fileName,
        message:
          err instanceof Error ? err.message : 'Falha ao compartilhar arquivo.',
      };
    }
  }

  downloadBackupTxt(backup, prefix);
  return { status: 'downloaded_fallback', fileName };
}
