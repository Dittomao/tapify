import type { ReactNode } from 'react';
import { ArrowUpRight, Nfc } from 'lucide-react';
import { cn } from '../lib/cn';
import './NfcGuideLink.css';

export function NfcGuideLink({
  children = 'NFC setup guide',
  newTab = false,
  className,
}: {
  children?: ReactNode;
  newTab?: boolean;
  className?: string;
}) {
  return (
    <a
      href="/guides/nfc"
      target={newTab ? '_blank' : undefined}
      rel={newTab ? 'noopener noreferrer' : undefined}
      className={cn('nfc-guide-link', className)}
    >
      <Nfc className="nfc-guide-link-icon" aria-hidden="true" />
      <span>{children}</span>
      {newTab ? (
        <>
          <span className="ui-sr-only"> (opens in a new tab)</span>
          <ArrowUpRight className="nfc-guide-link-arrow" aria-hidden="true" />
        </>
      ) : null}
    </a>
  );
}
