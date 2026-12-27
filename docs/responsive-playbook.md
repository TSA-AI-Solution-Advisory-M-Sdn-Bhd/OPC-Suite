# Responsive Design Playbook

> Every page in OPC must work cleanly on **phone (375px) → tablet (768px) → desktop (1280px+)** without horizontal page scroll. This doc is the single source of truth — the Cursor rule at `.cursor/rules/responsive.mdc` is auto-loaded for AI edits.

## TL;DR — what's available

```tsx
// Tables (≥ 5 columns)
import { ResponsiveTable } from "@/components/ui/responsive-table";

// Modals / dialogs
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";

// Forms
import { FormGrid, FormField } from "@/components/ui/form-grid";

// Hooks
import { useMediaQuery } from "@/hooks/use-media-query";
const isDesktop = useMediaQuery("(min-width: 1024px)");
```

The dashboard shell already mounts:
- Top header with hamburger on `<lg` screens
- Sidebar drawer on mobile (`mobileOpen` state)
- Bottom tab bar on `<lg` screens
- PWA install banner (shows once, dismissable)

## Breakpoints (mobile-first)

| Prefix | Min width | Target |
|---|---|---|
| _none_ | 0 | phone portrait |
| `sm:` | 640 | phone landscape |
| `md:` | 768 | tablet |
| `lg:` | 1024 | desktop |
| `xl:` | 1280 | wide desktop |

Tailwind v4 already uses these — do not invent custom breakpoints.

## Patterns

### Pattern A — list/table page

```tsx
import { ResponsiveTable } from "@/components/ui/responsive-table";

export function DealsListView({ deals }: { deals: Deal[] }) {
  return (
    <ResponsiveTable
      columns={[
        { key: "title", header: "Title", primary: true },
        { key: "stage", header: "Stage", render: (v) => <StageBadge stage={v} /> },
        { key: "value", header: "Value", align: "right", render: (v) => `$${v}` },
        { key: "owner", header: "Owner" },
        { key: "close", header: "Close date" },
      ]}
      data={deals}
      onRowClick={(d) => router.push(`/dashboard/deals/${d.id}`)}
    />
  );
}
```

On desktop: classic `<table>`. On phone: each row becomes a card with the `primary` column as title and other columns as key-value pairs.

### Pattern B — detail / settings page

```tsx
<div className="space-y-6">
  <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
    <h1 className="text-xl sm:text-2xl font-semibold">Deal #{deal.id}</h1>
    <div className="flex gap-2">
      <Button variant="outline">Edit</Button>
      <Button>Save</Button>
    </div>
  </header>

  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
    <Card className="lg:col-span-2">{/* main content */}</Card>
    <Card>{/* sidebar */}</Card>
  </div>
</div>
```

### Pattern C — modal form

```tsx
<ResponsiveDialog open={open} onOpenChange={setOpen} title="New contact">
  <FormGrid cols={2}>
    <FormField label="First name"><Input /></FormField>
    <FormField label="Last name"><Input /></FormField>
    <FormField label="Email" colSpan={2}><Input type="email" /></FormField>
  </FormGrid>
  <div className="flex justify-end gap-2 mt-6">
    <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
    <Button onClick={save}>Save</Button>
  </div>
</ResponsiveDialog>
```

### Pattern D — high-density module needing its own mobile UI

For Calendar, Pipeline, Inventory: branch by viewport.

```tsx
const isDesktop = useMediaQuery("(min-width: 1024px)");
return isDesktop ? <DesktopPipeline /> : <MobilePipeline />;
```

The split is acceptable when the desktop and mobile experiences are genuinely different (kanban vs accordion). For everything else, prefer pure CSS responsive.

## Things to avoid

- `h-screen` → use `h-[100dvh]` (handles iOS toolbar)
- `<table>` with ≥ 5 cols → use `ResponsiveTable`
- `w-[600px]` without `max-w-full` → use `w-full sm:w-[600px]`
- `grid-cols-3` without `grid-cols-1` baseline
- `text-4xl` for an `<h1>` (too big on phone)
- Negative margins on the dashboard `<main>` (breaks safe-area paddings)
- `position: fixed` overlays that don't cap at `max-h-[90dvh]`

## Quick audit

Run anytime:

```bash
npm run audit:responsive
```

The script `scripts/audit-responsive.mjs` scans the codebase and prints a markdown table of likely-broken files. Address them in batches.

## Adding a new page — checklist

- [ ] Outer container: `space-y-4 sm:space-y-6` (not raw `mt-8`)
- [ ] Headings use breakpoint scaling (`text-lg sm:text-xl`, etc.)
- [ ] All grids start with `grid-cols-1`
- [ ] Every `<table>` ≥ 5 cols replaced with `<ResponsiveTable>`
- [ ] Every dialog uses `<ResponsiveDialog>`
- [ ] Every form group uses `<FormGrid>`
- [ ] Page tested at 375 × 667 (iPhone SE), 768 × 1024 (iPad), and 1440 × 900 (desktop)
- [ ] No console errors in PWA standalone mode
