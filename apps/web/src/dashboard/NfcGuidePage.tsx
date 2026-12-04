import { useEffect } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Link2,
  Lock,
  Nfc,
  Printer,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { PublicShell } from '../components/PublicShell';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { PageHeader } from '../components/ui/PageHeader';
import './NfcGuidePage.css';

const PLAY_STORE = 'https://play.google.com/store/apps/details?id=com.wakdev.wdnfc';
const APP_STORE = 'https://apps.apple.com/us/app/nfc-tools/id1252962749';
const WAKDEV_GUIDE =
  'https://www.wakdev.com/en/knowledge-base/how-to-guides/how-to-write-a-link-url-on-an-nfc-chip.html';

const NEEDS = [
  {
    icon: Nfc,
    title: 'A card with an NTAG213',
    text: 'The chip sits behind the printed NFC mark. The mark alone is not a chip.',
  },
  {
    icon: Smartphone,
    title: 'An NFC-capable phone',
    text: 'Android with NFC, or iPhone 7 or newer with the current NFC Tools app.',
  },
  {
    icon: Link2,
    title: 'Your final link',
    text: 'The exact Google review URL, tested in a browser before you write it.',
  },
] as const;

const STEPS = [
  {
    title: 'Copy the exact link',
    body: 'Use the final Google review URL, not the Tapify /q/CODE address. Open it in a browser first so you know it loads.',
  },
  {
    title: 'Install NFC Tools',
    body: 'Download the free app by wakdev from Google Play or the App Store. Turn NFC on in your phone settings.',
  },
  {
    title: 'Clear the tag if needed',
    body: 'If the tag already contains data, open NFC Tools → Other → Erase tag before writing.',
  },
  {
    title: 'Write one URL record',
    body: 'Open Write → Add a record → URL / URI. Choose https://, paste the review link, then tap Write / 1 record.',
  },
  {
    title: 'Tap the card',
    body: 'Hold the phone over the NFC mark. iPhone: top edge/back near the camera. Android: centre-back. Keep still for 1–2 seconds.',
  },
  {
    title: 'Read it back',
    body: 'Open Read and confirm the tag type is NTAG213 and there is exactly one URI record with your link.',
  },
  {
    title: 'Test before locking',
    body: 'Test with the phone locked and, if possible, with a second phone. Lock the tag only when the link is final.',
  },
] as const;

const TROUBLESHOOTING = [
  {
    question: 'Nothing happens when I tap the card',
    answer:
      'Turn NFC on, remove thick or metal cases, and move the phone slowly around the NFC mark. Confirm the card actually contains an NFC chip.',
  },
  {
    question: 'NFC Tools says the tag is full',
    answer:
      'NTAG213 has 144 bytes of user memory, about a 137-byte NDEF message. Keep one URL record and shorten an unusually long review link if needed.',
  },
  {
    question: 'The tag is locked',
    answer:
      'A locked tag is read-only. It can still open the link, but it cannot be rewritten. Use a new NTAG213 tag if the link changes.',
  },
  {
    question: 'My iPhone shows a banner instead of opening the page',
    answer:
      'That is normal iOS background NFC behaviour. Tap the banner to open the link. Android usually opens it directly.',
  },
  {
    question: 'The wrong page opens',
    answer:
      'Open the Read tab, check the URI record, and rewrite the tag. Test the exact URL in a browser before writing again.',
  },
] as const;

const MANUFACTURER = [
  'Use NTAG213, NFC Forum Type 2, 13.56 MHz.',
  'Write one NDEF URI record containing the final destination URL.',
  'Do not add text records, Tapify links or extra metadata.',
  'Test one card on both iPhone and Android before the full run.',
  'Lock tags only after written approval; locking is permanent.',
] as const;

