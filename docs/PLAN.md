# LabelGauge: product plan and spec

Status: approved 24 December 2026. All milestones of version 1 are built and live at https://labelgauge.vercel.app. Version 2 adds inspections (section 13). System design is in [ARCHITECTURE.md](ARCHITECTURE.md).

## 1. What it is
Upload pack artwork as a PDF. LabelGauge checks it against India's packaged-goods label rules, shows exactly what is wrong and where, and gives back a corrected declaration panel.

**Users**
- *Brand owner:* sells packaged goods, has no compliance team, wants a yes or no before printing.
- *Freelance pack designer:* needs exact sizes in millimetres and a panel to paste into the design.

**Success:** a first-time user gets a clear result in under two minutes, without an account.

## 2. Market (24 Dec 2026)
| Product | Strength | Gap for our users |
|---|---|---|
| Esko Verify Comply | Artwork, font-size and barcode checks | Enterprise; its WebCenter Go suite starts at $12,000/year |
| Artwork Flow | Measures font sizes, Indian rules | Sold through a demo request |
| LabelBlind FoLSol | Creates and validates food labels | Food only; no public price found |
| Paid legal review | Human judgement | One listed package costs Rs 9,999 |
| VeriComply (research paper) | OCR, rules, PDF reports | Accuracy not yet tested against a manually checked set |

Font-size checking exists in paid tools. Our difference is the combination: self-serve, measured on real letter shapes, a corrected panel, rules by date, and artwork that never leaves the browser.

## 3. Proof that measuring works
This was the early test, before building. It measured drawn ink on a PDF with known letter heights:

| Case | Result at 1200 dpi |
|---|---|
| Normal text, 1 to 6 mm | within 0.021 mm |
| Rotated, scaled, crowded lines | within 0.003 mm |
| Text converted to outlines | within 0.002 mm, when the area is known |

11 of 11 cases passed in about 0.3 seconds. Limits of the test: Arial digits, black on white.

**Milestone 2 result.** The built version reads letter outlines instead of ink:

| Compared with | Largest difference |
|---|---|
| Known sizes: 5 font families, colours, photos, turned text, Hindi | 0.003 mm |
| Known sizes: text turned into shapes | 0.007 mm |
| Two government PDFs drawn by Chrome at 1200 dpi, 142 lines | 0.027 mm |

Chrome's pixels at 1200 dpi are 0.021 mm, so most of the last figure is rounding. No real pack artwork has been tested yet.

**Milestone 3 result.** The detail finder was scored on 20 labels written before it was built and not looked at until it was finished:

| Run on the 20 unseen labels | Exactly right | Wrong or not found | Details invented |
|---|---|---|---|
| First run, before any fix | 131 of 137 (95.6%) | 5 | 0 |
| After fixing the general causes | 136 of 137 | 0 | 0 |

In each run, one more detail was right except for Hindi letters that the PDF does not name. The first run is the fair figure. One of its five misses was a drawing mistake in the test label. The same author wrote the labels and the finder, and no real pack artwork has been tested yet, so real packs may score lower. The user confirms every detail.

**Milestone 7 result.** Lighthouse on a simulated phone, median of three runs, on six pages: speed 99 to 100, and 100 for accessibility, best practices and search. Main content shows in 0.9 s.

**Milestone 8 result.** 40 labels, 10 correct and 30 with planted mistakes, went from PDF to verdict with nobody correcting the reading:

| | First run | After fixes |
|---|---|---|
| Mistakes caught as Fail | 28 of 33 | 29 of 33 |
| Mistakes flagged Needs review | 3 | 4 |
| Mistakes missed | 2 | 0 |
| Wrong Fails | 6 | 0 |
| Recall: caught or flagged | 94% | 100% |
| Precision of a Fail | 82% (28 of 34) | 100% (29 of 29) |

The first run is the fair figure, because the fixes were made after seeing it. All 10 correct labels still get a Needs review somewhere, mostly for lowercase letters. The labels have the same author as the code, and no real pack artwork has been tested. LG-03, LG-04 and LG-16 had no planted mistake.

