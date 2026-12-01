/** Reading timetable files and writing the template / export workbooks. */
import { exportRows, timetableWorkbook, validateTimetable, type Validation } from '@/core/timetableImport';
import type { Workspace } from '@/core/types';
import { csvRows, readXlsx, writeXlsx, XLSX_MIME, type Sheet } from '@/lib/xlsx';
import { pickFile, saveFile } from '@/platform/files';

export const downloadTemplate = () => saveFile('StudentOS-timetable-template.xlsx', writeXlsx(timetableWorkbook([])), XLSX_MIME);
export const exportTimetable = (ws: Workspace) => saveFile('StudentOS-timetable.xlsx', writeXlsx(timetableWorkbook(exportRows(ws))), XLSX_MIME);

export async function readSheets(file: File): Promise<Sheet[]> {
  if (/\.csv$/i.test(file.name)) return [{ name: 'Timetable', rows: csvRows(await file.text()) }];
  if (/\.xlsx$/i.test(file.name)) return readXlsx(await file.arrayBuffer());
  if (/\.(xls|numbers|ods)$/i.test(file.name)) throw new Error('This is an older or non-Excel spreadsheet. Open it and save it as .xlsx (Excel Workbook) first.');
  throw new Error('Choose an .xlsx file (or .csv) that follows the StudentOS template.');
}

export type ImportOutcome = { file: string; result: Validation } | { file: string; error: string } | null;

export async function chooseAndValidate(): Promise<ImportOutcome> {
  const file = await pickFile(`.xlsx,.csv,${XLSX_MIME},text/csv`);
  if (!file) return null;
  try {
    return { file: file.name, result: validateTimetable(await readSheets(file)) };
  } catch (e) {
    return { file: file.name, error: e instanceof Error ? e.message : 'The file couldn’t be read.' };
  }
}
