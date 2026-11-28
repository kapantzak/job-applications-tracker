import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      {/* flex-1 (basis 0): the subtitle wraps beside the actions instead of pushing them to a line of
          their own; below 16rem of title the actions wrap under it (SOW-0064). */}
      <div className="min-w-64 flex-1 space-y-1">
        {/* A title from user data can hold a word wider than its 16rem floor; break it rather than overflow. */}
        <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {/* Right-aligned as a block (ml-auto, also when it wraps under a long description) and inside
          (justify-end), so buttons and a full-width note such as SyncScopeNote share one right edge. */}
      {actions && <div className="ml-auto flex flex-wrap items-center justify-end gap-2">{actions}</div>}
    </div>
  );
}
