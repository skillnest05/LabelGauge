'use client';

import { Link } from '../link';
import { useState } from 'react';
import { findBarcode, readBarcode } from '../../inspections/barcode';
import { makerOf } from '../../inspections/types';
import type { LabelFacts } from '../../core/rules';
import type { ArtworkPage } from '../../pdf/artwork';
import { Choices, TextField, Tick } from '../checker/form-parts';
import { scanBarcode } from '../inspections/barcode-scan';
import { FilePicker } from '../inspections/file-picker';
import { MOST_PHOTOS, uploadPhotos } from '../inspections/photo-uploads';
import { TeamForm } from '../inspections/team-form';
import { send } from './request';
import { SignInForm } from './sign-in-form';

type Photo = File | ArtworkPage;
type State =
  | { is: 'ready' | 'saving' | 'signed-out' | 'no-team' }
  | { is: 'uploading'; number: number; count: number }
  | { is: 'saved'; id: string; failed: Photo[] };

/** Saves the confirmed details and the result, for one person or as an inspection of a team. */
export function SaveSection({
  facts,
  packedOn,
  suggestedName,
  pages,
  scannedBarcode,
  link,
}: {
  facts: LabelFacts;
  packedOn: string;
  suggestedName: string;
  /** What was checked. It is sent only with an inspection, if the user wants that. */
  pages: ArtworkPage[];
  /** The barcode in the photos that were checked. */
  scannedBarcode: string | undefined;
  /** The product page that was opened. */
  link: string | undefined;
}) {
  // Artwork is never uploaded, not even as a picture.
  const pictures = pages.filter((page) => page.isPhoto && !page.isText);
  const [kind, setKind] = useState<'check' | 'inspection'>('check');
  const [name, setName] = useState(suggestedName.slice(0, 120));
  const [maker, setMaker] = useState(() => makerOf(facts).slice(0, 200));
  const [barcode, setBarcode] = useState(
    () => scannedBarcode ?? findBarcode(facts.otherText) ?? '',
  );
  const [barcodeProblem, setBarcodeProblem] = useState<string>();
  const [shop, setShop] = useState(() =>
    link ? new URL(link).hostname.replace(/^www\./, '') : '',
  );
  const [place, setPlace] = useState('');
  const [notes, setNotes] = useState(() => (link ? `Page: ${link}` : ''));
  const [withPages, setWithPages] = useState(true);
  const [files, setFiles] = useState<File[]>([]);
  const [state, setState] = useState<State>({ is: 'ready' });
  const [problem, setProblem] = useState<string>();
  const isInspection = kind === 'inspection';
  const isListing = facts.source === 'listing';

  /** Fills in the barcode from photos, but never over what is there. */
  const scan = async (photos: File[]) => {
    const found = await scanBarcode(photos);
    if (found) setBarcode((old) => old || found);
  };

  const upload = async (id: string, photos: Photo[]) => {
    const { failed, message } = await uploadPhotos(id, photos, (number) =>
      setState({ is: 'uploading', number, count: photos.length }),
    );
    setProblem(message);
    setState({ is: 'saved', id, failed });
  };

  const save = async () => {
    if (name.trim() === '') {
      setProblem(isInspection ? 'Type which product this is.' : 'Give this check a name.');
      setState({ is: 'ready' });
      return;
    }
    if (isInspection && barcode.trim() !== '' && !readBarcode(barcode)) {
      setBarcodeProblem('This is not a barcode number. Compare each digit with the pack.');
      setState({ is: 'ready' });
      return;
    }
    setProblem(undefined);
    setState({ is: 'saving' });
    const inspected = { maker, barcode, shop, place, notes };
    const shared = { name, packedOn, facts };
    const answer = await (isInspection
      ? send<{ id: string }>('POST', '/api/inspections', { ...shared, ...inspected })
      : send<{ id: string }>('POST', '/api/checks', shared));
    if (answer.data) {
      const photos = isInspection ? [...(withPages ? pictures : []), ...files] : [];
      await upload(answer.data.id, photos.slice(0, MOST_PHOTOS));
    } else if (answer.status === 401) setState({ is: 'signed-out' });
    else if (answer.code === 'no-team') {
      setState({ is: 'no-team' });
    } else {
      setState({ is: 'ready' });
      setProblem(answer.message);
    }
  };

  return (
    <section className="glass stack no-print" aria-labelledby="save-check">
      <h2 id="save-check">Save this check</h2>
      {state.is === 'saved' ? (
        <>
          <p role="status">
            <strong>Saved.</strong>{' '}
            {isInspection ? (
              <Link href={`/inspections/${state.id}`}>Open the inspection</Link>
            ) : (
              <>
                <Link href={`/saved/${state.id}`}>Open the saved check</Link> to share it.
              </>
            )}
          </p>
          {state.failed.length > 0 && (
            <>
              <p role="alert" className="problem">
                {state.failed.length === 1 ? '1 photo was' : `${state.failed.length} photos were`}{' '}
                not added. {problem}
              </p>
              <button
                type="button"
                className="button"
                onClick={() => void upload(state.id, state.failed)}
              >
                Add {state.failed.length === 1 ? 'it' : 'them'} again
              </button>
            </>
          )}
        </>
      ) : state.is === 'signed-out' ? (
        <>
          <p>Sign in or create an account. Your check is still here and will be saved after.</p>
          <SignInForm keepsPage onDone={() => void save()} />
        </>
      ) : state.is === 'no-team' ? (
        <>
          <p>
            Inspections belong to a team. Start one now and this inspection is saved after. If you
            were invited to a team, open that link first.
          </p>
          <TeamForm onDone={() => void save()} />
        </>
      ) : (
        <>
          <Choices
            legend="Save it as"
            value={kind}
            options={[
              ['check', 'My own check'],
              ['inspection', 'An inspection for my team'],
            ]}
            onChange={(value) => {
              setKind(value as typeof kind);
              // The name of the product says more than the name of a file.
              const { commonName } = facts.fields;
              if (value === 'inspection' && name === suggestedName.slice(0, 120)) {
                if (commonName.state === 'present') setName(commonName.value.text.slice(0, 120));
              }
              setProblem(undefined);
            }}
          />
          <p>
            We keep the details you confirmed, the other text on the label and the result.{' '}
            {isInspection
              ? 'Your team keeps them, together with the photos you add here.'
              : 'The artwork or photos are not sent.'}
          </p>
          <TextField
            label={isInspection ? 'Product' : 'Name for this check'}
            value={name}
            problem={problem}
            onChange={(value) => {
              setName(value);
              setProblem(undefined);
            }}
          />
          {isInspection && (
            <>
              <TextField
                label="Maker or brand"
                value={maker}
                hint="Used to find repeat offenders, so write it the same way each time."
                onChange={setMaker}
              />
              <TextField
                label="Barcode number"
                value={barcode}
                hint="The digits under the bars. They link every inspection of this product."
                problem={barcodeProblem}
                onChange={(value) => {
                  setBarcode(value);
                  setBarcodeProblem(undefined);
                }}
              />
              <div className="grid-2">
                <TextField
                  label={isListing ? 'Website or app' : 'Shop'}
                  value={shop}
                  onChange={setShop}
                />
                <TextField label="Town or district" value={place} onChange={setPlace} />
              </div>
              <TextField label="Notes" multiline value={notes} onChange={setNotes} />
              {pictures.length > 0 && (
                <Tick checked={withPages} onChange={setWithPages}>
                  Attach{' '}
                  {pictures.length === 1
                    ? `the ${isListing ? 'screenshot' : 'photo'} you checked`
                    : `the ${pictures.length} ${isListing ? 'screenshots' : 'photos'} you checked`}
                </Tick>
              )}
              <FilePicker
                files={files}
                most={MOST_PHOTOS - (withPages ? pictures.length : 0)}
                onChange={(next) => {
                  setFiles(next);
                  void scan(next.filter((file) => !files.includes(file)));
                }}
                isDisabled={state.is !== 'ready'}
              />
            </>
          )}
          <button
            type="button"
            className="button"
            disabled={state.is !== 'ready'}
            onClick={() => void save()}
          >
            {state.is === 'uploading'
              ? `Adding photo ${state.number} of ${state.count}`
              : state.is === 'saving'
                ? 'Saving'
                : isInspection
                  ? 'Record the inspection'
                  : 'Save the check'}
          </button>
        </>
      )}
    </section>
  );
}
