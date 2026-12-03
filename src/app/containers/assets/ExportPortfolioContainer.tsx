import { Logger } from '@/domain/utils/Logger';
import { PortfolioExportService } from '@/domain/services/PortfolioExportService';
import { useMemo, useState } from 'react';
import {
  ExportFormat,
  ExportPortfolioDialog,
} from '../../components/dialogs/ExportPortfolioDialog';
import { useCurrency } from '../../components/providers/CurrencyContext';
import { useNotification } from '../../components/providers/NotificationContext';

export interface ExportPortfolioContainerProps {
  open: boolean;
  onClose: () => void;
}

const SUCCESS: Record<ExportFormat, string> = {
  clipboard: 'Portfolio summary copied to clipboard',
  txt: 'Markdown file downloaded',
  json: 'JSON file downloaded',
  csv: 'CSV file downloaded',
};

export function ExportPortfolioContainer({ open, onClose }: ExportPortfolioContainerProps) {
  const [isExporting, setIsExporting] = useState(false);
  const { converter } = useCurrency();
  const { notify } = useNotification();
  const exportService = useMemo(() => new PortfolioExportService(), []);

  const handleExport = async (format: ExportFormat, categories: string[]) => {
    setIsExporting(true);
    try {
      const data = await exportService.generateExportData({ categories }, converter);
      if (format === 'clipboard') {
        await navigator.clipboard.writeText(exportService.toMarkdown(data));
      } else if (format === 'txt') {
        downloadFile(exportService.toMarkdown(data), 'portfolio-summary.txt', 'text/plain');
      } else if (format === 'json') {
        downloadFile(exportService.toJSON(data), 'portfolio-data.json', 'application/json');
      } else {
        downloadFile(exportService.toCSV(data), 'portfolio-data.csv', 'text/csv');
      }
      notify(SUCCESS[format], 'success');
    } catch (error) {
      Logger.error('Portfolio export failed:', error);
      notify('Export failed. Please try again.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <ExportPortfolioDialog
      open={open}
      isExporting={isExporting}
      onClose={onClose}
      onExport={handleExport}
    />
  );
}

function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
