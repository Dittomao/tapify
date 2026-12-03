import React from 'react';
import { cn } from '../../lib/cn';

export function PageHeader({
  title,
  description,
  actions,
  meta,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  meta?: React.ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        'ui-page-header flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between',
        className
      )}
    >
      <div className="ui-page-header-text min-w-0">
        <h1 className="ui-page-title break-words text-[1.5rem] leading-[1.1] text-ink sm:text-[1.75rem]">
          {title}
        </h1>
        {description && (
          <p className="ui-page-desc mt-1.5 max-w-[68ch] text-[0.8125rem] leading-6 text-muted">
            {description}
          </p>
        )}
        {meta && (
          <div className="ui-page-meta mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            {meta}
          </div>
        )}
      </div>
      {actions && (
        <div className="ui-page-actions flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </header>
  );
}
