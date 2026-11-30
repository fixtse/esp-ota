# Voice timers on the OpenNextion knob

Voice PE SoundSense and ReSpeaker Satellite expose a `Voice timer` text sensor.
Its `onx.timer.v1` JSON state describes the next timer (nearest running, else
nearest paused) in `state`, `name`, `duration`, `remaining` (seconds) and
`count`, so older displays keep working. `timers` lists every timer, soonest
first, as `[name, duration, remaining, active]`. Home Assistant limits states to
255 bytes: list names are dropped first, then the latest timers. It refreshes
once per second. Alarm ringing reports `ringing` because these configurations
share their timer/alarm ringing switch.

Assist timers are owned by Home Assistant, so displays control them with Assist
sentences through `conversation.process` ("pause the pasta timer", "cancel the
5 minute timer"). The satellite's **Stop timer alarm** button
(`button.<device>_stop_timer_alarm`, derived from `sensor.<device>_voice_timer`)
stops a ringing alarm. On the knob, a press pauses/resumes the next timer or stops a
ringing alarm, and a ~1 s hold (released before the 2 s exit hold) cancels it.
Duplicate unnamed timers of the same duration may be ambiguous to Home Assistant.

Flash the updated voice firmware, refresh entities on the knob, select the
voice device's **Voice timer** sensor in Device1–Device10 and save. Open the
sensor to see its countdown and animated progress ring. Standard Home Assistant
`timer.*` helpers can also be selected directly. No microphone is needed on the
knob. This does not create HA timer helpers for Assist's internal timers.

The knob build is `configs/onx2424g013.yaml` and imports source packages from
https://github.com/fixtse/OpenNextion-KNOB-ESPHome. Update its pinned package ref
when releasing new knob source; this also changes its firmware fingerprint.

## Automatic display

Configured timer slots now surface automatically: native HA `timer.*` helpers,
Voice PE/SoundSense timer sensors, and Google Home timers sensors. Google Home's
`timers` attribute is adapted into the countdown view without a device token.
Ringing timers take priority, followed by the earliest running timer, then paused
timers. Turning the dial dismisses the popup and resumes browsing; it returns
after ten idle seconds if still active. Settings, scheduled sleep and an explicitly
off screen are not interrupted. The ring uses the selected media progress color
and flashes at completion. Voice satellite timers can be paused, resumed and cancelled from the display (above).
Automatic CI passed for source `f4793fc` (regression `42672743885`, attempt 2).
Release `.21` was published and installed on the knob; physical popup and completion
flashing behavior remain unverified.


## Room Companion panels and KNOB

The same satellites publish a **Timer feed** (`sensor.<device>_timer_feed`) for
Room Companion and KNOB displays. Select it in the Room Companion Home Assistant
integration options under **Timer feeds**, then add the resulting countdown
sensor (`timers` attribute) to the panel (**Timers → Add timer**) or to a slot
on the knob.

For satellite Assist, select **Assist display** (`sensor.<device>_assist_display`)
under **Assist activity feeds** in the Room Companion Home Assistant integration,
then choose the resulting `sensor.<device>_activity` sensor in **Device settings
→ Assist** (panel) or **Device settings → Assist display** (knob). Use Room
Companion integration 0.5.1 or newer and firmware with activity attribute
support (Room Companion 2026.11.1.53+ / KNOB 2026.11.1.9+).

## Adding support to other ESPHome voice satellites

Any custom ESPHome voice satellite can publish the same Assist activity and
timer feeds by importing the two common packages from this repository:

```yaml
substitutions:
  # C++ expression that is true while the satellite's microphone is muted
  # (for example "id(master_mute_switch).state" on Voice PE,
  # "id(mic_mute_switch).state" on ReSpeaker Lite, or "false" if unused).
  assist_display_muted: "false"

packages:
  room_companion_feeds:
    url: https://github.com/fixtse/esp-ota
    ref: main
    refresh: 0s
    files:
      - configs/common/assist-display.yaml
      - configs/common/timer-feed.yaml
```

Required IDs in your satellite's base YAML:
- `configs/common/assist-display.yaml`: `voice_assistant` with `id: va`,
  announcement `media_player` with `id: external_media_player`, and the
  `assist_display_muted` substitution.
- `configs/common/timer-feed.yaml`: `voice_assistant` with `id: va` and a
  `switch` (or boolean state) with `id: timer_ringing` that is on while a timer
  alarm is ringing.
- Optional alarm stop button: expose a template button named `"Stop timer alarm"`
  (`button.<device>_stop_timer_alarm`) that turns off `timer_ringing` (or also
  include `configs/common/voice-timer-display.yaml`) so panels and knobs can
  silence a ringing alarm.
