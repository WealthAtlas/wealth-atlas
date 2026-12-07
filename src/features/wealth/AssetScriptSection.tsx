import { Code, ExpandLess, ExpandMore, PlayArrow } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Collapse,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { scriptTemplates } from './ScriptTemplate';
import { validateScript } from './EntityValidators';

export interface ScriptTestResult {
  success: boolean;
  value?: number;
  error?: string;
}

export interface AssetScriptSectionProps {
  script: string | undefined;
  scriptSectionOpen: boolean;
  isTestingScript: boolean;
  scriptTestResult: ScriptTestResult | null;
  selectedTemplate: string;
  onToggle: () => void;
  onTemplateSelection: (templateKey: string) => void;
  onScriptChange: (script: string) => void;
  onTestScript: () => void;
  onDismissResult: () => void;
}

/** The value script: templates, editor and a test run. Renders only its props. */
export function AssetScriptSection({
  script,
  scriptSectionOpen,
  isTestingScript,
  scriptTestResult,
  selectedTemplate,
  onToggle,
  onTemplateSelection,
  onScriptChange,
  onTestScript,
  onDismissResult,
}: AssetScriptSectionProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  return (
    <Card variant="outlined" sx={{ mb: 3 }}>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
          <Code color="primary" />
          <Typography variant="h6" color="primary">
            Live Market Data (Advanced)
          </Typography>
        </Box>

        <Typography variant="body2" color="text.secondary" paragraph>
          Configure JavaScript code to automatically fetch live market prices from APIs. This is
          optional - you can leave this empty and manually update market values.
        </Typography>

        <Button
          variant="outlined"
          onClick={onToggle}
          startIcon={scriptSectionOpen ? <ExpandLess /> : <ExpandMore />}
          fullWidth
          sx={{
            mb: 2,
            justifyContent: 'flex-start',
            textTransform: 'none',
            py: 1.5,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography variant="body1">JavaScript Configuration</Typography>
            {script && script.trim() !== '' && (
              <Box
                sx={{
                  px: 1,
                  py: 0.25,
                  bgcolor: 'success.main',
                  color: 'success.contrastText',
                  borderRadius: 0.5,
                  fontSize: '0.75rem',
                }}
              >
                Configured
              </Box>
            )}
          </Box>
        </Button>

        <Collapse in={scriptSectionOpen}>
          <Box
            sx={{
              mt: 2,
              p: 2,
              border: 1,
              borderColor: 'divider',
              borderRadius: 1,
              bgcolor: 'action.hover',
            }}
          >
            {/* Template Selection */}
            <FormControl fullWidth margin="normal" size="small">
              <InputLabel>Choose Template (Optional)</InputLabel>
              <Select
                value={selectedTemplate}
                label="Choose Template (Optional)"
                onChange={e => onTemplateSelection(e.target.value)}
                MenuProps={{ disablePortal: true }}
              >
                <MenuItem value="">
                  <em>No template - write custom script</em>
                </MenuItem>
                {Object.entries(scriptTemplates).map(([key, template]) => (
                  <MenuItem key={key} value={key}>
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {template.name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {template.description}
                      </Typography>
                    </Box>
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            {/* Script Editor */}
            <TextField
              label="JavaScript Code"
              value={script || ''}
              onChange={e => onScriptChange(e.target.value)}
              fullWidth
              margin="normal"
              multiline
              rows={isMobile ? 8 : 10}
              placeholder="// Example:
// exports.getValue = async function() {
//   const response = await fetch('https://api.example.com/price');
//   const data = await response.json();
//   return data.price;
// };"
              sx={{
                '& .MuiInputBase-input': {
                  fontFamily: 'Monaco, Menlo, "Ubuntu Mono", monospace',
                  fontSize: isMobile ? '0.75rem' : '0.875rem',
                  lineHeight: 1.5,
                },
              }}
              helperText={
                validateScript(script || '') ||
                'Script must export a getValue() function that returns a number'
              }
              error={!!validateScript(script || '')}
            />

            {/* Script Testing */}
            <Box sx={{ mt: 2, display: 'flex', gap: 1, alignItems: 'center' }}>
              <Button
                variant="contained"
                size="small"
                onClick={onTestScript}
                disabled={isTestingScript || !script || script.trim() === ''}
                startIcon={isTestingScript ? <CircularProgress size={16} /> : <PlayArrow />}
              >
                {isTestingScript ? 'Testing...' : 'Test Script'}
              </Button>
            </Box>

            {/* Test Results */}
            {scriptTestResult && (
              <Alert
                severity={scriptTestResult.success ? 'success' : 'error'}
                sx={{ mt: 2 }}
                onClose={onDismissResult}
              >
                {scriptTestResult.success ? (
                  <Typography variant="body2">
                    Success! Retrieved value:{' '}
                    <strong>{scriptTestResult.value?.toLocaleString()}</strong>
                  </Typography>
                ) : (
                  <Typography variant="body2">Error: {scriptTestResult.error}</Typography>
                )}
              </Alert>
            )}
          </Box>
        </Collapse>
      </CardContent>
    </Card>
  );
}