export function NfcGuidePage() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'NFC setup guide — Tapify';
    return () => {
      document.title = previousTitle;
    };
  }, []);

  // Chrome expands the closed disclosure with print CSS, but also open it
  // for print engines that do not support ::details-content yet.
  useEffect(() => {
    const disclosures = Array.from(
      document.querySelectorAll<HTMLDetailsElement>('.nfc-guide-disclosure')
    );
    const opened: HTMLDetailsElement[] = [];

    const openForPrint = () => {
      opened.length = 0;
      for (const disclosure of disclosures) {
        if (!disclosure.open) {
          disclosure.open = true;
          opened.push(disclosure);
        }
      }
    };

    const restoreAfterPrint = () => {
      for (const disclosure of opened) {
        disclosure.open = false;
      }
      opened.length = 0;
    };

    window.addEventListener('beforeprint', openForPrint);
    window.addEventListener('afterprint', restoreAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', openForPrint);
      window.removeEventListener('afterprint', restoreAfterPrint);
    };
  }, []);

  return (
    <PublicShell className="max-w-[1080px]" showGuideLink={false}>
      <article className="nfc-guide">
        <PageHeader
          title="Set up the NFC tap on your card"
          description="Use the free NFC Tools app to write one link to the NTAG213 tag inside a Tapify card. The tag opens that link directly — it does not go through Tapify."
          meta={
            <div className="nfc-guide-meta">
              <Badge tone="accent">NTAG213</Badge>
              <span>One URL record</span>
              <span className="nfc-guide-dot" aria-hidden="true">
                ·
              </span>
              <span>NFC Tools by wakdev</span>
            </div>
          }
          actions={
            <Button
              variant="secondary"
              onClick={() => window.print()}
              className="nfc-guide-print"
            >
              <Printer size={16} strokeWidth={1.8} aria-hidden="true" />
              Print guide
            </Button>
          }
        />

        <div className="nfc-guide-grid">
          <div className="nfc-guide-main">
            <section className="ui-group nfc-guide-block" aria-labelledby="nfc-needs-title">
              <div className="nfc-guide-block-head">
                <h2 id="nfc-needs-title">What you need</h2>
                <p>Three things, and a card that already has the chip.</p>
              </div>
              <div className="nfc-guide-needs">
                {NEEDS.map(({ icon: Icon, title, text }) => (
                  <div key={title} className="nfc-guide-need">
                    <span className="nfc-guide-need-icon" aria-hidden="true">
                      <Icon size={18} strokeWidth={1.8} />
                    </span>
                    <div>
                      <h3>{title}</h3>
                      <p>{text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="ui-group nfc-guide-block" aria-labelledby="nfc-steps-title">
              <div className="nfc-guide-block-head">
                <h2 id="nfc-steps-title">Write the tag</h2>
                <p>About two minutes with NFC Tools.</p>
              </div>
              <ol className="nfc-guide-steps">
                {STEPS.map((step, index) => (
                  <li key={step.title} className="nfc-guide-step">
                    <span className="nfc-guide-step-number" aria-hidden="true">
                      {index + 1}
                    </span>
                    <div>
                      <h3>{step.title}</h3>
                      <p>{step.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="nfc-guide-inline-link">
                <span>Need the app’s own instructions?</span>
                <a href={WAKDEV_GUIDE} target="_blank" rel="noopener noreferrer">
                  Open the NFC Tools guide
                  <ArrowUpRight size={13} aria-hidden="true" />
                </a>
              </div>
            </section>

            <section className="ui-group nfc-guide-block" aria-labelledby="nfc-devices-title">
              <div className="nfc-guide-block-head">
                <h2 id="nfc-devices-title">iPhone and Android</h2>
                <p>The write steps are the same; the tap gesture and the banner are not.</p>
              </div>
              <div className="nfc-guide-devices">
                <div className="nfc-guide-device">
                  <span className="nfc-guide-device-label">iPhone</span>
                  <h3>Tap the banner</h3>
                  <p>
                    Hold the top edge of the iPhone near the card. iOS shows a tappable NFC banner;
                    tap it to open the review page.
                  </p>
                </div>
                <div className="nfc-guide-device">
                  <span className="nfc-guide-device-label">Android</span>
                  <h3>Usually opens directly</h3>
                  <p>
                    Hold the centre-back of the phone over the NFC mark. Most Android phones open
                    the link without an extra tap.
                  </p>
                </div>
              </div>
            </section>

            <details className="ui-group nfc-guide-block nfc-guide-disclosure">
              <summary>
                <span>Troubleshooting</span>
                <span className="nfc-guide-disclosure-mark" aria-hidden="true">
                  +
                </span>
              </summary>
              <div className="nfc-guide-trouble">
                {TROUBLESHOOTING.map((item) => (
                  <div key={item.question} className="nfc-guide-trouble-item">
                    <h3>{item.question}</h3>
                    <p>{item.answer}</p>
                  </div>
                ))}
              </div>
            </details>
          </div>

          <aside className="nfc-guide-rail">
            <section className="ui-group nfc-guide-card nfc-guide-warning">
              <div className="nfc-guide-card-head">
                <AlertTriangle size={18} strokeWidth={1.8} aria-hidden="true" />
                <h2>This is a direct link</h2>
              </div>
              <p>
                The tag opens the review page directly. Tapify cannot track, disable or update it.
                If the link changes, rewrite every tag.
              </p>
            </section>

            <section className="ui-group nfc-guide-card">
              <div className="nfc-guide-card-head">
                <Nfc size={18} strokeWidth={1.8} aria-hidden="true" />
                <h2>NTAG213 capacity</h2>
              </div>
              <p>
                144 bytes of user memory, about a 137-byte NDEF message — enough for a normal review
                link. Keep one URL record; shorten an unusually long link if NFC Tools reports it is
                full.
              </p>
            </section>

            <section className="ui-group nfc-guide-card">
              <div className="nfc-guide-card-head">
                <Smartphone size={18} strokeWidth={1.8} aria-hidden="true" />
                <h2>Get NFC Tools</h2>
              </div>
              <div className="nfc-guide-stores">
                <a
                  className="nfc-guide-store"
                  href={PLAY_STORE}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span>
                    <strong>Google Play</strong>
                    <span>NFC Tools for Android</span>
                  </span>
                  <ArrowUpRight size={15} aria-hidden="true" />
                </a>
                <a
                  className="nfc-guide-store"
                  href={APP_STORE}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span>
                    <strong>App Store</strong>
                    <span>NFC Tools for iPhone</span>
                  </span>
                  <ArrowUpRight size={15} aria-hidden="true" />
                </a>
              </div>
            </section>

            <section className="ui-group nfc-guide-card">
              <div className="nfc-guide-card-head">
                <ShieldCheck size={18} strokeWidth={1.8} aria-hidden="true" />
                <h2>For card manufacturers</h2>
              </div>
              <ul className="nfc-guide-manufacturer">
                {MANUFACTURER.map((item) => (
                  <li key={item}>
                    <Check size={14} strokeWidth={2.2} aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="ui-group nfc-guide-card nfc-guide-lock">
              <div className="nfc-guide-card-head">
                <Lock size={18} strokeWidth={1.8} aria-hidden="true" />
                <h2>Lock only if sure</h2>
              </div>
              <p>
                NFC Tools → Other → Lock tag is permanent. Do not lock a tag whose review link may
                change. Leave it writable until you are certain.
              </p>
            </section>
          </aside>
        </div>

        <footer className="nfc-guide-credit">
          <p>
            NFC Tools is a third-party app by wakdev. Tapify is not affiliated with wakdev or with
            the app. The printed NFC mark is part of the card design, not a Tapify-managed tag.
          </p>
        </footer>
      </article>
    </PublicShell>
  );
}
