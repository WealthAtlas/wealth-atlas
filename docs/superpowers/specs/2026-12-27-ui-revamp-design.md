# UI revamp

**Why.** The app is opened on a phone or laptop by one long-term investor to ask three things: where
do I stand, what needs me (dues, overdue loans, where the next lump sum goes), and am I on course.
Today every card has the same weight, so none of these is answered first.

**Non-goals.** No change to figures, data, sync or wording of records. No theme switch, new font,
new dependency or animated background.

## Design

- **Hierarchy.** Three levels: the hero (one lead figure), main cards, quiet cards (outline only).
  The dashboard reads in the order of the three questions: net worth; allocation against target with
  what is due beside it; invested vs value with goals beside it; then monthly investment and spending.
- **Allocation** with targets set is one bar per class with a mark at its target, replacing the pie:
  the question is the gap, which a pie cannot show. With no targets the pie stays.
- **Hero.** The dashboard's net worth at 40px on a phone, 64px on a desktop, over the asset value
  history drawn edge to edge as a relief line. It is labelled, because it is asset value, not net
  worth. Other pages lead with their first figure. Settings and Plan keep a plain header.
- **Grid.** 8px steps, 4px only inside small components. Margins and gaps: phone 16/16, tablet
  24/24, desktop (lg) 48/32 on 12 columns.
- **Type.** Manrope at 12, 14, 16, 20, 24, 32, 40, 64px, line heights on the 4px step.
- **Glass.** `thin` for bars, sidebar and the figure strip; `thick` for menus and the More sheet.
  Tables, cards and form dialogs stay solid. Solid too without `backdrop-filter`, and when the
  device asks for less transparency or more contrast. Phone content scrolls under both bars.
- **Ambient light.** Three still glows (sea, contour green, ochre) fixed behind every page, faint
  enough that text colours keep AA contrast on them.

## Approaches

1. Shared layer first: theme, `PageShell`, `StatRow`, `MainLayout`, then the dashboard (chosen:
   every screen follows, no per-page styling).
2. Glass on every card: rejected, uneven contrast behind figures and slow blur on a phone.
3. An always-dark hero band: rejected, the phone bar would have to change colour while scrolling.
