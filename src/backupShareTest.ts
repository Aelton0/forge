export type BackupShareOutcome =
  | { status: 'shared'; fileName: string }
  | { status: 'cancelled'; fileName: string }
  | { status: 'downloaded_fallback'; fileName: string }
  | { status: 'error'; fileName: string; message: string };

function buildTestBackupPayload(): { fileName: string; content: string } {
  const today = new Date().toISOString().slice(0, 10);
  const fileName = `forge-backup-${today}.txt`;
  const payload = {
    app: 'forge',
    schemaVersion: 1,
    stage: 'etapa-1-teste',
    exportedAt: new Date().toISOString(),
    data: {
      exercises: [],
      workoutTemplates: [],
      sessions: [],
      setLogs: [],
    },
  };
  return {
    fileName,
    content: JSON.stringify(payload, null, 2),
  };
}

export function downloadTestBackupTxt(): string {
  const { fileName, content } = buildTestBackupPayload();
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

export async function shareTestBackupTxt(): Promise<BackupShareOutcome> {
  const { fileName, content } = buildTestBackupPayload();
  const file = new File([content], fileName, { type: 'text/plain' });

  if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: 'Forge — Backup de teste',
        text: 'Arquivo de teste do Forge (text/plain com JSON).',
      });
      return { status: 'shared', fileName };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { status: 'cancelled', fileName };
      }
      return {
        status: 'error',
        fileName,
        message: err instanceof Error ? err.message : 'Falha ao compartilhar arquivo.',
      };
    }
  }

  downloadTestBackupTxt();
  return { status: 'downloaded_fallback', fileName };
}
