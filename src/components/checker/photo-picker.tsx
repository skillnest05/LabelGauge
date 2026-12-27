'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { LoadedLabel } from '../../pdf/load';
import { send } from '../account/request';
import styles from './checker.module.css';
import { TextField } from './form-parts';
import { PHOTO_PROBLEMS } from './wording';

const MOST = 6;

interface Chosen {
  file: File;
  address: string;
}

interface PickerProps {
  isDisabled: boolean;
  onBusy: (isBusy: boolean) => void;
  onLoaded: (label: LoadedLabel, name: string) => void;
}

/** Photos of one pack. Their text is read on this device. */
export function PackPhotos(props: PickerProps) {
  return (
    <PhotoPicker
      {...props}
      id="photos"
      title="A pack in your hand"
      thing="photo"
      nameOf={(count) => (count === 1 ? 'Photo of the pack' : `${count} photos`)}
      read={async (files, onPhoto) => {
        const { readPhotos } = await import('../../photo/read-photos');
        return readPhotos(files, { onPhoto });
      }}
    >
      <p>
        Take a close, sharp photo of each side that has small print, straight from the front. We
        read the text and fill in the details for you.
      </p>
    </PhotoPicker>
  );
}

/** What the shop or our server said about a link. It is shown as it is. */
class LinkProblem extends Error {}

async function openLink(link: string): Promise<{ url: string; text: string }> {
  const { data, message } = await send<{ url: string; text: string }>('POST', '/api/listing', {
    url: link,
  });
  if (!data) throw new LinkProblem(message);
  return data;
}

/** A link to a product page, its text, screenshots of it, or all of them. */
export function ListingPicker(props: PickerProps) {
  const [link, setLink] = useState('');
  const [text, setText] = useState('');
  return (
    <PhotoPicker
      {...props}
      id="listing"
      title="Selling online? Check the listing"
      thing="screenshot"
      hasText={text.trim() !== '' || link.trim() !== ''}
      nameOf={() => 'Online listing'}
      read={async (files, onPhoto) => {
        const { readListing } = await import('../../listing/read-listing');
        const opened = link.trim() === '' ? undefined : await openLink(link);
        // What the user copied comes first, because it is about this product only.
        const words = [text.trim(), opened?.text].filter(Boolean).join('\n\n');
        const label = await readListing(words, files, { onPhoto, isWholePage: Boolean(opened) });
        return opened ? { ...label, link: opened.url } : label;
      }}
    >
      <p>A product page must show the maker, net quantity, MRP and more before anyone buys.</p>
      <TextField
        label="Link to the product page"
        type="url"
        value={link}
        hint="Our server opens this one page and keeps nothing. Some shops do not allow it."
        onChange={(value) => setLink(value.slice(0, 2000))}
      />
      <TextField
        label="Or paste the text of the page"
        multiline
        rows={5}
        value={text}
        onChange={(value) => setText(value.slice(0, 20_000))}
      />
    </PhotoPicker>
  );
}

