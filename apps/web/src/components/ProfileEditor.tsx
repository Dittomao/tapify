import React, { useEffect, useId, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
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
    <div className="space-y-5">
      <div className="rounded-card border border-line bg-raised p-4">
        <div className="flex items-center gap-4">
          <img
            src={value.avatarDataUrl || avatarPreviewUrl || '/assets/profile-default-avatar.svg'}
            alt="Profile picture preview"
            className="h-20 w-20 shrink-0 rounded-full border border-line bg-surface object-cover"
          />
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-ink">Profile picture</p>
            <p className="mt-0.5 text-[12px] leading-5 text-muted">
              {value.avatarDataUrl || avatarPreviewUrl
                ? 'Drop a new photo to replace the current one.'
                : 'Square images work best. A default is used if you skip this.'}
            </p>
          </div>
        </div>

        <DitherUpload
          className="mx-auto mt-4 w-full max-w-[18rem] border-0 bg-transparent p-0 shadow-none"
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

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${prefix}-name`} className="label">
            Display name
          </label>
          <input
            id={`${prefix}-name`}
            type="text"
            value={value.displayName}
            onChange={(event) => patch({ displayName: event.target.value })}
            placeholder="e.g. Sharma Dental"
            maxLength={80}
            disabled={disabled}
            className="input"
          />
        </div>
        <div>
          <label htmlFor={`${prefix}-headline`} className="label">
            Headline <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id={`${prefix}-headline`}
            type="text"
            value={value.headline ?? ''}
            onChange={(event) => patch({ headline: event.target.value })}
            placeholder="e.g. Family dentistry in Bengaluru"
            maxLength={120}
            disabled={disabled}
            className="input"
          />
        </div>
      </div>

      <div>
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
          className="textarea"
        />
        <p className="hint">{value.bio?.length ?? 0} / 280</p>
      </div>

      <div className="space-y-3 border-t border-line pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[13px] font-semibold text-ink">Links</h3>
            <p className="mt-0.5 text-[12px] text-muted">
              Up to {MAX_PROFILE_LINKS} links. Use the arrows to reorder.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled || links.length >= MAX_PROFILE_LINKS}
            onClick={addLink}
            className="min-h-11 sm:min-h-8"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add link
          </Button>
        </div>

        {links.length === 0 ? (
          <div className="empty-state min-h-[8rem]">
            <p className="text-[13px] font-medium text-ink">No links yet</p>
            <p className="max-w-[38ch] text-[12px] leading-5 text-muted">
              Add at least one link before activating the profile page.
            </p>
          </div>
        ) : (
          <ol className="space-y-3">
            {links.map((link, index) => {
              const meta = PROFILE_LINK_META[link.kind];
              return (
                <li key={`${prefix}-link-${index}`} className="rounded-card border border-line p-3">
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
                        className="select h-11 sm:h-10"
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
                        value={link.label ?? ''}
                        onChange={(event) => updateLink(index, { label: event.target.value })}
                        placeholder={meta.label}
                        maxLength={60}
                        disabled={disabled}
                        className="input h-11 sm:h-10"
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
                      value={link.url}
                      onChange={(event) => updateLink(index, { url: event.target.value })}
                      placeholder={meta.placeholder}
                      disabled={disabled}
                      className="input h-11 font-mono text-[12px] sm:h-10"
                    />
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-faint">
                      {link.kind === 'whatsapp' || link.kind === 'email' || link.kind === 'phone'
                        ? 'A number or address is also accepted.'
                        : 'HTTPS only.'}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Move link up"
                        disabled={disabled || index === 0}
                        onClick={() => moveLink(index, -1)}
                        className="h-11 w-11 sm:h-8 sm:w-8"
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Move link down"
                        disabled={disabled || index === links.length - 1}
                        onClick={() => moveLink(index, 1)}
                        className="h-11 w-11 sm:h-8 sm:w-8"
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Remove link"
                        disabled={disabled}
                        onClick={() => removeLink(index)}
                        className="h-11 w-11 text-negative hover:text-negative-ink sm:h-8 sm:w-8"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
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
