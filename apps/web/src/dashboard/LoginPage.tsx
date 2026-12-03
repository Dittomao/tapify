import React, { useState } from 'react';
import { ShieldCheck, Store } from 'lucide-react';
import { api, type AuthSessionResponse } from '../lib/api';
import { Link } from '../lib/router';
import { PublicShell } from '../components/PublicShell';
import { BrandMark } from '../components/BrandMark';
import { ThemeToggle } from '../components/ThemeToggle';
import { Button, buttonClass } from '../components/ui/Button';
import { LabelInput } from '../components/ui/LabelInput';
import './LoginPage.css';

/*
 * Design adapted from "Sign Up Page with 10+ Gradient Options" by Raafi G,
 * Figma Community file 1379835278284928475, licensed CC BY 4.0.
 *
 * Source: https://www.figma.com/community/file/1379835278284928475/sign-up-page-with-10-gradient-options
 * License: https://creativecommons.org/licenses/by/4.0/
 *
 * Adapted frames:
 *   - Signup v8 - Desktop (node 1:3): emerald variant, 1440 × 1024.
 *   - Signup v1 - Mobile (node 1:752): 393 × 852 stacked breakpoint.
 *
 * Values taken from the file:
 *   panel gradient  linear-gradient(148.16deg, #10412F 0%, #000000 100%)
 *   glow 1          #043936, blur(107px)
 *   glow 2          #30917A, blur(150px), rotate(8.59deg)
 *   panel radius    32px; page inset 12px
 *   form column     436px, 96px side padding at 1440; title top inset 140px
 *   type            Switzer 28/40 medium (form), 40/48 medium (panel),
 *                   16/24 (labels, fields, steps), 18/28 (panel description)
 *   controls        56px tall, 12px radius; 48px tall, 10px radius on mobile
 *   step cards      163 × 144, 16px radius, 24px padding, 8px gap
 *
 * Our product has no social login, name fields or gradient picker, so the
 * adapted layout uses those measurements only for the existing email/password
 * form, the admin/client switch and the first-run admin setup.
 *
 * Deliberate adaptations:
 *   - All three mobile frames in the community file use the purple variant;
 *     this page carries the chosen emerald palette into the 393×852 stacked
 *     layout instead of mixing the product accent with purple.
 *   - Light mode keeps the same dark gradient panel and gives the form side a
 *     paper surface. The Figma file only contains the dark form side.
 *   - On phones the gradient is one full-bleed field that fades into the paper
 *     form, as in node 1:752. The page heading sits in the gradient; the
 *     admin/client switch takes the place of the source's social buttons.
 *   - The source has no admin/client switch. On desktop it floats at 72px so
 *     the form heading still lands on the source's 140px top inset.
 *   - The shared LabelInput uses a 52px box by default. This page scopes it to
 *     the file's 48px / 10px stacked geometry and 52px / 12px desktop geometry;
 *     the label is held above the field to match the Figma form.
 */

export type LoginMode = 'admin' | 'client';

interface LoginPageProps {
  configured: boolean;
  mode?: LoginMode;
  onAuthenticated: (session: AuthSessionResponse) => void;
  notice?: string | null;
}

const FIGMA_SOURCE =
  'https://www.figma.com/community/file/1379835278284928475/sign-up-page-with-10-gradient-options';
const CC_LICENSE = 'https://creativecommons.org/licenses/by/4.0/';

