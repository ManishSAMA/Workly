---
name: Workly
description: Workshop Craft. A trade tool for skilled hands and the people who hire them, in one neighbourhood, in minutes.
colors:
  page: "rgb(241 237 228)"
  surface: "rgb(251 249 244)"
  surface-2: "rgb(233 228 216)"
  border: "rgb(207 200 185)"
  ink: "rgb(21 20 18)"
  muted-ink: "rgb(94 90 82)"
  on-ink: "rgb(251 249 244)"
  stone-soft: "rgb(226 220 206)"
  marigold: "rgb(255 176 0)"
  on-marigold: "rgb(21 20 18)"
  marigold-soft: "rgb(255 236 191)"
  available-green: "rgb(30 123 74)"
  terracotta: "rgb(176 74 38)"
  danger: "rgb(179 38 30)"
  theme-light: "#f1ede4"
  dark-page: "rgb(17 18 20)"
  dark-surface: "rgb(26 27 30)"
  dark-surface-2: "rgb(36 37 41)"
  dark-border: "rgb(62 62 66)"
  dark-ink: "rgb(237 234 227)"
  dark-muted-ink: "rgb(166 161 151)"
  dark-on-ink: "rgb(17 18 20)"
  dark-stone-soft: "rgb(48 48 52)"
  dark-marigold: "rgb(255 184 28)"
  dark-marigold-soft: "rgb(58 45 12)"
  dark-marigold-soft-fg: "rgb(255 205 102)"
  dark-available-green: "rgb(92 194 139)"
  dark-terracotta: "rgb(240 122 85)"
  dark-danger: "rgb(248 113 113)"
  dark-on-danger: "rgb(40 10 10)"
  theme-dark: "#111214"
typography:
  display:
    fontFamily: "Archivo, \"Noto Sans Devanagari\", system-ui, sans-serif"
    fontSize: "3rem"
    fontWeight: 900
    lineHeight: 0.98
    fontStretch: "75%"
    textTransform: "uppercase"
  headline:
    fontFamily: "Archivo, \"Noto Sans Devanagari\", system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 800
    lineHeight: 1.1
  title:
    fontFamily: "Archivo, \"Noto Sans Devanagari\", system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.35
  body:
    fontFamily: "Archivo, \"Noto Sans Devanagari\", system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
  button:
    fontFamily: "Archivo, \"Noto Sans Devanagari\", system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 700
    lineHeight: 1.2
  label:
    fontFamily: "Archivo, \"Noto Sans Devanagari\", system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.25
  spec:
    fontFamily: "\"JetBrains Mono\", ui-monospace, monospace"
    fontSize: "0.6875rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "0.04em"
    textTransform: "uppercase"
rounded:
  tag: "4px"
  control: "8px"
  card: "10px"
  pill: "9999px"
borders:
  default: "1.5px"
  instant-card: "2px"
shadows:
  hard: "3px 3px 0 ink"
  hard-lg: "6px 6px 0 ink"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "20px"
  xl: "24px"
  2xl: "32px"
  3xl: "48px"
  touch: "48px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    border: "1.5px {colors.ink}"
    shadow: "{shadows.hard}"
    height: "{spacing.touch}"
  button-accent:
    backgroundColor: "{colors.marigold}"
    textColor: "{colors.on-marigold}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    border: "1.5px {colors.ink}"
    shadow: "{shadows.hard}"
    height: "{spacing.touch}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    border: "1.5px {colors.ink}"
    shadow: "{shadows.hard}"
    height: "{spacing.touch}"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    border: "1.5px {colors.border}"
    padding: "{spacing.lg}"
  spec-tag:
    textColor: "{colors.ink}"
    typography: "{typography.spec}"
    rounded: "{rounded.tag}"
    border: "1.5px {colors.ink}"
    padding: "2px 6px"
  navigation-item-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
---

# Design System: Workly (Workshop Craft)

## Overview

Workly is a tool for tradespeople and the households that hire them. The world is a
workshop bench in one sector of the city: warm paper, charcoal ink, measured tags, a map.
It must feel made by people who do the work, not by a SaaS template. Worker screens come
first and must work on a low-end Android phone in bright sun.

The signature is spatial: a neighbourhood map with distance tags on the landing page and
on the hirer's live dispatch, and a marigold tape ruler that shows how far each worker is.

## Colors

- **Paper and stone** (`page`, `surface`, `surface-2`, `border`): every background. No pure white, no grey-blue.
- **Ink** (`ink`): text, primary buttons, active navigation, hard shadows. Brand = ink.
- **Marigold** (`marigold`): only for instant and urgent work. The instant job band, the Accept button on an instant offer, a waiting offer, the distance ruler, the headline highlight. Never for decoration, trade tags or links.
- **Terracotta** (`terracotta`, token `warning`): an instant offer with under 2 minutes left. The band turns from marigold to terracotta.
- **Green** (`available-green`, token `success`): only for "available now", "on duty" and "verified".
- **Danger**: destructive actions and errors.

### Dark Mode

Warm charcoal, not blue-black. Light and dark are structurally the same: the same borders,
tags, map and ruler. Only the token values change. The ink logo tile keeps a border edge in dark.

## Typography

One family, Archivo (variable width), with Noto Sans Devanagari for Hindi, and JetBrains Mono for spec tags.

- **Display**: 900 weight, 75% width, uppercase, tight leading. Screen titles and landing headings. Hindi has no case, so Hindi titles keep the weight and width only.
- **Spec tags** (`.spec`): mono, 11px, uppercase, ruled box. Prices, distance, time, status: `₹800/DAY · 1.4 KM · 01:48`.
- Numbers use tabular figures (`.num`).

## Layout

- Phone first, 48px touch targets everywhere.
- Lists are one column with ruled cards. Avoid card soup: group related rows (Settings is a grouped list).
- Worker home: compact header ("Namaste, Rakesh", urgent count), a strip with the on-duty switch, then the instant job card as the hero.

## Elevation & Depth

No blur shadows. Depth is a hard offset ink shadow (`3px 3px` or `6px 6px`). Pressed
buttons move 2px into their shadow.

## Shapes

Tight corners: 4px tags, 8px controls, 10px cards. 1.5px borders. The instant job card
has a 2px ink border and a hard shadow.

## Components

### Buttons
Primary is ink. Accent (marigold) is only for accepting or posting instant work.
Secondary is surface with an ink border. All have the hard shadow and press offset.

### Spec tags and badges
Badges are spec tags. Tones: neutral, ink, marigold (instant only), green, terracotta, danger.

### Cards
Surface, stone border, 10px corners. Hover makes the border ink.

### Worker photos
A worker's own photo, or their initials in a ruled mono tile. Never a drawn face.

### Map and ruler
`SectorMap` is an illustrative street grid (not real geography). `DistanceRuler` is the
marigold tape with km ticks. `DispatchDemo` plays once; with reduced motion it shows the end state.

### Links
Ink, bold, with a 2px underline.

### Motion
Short and functional: the dispatch demo, the countdown bar, the on-duty pulse, small
lifts on enter. All of it respects reduced motion.

## Do's and Don'ts

### Do:
- Say metrics in human words ("1.4 km away", "Available now", "8 years").
- Explain why a worker is first with a plain checklist, and keep the score in a closed "Score details".
- Keep marigold rare so that it means "now".

### Don't:
- Use gradients, glass, blur shadows or large rounded corners.
- Use marigold or green for decoration.
- Use stock illustration people or emoji as faces.
- Put a space before a period in headings.
