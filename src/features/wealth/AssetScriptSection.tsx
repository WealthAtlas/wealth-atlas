import { Text } from '@/ui/Text';
import { Code, ExpandLess, ExpandMore, PlayArrow } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Collapse,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { TextInput } from '@/ui/TextInput';
import { SelectField } from '@/ui/SelectField';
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
          <Text kind="title" color="primary">
            Live Market Data (Advanced)
          </Text>
        </Box>

        <Text kind="muted" paragraph>
          Configure JavaScript code to automatically fetch live market prices from APIs. This is
          optional - you can leave this empty and manually update market values.
        </Text>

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
            <Text>JavaScript Configuration</Text>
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
            <SelectField
              margin="normal"
              label="Choose Template (Optional)"
              value={selectedTemplate}
              onValueChange={onTemplateSelection}
              emptyLabel="No template - write custom script"
              options={Object.entries(scriptTemplates).map(([key, template]) => ({
                value: key,
                label: (
                  <Box>
                    <Text sx={{ fontWeight: 500 }}>{template.name}</Text>
                    <Text kind="hint">{template.description}</Text>
                  </Box>
                ),
              }))}
            />

            {/* Script Editor */}
            <TextInput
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
              errorText={validateScript(script || '') || undefined}
              helperText="Script must export a getValue() function that returns a number"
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
                  <Text>
                    Success! Retrieved value: <strong>{String(scriptTestResult.value)}</strong>
                  </Text>
                ) : (
                  <Text>Error: {scriptTestResult.error}</Text>
                )}
              </Alert>
            )}
          </Box>
        </Collapse>
      </CardContent>
    </Card>
  );
}
