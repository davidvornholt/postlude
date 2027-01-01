import type { Editor } from '@tiptap/react';
import { X } from 'lucide-react';
import { type RefObject, useId } from 'react';
import { Button } from '#/shared/ui/action.tsx';
import { focusRingClass } from '#/shared/ui/design-classes.ts';
import { TextField } from '#/shared/ui/text-field.tsx';
import { acceptedImageTypes } from '../images.ts';
import { JournalIconButton } from './journal-icon-button.tsx';
import { useImageUpload } from './use-image-upload.ts';

type ImageUploadControlProps = {
  readonly editor: Editor;
  readonly label: string;
  readonly pasteImages: RefObject<(files: ReadonlyArray<File>) => void>;
};

export const ImageUploadControl = ({
  editor,
  label,
  pasteImages,
}: ImageUploadControlProps) => {
  const image = useImageUpload(editor, label);
  const descriptionId = useId();
  const fileId = useId();
  const titleId = useId();
  pasteImages.current = (files) => {
    image.upload(files, '').catch(() => undefined);
  };
  const status = image.busy
    ? 'Keep this page open while the image uploads.'
    : image.error;
  return (
    <>
      {image.open ? (
        <dialog
          aria-labelledby={titleId}
          className="border-border bg-background text-ink backdrop:bg-ink/50 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-lg border p-6 text-sm"
          onCancel={(event) => {
            event.preventDefault();
            if (!image.busy) {
              image.cancel();
            }
          }}
          ref={image.dialog}
        >
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-2xl font-light" id={titleId}>
                Add image
              </h2>
              <p className="text-ink-muted mt-1 text-sm">
                At your cursor in {label.toLowerCase()}.
              </p>
            </div>
            <JournalIconButton
              icon={X}
              label="Cancel image upload"
              hintAlign="end"
              hint="Esc"
              disabled={image.busy}
              onClick={image.cancel}
            />
          </div>
          <form
            aria-label={`Add image to ${label}`}
            className="space-y-5"
            onSubmit={async (event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const file = data.get('image');
              if (file instanceof File) {
                await image.upload(
                  [file],
                  String(data.get('description') ?? ''),
                );
              }
            }}
          >
            <div>
              <label className="block" htmlFor={fileId}>
                Image file
              </label>
              <input
                accept={acceptedImageTypes}
                className={`${focusRingClass} border-border my-2 block min-h-11 w-full max-w-full border p-2`}
                disabled={image.busy}
                id={fileId}
                name="image"
                required={true}
                type="file"
              />
              <p className="text-ink-muted text-xs">
                JPEG, PNG, GIF, or WebP, up to 10 MiB.
              </p>
            </div>
            <div>
              <label className="block" htmlFor={descriptionId}>
                Image description (optional)
              </label>
              <TextField
                appearance="outlined"
                className="mt-2"
                disabled={image.busy}
                id={descriptionId}
                name="description"
                type="text"
              />
            </div>
            <div className="flex items-center gap-3">
              <Button size="dialog" disabled={image.busy} type="submit">
                {image.busy ? 'Uploading image…' : 'Insert image'}
              </Button>
              <Button
                variant="plain"
                disabled={image.busy}
                onClick={image.cancel}
                type="button"
              >
                Cancel
              </Button>
            </div>
            <p aria-live="polite" role="status">
              {status}
            </p>
          </form>
        </dialog>
      ) : null}
      {!image.open && status ? (
        <p className="mt-3 text-sm" aria-live="polite" role="status">
          {status}
        </p>
      ) : null}
    </>
  );
};
