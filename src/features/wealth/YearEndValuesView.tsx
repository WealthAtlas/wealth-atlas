import { Edit } from '@mui/icons-material';
import { Box, Button, TableCell, TableRow, Typography } from '@mui/material';
import { EmptyState } from '@/ui/EmptyState';
import { RecordTable } from '@/ui/RecordTable';
import { UIUtils } from '@/ui/UIUtils';
import { Asset } from './Asset';

export interface YearEndValuesViewProps {
  asset: Asset;
  onEdit: () => void;
}

/** The asset's worth on 31 Dec of each closed year: stored, or listed as missing. */
export function YearEndValuesView({ asset, onEdit }: YearEndValuesViewProps) {
  const years = asset.getYearEndYears(new Date());
  if (years.length === 0)
    return (
      <EmptyState title="No closed years yet">
        Once a year this asset was held has ended, record what it was worth on 31 December.
      </EmptyState>
    );

  return (
    <>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, mb: 2 }}>
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1, maxWidth: '75ch' }}>
          What it was worth on 31 December of each year, in {asset.currency}. The net-worth timeline
          passes through these; a missing year is estimated. This year uses the latest value.
        </Typography>
        <Button startIcon={<Edit />} onClick={onEdit}>
          Edit
        </Button>
      </Box>
      <RecordTable columns={[{ label: 'Year' }, { label: 'Value on 31 Dec', align: 'right' }]}>
        {years.map(year => {
          const value = asset.yearEndValues[String(year)];
          return (
            <TableRow key={year}>
              <TableCell>{year}</TableCell>
              <TableCell align="right">
                {value === undefined ? (
                  <Typography variant="body2" color="text.secondary" component="span">
                    missing
                  </Typography>
                ) : (
                  UIUtils.formatValue(value, asset.currency)
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </RecordTable>
    </>
  );
}
