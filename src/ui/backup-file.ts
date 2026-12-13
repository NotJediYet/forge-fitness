import type { DocumentPickerAsset } from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Writes the backup to a temporary file and opens the share sheet (Files, Drive, email…). Returns false if sharing isn't available. */
export async function saveBackupFile(json: string, fileName: string, dialogTitle: string): Promise<boolean> {
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  await file.write(json);
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle });
  return true;
}

/** Reads a file chosen with the document picker. */
export async function readPickedFile(asset: DocumentPickerAsset): Promise<string> {
  try {
    return await new File(asset.uri).text();
  } catch {
    // Some providers hand back URIs the File API can't open directly.
    const response = await fetch(asset.uri);
    return response.text();
  }
}
