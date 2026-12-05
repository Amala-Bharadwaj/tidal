# Breath in the Pulse

Respiratory rate from a fingertip pulse oximeter, with an estimate of when not to trust it.

**Live demo:** https://amala-bharadwaj.github.io/tidal/ (static page, nothing to install)

![Demo page](docs/img/demo.png)

## The problem

Respiratory rate is the earliest and most sensitive vital sign of deterioration, and the one most often counted badly or not at all on general wards, where it is usually counted by eye a few times a day. Most of those patients already wear a pulse oximeter. The oximeter's waveform (the photoplethysmogram, PPG) carries breathing in three ways: each breath shifts the baseline, changes the pulse amplitude, and speeds up and slows down the heartbeat. Breath in the Pulse reads those three signals and estimates breaths per minute, and a second model estimates how wrong that number is likely to be, so the system can decline to answer.

## Method

1. **Beats.** Band-pass the PPG (0.5 to 8 Hz), detect pulse peaks and the trough before each one.
2. **Three respiratory modulations**, one value per beat, resampled to 4 Hz and band-passed to 4 to 45 breaths/min:
   - RIIV: baseline intensity (peak height)
   - RIAV: pulse amplitude (peak minus trough)
   - RIFV: pulse interval (respiratory sinus arrhythmia)
3. **Per-window rates.** In each 32 s window (16 s step), the dominant frequency of each modulation from a Welch spectrum, plus the share of in-band power at that peak as a quality score.
4. **Fusion.** A gradient-boosted regressor maps the three rates, their quality scores, heart rate, and three agreement features (spread, closest pair, RIIV-RIAV difference) to one rate.
5. **Abstention.** A second gradient-boosted regressor predicts the absolute error of step 4. It is trained on out-of-fold residuals (grouped by patient) so it learns from honest errors, not training-set fit. Breath in the Pulse answers only when predicted error ≤ a threshold set on the training patients to answer 80% of windows (2.82 bpm).

## Evaluation

**Data.** BIDMC PPG and Respiration Dataset: 53 adult ICU patients, 8 minutes each, 125 Hz PPG, with every breath marked by two human annotators on the impedance respiratory signal.

**Reference.** Breaths per minute in each window from annotator 1's breath marks. Annotator 2 is scored against annotator 1 to show the noise floor of the reference itself.

**Split.** 40 patients for training and design, 13 held out (random, seed 0). All windows of a patient are on one side. Every design choice was compared by 5-fold patient-grouped cross-validation on the 40 training patients (`python -m tidal.develop`, results in `results/development_cv.json`).

**Metrics**, in clinical units: mean absolute error (MAE) in breaths/min with a 95% CI from bootstrapping patients; share of windows within ±2 bpm; Bland-Altman bias and limits of agreement; agreement of the NEWS2 respiratory sub-score band; sensitivity and specificity for tachypnoea (≥ 21 bpm, the NEWS2 scoring threshold).

**Held-out results** (13 patients, 362 windows):

| Method | Answered | MAE, bpm [95% CI] | Within ±2 bpm | Same NEWS2 band |
|---|---|---|---|---|
| Constant (training median) | 100% | 2.68 [1.51 to 4.42] | 55% | 82% |
| Single modulation, best (RIIV) | 100% | 2.91 [1.89 to 4.29] | 66% | 74% |
| Mean of three modulations | 100% | 4.29 [3.43 to 5.26] | 26% | 61% |
| Mean fusion, abstain if modulations disagree by > 4 bpm | 53% | 3.72 [2.76 to 4.96] | 39% | 67% |
| Breath in the Pulse, always answers | 100% | 2.14 [1.17 to 3.74] | 68% | 82% |
| **Breath in the Pulse, abstains on high predicted error** | **79%** | **1.36 [1.02 to 1.78]** | **78%** | **93%** |
| Bedside monitor (chest impedance, a different sensor) | 100% | 1.30 [0.71 to 2.13] | 80% | 87% |
| Second human annotator | 100% | 0.29 [0.13 to 0.51] | 94% | 98% |

Bias +0.29 bpm, 95% limits of agreement -3.7 to +4.3 bpm on answered windows.

**What this means.** The answered rows and the always-answer rows cover different windows, so compare like with like. On the same 287 windows where Breath in the Pulse answers, its error is 1.36 bpm, guessing the training median is 1.93 bpm and the bedside chest-impedance monitor is 1.04 bpm; the share in the right NEWS2 band is 92.7%, 93.4% and 92.3%. So when it answers, it is about 30% more accurate than guessing using only the oximeter, and the wired chest monitor remains more accurate. Abstaining on the 21% of windows with the highest predicted error cuts MAE from 2.14 to 1.36 bpm. The common rule of abstaining when the three modulations disagree did not help here (3.72 bpm while dropping nearly half the windows); a learned error model was better in cross-validation and on the held-out set.

