import { Close, RestartAlt } from '@mui/icons-material';
import {
  Box,
  IconButton,
  SwipeableDrawer,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { ReactNode } from 'react';

export interface ChatSheetViewProps {
  open: boolean;
  providerHost: string;
  configured: boolean;
  /** False with an empty thread, so the control is not offered with nothing to clear. */
  canClear: boolean;
  onClear: () => void;
  onClose: () => void;
  children: ReactNode;
}

/**
 * The assistant: a side panel on a wide screen, a near-full-height bottom sheet on a phone.
 *
 * Near-full rather than partial on purpose: chat is sustained typing, and a
 * half-height sheet leaves the composer fighting the on-screen keyboard. At
 * 92dvh the composer sits where it would on a full page, while the tab
 * underneath stays mounted — so dismissing returns the user exactly where they
 * were, with no refetch.
 *
 * `SwipeableDrawer` for the swipe-down dismiss a sheet is expected to have.
 * Opening by edge-swipe is disabled: the only way in is the Ask button, and an
 * accidental swipe over a list should not launch it.
 */
export function ChatSheetView(props: ChatSheetViewProps) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));

  const content = (
    <>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          px: 2,
          pb: 1,
          borderBottom: 1,
          borderColor: 'divider',
        }}
      >
        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600 }} noWrap>
            Assistant
          </Typography>
          {props.configured && (
            // Named before anything is sent, the same disclosure the import
            // screen makes.
            <Tooltip title="Your questions and the figures they need are sent to this provider">
              <Typography variant="caption" color="text.secondary" noWrap component="div">
                via {props.providerHost}
              </Typography>
            </Tooltip>
          )}
        </Box>
        {props.canClear && (
          // A long thread is also the model's context, so starting over is both
          // how the user drops a question they would rather not have asked and
          // how they recover a conversation that has drifted.
          <Tooltip title="Clear conversation">
            <IconButton onClick={props.onClear} aria-label="Clear conversation">
              <RestartAlt />
            </IconButton>
          </Tooltip>
        )}
        <IconButton onClick={props.onClose} aria-label="Close assistant">
          <Close />
        </IconButton>
      </Box>

      {/* Tinted so the white message bubbles read as cards against it. */}
      <Box
        sx={{
          flexGrow: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          bgcolor: 'action.hover',
          px: 2,
          pt: 1,
          pb: 1,
        }}
      >
        {props.children}
      </Box>
    </>
  );

  if (isDesktop) {
    // Beside the page rather than over it: on a wide screen the figures being
    // asked about stay readable while the answer comes in. Hidden, not
    // unmounted, so closing keeps the thread and the draft, as the sheet does.
    return (
      <Box
        component="aside"
        aria-label="Assistant"
        sx={{
          display: props.open ? 'flex' : 'none',
          flexDirection: 'column',
          width: 420,
          flexShrink: 0,
          height: '100dvh',
          pt: 1.5,
          borderLeft: 1,
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}
      >
        {content}
      </Box>
    );
  }

  return (
    <SwipeableDrawer
      anchor="bottom"
      open={props.open}
      onClose={props.onClose}
      onOpen={() => {}}
      disableSwipeToOpen
      // Keeps the conversation alive while the sheet is shut, so reopening
      // resumes the thread instead of starting over.
      ModalProps={{ keepMounted: true }}
      PaperProps={{
        sx: {
          height: '92dvh',
          borderTopLeftRadius: 16,
          borderTopRightRadius: 16,
          display: 'flex',
          flexDirection: 'column',
        },
      }}
    >
      <Box sx={{ display: 'flex', justifyContent: 'center', pt: 1, pb: 0.5 }}>
        <Box sx={{ width: 36, height: 4, borderRadius: 2, bgcolor: 'divider' }} />
      </Box>
      {content}
    </SwipeableDrawer>
  );
}