function PhotoPicker({
  isDisabled,
  onBusy,
  onLoaded,
  id,
  title,
  thing,
  hasText = false,
  nameOf,
  read: readAll,
  children,
}: PickerProps & {
  id: string;
  title: string;
  thing: 'photo' | 'screenshot';
  /** There is text to read as well. */
  hasText?: boolean;
  nameOf: (count: number) => string;
  read: (files: File[], onPhoto: (number: number) => void) => Promise<LoadedLabel>;
  children: ReactNode;
}) {
  const [photos, setPhotos] = useState<Chosen[]>([]);
  const [progress, setProgress] = useState('');
  const [problem, setProblem] = useState('');
  const camera = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const addresses = useRef(new Set<string>());

  useEffect(() => {
    const all = addresses.current;
    return () => all.forEach((address) => URL.revokeObjectURL(address));
  }, []);

  const add = (list: FileList | null) => {
    const added = [...(list ?? [])].map((file): Chosen => {
      const address = URL.createObjectURL(file);
      addresses.current.add(address);
      return { file, address };
    });
    setProblem(photos.length + added.length > MOST ? PHOTO_PROBLEMS['too-many'] : '');
    setPhotos([...photos, ...added].slice(0, MOST));
  };
  const remove = ({ address }: Chosen) => {
    URL.revokeObjectURL(address);
    addresses.current.delete(address);
    setPhotos(photos.filter((photo) => photo.address !== address));
    setProblem('');
  };
  const read = async () => {
    setProblem('');
    setProgress(
      photos.length === 0
        ? 'Reading the page…'
        : 'Getting the text reader ready. It is about 30 MB the first time…',
    );
    onBusy(true);
    try {
      const label = await readAll(
        photos.map(({ file }) => file),
        (number) => setProgress(`Reading ${thing} ${number} of ${photos.length}…`),
      );
      onLoaded(label, nameOf(photos.length));
    } catch (error) {
      if (error instanceof LinkProblem) {
        setProblem(error.message);
        return;
      }
      const code = (error as { code?: keyof typeof PHOTO_PROBLEMS }).code;
      setProblem((code && PHOTO_PROBLEMS[code]) ?? PHOTO_PROBLEMS['not-loaded']);
    } finally {
      setProgress('');
      onBusy(false);
    }
  };

  const isPack = thing === 'photo';
  const isBusy = progress !== '';
  const isOff = isDisabled || isBusy;
  const isFull = photos.length >= MOST;
  return (
    <section
      className={`glass ${styles.photos}`}
      data-first={isPack}
      aria-labelledby={`${id}-title`}
    >
      <h2 id={`${id}-title`}>{title}</h2>
      {children}
      {photos.length > 0 && (
        <ul className={styles.thumbs}>
          {photos.map((photo, i) => (
            <li key={photo.address}>
              {/* A photo from this device. There is nothing for the image service to optimise. */}
              <img src={photo.address} alt={`${isPack ? 'Photo' : 'Screenshot'} ${i + 1}`} />
              <button
                type="button"
                className="button small"
                disabled={isOff}
                onClick={() => remove(photo)}
              >
                Remove
                <span className="visually-hidden">
                  {' '}
                  {thing} {i + 1}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {isPack && (
        <input
          ref={camera}
          className="visually-hidden"
          type="file"
          accept="image/*"
          capture="environment"
          tabIndex={-1}
          aria-label="Camera"
          onChange={(event) => {
            add(event.target.files);
            event.target.value = '';
          }}
        />
      )}
      <input
        ref={files}
        className="visually-hidden"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        tabIndex={-1}
        aria-label={isPack ? 'Photos of the pack' : 'Screenshots of the listing'}
        onChange={(event) => {
          add(event.target.files);
          event.target.value = '';
        }}
      />
      <div className="actions">
        {(photos.length > 0 || hasText) && (
          <button
            type="button"
            className="button primary"
            disabled={isOff}
            onClick={() => void read()}
          >
            {!isPack
              ? 'Read the listing'
              : photos.length === 1
                ? 'Read the photo'
                : `Read the ${photos.length} photos`}
          </button>
        )}
        {isPack && (
          <button
            type="button"
            className={`button ${styles.cameraButton} ${photos.length === 0 ? 'primary' : ''}`}
            disabled={isOff || isFull}
            onClick={() => camera.current?.click()}
          >
            Take a photo
          </button>
        )}
        <button
          type="button"
          className={`button ${isPack && photos.length === 0 ? styles.filesButton : ''}`}
          disabled={isOff || isFull}
          onClick={() => files.current?.click()}
        >
          {photos.length > 0 ? `Add more ${thing}s` : isPack ? 'Choose photos' : 'Add screenshots'}
        </button>
      </div>
      <p role="status" className={isBusy ? styles.progress : 'visually-hidden'}>
        {progress}
      </p>
      {problem && (
        <p role="alert" className={styles.alert}>
          {problem}
        </p>
      )}
    </section>
  );
}