## Where it stops being useful

| True rate | Windows | Answered | MAE always answering | MAE when answering |
|---|---|---|---|---|
| under 12 bpm | 30 | 20% | 10.05 | 7.68 |
| 12 to 20 bpm | 301 | 90% | 1.17 | 1.14 |
| 21 bpm and over | 31 | 29% | 3.87 | 3.51 |

Breath in the Pulse is accurate in the normal range and poor at the extremes, which are the rates that matter clinically. **Tachypnoea sensitivity is 11% on answered windows (1 of 9) against 90% for the bedside monitor.** Breath in the Pulse mostly abstains on fast and slow breathing rather than guessing, but when it does answer it underestimates. The extreme windows come from very few patients (almost all tachypnoea windows are one patient, all slow-breathing windows another), so these numbers are fragile. The regressor learns the training rate distribution, which is concentrated at 12 to 20 bpm; this is the likely cause and the first thing to fix.

Breath in the Pulse in its current form must not be used to raise or suppress alarms.

## Who benefits, and who could be harmed

- **Benefits:** patients on wards who wear an oximeter but whose breathing is counted by eye a few times a day. A continuous estimate in the normal range, with honest abstention, could make a rising trend visible between nurse rounds.
- **Harmed by a low estimate:** a patient breathing fast whose rate is reported as normal would be escalated late. This is the failure mode measured above.
- **Harmed by a high estimate:** false alarms add to alarm fatigue.
- **Not covered by this data:** children, ambulatory or moving patients, low perfusion, arrhythmia, other oximeter hardware, and patients with darker skin (the dataset does not report skin pigmentation, which is known to affect pulse oximeter accuracy).

## Limitations

- 53 patients from one hospital's ICUs; 13 held out. Confidence intervals are wide.
- The held-out set was scored once with an earlier design (fusion without the error model, MAE 2.22 bpm, kept in `results/metrics_v1_first_test_look.json`) before the design was revised. The revision was then chosen by cross-validation on training patients only, and the test set was scored once more.
- 32 s windows limit frequency resolution and smooth over fast changes.
- The reference is annotated from the impedance signal, which is also what the bedside monitor uses; this may favour the monitor in the comparison.

## With another month

- Re-weight or stratify training so extreme rates are not drowned out by normal ones, and report tachypnoea sensitivity as a primary metric.
- Add the CapnoBase dataset (capnography reference) for an independent external test set.
- Replace the hand-built features with a small 1-D CNN on the modulations and compare under the same split.
- Calibrate the abstention threshold per clinical band instead of overall.

## Run it

Python 3.11.

```bash
pip install -r requirements.txt
bash scripts/download_bidmc.sh      # ~140 MB from PhysioNet into data/
python -m tidal.develop             # design comparison, training patients only
python -m tidal.evaluate            # held-out results -> results/, demo data -> docs/data.json
python -m http.server --directory docs 8000   # open http://localhost:8000
```

Everything is deterministic (seed 0); a run takes under a minute on a laptop.

## Layout

```
tidal/data.py       loading BIDMC records and the annotated reference rate
tidal/ppg.py        beat detection, respiratory modulations, spectral rate
tidal/features.py   per-window features
tidal/develop.py    cross-validated design comparison on training patients
tidal/evaluate.py   final model, held-out evaluation, demo data
docs/index.html     the demo page
```

## Attribution

- Data: Pimentel M.A.F. et al., "Towards a Robust Estimation of Respiratory Rate from Pulse Oximeters", IEEE TBME 64(8), 2017. BIDMC PPG and Respiration Dataset, PhysioNet, Open Data Commons Attribution License v1.0. Goldberger A. et al., PhysioBank, PhysioToolkit, and PhysioNet, Circulation 101(23), 2000.
- The three respiratory modulations and the idea of fusing them follow Karlen W. et al., "Multiparameter respiratory rate estimation from the photoplethysmogram", IEEE TBME 60(7), 2013, and Charlton P.H. et al., "Breathing rate estimation from the electrocardiogram and photoplethysmogram: a review", IEEE Rev. Biomed. Eng. 11, 2018.
- Libraries: NumPy, SciPy, pandas, scikit-learn.
- AI assistance: built with help from Claude Code (Anthropic) for code generation; design decisions and testing reviewed by the author.

## License

MIT
