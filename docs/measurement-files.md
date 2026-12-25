# Measurement files

CentriMinds reads a speed sweep: spectra of vibration velocity, one for each
step of a run-up or coast-down. They come as a VIBXPERT export or as a CSV
table. Upload several files at once and each becomes a measurement of its own,
analysed and rated as it comes in.

## VIBXPERT: `.odx`

The *Omnitrend Data Exchange* file of one measuring point, with its spectra
over speed. It brings its speeds, its frequencies, the time it was measured
and the path in the Omnitrend tree, from which CentriMinds recognises the
machine ([machine profiles](machine-profiles.md)).

## Any other instrument: a CSV table

Whatever measured the sweep, a table of it will do:

| rpm | 0 | 1.25 | 2.5 | 3.75 | … |
| ---: | ---: | ---: | ---: | ---: | --- |
| 600 | 0.01 | 0.02 | 0.31 | 0.04 | … |
| 650 | 0.01 | 0.02 | 0.35 | 0.05 | … |
| … | | | | | |

- **First row**: the frequencies in Hz, rising in even steps.
- **First column**: the speeds in rpm, in any order. The first cell is free
  for a word.
- **Cells**: vibration velocity in **mm/s RMS** per spectrum line. The rating
  adds the lines up, so peak values or an acceleration would rate wrongly:
  convert them first.
- One spectrum per column works too, if the first cell starts with the
  frequency, as in `Hz` or `Frequency \ rpm`.

Semicolons, tabs or commas separate the cells. With semicolons or tabs the
numbers may have a decimal comma, but no dots that group thousands. *Save as →
CSV* in Excel writes such a file.

The rating uses the lines from 10 to 1000 Hz, so the spectra should cover the
machine's running speed and its multiples. For the analysis, 0.5 Hz between
the lines or less is good; coarser spectra blur neighbouring orders.

From Python:

```python
import pandas as pd

# spectra: one row per speed, in mm/s RMS
pd.DataFrame(spectra, index=speeds_rpm, columns=frequencies_hz).to_csv("run-up.csv")
```

A table does not say when it was measured. Enter the date in the measurement,
under *Machine*, so that it takes its place among the machine's others;
without one, the day of the upload counts.

A file that cannot be read is refused with the row and column to look at.

## Out again

*Export → Spectra as a CSV table*, beside the name of an open measurement,
writes this same table: every spectrum of the file, every value. It opens in a
spreadsheet and can be uploaded again. With CentriMinds in German it has
semicolons and decimal commas, as Excel expects there.
