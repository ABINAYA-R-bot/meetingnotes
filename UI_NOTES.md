# Meeting Notes Hub - UI Notes

## Libraries

- **React + existing CSS system:** responsive layout, theme tokens, and component styling.
- **Framer Motion:** view transitions, entrance/layout motion, button gestures, modal and toast motion, and animated user/theme changes.
- **Lucide React:** consistent interface icons.
- **Recharts:** animated workload bar and donut charts.
- **@dnd-kit/core:** keyboard- and pointer-accessible action-item drag and drop.
- **canvas-confetti:** completion celebrations; skipped when reduced motion is requested.

## Design system

- **Palette:** Slate & Electric Blue (`#F8FAFC` page, `#0F172A` text, `#2563EB` primary actions), with muted gold for in-progress and restrained terracotta for overdue/error states.
- **Themes:** light and deep forest dark palettes are driven by CSS variables and persisted in local storage.
- **Typography:** DM Sans for interface text and Manrope for display headings.
- **Surfaces:** translucent cards, subtle borders, layered shadows, rounded corners, and low-contrast ambient gradients.

## Motion and interaction inventory

- Animated page transitions with a short fade/slide; staggered stat, meeting, and task entrances.
- Hover lift/tilt and a soft gradient wash on meeting cards; note previews expand and collapse.
- Dashboard count-up metrics, a drawing completion ring, and animated bar/donut status charts.
- Action-item Kanban columns support pointer and keyboard drag/drop; server errors keep the prior status and display an error toast.
- Completion checkmarks draw in; marking a task done emits a small confetti burst, and completing a whole meeting emits a larger burst.
- Overdue task indicators pulse gently.
- Buttons use press-scale feedback and a short ripple; save buttons show an inline spinner.
- Invalid forms shake briefly; inline validation messages slide into view.
- Delete confirmation and command palette use spring scale/fade with a blurred backdrop.
- Toasts slide in from the top-right and show a timed progress bar.
- User avatar/role badges and theme icons animate when switched.
- Empty states float a small SVG illustration and softly pulse the call-to-action.
- Data placeholders use a shimmer skeleton; header blur/height responds to scroll with a top progress indicator.
- Quick-add FAB expands the action-item form in meeting detail; command palette opens with Ctrl/Cmd+K and Ctrl/Cmd+F focuses meeting search.
- Reduced-motion preferences disable/simplify CSS and Framer Motion effects.

## Responsive and accessibility details

- Cards, charts, forms, timelines, and the task board reflow for tablet and mobile widths.
- Controls expose labels, accessible names, pressed/expanded states, visible focus rings, and status announcements.
- Action controls remain gated by the current role in the UI; the existing API remains authoritative for permission enforcement.
