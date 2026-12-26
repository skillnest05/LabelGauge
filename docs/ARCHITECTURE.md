# LabelGauge: system architecture

## 1. Main idea
The heavy work happens in the user's browser. The server only handles accounts and saved results. Artwork and photos are never uploaded, which gives better privacy, lower cost and no file-upload attack surface.

```mermaid
flowchart TB
  subgraph Browser
    UI[Checker screens]
    PDF[PDF reader: pdf.js in a Web Worker] --> M[Letter measurer]
    M --> F[Field finder]
    R1[Rules engine]
    X[Panel and report builder]
    UI -- PDF file --> PDF
    F -- suggested fields --> UI
    UI -- confirmed facts --> R1
    R1 -- findings --> UI
    R1 --> X
  end
  subgraph Server[Next.js on Vercel]
    SITE[Public pages and calculators]
    API[API routes]
    AUTH[Sign-in]
    R2[Same rules engine]
    API --> AUTH
    API --> R2
  end
  DB[(MongoDB Atlas)]
  UI -- facts only, never artwork --> API
  AUTH --> DB
  API --> DB
```

## 2. Parts
| Part | Job | Technology |
|---|---|---|
| Checker screens | Upload, confirm, results | Next.js, React, TypeScript |
| PDF reader | Text, positions, page size | pdf.js in a Web Worker |
| Photo reader | Text and positions from photos of a pack | PaddleOCR models with ONNX Runtime, in a Web Worker |
| Letter measurer | Real height and width in mm | Letter outlines from the PDF; canvas for contrast and shapes |
| Field finder | Suggest MRP, quantity, dates, addresses and more; measure the space around the quantity | Patterns plus position; no AI |
| Rules engine | Facts in, findings out | Pure TypeScript, no I/O |
| Panel and report builder | Corrected SVG/PDF, report | SVG, pdf-lib behind an adapter |
| API | Save, list, share | Next.js route handlers, zod |
| Sign-in | Accounts and sessions | Better Auth |
| Database | Accounts, checks, links | MongoDB Atlas |

## 3. How letters are measured
**Normal text**
1. Follow the page's drawing steps to find where each letter lands. This covers scaling, turning, placed artwork, page rotation and hidden layers.
2. Read the letter's own outline from the font inside the PDF.
3. Work out the exact height and width of that outline in millimetres, along the direction of the text.
4. Add or subtract any outline drawn around the letter (see below).
5. Record digits, capitals, lowercase and Hindi letters separately.

Colour, photos and touching letters cannot affect the size, because no pixels are involved.

**An outline drawn around letters** makes them bigger if it has the letter's colour (often used to fake bold), and smaller if it has another colour, because it covers the edge. Pointed corners can stick out slightly further than we count.

**Text turned into shapes** has no letters left to read. The user marks the line and types what it says. We draw that area at up to 2400 dpi and give sizes only when there is exactly one shape per letter on a plain background.

**Photos of a pack** have no known scale, so nothing in them is measured (see 3a).

**Contrast** is the only other thing that uses drawn pixels: the lowest WCAG contrast between any letter and what surrounds it.

**When we do not measure.** Each of these gives Needs review, with the reason:
| Reason | Why |
|---|---|
| Font not embedded | The printer may use a different font |
| Older Hindi font (Kruti Dev and similar) | Hindi shapes are stored under English letters |
| Unknown letters | The PDF does not say which letters it uses |
| No letters | The line has only signs |
| Photo | A photo does not show real sizes |

**Hindi:** letters are measured without vowel signs. Hindi digits differ in height by design (the zero is about half as tall as the five), so they are reviewed like Hindi letters and never fail.

Code: `src/core/measure` has the maths and no browser code. `src/pdf/artwork.ts` connects it to pdf.js.

**How details are found**
1. Tidy each line. Hindi copied from PDFs often loses vowel signs, so Hindi is compared by its main letters only.
2. Look for captions such as "Net Qty", "MRP" or "शुद्ध मात्रा", including captions split over two lines.
3. Read the value beside the caption, then across the row, then below. Turned text is read in its own direction.
4. Offer the matches best first, with the exact printed letters each came from. A match without a caption is marked as a guess.

The finder never says a detail is missing. It only says what it found, and the user confirms it.

**How a corrected panel is made**
1. `planPanel` works out the wording, unit, unit price and letter size. Facts that only the user knows are listed as needed, never made up.
2. `layOutPanel` places the lines, with the space the rule wants around the quantity.
3. `makePanel` writes the PDF and SVG, opens the finished PDF again, measures it and runs the rules. If anything fails, the panel is not handed over.

The panel is set in Lato, whose letters are wide enough for rule 7(3). It covers English letters only and has no rupee sign, so prices use "Rs.".

