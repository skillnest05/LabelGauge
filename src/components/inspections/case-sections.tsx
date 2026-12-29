'use client';

import { useWaitingRouter } from '../waiting';
import { useState } from 'react';
import { STATUSES, type Status } from '../../inspections/types';
import { send } from '../account/request';
import { SelectField, TextField } from '../checker/form-parts';
import { FilePicker } from './file-picker';
import styles from './inspections.module.css';
import { MOST_PHOTOS, uploadPhotos } from './photo-uploads';
import { STATUS_WORDS } from './words';

/** Photos that belong to an inspection, and a way to add more. */
export function PhotoSection({ inspectionId, photos }: { inspectionId: string; photos: string[] }) {
  const router = useWaitingRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<number>();
  const [problem, setProblem] = useState<string>();
  const room = MOST_PHOTOS - photos.length;

  const add = async () => {
    const { failed, message } = await uploadPhotos(inspectionId, files, setProgress);
    setProgress(undefined);
    setFiles(failed);
    setProblem(message);
    router.refresh();
  };

  return (
    <section className="stack section" aria-labelledby="photos">
      <h2 id="photos">Photos</h2>
      {photos.length === 0 ? (
        <p>No photos yet.</p>
      ) : (
        <ul className={styles.photos}>
          {photos.map((id, i) => (
            <li key={id}>
              <a href={`/api/photos/${id}`} target="_blank" rel="noreferrer">
                {/* Private and already small, so there is nothing for the image service to do. */}
                <img src={`/api/photos/${id}`} alt={`Photo ${i + 1}, opens in full`} />
              </a>
            </li>
          ))}
        </ul>
      )}
      {room > 0 && (
        <div className="stack no-print">
          <FilePicker
            files={files}
            most={room}
            onChange={setFiles}
            isDisabled={progress !== undefined}
          />
          <p role="alert" className="problem">
            {problem}
          </p>
          {files.length > 0 && (
            <button
              type="button"
              className="button"
              disabled={progress !== undefined}
              onClick={() => void add()}
            >
              {progress === undefined
                ? 'Save these photos'
                : `Adding photo ${progress} of ${files.length}`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** Adds a note. Supervisors also decide what happens to the case. */
export function CaseForm({
  inspectionId,
  status,
  canDecide,
}: {
  inspectionId: string;
  status: Status;
  canDecide: boolean;
}) {
  const router = useWaitingRouter();
  const [next, setNext] = useState<Status>(status);
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);
  const isChange = canDecide && next !== status;

  const save = async () => {
    if (!isChange && text.trim() === '') {
      setProblem(canDecide ? 'Write a note, or choose another status.' : 'Write a note first.');
      return;
    }
    setIsBusy(true);
    const answer = await (isChange
      ? send('POST', `/api/inspections/${inspectionId}/status`, { status: next, text })
      : send('POST', `/api/inspections/${inspectionId}/notes`, { text }));
    setIsBusy(false);
    setProblem(answer.message);
    if (answer.status !== 204) return;
    setText('');
    router.refresh();
  };

  return (
    <div className="stack no-print">
      {canDecide && (
        <SelectField
          label="Status of the case"
          value={next}
          options={STATUSES.map((value) => [value, STATUS_WORDS[value]] as const)}
          onChange={(value) => setNext(value as Status)}
        />
      )}
      <TextField
        label={isChange ? 'Reason, or the number of the notice' : 'Add a note'}
        multiline
        value={text}
        problem={problem}
        onChange={(value) => {
          setText(value);
          setProblem(undefined);
        }}
      />
      <button type="button" className="button" disabled={isBusy} onClick={() => void save()}>
        {isChange ? 'Change the status' : 'Save the note'}
      </button>
    </div>
  );
}