**Two design lessons**
1. The first version caught ink from the line above and was wrong by 5.2 mm. This is one reason the built version reads outlines instead.
2. At 6 pt, Arial digits are 1.55 mm tall but a lowercase "x" is 1.10 mm. Point size alone is misleading.

## 4. Capability map
| Module | Does | Depends on |
|---|---|---|
| `rules` | Dated rules, verdicts, reasons | none |
| `measure` | Reads the PDF, measures letters in mm | none |
| `fields` | Suggests which text is the MRP, quantity and so on | measure |
| `fix` | Builds the corrected panel | rules |
| `checker` | Upload, confirm, results screens | rules, measure, fields, fix |
| `account` | Sign-in, saved checks, share links | rules, checker |
| `site` | Landing page, free calculators, rule guides, accuracy | rules |

## 5. User journey
1. Drop a PDF. A sample label is one click away.
2. Mark the main panel and answer: pack shape and size, product type, imported or not, packing date.
3. Confirm the size: "Is this panel really 120 x 90 mm?" This catches artwork drawn at the wrong scale.
4. Confirm the details we found (MRP, quantity...). Fix any wrong match.
5. See results beside the artwork, each with its rule number and highlight.
6. Download the corrected panel (SVG or PDF) and a report.
7. Optional: sign in to save the result or share a link.

## 6. Checks
Source: Legal Metrology (Packaged Commodities) Rules, 2011, with amendments up to G.S.R. 826(E) of 21 September 2026 (see [RULES.md](RULES.md)). V1 supports packing dates from 1 January 2024, when the current unit-price wording took effect.

| ID | Check | Rule | When it is "Needs review" |
|---|---|---|---|
| LG-01 | Maker, packer or importer name and full address with PIN | 6(1)(a), 10(1) | Food packs: food law applies instead |
| LG-02 | Country of origin on imports | 6(1)(aa) | |
| LG-03 | Common name of the product | 6(1)(b) | Always confirmed by the user |
| LG-04 | Net quantity present | 6(1)(c) | |
| LG-05 | Right unit: g/ml/cm below 1 kg/L/m, larger unit above | 13(2), 13(3) | |
| LG-06 | No "dozen", "gross" and similar | 13(4) | |
| LG-07 | No misleading quantity words; "when packed" only where allowed | 11, 12(6) | Any such word found |
| LG-08 | Month and year of manufacture | 6(1)(d) | Food and cosmetics: other laws apply |
| LG-09 | MRP, inclusive of all taxes | 6(1)(e) | |
| LG-10 | Unit price present, correct unit, maths correct to 2 decimals | 6(11) | Exactly 1 kg/L/m: the wording leaves a gap |
| LG-11 | Consumer care name, address, phone and email | 6(2) | |
| LG-12 | Letter height for the panel area | 7(2), Table I | Only lowercase or Hindi letters are short, or within 0.03 mm of the limit |
| LG-13 | Letter width at least one third of height | 7(3) | Only lowercase or Hindi letters are narrow, or within 0.03 mm of the limit |
| LG-14 | Clear space around net quantity | 8(1) | |
| LG-15 | MRP and quantity contrast with background | 9(1)(b) | Below 4.5:1. The rule gives no number, so this is our benchmark and never a Fail |
| LG-16 | Details in English or Hindi | 9(4) | |
| LG-17 | Green, red or brown dot on soap and cosmetics | 6(8) | Packs up to 20 September 2026 only; the dot became optional after that |
| LG-18 | Details together in one place, or two if some are printed later (added in version 2) | 8(1), 2(h) | Until the user confirms the place |
| LG-19 | No detail or price covered or changed after printing; a sticker may only lower the MRP (added in the final round) | 6(3), 18(5), 18(6) | Until the user has looked |
| LG-20 | Dimensions, when buyers need the size (added in the final round) | 6(1)(f), 14 to 17 | Until the user says whether size matters; sizes without a metric unit |
| LG-21 | Best before date on general goods that can become unfit for people (added in the final round) | 6(1)(da) | Until the user says whether it can; anything less than day, month and year |
| LG-22 | Details that contradict each other (added after the last review) | 6(1), 18(2-A) | A second price, quantity or country that may belong to something else |
| LG-23 | Misleading claims about taxes or free goods (added after the last review) | 6(1)(e), 12(6) | "25% extra" and the like; tax claims read from a photo |

