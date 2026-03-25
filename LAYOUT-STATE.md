## Layout & Animation State: Acrew Capital Clone

> **Auto-generated** by `node generate-layout-state.js` — do not edit manually.
> Regenerate after any CSS, HTML, JS, or animation changes.

---

### Page Sections

| Tag | Classes | Line |
|-----|---------|------|
| `<section>` | `hero-home` | 885 |
| `<section>` | `beliefs-funds` | 909 |
| `<section>` | `team` | 964 |
| `<section>` | `companies` | 1035 |
| `<footer>` | `site-footer` | 1064 |

### Scroll Stack

- Lenis (lerp: 0.09)
- GSAP ScrollTrigger
- Lenis → ScrollTrigger bridge

### GSAP Configuration

| Setting | Value |
|---------|-------|
| gsap.defaults.overwrite | `auto` |
| gsap.ticker.lagSmoothing | `0` |

### Animation Constants

| Variable | Value |
|----------|-------|
| `fadeIn` | 0.3 |
| `hold` | 0.4 |
| `fadeOut` | 0.3 |
| `stageLen` | fadeIn + hold + fadeOut |

### Z-Index Registry

| Selector | Z-Index | Position |
|----------|---------|----------|
| `.beliefs-funds > .blur-bg` | 0 | absolute |
| `.hero-home` | 1 | sticky |
| `.fund-card` | 1 | relative |
| `.hero-home .blur-bg` | 2 | absolute |
| `.beliefs-funds` | 2 | relative |
| `.team` | 2 | relative |
| `.fund_header,
    .fund_content` | 2 | relative |
| `.companies` | 2 | relative |
| `.site-footer` | 2 | relative |
| `.circle-blur` | 3 | absolute |
| `.circle-orbit` | 4 | absolute |
| `.hero-intro` | 5 | relative |
| `.site-header` | 10 | fixed |
| `.logo-intro` | 12 | absolute |
| `.site-header_nav-overlay` | 15 | fixed |

### Position Registry (non-static)

| Selector | Position | Top | Z-Index |
|----------|----------|-----|---------|
| `.site-header` | fixed | 0 | 10 |
| `.site-header_nav-overlay` | fixed | - | 15 |
| `.hero-home` | sticky | 0 | 1 |
| `.hero-intro` | relative | - | 5 |
| `.hero-home .blur-bg` | absolute | - | 2 |
| `.circle-blur` | absolute | - | 3 |
| `.circle-orbit` | absolute | - | 4 |
| `.logo-intro` | absolute | - | 12 |
| `.beliefs-funds` | relative | - | 2 |
| `.beliefs-funds > .blur-bg` | absolute | 0 | 0 |
| `.beliefs-funds > .blur-bg .circle-blur._02` | relative | - | - |
| `.beliefs` | relative | - | - |
| `.beliefs_item` | absolute | 0 | - |
| `.team` | relative | - | 2 |
| `.fund-card` | relative | - | 1 |
| `.fund_header,
    .fund_content` | relative | - | 2 |
| `.companies` | relative | - | 2 |
| `.site-footer` | relative | - | 2 |
| `.site-footer::before` | absolute | -200px | - |

### Overflow Audit

| Selector | Property | Value |
|----------|----------|-------|
| `body` | overflow-x | clip |
| `.site-header_nav-overlay` | overflow-y | auto |
| `.fund-card` | overflow | hidden |
| `.site-footer` | overflow | hidden |

### Lottie Animations

- **Container:** `#lottiePlayer`  loop: false  autoplay: true
  Path: `https://cdn.prod.website-files.com/613cc63039123e8fdddbcfc4/661e26ddbc6e4793acf0bb3d_PACT_Acrew_Logo%20Animation_Loading%20Screen.json`

### GSAP Tweens (top-level)

#### (ungrouped)

