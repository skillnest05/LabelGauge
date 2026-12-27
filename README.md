# LabelGauge

Checks pack labels against India's packaged-goods rules: artwork before a brand prints it, and packs or online listings that an inspector finds on sale.

![Result for the sample label: 3 problems to fix before you print](docs/result.png)

[Watch the one-minute demo](docs/demo.mp4)

A pack sold in India must show details such as the MRP, unit price and net quantity, in letters of a minimum height. Mistakes are cheap to fix in a PDF and expensive to fix on printed packs, so brands can check the PDF first. Inspectors can check a pack from photos and keep the proof.

## What it does

1. Reads the label PDF, photos of a pack or an online listing. Files and photos are read in your browser, and checking uploads none of them. For a listing you give its link, its text or screenshots.
2. Works out what kind of product it is, fills in the details and asks you to confirm them. What it read clearly needs one look. What it is not sure about is marked yellow.
3. Measures the letters in millimetres and runs 23 checks. Each result shows its rule number and its place on the artwork. On photos it measures letters when [a printed card](https://labelgauge.vercel.app/gauge-card) is in the picture, or after you mark one length you know.
4. Looks for details that contradict each other, such as two prices or a best before date earlier than the date of making, and for misleading claims, such as taxes on top of the MRP.
5. Makes a corrected panel as PDF and SVG, and measures that again before you get it.
6. Saves a check and shares a report link, if you make an account.
7. Downloads the report as a PDF, or for Word if you want to edit it.

**For teams that inspect packs in shops or online**, it also records inspections with photos, notes and history. Inspectors see their own cases. Supervisors see the whole team, decide on cases and invite people. The barcode is read from the photo or typed in. It links every inspection of the same product and shows which checks failed again. There is search, a dashboard with common problems and repeat offenders, and an Excel download.

It can be [installed as an app](https://labelgauge.vercel.app/install) on a phone or computer, free and without an app store. The installed app checks labels without internet.

It also has a unit price calculator, a label text size tool and eleven plain guides to the rules.

## How it works

- **Letter outlines, not font sizes.** Two fonts at the same point size can differ in height, so it measures the outline of each letter in the PDF. Sizes are within 0.03 mm on every test PDF.
- **Fixed rules, no AI verdicts.** The same details always get the same answer.
- **Photos are read on your device.** Two small PaddleOCR models find and read the text. Anything it is unsure about is marked for you to check.
- **Rules by date.** A pack is judged by the rules in force on its packing date.
- **Never a hopeful pass.** Anything uncertain is Needs review.

The rules are plain TypeScript with no browser, clock or network in them. The server works out every saved result again with the same rules, so a changed browser cannot send in a false verdict for the details it gives. The checker, the server, the calculators and the guides all use the same code. See [the architecture](docs/ARCHITECTURE.md).

**Built with** TypeScript, Next.js, React, pdf.js, PaddleOCR, ONNX Runtime, MongoDB, Better Auth, Vitest and Playwright.

## How accurate it is

Tested on 40 made-up labels with 33 planted mistakes, from PDF to verdict:

|                      | First run | After fixes |
| -------------------- | --------- | ----------- |
| Caught as Fail       | 28        | 29          |
| Flagged Needs review | 3         | 4           |
| Missed               | 2         | 0           |
| Wrong Fails          | 6         | 0           |

The first run is the fairer figure, because the fixes came after seeing it. The labels have the same author as the code, and no real print-ready PDF has been tested. The numbers are also on the `/accuracy` page, and a test fails if they stop being true.

Photos were tested on tilted, shaded, made-up photos of 20 labels that the reader was not adjusted on. The first run with the present reader filled in 266 of 282 boxes correctly. The other 16 were empty, 13 of them on the one label that is all in Hindi. None was wrong without a warning.

Photos of real packs are much harder. We tested 11 openly licensed photos of Indian packs, most of them held in a hand, curved or creased. The first run got 6 of 57 printed details right. With a better reader, and changes made with the same photos, it now gets 46 right. The rest were empty or marked as not sure.

Expect fewer on a pack it has not seen. We then used 27 other photos that shoppers had put on Open Food Facts, in two sets. The first runs, before any change made because of them, got 31 of 68 and 11 of 31 printed details right. One detail in the first set was wrong without a warning: on a curved pack, the last date was given as the date of making. That cause is fixed and has a test.

A later round used 25 more packs from Open Beauty Facts and Open Products Facts, such as creams, batteries, glue and a computer mouse. The first runs got 57 of 89 and, after fixes, 30 of 47 on packs that no fix was made for. In the first of these, two details were wrong without a warning: the company that made the plastic case of a lip balm was given as the maker. That is fixed too, and the reader now always asks when two companies are named as the maker.

The next round used 16 new packs, from soap and shampoo to a drain cleaner. The first run got 53 of 96 details right. Of the rest, 29 were empty, 13 were wrong but marked as not sure, and one was wrong without a warning: a bottle named two factories, and the letter that tells which one is in the batch number. The reader now always asks in that case. The round after it used 16 other packs, such as pens, a stapler, a flask and a floor cleaner. The first run got 67 of 98 right, 22 were empty, nine were wrong but marked as not sure, and none was wrong without a warning. That count leaves out product names, of which about 4 of 15 were right, and addresses.

The latest round used 16 more packs, such as a power bank, zip bags, staples and a fabric conditioner. It also counted names and whole addresses. The first run got 74 of 108 right, 18 were empty, 13 were wrong but marked as not sure, and three were wrong without a warning. "Rs 2 499", with a space, was read as Rs 2. One of two factories was given without asking which. Both are fixed and have a test. The third was a product name where the pack also gives a generic name. Of the names, 8 of 14 were right, and of the addresses, 6 of 10. Rounds before these compared only a part of each address, such as its PIN code.

Then the reader learned to read text that runs sideways, prices and dates that are stamped without a caption, sizes and best before dates. The next round tested that on 22 new packs, such as a shoe box, pens, a plug and detergent. The first run got 100 of 150 details right, about as many as the round before. 30 were empty, 16 were wrong but marked as not sure, and four were wrong without a warning: a date read as the price, a phone number stuck to an email address, and two addresses with a part missing. All four are fixed and have a test. With those fixes the same photos now give 114, but the first run is the fairer figure. Of the names 12 of 20 were right, and of the whole addresses 3 of 9.

The next round used 18 other packs, such as talc, lip balm, sunscreen, soap and a mosquito refill. The first run got 103 of 137 details right. 18 were empty, 14 were wrong but marked as not sure, and two were wrong without a warning: "P" for "Made in P.R.C.", which is fixed and has a test, and a whole address with two other lines in front of it. Of the product names 8 of 13 were right, and of the whole addresses 12 of 15.

The round before the latest used 16 other packs, and tested the final answers too. Of the details, 42 of 66 were right and one was wrong without a warning: "India For EXPORT ONLY" as the country, which is fixed.

The latest round used 18 other packs and was the hardest, with many worn stamps and curved bottles: 47 of 102 details were right, and none was wrong without a warning. Of the product names 7 of 15 were right, and of the whole addresses 2 of 15. Of 12 prices, the amount was right for 6, and "inclusive of all taxes" was seen too for only 2. One fault was fixed after it: where a stamp gives two dates, the last date of use could be suggested as the date of making.

Over these two rounds the result was right for 31 of 34 packs, with no wrong Fail and no wrong Pass. That is less than it sounds, because no photo showed a whole pack, so the right answer was nearly always Needs review. The other three packs were too old for these rules, which the app knows only once the date is confirmed.

The details of the most complete packs were also confirmed, as a careful user would. In the first of the two rounds that was three packs. One was refused as too old, and the other two got a Fail they did not deserve: they say "contact us at the above address", and LabelGauge wanted the address again. That is fixed and has a test. In the latest round it was nine packs, and none got a wrong Fail. One was refused as too old, and the others asked for a check by eye.

Over the last seven rounds that makes 486 of 757 details, so expect about six of ten to be filled in correctly, and fewer from worn stamps. Take a sharp, flat, close photo, and check every detail, the name and address most of all.

Letters in photos were measured on 20 made-up photos. With exact marks, 125 of 130 details could be measured, and the largest error was 8%. With the printed card and no marks, it was 102 of 127 and 17%. Every error was inside the margin that the check leaves. Marks made by hand add their own error, and no real pack has been compared with a ruler yet. On nine details of six photos of real packs, we measured the height of the digits in the photo by hand. The app measured six of them, all within 8% of ours, and said that the other three were not clear enough.

## Run it

Needs Node 22.13 or newer.

```
npm install
npm run dev
```

Then open http://localhost:3000. Checking labels needs no setup. To try accounts without a database, put `LABELGAUGE_MEMORY_STORE=yes` in `.env.local`. For real accounts, copy `.env.example` to `.env.local` and fill it in.

## Test it

These need Google Chrome.

| Command                                  | Checks                                               |
| ---------------------------------------- | ---------------------------------------------------- |
| `npm run lint` and `npm run typecheck`   | Code style and types                                 |
| `npm run test:coverage`                  | Rules, measuring, server and accuracy                |
| `npm run test:photos`                    | Reading photos of all 20 labels                      |
| `npm run build`, then `npm run test:e2e` | The finished site, with accessibility and privacy    |
| `npm run lighthouse`                     | Speed, accessibility and search scores of 95 or more |

## Limits

- It does not check food-safety (FSSAI) rules, medicines, medical devices, alcohol or wholesale packs. It does not weigh or count what is inside.
- It cannot see stickers or changed prices by itself, so it asks you. It suggests sizes and best before dates when it can read them, and says where the details are on a photo, but you confirm them. An open answer is Needs review.
- A photo shows no real sizes without the printed card or a length you mark. Even then, sizes near the limit are Needs review. Light and shadow change the contrast in a photo, so low contrast is never a Fail.
- Photos are read in English only. Shiny, curved, blurred or hand-held packs are harder to read.
- The photo reader is about 30 MB. It loads the first time you use photos, and the browser then keeps it.
- Without internet, the installed app cannot sign in or save checks, and it reads photos only after it has read one with internet.
- LabelGauge opens only the one product page you give it, and obeys the site's rules for robots. In our tests Amazon, Flipkart and 1mg opened. BigBasket, JioMart and Meesho refused, and some shops send an empty page. Paste the text or add a screenshot then.
- A person can be in one team. A team can have 50 people, 2,000 inspections and 300 photos, to stay inside the free database.
- Text turned into shapes has to be marked and typed in by hand.
- A forgotten password is reset with the recovery code you get when you sign up. Emails to confirm an address or reset a password are sent only if the owner of the site sets up a free Brevo account.
- It finds misleading claims about taxes and free goods, and details that contradict each other. It cannot judge other claims, such as "clinically proven".
- It is a checking aid, not legal advice.

## Documents

- [Plan and results](docs/PLAN.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Rules covered and how we read them](docs/RULES.md)

The models in `models/` are by [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR), under the Apache 2.0 licence.

---

Made by [SKILLNEST](https://skillnest-beige.vercel.app)
