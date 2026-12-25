"use client";
/**
 * PhotoField: choose or take one picture, upload it, and show it straight away.
 * The picture is made smaller in the browser first (lib/image.ts), so a 12 MB phone photo goes
 * up in seconds on a slow connection. Calls `onUploaded` with the media id.
 */
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";
import { uploadPhoto, type PhotoKind } from "@/lib/api/marketplace";
import { useLabels } from "@/lib/i18n/useLabels";
import { cn } from "@/lib/utils";
import { Icon } from "./Icon";

type Props = {
  label: string;
  kind: PhotoKind;
  /** An already saved picture, shown until a new one is chosen. */
  currentUrl?: string | null;
  onUploaded: (mediaId: string) => void;
  className?: string;
};

export function PhotoField({ label, kind, currentUrl, onUploaded, className }: Props) {
  const t = useTranslations("photo");
  const L = useLabels();
  const id = useId();
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const upload = useMutation({
    mutationFn: (file: File) => uploadPhoto(file, kind),
    onSuccess: (r) => onUploaded(r.media_id),
    onError: () => setPreview(null),
  });
  const shown = preview ?? currentUrl;
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="flex min-h-24 cursor-pointer items-center gap-4 rounded-control border border-dashed border-muted bg-surface p-3 transition-colors focus-within:ring-2 focus-within:ring-brand hover:border-fg">
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element -- local preview or a signed URL that expires
          <img src={shown} alt="" className={cn("h-20 w-20 shrink-0 rounded-control border border-fg object-cover", upload.isPending && "opacity-50")} />
        ) : (
          <span className="grid h-20 w-20 shrink-0 place-items-center rounded-control bg-surface-2"><Icon name="camera" className="h-7 w-7" /></span>
        )}
        <span>
          <span className="block font-bold">{label}</span>
          <span role="status" className="block text-sm text-muted">
            {upload.isPending ? t("uploading") : upload.isSuccess ? t("ready") : shown ? t("change") : t("choose")}
          </span>
        </span>
        <input
          id={id}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={upload.isPending}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // choosing the same file again must fire once more
            if (!file) return;
            setPreview(URL.createObjectURL(file));
            upload.mutate(file);
          }}
        />
      </label>
      {upload.isError ? <p role="alert" className="text-sm text-danger">{L.error(upload.error)}</p> : null}
    </div>
  );
}