| Method | Target | Properties | Duration | Ease | Scrub |
|--------|--------|------------|----------|------|-------|
| set | `.beliefs_item` | autoAlpha: 0, y: 50 | - | - | - |
| set | `.companies-logowall_item` | autoAlpha: 0, y: 20, scale: 0.94 | - | - | - |
| set | `.fund-card` | autoAlpha: 0, y: 40, scale: 0.96 | - | - | - |
| set | `.site-footer .nav-menu_item` | autoAlpha: 0, y: 50 | - | - | - |

#### SECTION REVEALS

| Method | Target | Properties | Duration | Ease | Scrub |
|--------|--------|------------|----------|------|-------|
| set | `.fade-in` | autoAlpha: 0, y: 40 | - | - | - |
| set | `.scale-in` | autoAlpha: 0, scale: 0.92 | - | - | - |

#### HERO SCROLL (CSS sticky pin — parallax fade as content scrolls over)

| Method | Target | Properties | Duration | Ease | Scrub |
|--------|--------|------------|----------|------|-------|
| to | `.circle-blur._01` | y: 120 | - | none | 1 |
| to | `.circle-blur._03` | y: 80 | - | none | 1 |
| to | `.circle-orbit._01` | y: 60 | - | none | 1 |
| to | `.circle-orbit._02` | y: 90 | - | none | 1 |
| fromTo | `.hero_h1` | y: 0→-80, autoAlpha: 1→0 | - | none | 1 |

**ScrollTrigger detail:**

- `.circle-blur._01`: trigger=`.hero-home` start=`top top` end=`bottom top` scrub=1
- `.circle-blur._03`: trigger=`.hero-home` start=`top top` end=`bottom top` scrub=1
- `.circle-orbit._01`: trigger=`.hero-home` start=`top top` end=`bottom top` scrub=1
- `.circle-orbit._02`: trigger=`.hero-home` start=`top top` end=`bottom top` scrub=1
- `.hero_h1`: trigger=`.hero-home` start=`top top` end=`bottom top` scrub=1

#### HEADER COLOR TRANSITION

| Method | Target | Properties | Duration | Ease | Scrub |
|--------|--------|------------|----------|------|-------|
| to | `.site-header` | backgroundColor: #F6F5EF | 0.3 | - | - |
| to | `.site-header .logo svg` | color: #191919 | 0.3 | - | - |
| to | `.hamburger` | color: #191919 | 0.3 | - | - |
| to | `.site-header` | backgroundColor: transparent | 0.3 | - | - |
| to | `.site-header .logo svg` | color: #F6F5EF | 0.3 | - | - |
| to | `.hamburger` | color: #F6F5EF | 0.3 | - | - |

#### LOTTIE LOGO INTRO

| Method | Target | Properties | Duration | Ease | Scrub |
|--------|--------|------------|----------|------|-------|
| fromTo | `.hero_h1` | autoAlpha: 0→1, y: 50→0 | 1.2 | expo.out | - |

### Pinned Timelines

#### Timeline: `beliefsTl`

Context: BELIEFS CROSSFADE (pinned scrollytelling — 2000px)

| Config | Value |
|--------|-------|
| trigger | `.beliefs-funds` |
| pin | true |
| anticipatePin | 1 |
| start | `top top` |
| end | `+=2000` |
| scrub | 1 |

**Children:**

| # | Method | Target | Properties | Duration | Ease | Position |
|---|--------|--------|------------|----------|------|----------|
| 1 | to | `.beliefs_item[0]` | autoAlpha: 1, y: 0 | 0.3 | none | 0 |
| 2 | to | `.beliefs_item[0]` | autoAlpha: 0, y: -50 | 0.3 | none | 0.7 |
| 3 | to | `.beliefs_item[1]` | autoAlpha: 1, y: 0 | 0.3 | none | 1 |
| 4 | to | `.beliefs_item[1]` | autoAlpha: 0, y: -50 | 0.3 | none | 1.7 |
| 5 | to | `.beliefs_item[2]` | autoAlpha: 1, y: 0 | 0.3 | none | 2 |
| 6 | to | `.beliefs_item[2]` | autoAlpha: 0, y: -50 | 0.3 | none | 2.7 |
| 7 | to | `.beliefs_item[3]` | autoAlpha: 1, y: 0 | 0.3 | none | 3 |
| 8 | to | `(spacer)` |  | 0.7 | - | 3.3 |