## 3a. How photos are read
1. A model finds the lines of text in the photo. If most of them run down, the photo is turned. The longest lines are read both ways up, and the clearer way wins.
2. `boxes.ts` puts a box around each line and follows its bend, because lines on a bottle or a creased pack are not straight.
3. Each line is cut out level and straight, and a second model reads it. The model knows 18,000 signs. Only the 189 that can be on an English label take part, so a smudge does not become a Chinese letter.
4. `words.ts` makes words. A word is as sure as its least clear letter.
5. `lines.ts` leaves out noise, joins lines that were cut in two and separates columns.
6. The same finder as for PDFs picks out the details. If no caption names a detail, `guesses.ts` may suggest one, such as a price that is stamped away from "MRP: see below". These always have to be confirmed.
7. A detail is marked as not sure if a word in it was hard to read, if a price has no rupee sign (₹ is easily read as a digit), or if a part is missing that would fail the label, such as the unit after a quantity or unit price.

The user sees each detail next to its part of the photo. Letter height, width, spacing and contrast are always Needs review.

Both models are PaddleOCR's PP-OCRv6 small. They run in a Web Worker with ONNX Runtime, on up to four processor cores. Browsers allow several cores only to a site that is cut off from other sites, so every page sends the `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers.

The reader is about 30 MB, comes from our own site and loads only when photos are used. The browser keeps it for next time. Photos never leave the device. Code: `src/core/photo` has the maths, and `src/photo` runs the models. The models are in `models/`, under the Apache 2.0 licence.

## 4. Rules engine contract
```ts
checkLabel(facts: LabelFacts, packedOn: string): CheckResult

type CheckResult = { rulesVersion: string; packedOn: string } & (
  | { status: 'checked'; verdict: 'pass' | 'fail' | 'review'; findings: Finding[] }
  | { status: 'exempt'; clause: string; reason: string }
  | { status: 'unsupported'; reason: string }
);
```
Full types: `src/core/rules/types.ts`.

- Every detail is `present`, `missing` (the user confirmed it is not there) or `unknown`. `unknown` always gives Needs review.
- Each rule has a first and, if repealed, a last packing date.
- Bad numbers and dates throw a `RangeError`. A `NaN` must never slip through as a pass.
- No clock, network or database inside. Same input, same output.
- Rules live in code, not the database, so each change is reviewed, tested and versioned.
- Money is held in paise and quantities in base units, to avoid rounding errors.
- Every result stores `rulesVersion`, so old checks can always be explained.

## 5. Data model
```mermaid
erDiagram
  USER ||--o{ CHECK : saves
  CHECK ||--o{ SHARE_LINK : shared_by
  CHECK { id _id  id userId  string name  object facts  object result  date createdAt }
  SHARE_LINK { id _id  id checkId  id userId  string tokenHash  date createdAt  date expiresAt }
```
- A check is never edited after saving; a re-check creates a new one.
- Each check has a name. A separate product list was dropped from version 1, because it added screens without helping anyone check a label.
- Turning a link off deletes it. Expired links are removed automatically.
- Indexes: `checks {userId, createdAt, _id}`, unique `shareLinks {tokenHash}`, unique `user {email}`. They are made on the first connection.
- Deleting an account removes its checks and links first, then the account.
- `Store` has two versions with one set of tests: MongoDB, and one in memory for tests and for trying the app.

## 6. API
| Method and path | Does | Access |
|---|---|---|
| `POST /api/checks` | Save a check; the server recalculates the findings | Signed in |
| `GET /api/checks?cursor=` | List own checks | Signed in |
| `GET /api/checks/:id` | One check | Owner |
| `DELETE /api/checks/:id` | Delete with its links | Owner |
| `POST /api/checks/:id/share` | Create an expiring link | Owner |
| `DELETE /api/share/:id` | Turn a link off | Owner |
| `/api/auth/*` | Sign up, sign in, sign out, delete account | Better Auth |
| `GET /r/:token` | Read-only shared report | Anyone with the link |

Errors share one shape: `{ error: { code, message, fields? } }`. Another user's item returns 404, so its existence is not revealed.

**Trust limit:** the server recalculates verdicts, but measurements come from the browser and could be altered. Shared reports say "measured on the submitter's device".

## 7. Security
| Threat | Protection |
|---|---|
| Harmful or huge PDF | Worker isolation, script evaluation off, 25 MB and 10-page limits, 20 s timeout |
| Script hidden in label text | Escaped in HTML, SVG and PDF output; strict content policy |
| Reading others' data | Every query includes the owner's id; tested with two accounts |
| Guessing share links | 128-bit random token, only its hash stored, expiry and off switch |
| Another website using the visitor's cookie | `SameSite` cookies, and changes are refused unless they come from our own pages |
| Abuse | 100 KB body limit; 60 saves and 60 links per account and hour; sign-in attempts limited per address |
| Weak passwords | At least 10 characters, stored only as a hash |
| Leaked secrets | Environment variables only; secret scan in CI |

