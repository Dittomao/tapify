import { useEffect, useId, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Link2, Plus, Trash2 } from 'lucide-react';
import {
  MAX_PROFILE_LINKS,
  PROFILE_LINK_KINDS,
  PROFILE_LINK_META,
  type ProfileInput,
  type ProfileLinkInput,
  type ProfileLinkKind,
} from '@tapify/core';
import { fileToAvatarDataUrl } from '../lib/avatar';
import { DitherUpload, type DitherUploadFile } from './ui/chatcn/dither-upload';
import { Button } from './ui/Button';
import './ProfileEditor.css';

const FIELD_CLASS =
  'h-12 w-full rounded-control border border-line-strong bg-surface px-3 text-[16px] leading-6 text-ink transition-colors duration-[var(--motion-hover,120ms)] hover:border-line-strong focus:border-accent disabled:cursor-not-allowed disabled:bg-raised disabled:text-muted sm:h-11 sm:text-[15px]';

export function ProfileEditor({
  value,
  onChange,
  disabled = false,
  avatarPreviewUrl,
}: {
  value: ProfileInput;
  onChange: (next: ProfileInput) => void;
  disabled?: boolean;
  avatarPreviewUrl?: string | null;
}) {
  const prefix = useId();
  const valueRef = useRef(value);
  valueRef.current = value;
  const avatarUrlRef = useRef<string | null>(null);
  const avatarSourceRef = useRef<File | null>(null);
  const avatarJobRef = useRef(0);
  const previousAvatarPreview = useRef(avatarPreviewUrl ?? null);
  const [avatarFile, setAvatarFile] = useState<DitherUploadFile | null>(null);
  const [avatarProgress, setAvatarProgress] = useState(0);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const links = value.links ?? [];

  useEffect(
    () => () => {
      avatarJobRef.current += 1;
      if (avatarUrlRef.current) URL.revokeObjectURL(avatarUrlRef.current);
    },
    [],
  );

  useEffect(() => {
    const next = avatarPreviewUrl ?? null;
    if (previousAvatarPreview.current === next) return;
    previousAvatarPreview.current = next;
    // A save refreshes the server avatar URL. Clear the staged uploader so the
    // saved picture is shown by the circle, not as an unsaved upload.
    avatarJobRef.current += 1;
    const srcToRevoke = avatarUrlRef.current;
    avatarUrlRef.current = null;
    avatarSourceRef.current = null;
    setAvatarFile(null);
    setAvatarError(null);
    setAvatarProgress(0);
    if (srcToRevoke) window.setTimeout(() => URL.revokeObjectURL(srcToRevoke), 700);
  }, [avatarPreviewUrl]);

  const patch = (next: Partial<ProfileInput>) => onChange({ ...value, ...next });

  const processAvatar = async (file: File) => {
    const job = ++avatarJobRef.current;
    setAvatarError(null);
    setAvatarProgress(0.01);
    try {
      const dataUrl = await fileToAvatarDataUrl(file, (value) => {
        if (job === avatarJobRef.current) setAvatarProgress(value);
      });
      if (job !== avatarJobRef.current) return;
      onChange({ ...valueRef.current, avatarDataUrl: dataUrl });
      setAvatarProgress(1);
    } catch (err) {
      if (job !== avatarJobRef.current) return;
      setAvatarError(err instanceof Error ? err.message : 'Could not use that image.');
      setAvatarProgress(0);
    }
  };

  const handleAvatarFiles = (files: File[]) => {
    const file = files[0];
    if (!file) return;
    if (avatarUrlRef.current) URL.revokeObjectURL(avatarUrlRef.current);
    const src = URL.createObjectURL(file);
    avatarUrlRef.current = src;
    avatarSourceRef.current = file;
    setAvatarFile({ name: file.name, size: file.size, src });
    void processAvatar(file);
  };

  const handleAvatarRemove = () => {
    avatarJobRef.current += 1;
    const srcToRevoke = avatarUrlRef.current;
    avatarUrlRef.current = null;
    avatarSourceRef.current = null;
    setAvatarFile(null);
    setAvatarError(null);
    setAvatarProgress(0);
    onChange({ ...valueRef.current, avatarDataUrl: null });
    if (srcToRevoke) window.setTimeout(() => URL.revokeObjectURL(srcToRevoke), 700);
  };

  const handleAvatarRetry = () => {
    if (avatarSourceRef.current) void processAvatar(avatarSourceRef.current);
  };

  const updateLink = (index: number, next: Partial<ProfileLinkInput>) => {
    patch({
      links: links.map((link, i) => (i === index ? { ...link, ...next } : link)),
    });
  };

  const addLink = () => {
    if (links.length >= MAX_PROFILE_LINKS) return;
    patch({
      links: [...links, { kind: 'website', label: '', url: '' }],
    });
  };

  const removeLink = (index: number) => {
    patch({ links: links.filter((_, i) => i !== index) });
  };

  const moveLink = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= links.length) return;
    const next = [...links];
    const current = next[index];
    const other = next[target];
    if (!current || !other) return;
    next[index] = other;
    next[target] = current;
    patch({ links: next });
  };

  return (
    <div className="ios-profile space-y-4">
      {/* ── Profile picture ─────────────────────────────────── */}
      <section className="ui-group overflow-hidden" aria-labelledby={`${prefix}-picture`}>
        <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
          <img
            src={value.avatarDataUrl || avatarPreviewUrl || '/assets/profile-default-avatar.svg'}
            alt="Profile picture preview"
            className="h-20 w-20 shrink-0 rounded-full border border-line bg-surface object-cover"
          />
          <div className="min-w-0">
            <h3 id={`${prefix}-picture`} className="text-[15px] font-semibold text-ink">
              Profile picture
            </h3>
            <p className="mt-0.5 max-w-[46ch] text-[12px] leading-5 text-muted">
              {value.avatarDataUrl || avatarPreviewUrl
                ? 'Drop a new photo to replace the current one.'
                : 'Square images work best. A default is used if you skip this.'}
            </p>
          </div>
        </div>

        <div className="border-t border-line bg-raised/60 p-4">
          <DitherUpload
            className="mx-auto w-full max-w-[19rem] border-0 bg-transparent p-0 shadow-none"
            zoneClassName="aspect-square"
            file={avatarFile}
            progress={avatarProgress}
            onFiles={handleAvatarFiles}
            onRemove={handleAvatarRemove}
            error={avatarError ?? undefined}
            onRetry={avatarSourceRef.current ? handleAvatarRetry : undefined}
            accept="image/*"
            maxSize={8 * 1024 * 1024}
            hint={
              value.avatarDataUrl || avatarPreviewUrl
                ? 'Drop a new photo to replace the current one'
                : 'PNG, JPEG, WebP or HEIC · or browse'
            }
            disabled={disabled}
          />
        </div>
      </section>

      {/* ── Name and bio ────────────────────────────────────── */}
      <section className="ui-group overflow-hidden" aria-label="Profile text">
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${prefix}-name`} className="label">
              Display name
            </label>
            <input
              id={`${prefix}-name`}
              type="text"
              className={FIELD_CLASS}
              value={value.displayName}
              onChange={(event) => patch({ displayName: event.target.value })}
              maxLength={80}
              disabled={disabled}
            />
          </div>
          <div>
            <label htmlFor={`${prefix}-headline`} className="label">
              Headline <span className="font-normal text-muted">(optional)</span>
            </label>
            <input
              id={`${prefix}-headline`}
              type="text"
              className={FIELD_CLASS}
              value={value.headline ?? ''}
              onChange={(event) => patch({ headline: event.target.value })}
              maxLength={120}
              disabled={disabled}
            />
          </div>
        </div>

        <div className="border-t border-line p-4">
          <label htmlFor={`${prefix}-bio`} className="label">
            Bio <span className="font-normal text-muted">(optional)</span>
          </label>
          <textarea
            id={`${prefix}-bio`}
            value={value.bio ?? ''}
            onChange={(event) => patch({ bio: event.target.value })}
            placeholder="A short sentence about the business or person."
            maxLength={280}
            rows={3}
            disabled={disabled}
            className="min-h-[6.5rem] w-full rounded-control border border-line-strong bg-surface px-3 py-2 text-[16px] leading-6 text-ink transition-colors duration-150 hover:border-line-strong focus:border-accent disabled:cursor-not-allowed disabled:bg-raised disabled:text-muted sm:text-[15px]"
          />
          <p className="hint">{value.bio?.length ?? 0} / 280</p>
        </div>
      </section>

      {/* ── Links ───────────────────────────────────────────── */}
      <section className="ui-group overflow-hidden" aria-labelledby={`${prefix}-links`}>
        <div className="flex flex-wrap items-start justify-between gap-3 p-4">
          <div>
            <h3 id={`${prefix}-links`} className="text-[15px] font-semibold text-ink">
              Links
            </h3>
            <p className="mt-0.5 text-[12px] leading-5 text-muted">
              Up to {MAX_PROFILE_LINKS} links. Use the arrows to reorder.
            </p>
          </div>
          <span className="rounded-full bg-raised px-2.5 py-1 font-mono text-[11px] font-medium text-muted tabular-nums">
            {links.length} / {MAX_PROFILE_LINKS}
          </span>
        </div>

        {links.length === 0 ? (
          <div className="border-t border-line px-4 py-7">
            <div className="flex flex-col items-center gap-3 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-neutral-soft text-muted">
                <Link2 className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
              </span>
              <div>
                <p className="text-[13px] font-semibold text-ink">No links yet</p>
                <p className="mx-auto mt-0.5 max-w-[38ch] text-[12px] leading-5 text-muted">
                  Add at least one link before activating the profile page.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <ol className="divide-y divide-line border-t border-line">
            {links.map((link, index) => (
              <li key={`${prefix}-link-${index}`} className="p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="text-[12px] font-medium text-muted tabular-nums">
                    Link {index + 1}
                  </p>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Move link up"
                      disabled={disabled || index === 0}
                      onClick={() => moveLink(index, -1)}
                      className="h-11 w-11 sm:h-9 sm:w-9"
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Move link down"
                      disabled={disabled || index === links.length - 1}
                      onClick={() => moveLink(index, 1)}
                      className="h-11 w-11 sm:h-9 sm:w-9"
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Remove link"
                      disabled={disabled}
                      onClick={() => removeLink(index)}
                      style={disabled ? undefined : { color: 'var(--negative)' }}
                      className="h-11 w-11 sm:h-9 sm:w-9"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor={`${prefix}-kind-${index}`} className="label">
                      Type
                    </label>
                    <select
                      id={`${prefix}-kind-${index}`}
                      value={link.kind}
                      onChange={(event) =>
                        updateLink(index, { kind: event.target.value as ProfileLinkKind })
                      }
                      disabled={disabled}
                      className={`${FIELD_CLASS} pr-8`}
                    >
                      {PROFILE_LINK_KINDS.map((kind) => (
                        <option key={kind} value={kind}>
                          {PROFILE_LINK_META[kind].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor={`${prefix}-label-${index}`} className="label">
                      Label
                    </label>
                    <input
                      id={`${prefix}-label-${index}`}
                      type="text"
                      className={FIELD_CLASS}
                      value={link.label ?? ''}
                      onChange={(event) => updateLink(index, { label: event.target.value })}
                      maxLength={60}
                      disabled={disabled}
                    />
                  </div>
                </div>

                <div className="mt-3">
                  <label htmlFor={`${prefix}-url-${index}`} className="label">
                    Link
                  </label>
                  <input
                    id={`${prefix}-url-${index}`}
                    type="text"
                    className={FIELD_CLASS}
                    value={link.url}
                    onChange={(event) => updateLink(index, { url: event.target.value })}
                    disabled={disabled}
                  />
                </div>

                <p className="hint">
                  {link.kind === 'whatsapp' || link.kind === 'email' || link.kind === 'phone'
                    ? 'A number or address is also accepted.'
                    : 'HTTPS only.'}
                </p>
              </li>
            ))}
          </ol>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-4">
          <p className="text-[12px] text-muted">
            {links.length >= MAX_PROFILE_LINKS
              ? `All ${MAX_PROFILE_LINKS} link slots are used.`
              : `${MAX_PROFILE_LINKS - links.length} more can be added.`}
          </p>
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled || links.length >= MAX_PROFILE_LINKS}
            onClick={addLink}
            className="min-h-11 px-3 sm:min-h-9"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add link
          </Button>
        </div>
      </section>
    </div>
  );
}

export function emptyProfileInput(displayName = ''): ProfileInput {
  return {
    displayName,
    headline: '',
    bio: '',
    avatarDataUrl: null,
    links: [{ kind: 'website', label: '', url: '' }],
  };
}
