import { app } from 'electron'

/** The icon embedded in a Windows executable, as PNG. Linux only offers generic theme icons, so nothing there. */
export async function extractExeIcon(exePath: string): Promise<Buffer | undefined> {
  if (process.platform !== 'win32') return undefined
  try {
    const icon = await app.getFileIcon(exePath, { size: 'large' })
    return icon.isEmpty() ? undefined : icon.toPNG()
  } catch {
    return undefined
  }
}
