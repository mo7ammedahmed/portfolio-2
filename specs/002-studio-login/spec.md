# Studio login

**Branch**: `works-hall` | **Date**: 2026-12-30
**Request**: the login screen should suit the owner and a senior full-stack developer.

## Scope
The shared auth layout and its styles (login, password reset, confirmation, two-factor, invitation). Sign-in logic, routes and fields stay as they are.

## Requirements
- **FR-001** Every colour comes from the studio's theme, light and dark, with nothing green left in the stylesheet.
- **FR-002** Behind the form stands the site's own 3D works hall, with the visible projects on its screens and the door at the end. The profile picture of the home page's hero hangs in the door, framed by its light; without one the door is simply lit. The form is one of the dashboard's glass cards.
- **FR-003** The visible profile's name, role and picture identify the owner. No slogans.
- **FR-004** Typing steps closer to the door and sending a form walks to it; a failed one steps back. With reduced motion the hall stands still. Without 3D, or with it switched off in the studio, the dashboard's soft light stays behind the form.
- **FR-005** On phones the hall is a strip above the form. Arabic and English both work.

## Tasks
- [x] T001 Share the visible profile's theme and role with guests
- [x] T002 Layout, picture and styles
- [x] T003 Tests, types, lint, build, browser review at phone and desktop