**Minimum letter height, printed text**

| Main panel area | Height |
|---|---|
| up to 50 cm2 | 1.0 mm |
| over 50 to 100 cm2 | 1.5 mm |
| over 100 to 500 cm2 | 2.5 mm |
| over 500 to 2500 cm2 | 4.0 mm |
| over 2500 cm2 | 6.0 mm |

**Panel area, rule 7(4):** box = height x width of the main side; cylinder = 40% of height x circumference; other shapes = 40% of total surface.

**Verdicts:** any Fail makes the label Fail. Otherwise any Needs review makes it Needs review. Pass only if everything passes. Missing information is never a pass.

**Exemptions handled:** 10 g or 10 ml and under (not tobacco or pan masala), rule 26; size checks limited to certain details when another law also applies, rule 7(5).

## 7. Out of scope for V1
| Deferred | Why |
|---|---|
| Letter sizes from photos | Needs a size reference in the photo. Added in version 2 |
| Food-safety (FSSAI) label rules | A separate, larger rule set |
| Medicines, medical devices, alcohol, loose garments, wholesale packs | Different rules |
| Saving artwork files | Privacy and cost; V1 saves results only |
| Outer wrappers, packs of 10 cm3 or less | Rare |
| Best-before date, product dimensions, stickers | Cannot be decided from the label alone. Added in the final round as questions |
| Team accounts | Not needed to prove the product. Added in version 2 |
| Payments | Not needed to prove the product |
| AI-written explanations | Fixed wording is more reliable for legal text |

The app states these limits before a check starts. LabelGauge is a checking aid, not legal advice.

## 8. Design
**Style:** a printer's light table. Printing films lie on glowing glass, so you see through the label.
- Pale blue light, sheets of clear glass, and the process inks (cyan, magenta, yellow) as see-through films.
- One idea carries it: the label lifted apart into artwork, colour, text and measurements.
- One font, Geologica, light and large for headings.
- Numbers on the artwork match the numbers in the list of problems. Every verdict has a word, so colour is never the only sign.
- Made for cheap phones: the glass is a plain see-through colour, because blurring what is behind it is slow. Nothing moves all the time. The layers lift apart once, on wide screens only, and not at all for people who turn motion off.
- WCAG 2.2 AA for contrast, keyboard use and target size.

**Avoid:** purple gradients, blurred glass, three identical feature boxes, stock dashboards, fake testimonials or numbers.
**Every page footer:** "Made by SKILLNEST", linking to https://skillnest-beige.vercel.app

## 9. SEO
| Page | Purpose |
|---|---|
| `/` | What it does, live demo |
| `/tools/unit-price-calculator` | Free tool people search for |
| `/tools/label-text-size` | Panel size in, minimum mm and pt out |
| `/rules/[topic]` | Plain-language guide per rule, with source and date |
| `/accuracy` | Test results, first run included, and their limits |

All server-rendered with unique titles, sitemap, social images and structured data. Private app pages are not indexed.

## 10. Milestones
Each ends with something that works and is tested.

| # | Build | Done when |
|---|---|---|
| 0 | Project setup, lint, types, test and CI | A push runs every check |
| 1 | `rules` | All 17 checks have pass, fail and review tests; panel-size boundaries tested on both sides |
| 2 | `measure` | Within 0.03 mm on the test PDFs, now with colour, several fonts and Devanagari |
| 3 | `fields` | Correct on at least 90% of details in 40 test labels; the user can fix the rest. Also measures the clear space around the quantity (LG-14) |
| 4 | `checker` | Full journey works by keyboard and on a phone |
| 5 | `fix` | The corrected panel passes our own checker, every time |
| 6 | `account` | Save, list, delete and share; users cannot see each other's data |
| 7 | `site` | Lighthouse 95+; calculators use the same rules code |
| 8 | Launch | Accuracy page published, deployed, README and demo video |

