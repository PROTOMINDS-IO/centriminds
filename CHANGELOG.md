# Changelog

What is new for the people who use CentriMinds. Every version is on the
[releases page](https://github.com/protominds-io/centriminds/releases), with
its downloads.

## 0.3.0

The first version to download: unpack it, start it, and look at a measurement.

**New**

- **Downloads for Windows, macOS and Linux.** One folder with everything in it:
  nothing to install, no account, no internet connection. CentriMinds opens in
  your browser and keeps your measurements on your computer
  ([how it works](https://github.com/protominds-io/centriminds/blob/main/docs/desktop.md)).
- **Sample data with one click.** A made-up decanter with three analysed
  run-ups, for looking around before you have a measurement at hand.
- **CSV tables** from any instrument, beside the VIBXPERT exports
  ([the format](https://github.com/protominds-io/centriminds/blob/main/docs/measurement-files.md)).
- **Several measurements at once.** Each is analysed as it comes in, so the
  list shows how all of them are rated.
- **What stands out, in plain sentences**: a level that is reached, speeds the
  machine should not stay at, the strongest line with its usual cause and what
  to check. A measurement opens with them, beside its rating.
- **Every machine over time.** A measurement says what has changed since the
  machine's last one, and *Machines* shows them all: any two side by side, over
  speed and line by line, and the vibration since the first. A rise by a
  quarter of the alarm level counts as significant, even while the rating is
  still good.
- **Your machine's own vibration limits.** Enter what its manual says, in its
  profile or for one measurement, and the rating goes by it. Until then it goes
  by the general limits of ISO 20816-1, and says so.
- **A report** to print or to save as PDF, with the rating, the findings, the
  charts, and your annotations and notes.
- **The spectra as a CSV table**, for a spreadsheet or to upload again.
- **No 3D graphics needed.** Where the browser cannot draw the 3D view, as on
  some remote desktops and virtual machines, a measurement opens with a flat map
  of the same spectra instead of an error. Where it draws without a graphics
  card, the view is kept simpler and turns twice as fast.
- **About CentriMinds** shows the version, and the licences of the software
  inside.

**Changed**

- **The 3D view is easier to read.** It opens with the frequencies where there
  is something to see, and draws ridges instead of rows of spikes between the
  measured speeds. The strongest lines are named, no name covers another, and
  the axes run along the front with their numbers in one size. The colours
  start where a line stands out of the noise. The exported image has a title,
  the measuring point and the colour scale.
- **Docker: one container instead of two**, safe without any settings. Only
  your own computer can reach it, it makes its own secret, and sign-up closes
  after the first account. The data volume of 0.1 is taken over.
- **The analysis mistakes fewer things for others.** A bowl at 3000 rpm is told
  from the 50 Hz mains, coarse spectra no longer show resonances that are not
  there, a pump on a motor of its own no longer looks like one, a part that does
  not vibrate no longer gets the peaks of the lines it crosses, and a recording
  at one speed says that it cannot show any.
- **The rating no longer asks for the bowl diameter.** Measurements rated with
  an earlier version are rated anew, and can come out in another zone until you
  enter the machine's limits.
- The strongest lines are listed once each, not once for every spectrum.
- A measurement is called that everywhere, no longer a project in one place and
  an analysis in the next.
- In German, the machine templates and the parts they name are German too.
- The list of measurements shows when each was taken, and warns where a machine
  with a good rating passes the alarm level below operating speed.
- A change to a machine profile renews the ratings of all its measurements,
  not only of the one that is opened next.
- An update keeps a copy of the database from before it.
- Signing in opens the page you had asked for, not always the list.
- On a phone or tablet, the value read with a tap on the 3D view stays on the
  screen, and the list shows whole names.
- Links within a text are underlined, and buttons are named after what is
  written on them, for screen readers and voice control.
- Questions before something is deleted name what will be gone.

**Removed**

- The hosted demo. You run CentriMinds yourself.