### Batch Reveals (ScrollTrigger.batch)

| Selector | Start | Once | Properties | Duration | Stagger | Ease |
|----------|-------|------|------------|----------|---------|------|
| `.companies-logowall_item` | top 90% | true | y: 0, autoAlpha: 1, scale: 1 | 0.5 | 0.06 | power2.out |
| `.fund-card` | top 85% | true | y: 0, autoAlpha: 1, scale: 1 | 0.8 | 0.2 | power2.out |
| `.site-footer .nav-menu_item` | top 92% | true | y: 0, autoAlpha: 1 | 0.7 | 0.12 | power3.out |

### forEach Reveals (gsap.utils.toArray)

| Selector | Method | Properties | Duration | Ease | Trigger Start | Scrub |
|----------|--------|------------|----------|------|---------------|-------|
| `.fade-in` | to | y: 0, autoAlpha: 1 | 0.8 | power3.out | top 85% | - |
| `.scale-in` | to | scale: 1, autoAlpha: 1 | 1.0 | power2.out | top 85% | - |

### Standalone ScrollTriggers

#### HEADER COLOR TRANSITION: `.beliefs-funds`

- start: `top 80%`
- Callbacks:
  - onEnter: → `.site-header`, `.site-header .logo svg`, `.hamburger`
  - onLeaveBack: → `.site-header`, `.site-header .logo svg`, `.hamburger`

### Event-Driven Animations

| Element | Event | GSAP Method | Target | Properties | Duration | Ease |
|---------|-------|-------------|--------|------------|----------|------|
| `#menuOpen` | click | to | `overlay` | autoAlpha: 1 | 0.4 | power2.out |
| `#menuClose` | click | to | `overlay` | autoAlpha: 0 | 0.35 | power2.in |

### CSS Transitions

| Selector | Property | Duration | Ease |
|----------|----------|----------|------|
| `.nav-menu_item` | background | 0.2s | ease |
| `.button` | background | 0.3s | ease |
| `.button` | color | 0.3s | ease |
| `.button` | transform | 0.2s | ease |
| `.companies-logowall_item` | box-shadow | 0.25s | ease |
| `.social-links a` | opacity | 0.2s | - |
| `.site-footer .nav-menu_item` | opacity | 0.2s | ease |
| `.colophon_p a` | color | 0.2s | - |

### FOUC Prevention

| Method | Properties |
|--------|------------|
| CSS class `.invisible` | `visibility: hidden; opacity: 0;` |
| gsap.set('.beliefs_item') | `autoAlpha: 0, y: 50` |
| gsap.set('.companies-logowall_item') | `autoAlpha: 0, y: 20, scale: 0.94` |
| gsap.set('.fund-card') | `autoAlpha: 0, y: 40, scale: 0.96` |
| gsap.set('.site-footer .nav-menu_item') | `autoAlpha: 0, y: 50` |
| gsap.set('.fade-in') | `autoAlpha: 0, y: 40` |
| gsap.set('.scale-in') | `autoAlpha: 0, scale: 0.92` |
| CSS `.site-header_nav-overlay` | `opacity: 0` |
| CSS `.hero_h1` | `opacity: 0` |

### Accessibility / Reduced Motion

#### `(prefers-reduced-motion: reduce)`

| Action | Target | Properties |
|--------|--------|------------|
| gsap.set | `.invisible, .fade-in, .scale-in, .hero_h1` | clearProps: all, autoAlpha: 1, y: 0, scale: 1 |

---
*Generated: 2026-03-25T01:05:15.564Z*