**Known limits:** email addresses are not verified and forgotten passwords cannot be reset, because both need an email service. Shared reports show the result, never the contact details.

## 7a. The installed app
The site can be installed from the browser (`src/app/manifest.ts`). The app opens at `/check`.

- **Only an installed app keeps an offline copy.** `src/components/app/app-updates.tsx` starts the service worker, `public/sw.js`, in the installed app. Website visitors download nothing extra.
- **It keeps a fixed list.** The build writes `/offline-files.js` with the public pages, the browser files and what pdf.js needs. The photo reader is added when it is first used. `/api`, accounts, saved checks and shared reports are not on the list, and pages are fetched without cookies.
- **One version at a time.** All kept pages and files come from the same build. A new version is loaded beside it and starts when the user chooses "Update now", or when the app is next opened after closing.
- **No keys.** Database and sign-in keys are read only by server code. A test in `e2e/app.spec.ts` looks through everything a browser can load for them.

## 8. Folder structure
```
labelgauge/
  src/app/            pages and API routes
  src/core/rules/     rules engine (no imports from outside core)
  src/core/measure/   geometry and measuring
  src/core/fields/    field finder
  src/core/fix/       wording and layout of the corrected panel
  src/checker/        turns form answers into facts for the rules
  src/pdf/            opens and measures PDFs, writes the panel
  src/server/         database, sign-in, access checks
  src/components/     interface parts
  src/site/           words and numbers for the public pages
  models/             the two models that read photos
  tests/fixtures/     test PDFs with known answers
  tests/accuracy/     40 labels with planted mistakes
  tests/photo/        makes photos of the test labels and scores the reading
  e2e/                browser tests
  docs/               plan, architecture, decisions
```
A lint rule stops `core` importing React, Next.js or database code.

## 9. Commands
```
npm run dev          npm run build        npm run lint
npm run typecheck    npm test             npm run test:e2e
```

## 10. Testing
| Level | Covers |
|---|---|
| Unit (Vitest) | Every rule: pass, fail, review, and both sides of each limit |
| Property tests (fast-check) | Unit-price maths; larger text never turns a height pass into a fail |
| Measuring (Vitest in real Chrome) | Generated PDFs with exact known sizes. `npm run fixtures` makes them again |
| Accuracy (Vitest in real Chrome) | 40 labels from PDF to verdict. The test fails if the numbers on `/accuracy` stop being true |
| Photos (Vitest in real Chrome) | Made-up photos of labels, compared box by box with the PDF. Fails if a value is wrong without a warning. `npm run test:photos` runs all 20 |
| API | Access rules with two accounts, bad input, limits |
| Browser (Playwright) | Full journey, keyboard only, phone size |
| Privacy | Watches all network traffic and fails if artwork is sent |
| Accessibility and speed | axe and Lighthouse in CI |

CI runs lint, types, unit, measuring, database, browser and secret-scan jobs in parallel.

## 11. Versions (checked 24 Dec 2026)
TypeScript 6.0 (7.x is not yet supported by typescript-eslint), Next.js 16.5, React 19.3, pdf.js 6.5, zod 4.6, Better Auth 1.7, Vitest 5.1, Playwright 1.66, MongoDB driver 7.10.
The MongoDB driver stays on version 7 because Better Auth 1.7 does not support version 8 yet.
pdf-lib (1.17.1) was last released in November 2021, so it stays behind an adapter and can be replaced.

## 12. Key decisions
| Decision | Chosen | Instead of | Why |
|---|---|---|---|
| Where to check | Browser | Server | Privacy, cost, no uploads |
| Measuring | Letter outlines | Font point size, or drawn ink | True height, exact, and not affected by colour, photos or nearby lines |
| Reading photos | PaddleOCR in the browser | Tesseract, or a paid AI service | Private and free. On the same photos of real packs PaddleOCR read 92 of 106 phrases and Tesseract 58, in less time. It is larger: 30 MB instead of 7 MB |
| Verdicts | Fixed rules | AI model | Repeatable and explainable |
| Field finding | Suggest, then user confirms | Fully automatic | A wrong match would give a wrong verdict |
| Database | MongoDB | PostgreSQL | Fits the stack; results are whole documents |
| Code layout | One app, separated core | Several packages | Simpler for one developer |

## 13. Boundaries for building
- **Always:** write the rule test first; cite the clause; run all checks before a commit.
- **Ask first:** new dependencies, data model changes, anything that sends artwork off the device.
- **Never:** show an uncertain result as a pass, commit secrets, or claim legal approval.