export function LoginPage({
  configured,
  mode = 'admin',
  onAuthenticated,
  notice,
}: LoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Enter your email address.');
      return;
    }

    if (!configured) {
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    } else if (!password) {
      setError('Enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = configured
        ? await api.login(trimmedEmail, password, mode)
        : await api.setupAdmin(trimmedEmail, password);
      onAuthenticated(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const isSetup = !configured;
  const isAdmin = mode === 'admin';
  const portalClosed = mode === 'client' && !configured;

  const title = portalClosed
    ? 'Portal not open yet'
    : isSetup
      ? 'Set up admin account'
      : isAdmin
        ? 'Admin sign in'
        : 'Client sign in';

  const description = portalClosed
    ? 'The workspace admin needs to finish first-time setup before client logins can be used. Client accounts are created from the admin’s Clients page.'
    : isSetup
      ? 'Create the workspace’s first admin account — setup closes once it exists.'
      : isAdmin
        ? 'Manage cards, destinations, and client accounts. Admin and client sign-ins are separate.'
        : 'See the cards assigned to your business, track scans, and request more. Only your admin can edit destinations.';

  const hero = portalClosed
    ? {
        title: 'Almost ready.',
        description:
          'The workspace admin is still setting things up. Your portal opens here when they are done.',
        steps: ['Admin setup', 'Create accounts', 'Open portal'],
      }
    : isSetup
      ? {
          title: 'Start with one code.',
          description: 'Claim the workspace, then point your first card somewhere useful.',
          steps: ['Claim admin', 'Add a card', 'Set the link'],
        }
      : isAdmin
        ? {
            title: 'Every tap, in reach.',
            description:
              'Manage every card from one workspace. The printed code never changes.',
            steps: ['Sign in', 'Manage cards', 'Update destinations'],
          }
        : {
            title: 'Every tap, in view.',
            description:
              'See the cards assigned to your business and where each one leads.',
            steps: ['Sign in', 'Open portal', 'Review scans'],
          };

  const footerNote = portalClosed ? (
    <>Already set up? Ask your admin for a portal login.</>
  ) : isSetup ? (
    <>
      The first account becomes the workspace admin. Client logins are created later from the
      Clients page.
    </>
  ) : isAdmin ? (
    <>
      Client with a portal account?{' '}
      <Link to="/portal/login" className="auth-link">
        Sign in to the client portal
      </Link>
      .
    </>
  ) : (
    <>
      Your login is created by your Tapify admin. Need access? Contact them.
      <span className="auth-footer-line">
        Workspace admin?{' '}
        <Link to="/login" className="auth-link">
          Admin sign in
        </Link>
        .
      </span>
    </>
  );

  return (
    <PublicShell variant="auth">
      <div className="auth-page">
        <main className="auth-grid">
          <aside className="auth-hero">
            {/* Exact blurred vector shapes from Signup v8 - Desktop. The SVG keeps
                the organic silhouettes; two rectangles read far lighter than the file. */}
            <svg
              className="auth-hero-art"
              viewBox="0 0 788 1000"
              preserveAspectRatio="xMidYMax slice"
              aria-hidden="true"
              focusable="false"
            >
              <defs>
                <filter
                  id="auth-hero-blur-deep"
                  x="-521"
                  y="-12.0001"
                  width="1854"
                  height="1459"
                  filterUnits="userSpaceOnUse"
                  colorInterpolationFilters="sRGB"
                >
                  <feGaussianBlur stdDeviation="107" />
                </filter>
                <filter
                  id="auth-hero-blur-teal"
                  x="-493.191"
                  y="9.56067"
                  width="1731.78"
                  height="1302.44"
                  filterUnits="userSpaceOnUse"
                  colorInterpolationFilters="sRGB"
                >
                  <feGaussianBlur stdDeviation="150" />
                </filter>
              </defs>
              <g filter="url(#auth-hero-blur-deep)">
                <path
                  className="auth-glow-deep"
                  fill="#043936"
                  d="M620.777 935.631C397.892 1084.37 -97.6818 742.73 -270.728 935.631C-501.541 1192.93 432.117 1324.57 755.756 1160.73C1123.62 974.487 1265.6 11.0364 927.024 235.776C690.206 392.971 857.134 777.907 620.777 935.631Z"
                />
              </g>
              <g filter="url(#auth-hero-blur-teal)">
                <path
                  className="auth-glow-teal"
                  fill="#30917A"
                  d="M504.648 809.844C322.627 895.131 -6.80296 586.326 -156.792 709.941C-356.85 874.821 321.123 1077.04 579.589 991.844C873.377 895 1086.59 196.656 810.228 325.326C616.923 415.324 697.67 719.402 504.648 809.844Z"
                />
              </g>
            </svg>

            <Link to="/" className="auth-brand" aria-label="Tapify home">
              <BrandMark className="auth-brand-mark" />
              <span className="auth-brand-name">Tapify</span>
            </Link>

            <div className="auth-hero-content">
              <div className="auth-hero-head">
                <p className="auth-hero-title">{hero.title}</p>
                <p className="auth-hero-desc">{hero.description}</p>
              </div>

              <ol className="auth-steps" aria-label="Tapify in three steps">
                {hero.steps.map((step, index) => (
                  <li
                    key={step}
                    className="auth-step"
                    data-active={index === 0 ? 'true' : 'false'}
                  >
                    <span className="auth-step-number" aria-hidden="true">
                      {index + 1}
                    </span>
                    <span className="auth-step-label">{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <p className="auth-hero-meta">302 · no-store</p>
            <ThemeToggle className="auth-theme-mobile" />
          </aside>

          <section className="auth-panel" aria-labelledby="auth-title">
            <div className="auth-panel-tools">
              <ThemeToggle className="auth-theme-desktop" />
            </div>

            <div className="auth-panel-main">
              <div className="auth-form">
                {configured && (
                  <nav aria-label="Sign-in type" className="auth-switch">
                    <Link to="/login" aria-current={isAdmin ? 'page' : undefined}>
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Admin
                    </Link>
                    <Link to="/portal/login" aria-current={!isAdmin ? 'page' : undefined}>
                      <Store className="h-3.5 w-3.5" aria-hidden="true" />
                      Client portal
                    </Link>
                  </nav>
                )}

                <header className="auth-head">
                  <h1 id="auth-title" className="auth-title">
                    {title}
                  </h1>
                  <p className="auth-description">{description}</p>
                </header>

                {portalClosed ? (
                  <div className="auth-closed">
                    <Link
                      to="/login"
                      className={buttonClass({
                        variant: 'primary',
                        size: 'lg',
                        className: 'auth-submit w-full',
                      })}
                    >
                      Set up the workspace
                    </Link>
                  </div>
                ) : (
                  <>
                    {notice && (
                      <p className="auth-notice" role="status">
                        {notice}
                      </p>
                    )}

                    <form
                      onSubmit={handleSubmit}
                      className="auth-form-fields"
                      noValidate
                      aria-busy={submitting}
                    >
                      <div className="auth-fields">
                        <LabelInput
                          id={isAdmin ? 'admin-email' : 'client-login-email'}
                          label={isAdmin ? 'Admin email' : 'Portal email'}
                          name="email"
                          autoComplete="email"
                          required
                          value={email}
                          onChange={setEmail}
                          corner={12}
                        />

                        <div>
                          <LabelInput
                            id={isAdmin ? 'admin-password' : 'client-login-password'}
                            label={isSetup ? 'Create password' : 'Password'}
                            type="password"
                            name="password"
                            autoComplete={isSetup ? 'new-password' : 'current-password'}
                            required
                            value={password}
                            onChange={setPassword}
                            describedBy={isSetup ? 'admin-password-hint' : undefined}
                            corner={12}
                          />
                          {isSetup && (
                            <p id="admin-password-hint" className="auth-hint">
                              Use at least 8 characters.
                            </p>
                          )}
                        </div>

                        {isSetup && (
                          <LabelInput
                            id="admin-confirm-password"
                            label="Confirm password"
                            type="password"
                            name="confirmPassword"
                            autoComplete="new-password"
                            required
                            value={confirmPassword}
                            onChange={setConfirmPassword}
                            corner={12}
                          />
                        )}
                      </div>

                      {error && (
                        <p role="alert" className="auth-error">
                          {error}
                        </p>
                      )}

                      <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        className="auth-submit w-full"
                        disabled={submitting}
                      >
                        {submitting
                          ? isSetup
                            ? 'Setting up account…'
                            : isAdmin
                              ? 'Signing in…'
                              : 'Opening portal…'
                          : isSetup
                            ? 'Claim admin account'
                            : isAdmin
                              ? 'Sign in to workspace'
                              : 'Sign in to client portal'}
                      </Button>
                    </form>
                  </>
                )}
              </div>
            </div>

            <footer className="auth-footer">
              <p className="auth-footer-note">{footerNote}</p>
              <p className="auth-credit">
                Design adapted from{' '}
                <a href={FIGMA_SOURCE} target="_blank" rel="noreferrer noopener">
                  “Sign Up Page with 10+ Gradient Options”
                </a>{' '}
                by{' '}
                <a href={FIGMA_SOURCE} target="_blank" rel="noreferrer noopener">
                  Raafi G
                </a>{' '}
                (
                <a href={FIGMA_SOURCE} target="_blank" rel="noreferrer noopener">
                  Figma Community
                </a>
                ,{' '}
                <a href={CC_LICENSE} target="_blank" rel="noreferrer noopener">
                  CC BY 4.0
                </a>
                )
              </p>
            </footer>
          </section>
        </main>
      </div>
    </PublicShell>
  );
}
