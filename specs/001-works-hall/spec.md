# Works hall

**Branch**: `works-hall` | **Date**: 2026-12-29
**Request**: show the works on the current site as a hall where projects are lit screens and a door at the end leads to contact.

## Scope
Only the `#work` section of the home page. Every other section, the studio, routes and data stay as they are.

## Requirements
- **FR-001** Scrolling walks through the hall and stops before each project's screen, in the owner's order.
- **FR-002** Each stop shows name, category, description, role, status, full details, live link and repositories.
- **FR-003** Clicking a screen walks into it and opens `/work/{slug}`; the project name is an ordinary link to the same page.
- **FR-004** The door at the end carries the existing invitation and leads to `#contact`.
- **FR-005** Without WebGL, with the animation switched off in the studio, or if the 3D file fails, the same content shows with ordinary pictures.
- **FR-006** Reduced motion: no walking, each stop is a cut. Arabic and English mirror correctly.
- **FR-007** A missing or broken picture shows the project's name on the screen.
- **FR-008** The hall, the menu and the page share the studio's colours: changing one there changes it everywhere.
- **FR-009** The hall follows the theme: a bright gallery with an accent-coloured door on light pages, a dark one with a lit door on dark pages. Switching the theme inside it rebuilds it in place.

## Plan
`hall-scene.ts` is plain Three.js, no React; `work-hall.tsx` loads it when the section is near, maps scroll to stops and
holds the text; `work-hall.css` holds the layout. The GSAP pin, card strip and their styles go.

## Tasks
- [x] T001 Scene
- [x] T002 Section, fallback, both directions
- [x] T003 Remove the old strip
- [x] T004 Tests, types, lint, build, browser review at phone and desktop
- [x] T005 Warm palette (migration), hall lights from the studio, menu per theme
- [x] T006 Light hall for the light theme
