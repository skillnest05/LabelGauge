'use client';

import { useEffect, useRef, useState } from 'react';
import type { LoadedLabel } from '../../pdf/load';
import styles from './checker.module.css';
import { PHOTO_PROBLEMS } from './wording';

const MOST = 6;

interface Chosen {
  file: File;
  address: string;
}

/** Collects photos of one pack, then reads their text on this device. */
export function PhotoPicker({
  isDisabled,
  onBusy,
  onLoaded,
}: {
  isDisabled: boolean;
  onBusy: (isBusy: boolean) => void;
  onLoaded: (label: LoadedLabel, name: string) => void;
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
    setProgress('Getting the text reader ready. It is about 30 MB the first time…');
    onBusy(true);
    try {
      const { readPhotos } = await import('../../photo/read-photos');
      const label = await readPhotos(
        photos.map(({ file }) => file),
        { onPhoto: (number) => setProgress(`Reading photo ${number} of ${photos.length}…`) },
      );
      onLoaded(label, photos.length === 1 ? 'Photo of the pack' : `${photos.length} photos`);
    } catch (error) {
      const code = (error as { code?: keyof typeof PHOTO_PROBLEMS }).code;
      setProblem((code && PHOTO_PROBLEMS[code]) ?? PHOTO_PROBLEMS['not-loaded']);
    } finally {
      setProgress('');
      onBusy(false);
    }
  };

  const isBusy = progress !== '';
  const isOff = isDisabled || isBusy;
  const isFull = photos.length >= MOST;
  return (
    <section className={`glass ${styles.photos}`} aria-labelledby="photos-title">
      <h2 id="photos-title">Only have the pack? Use photos</h2>
      <p>
        We read the text and fill in the details for you. Take one close, sharp photo of each side
        that has small print. Photos cannot show letter sizes, so those are not checked.
      </p>
      {photos.length > 0 && (
        <ul className={styles.thumbs}>
          {photos.map((photo, i) => (
            <li key={photo.address}>
              {/* A photo from this device. There is nothing for the image service to optimise. */}
              <img src={photo.address} alt={`Photo ${i + 1}`} />
              <button
                type="button"
                className="button small"
                disabled={isOff}
                onClick={() => remove(photo)}
              >
                Remove<span className="visually-hidden"> photo {i + 1}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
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
      <input
        ref={files}
        className="visually-hidden"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        tabIndex={-1}
        aria-label="Photos of the pack"
        onChange={(event) => {
          add(event.target.files);
          event.target.value = '';
        }}
      />
      <div className="actions">
        {photos.length > 0 && (
          <button
            type="button"
            className="button primary"
            disabled={isOff}
            onClick={() => void read()}
          >
            {photos.length === 1 ? 'Read the photo' : `Read the ${photos.length} photos`}
          </button>
        )}
        <button
          type="button"
          className={`button ${styles.cameraButton}`}
          disabled={isOff || isFull}
          onClick={() => camera.current?.click()}
        >
          Take a photo
        </button>
        <button
          type="button"
          className="button"
          disabled={isOff || isFull}
          onClick={() => files.current?.click()}
        >
          {photos.length > 0 ? 'Add more photos' : 'Choose photos'}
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