## 11. Quality targets
- **Accuracy:** publish precision and recall on 40 labels with planted mistakes. Report the real numbers, whatever they are.
- **Speed:** landing page main content under 2 s on 4G; result under 5 s for a one-page PDF on a mid-range laptop.
- **Accessibility:** WCAG 2.2 AA.
- **Privacy:** an automated test proves no artwork leaves the browser.

## 12. Risks
| Risk | Response |
|---|---|
| A rule is read wrongly | Quote the clause beside each result; unclear cases are Needs review |
| Rules change again | Every result carries the rules version. Recheck the gazette before launch and every quarter |
| Artwork is outlined or flattened | User marks the area; we measure shapes and ask for the text |
| Older Hindi fonts store Hindi under English letters | Recognised by name and sent to Needs review. An unlisted font could be missed, so the user confirms the text |
| Artwork is not real size | Step 3 of the journey confirms dimensions |
| Shapes over a photo cannot be separated | Needs review, never a guess. Normal text is not affected |
| Scope grows | New ideas go to section 7 |

## 13. Version 2: inspections
Version 1 helps a brand before printing. Version 2 also helps the people who check packs that are already on sale.

**Users**
- *Inspector:* finds a pack in a shop or a product online, and records what is wrong with proof.
- *Supervisor:* sees what the team found, decides on each case and looks for patterns.

| Part | What it does | Done when |
|---|---|---|
| Letter sizes from photos | The user marks a known length or the corners of a flat panel | On test photos, no error is larger than the margin the check allows |
| Place of the details | LG-18, worked out from a PDF when possible and always confirmed | Pass, fail and review tests |
| Online listings | Pasted text or a screenshot, judged by rule 6(10) | A listing is never judged by rules for packs |
| Inspections | Product, maker, shop, place, notes, up to 6 photos, and a history that is only added to | An inspector cannot open the case of another; tested with several accounts |
| Roles | Inspector and supervisor, joined by a link that works once | A team always has a supervisor |
| Search and dashboard | Find cases; common problems, repeat offenders, oldest open cases | Every number opens the list it counts |
| Reports | Word for editing, PDF, Excel for a list | Word and Excel open the files without a warning, and the PDF keeps its text, Hindi included |

**Left out on purpose**
| Idea | Why |
|---|---|
| Searching shopping sites for products to check | Their terms often forbid it. One page is opened when a user gives its link |
| Deciding penalties or writing legal notices | That is the work of an officer, not of a checking aid |
| Working without internet for inspections | Photos and roles need the server |
| Messages about cases by email | Need an email service |

**Final round, December 2026**
| Part | What it does |
|---|---|
| Stickers and changed prices, dimensions, best before date | LG-19 to LG-21. The app asks, and an open answer is Needs review. Sizes and best before dates are suggested when they can be read |
| Product history | The barcode links inspections of the same product, within what each person may see, and names the checks that failed again |
| Home page | Speaks to brands and inspectors equally |
| Accuracy page | Says which photo details were counted, and that product names are the weakest |

**After the last review, December 2026.** Everything that was only partly there was finished.

| Gap | Now |
|---|---|
| Letter sizes from a photo needed marks by hand | A printed card in the photo gives the scale |
| Barcodes only in Chrome | Read in every browser |
| Listings only as pasted text | A link is enough, where the shop allows it |
| Misleading labels only partly | LG-22 and LG-23 |
| No way back into an account | Recovery code, and optional emails |
| Many questions before a check | The kind of product and packing date come from the pack. Sizes are asked only when wanted |
| Final answers never tested on real packs | 16 new packs, with the results on the accuracy page |
| Faint stamps | One round of work on the photo reader. It is closed now |

This is the finish line. After it, only serious faults are fixed.
