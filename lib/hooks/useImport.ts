'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { importCsv, previewCsv } from '../api/csv';
import type { ImportCsvInput } from '../api/csv';

export function usePreviewCsv() {
  return useMutation({ mutationFn: (file: File) => previewCsv(file) });
}

/** A dry run of the import for the current mapping. A File can't be part of a query key, so its name, size and date stand in. */
export function useImportCheck(input: ImportCsvInput | null) {
  const { file, ...fields } = input ?? ({} as Partial<ImportCsvInput>);
  return useQuery({
    queryKey: ['import-check', file && `${file.name}:${file.size}:${file.lastModified}`, fields],
    queryFn: () => importCsv({ ...input!, dryRun: true }),
    enabled: !!input,
    gcTime: 0,
  });
}

/** Imported rows move balances and report totals, like any transaction write. */
export function useImportCsv() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ImportCsvInput) => importCsv(input),
    onSuccess: () => {
      for (const key of ['transactions', 'accounts', 'reports']) qc.invalidateQueries({ queryKey: [key] });
    },
  });
}
