#!/usr/bin/env node
/**
 * generate-layout-state.js
 * Parses index.html and generates LAYOUT-STATE.md from actual CSS + HTML + JS.
 * Captures ALL layout AND animation state: z-index, position, overflow,
 * ScrollTrigger configs, GSAP tweens, timelines, CSS transitions,
 * event-driven animations, FOUC prevention, accessibility.
 *
 * Run: node generate-layout-state.js
 */

const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');

// ─── Extract <style> block ───
const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
const css = styleMatch ? styleMatch[1] : '';

// ─── Extract <script> block (last one, the app script) ───
const scriptBlocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
const js = scriptBlocks.length > 0 ? scriptBlocks[scriptBlocks.length - 1][1] : '';

// ═══════════════════════════════════════════════════════
// PARSING UTILITIES
// ═══════════════════════════════════════════════════════

function parseCSSRules(css) {
  const rules = [];
  const cleaned = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const ruleRegex = /([^{}@]+?)\{([^{}]+)\}/g;
  let match;
  while ((match = ruleRegex.exec(cleaned)) !== null) {
    const selector = match[1].trim();
    const body = match[2];
    const props = {};
    body.split(';').forEach(decl => {
      const parts = decl.split(':');
      if (parts.length >= 2) {
        const prop = parts[0].trim();
        const val = parts.slice(1).join(':').trim();
        if (prop && val) props[prop] = val;
      }
    });
    rules.push({ selector, props });
  }
  return rules;
}

/** Parse a JS object literal body into key-value pairs */
function parseJSObject(str) {
  const props = {};
  // Handle strings, numbers (inc. negative/decimal), booleans, and +=prefixed values
  const propRegex = /(\w+)\s*:\s*(?:'([^']*)'|"([^"]*)"|([-+]?[\d.]+(?:px|%|rem|em|vh|vw)?)|(\+=[^\s,}]+)|(true|false|null|undefined)|(\w+(?:\.\w+)*))/g;
  let m;
  while ((m = propRegex.exec(str)) !== null) {
    props[m[1]] = m[2] ?? m[3] ?? m[4] ?? m[5] ?? m[6] ?? m[7] ?? '';
  }
  return props;
}

/** Extract the nearest // ===== SECTION COMMENT ===== above a position */
function findContext(js, pos) {
  const before = js.substring(0, pos);
  const matches = [...before.matchAll(/\/\/\s*=+\s*([^=\n]+?)\s*=+/gm)];
  return matches.length > 0 ? matches[matches.length - 1][1].trim() : '';
}

/** Extract nested scrollTrigger object from a larger string starting at offset */
function extractScrollTriggerObj(str) {
  const stMatch = str.match(/scrollTrigger:\s*\{/);
  if (!stMatch) return null;
  const start = str.indexOf('{', stMatch.index);
  let depth = 0;
  let end = start;
  for (let i = start; i < str.length; i++) {
    if (str[i] === '{') depth++;
    if (str[i] === '}') depth--;
    if (depth === 0) { end = i; break; }
  }
  return parseJSObject(str.substring(start + 1, end));
}

/** Balance braces to find end of an object/function starting at openBrace */
function balanceBraces(str, openPos) {
  let depth = 0;
  for (let i = openPos; i < str.length; i++) {
    if (str[i] === '{') depth++;
    if (str[i] === '}') depth--;
    if (depth === 0) return i;
  }
  return str.length;
}

const cssRules = parseCSSRules(css);

// ═══════════════════════════════════════════════════════
// LAYOUT EXTRACTORS (existing)
// ═══════════════════════════════════════════════════════

function extractZIndex(rules) {
  const entries = [];
  for (const rule of rules) {
    if (rule.props['z-index']) {
      entries.push({
        selector: rule.selector,
        zIndex: rule.props['z-index'],
        position: rule.props['position'] || '(inherited)'
      });
    }
  }
  entries.sort((a, b) => parseInt(a.zIndex) - parseInt(b.zIndex));
  return entries;
}

function extractOverflow(rules) {
  const entries = [];
  for (const rule of rules) {
    const overflows = {};
    if (rule.props['overflow']) overflows['overflow'] = rule.props['overflow'];
    if (rule.props['overflow-x']) overflows['overflow-x'] = rule.props['overflow-x'];
    if (rule.props['overflow-y']) overflows['overflow-y'] = rule.props['overflow-y'];
    if (Object.keys(overflows).length > 0) {
      entries.push({ selector: rule.selector, ...overflows });
    }
  }
  return entries;
}

function extractPositioning(rules) {
  const entries = [];
  for (const rule of rules) {
    const pos = rule.props['position'];
    if (pos && pos !== 'static') {
      entries.push({
        selector: rule.selector,
        position: pos,
        top: rule.props['top'] || '',
        zIndex: rule.props['z-index'] || ''
      });
    }
  }
  return entries;
}

function extractSections(html) {
  const sections = [];
  let insidePage = false;
  const lines = html.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes('class="page"')) insidePage = true;
    if (!insidePage) continue;
    const tagMatch = line.match(/<(section|footer)\s+class="([^"]*)"/)
    if (tagMatch) {
      sections.push({ tag: tagMatch[1], classes: tagMatch[2], line: i + 1 });
    }
  }
  return sections;
}

// ═══════════════════════════════════════════════════════
// ANIMATION EXTRACTORS (new)
// ═══════════════════════════════════════════════════════

// ─── GSAP global config ───
function extractGSAPConfig(js) {
  const config = {};
  const defaultsMatch = js.match(/gsap\.defaults\(\s*\{([^}]+)\}/);
  if (defaultsMatch) config.defaults = parseJSObject(defaultsMatch[1]);
  if (js.includes('lagSmoothing(0)')) config.lagSmoothing = 0;
  const stConfigMatch = js.match(/ScrollTrigger\.config\(\s*\{([^}]+)\}/);
  if (stConfigMatch) config.scrollTriggerConfig = parseJSObject(stConfigMatch[1]);
  return config;
}

// ─── Scroll stack (Lenis, ScrollSmoother, etc.) ───
function extractScrollStack(js) {
  const stack = [];
  if (js.includes('new Lenis')) {
    const lerpMatch = js.match(/new Lenis\(\s*\{([^}]*)\}/);
    if (lerpMatch) {
      const opts = parseJSObject(lerpMatch[1]);
      stack.push({ name: 'Lenis', config: opts });
    } else {
      stack.push({ name: 'Lenis', config: {} });
    }
  }
  if (js.includes('ScrollSmoother')) stack.push({ name: 'ScrollSmoother', config: {} });
  if (js.includes('ScrollTrigger')) stack.push({ name: 'GSAP ScrollTrigger', config: {} });
  if (js.includes("lenis.on('scroll', ScrollTrigger.update)") ||
      js.includes('lenis.on("scroll", ScrollTrigger.update)')) {
    stack.push({ name: 'Lenis → ScrollTrigger bridge', config: {} });
  }
  return stack;
}

// ─── Animation timing constants ───
function extractAnimationConstants(js) {
  const constants = [];
  // Match full var declarations (possibly comma-separated): var a = 1, b = 2, c = 3;
  const varBlockRegex = /var\s+([\s\S]*?);/g;
  let m;
  while ((m = varBlockRegex.exec(js)) !== null) {
    const block = m[1];
    // Extract each name = numericValue pair
    const pairRegex = /(\w+)\s*=\s*(-?[\d.]+)/g;
    let pm;
    while ((pm = pairRegex.exec(block)) !== null) {
      const name = pm[1];
      const val = pm[2];
      if (['fadeIn', 'fadeOut', 'hold', 'stageLen'].includes(name) ||
          name.match(/^(dur|delay|speed|lerp|offset)/i)) {
        constants.push({ name, value: val });
      }
    }
    // Also capture computed constants: var name = expr (as expression string)
    const exprRegex = /(\w+)\s*=\s*([^,;]+)/g;
    let em;
    while ((em = exprRegex.exec(block)) !== null) {
      const name = em[1];
      const expr = em[2].trim();
      if (name === 'stageLen' && !constants.find(c => c.name === 'stageLen')) {
        constants.push({ name, value: expr });
      }
    }
  }
  return constants;
}

// ─── All gsap.to / gsap.from / gsap.fromTo / gsap.set calls ───
function extractGSAPTweens(js) {
  const tweens = [];

  // gsap.set('selector', { ... })
  // Exclude sets inside ScrollTrigger.matchMedia (reduced-motion resets)
  const setRegex = /gsap\.set\(\s*'([^']+)'\s*,\s*\{([^}]+)\}/g;
  let m;
  while ((m = setRegex.exec(js)) !== null) {
    const props = m[2];
    // Skip if this set is inside a matchMedia block (clearProps = accessibility reset)
    if (props.includes('clearProps')) continue;
    tweens.push({
      method: 'set',
      target: m[1],
      props: parseJSObject(props),
      context: findContext(js, m.index)
    });
  }

  // gsap.to('selector', { ...props... })
  // Need to capture the full object including possible nested scrollTrigger
  const toRegex = /gsap\.to\(\s*'([^']+)'\s*,\s*\{/g;
  while ((m = toRegex.exec(js)) !== null) {
    const objStart = m.index + m[0].length - 1;
    const objEnd = balanceBraces(js, objStart);
    const objBody = js.substring(objStart + 1, objEnd);
    const props = parseJSObject(objBody);
    const st = extractScrollTriggerObj(objBody);
    tweens.push({
      method: 'to',
      target: m[1],
      props,
      scrollTrigger: st,
      context: findContext(js, m.index)
    });
  }

  // gsap.from('selector', { ... })
  const fromRegex = /gsap\.from\(\s*'([^']+)'\s*,\s*\{/g;
  while ((m = fromRegex.exec(js)) !== null) {
    const objStart = m.index + m[0].length - 1;
    const objEnd = balanceBraces(js, objStart);
    const objBody = js.substring(objStart + 1, objEnd);
    const props = parseJSObject(objBody);
    const st = extractScrollTriggerObj(objBody);
    tweens.push({
      method: 'from',
      target: m[1],
      props,
      scrollTrigger: st,
      context: findContext(js, m.index)
    });
  }

  // gsap.fromTo('selector', { fromProps }, { toProps })
  const fromToRegex = /gsap\.fromTo\(\s*'([^']+)'\s*,\s*\{([^}]+)\}\s*,\s*\{/g;
  while ((m = fromToRegex.exec(js)) !== null) {
    const fromProps = parseJSObject(m[2]);
    const toObjStart = js.indexOf('{', m.index + m[0].length - 1);
    const toObjEnd = balanceBraces(js, toObjStart);
    const toBody = js.substring(toObjStart + 1, toObjEnd);
    const toProps = parseJSObject(toBody);
    const st = extractScrollTriggerObj(toBody);
    tweens.push({
      method: 'fromTo',
      target: m[1],
      fromProps,
      toProps: toProps,
      props: toProps,
      scrollTrigger: st,
      context: findContext(js, m.index)
    });
  }

  return tweens;
}

// ─── Timelines with ScrollTrigger ───
function extractTimelines(js) {
  const timelines = [];
  // Match: var name = gsap.timeline({ scrollTrigger: { ... } })
  const tlRegex = /var\s+(\w+)\s*=\s*gsap\.timeline\(\s*\{/g;
  let m;
  while ((m = tlRegex.exec(js)) !== null) {
    const varName = m[1];
    const objStart = m.index + m[0].length - 1;
    const objEnd = balanceBraces(js, objStart);
    const objBody = js.substring(objStart + 1, objEnd);
    const st = extractScrollTriggerObj(objBody);
    const context = findContext(js, m.index);

    // Find all children: varName.to(target, { props }, position)
    const children = [];
    // Match both string targets and variable targets
    const childRegex = new RegExp(
      varName + '\\.to\\(\\s*(?:\'([^\']+)\'|"([^"]+)"|(\\w+))\\s*,\\s*\\{', 'g'
    );
    let cm;
    while ((cm = childRegex.exec(js)) !== null) {
      const target = cm[1] || cm[2] || cm[3];
      const cObjStart = cm.index + cm[0].length - 1;
      const cObjEnd = balanceBraces(js, cObjStart);
      const cBody = js.substring(cObjStart + 1, cObjEnd);
      const cProps = parseJSObject(cBody);
      // Look for position parameter after the closing brace
      const afterObj = js.substring(cObjEnd + 1, cObjEnd + 40).trim();
      let position = '';
      const posMatch = afterObj.match(/^,\s*(?:'([^']*)'|"([^"]*)"|([-+\d.]+|[<>]))/);
      if (posMatch) position = posMatch[1] || posMatch[2] || posMatch[3] || '';
      children.push({
        method: 'to',
        target: target === '{}' ? '(spacer)' : target,
        props: cProps,
        position
      });
    }

    timelines.push({ varName, scrollTrigger: st, children, context });
  }
  return timelines;
}

// ─── Resolve forEach loops in timelines ───
function resolveTimelineLoops(timelines, js, html, constants) {
  // Build constant values map
  const vals = {};
  for (const c of constants) vals[c.name] = parseFloat(c.value);
  if (isNaN(vals.stageLen) && !isNaN(vals.fadeIn) && !isNaN(vals.hold) && !isNaN(vals.fadeOut)) {
    vals.stageLen = vals.fadeIn + vals.hold + vals.fadeOut;
  }

  for (const tl of timelines) {
    // Check if children use variable targets (not string selectors)
    const hasVarTargets = tl.children.some(c => c.target && !c.target.startsWith('.') && !c.target.startsWith('#') && c.target !== '(spacer)');
    if (!hasVarTargets) continue;

    // Find: arrayVar.forEach(function(itemVar, i) { ... tlName.to(...) ... })
    const feRegex = new RegExp('(\\w+)\\.forEach\\(function\\s*\\(\\s*(\\w+)\\s*,\\s*(\\w+)\\s*\\)\\s*\\{', 'g');
    let m;
    while ((m = feRegex.exec(js)) !== null) {
      const arrayVar = m[1];
      const fnStart = js.indexOf('{', m.index + m[0].length - 1);
      const fnEnd = balanceBraces(js, fnStart);
      const fnBody = js.substring(fnStart, fnEnd + 1);
      if (!fnBody.includes(tl.varName + '.to(')) continue;

      // Find source: var arrayVar = gsap.utils.toArray('selector')
      const srcMatch = js.match(new RegExp("var\\s+" + arrayVar + "\\s*=\\s*gsap\\.utils\\.toArray\\(\\s*'([^']+)'"));
      if (!srcMatch) continue;
      const selector = srcMatch[1];

      // Count matching HTML elements
      const cls = selector.replace(/^\./, '');
      const count = (html.match(new RegExp('class="[^"]*\\b' + cls + '\\b', 'g')) || []).length;
      if (count === 0) continue;

      // Generate resolved children
      const resolved = [];
      const fi = vals.fadeIn || 0.3;
      const ho = vals.hold || 0.4;
      const fo = vals.fadeOut || 0.3;
      const sl = vals.stageLen || 1.0;

      for (let i = 0; i < count; i++) {
        const isLast = (i === count - 1);
        const start = +(i * sl).toFixed(2);

        // Fade in
        resolved.push({
          method: 'to', target: `${selector}[${i}]`,
          props: { autoAlpha: '1', y: '0', duration: String(fi), ease: 'none' },
          position: String(start)
        });

        if (!isLast) {
          // Fade out
          resolved.push({
            method: 'to', target: `${selector}[${i}]`,
            props: { autoAlpha: '0', y: '-50', duration: String(fo), ease: 'none' },
            position: String(+(start + fi + ho).toFixed(2))
          });
        } else {
          // Last stage: spacer to hold visible through end
          resolved.push({
            method: 'to', target: '(spacer)',
            props: { duration: String(+(ho + fo).toFixed(2)) },
            position: String(+(start + fi).toFixed(2))
          });
        }
      }

      tl.children = resolved;
      tl.stageCount = count;
      tl.loopSource = selector;
      break;
    }
  }
}

// ─── ScrollTrigger.batch() calls ───
function extractBatches(js) {
  const batches = [];
  const batchRegex = /ScrollTrigger\.batch\(\s*'([^']+)'\s*,\s*\{/g;
  let m;
  while ((m = batchRegex.exec(js)) !== null) {
    const selector = m[1];
    const objStart = m.index + m[0].length - 1;
    const objEnd = balanceBraces(js, objStart);
    const batchBody = js.substring(objStart + 1, objEnd);
    const batchProps = parseJSObject(batchBody);

    // Extract the gsap call inside onEnter
    let onEnterProps = {};
    const onEnterMatch = batchBody.match(/onEnter[\s\S]*?gsap\.\w+\(\s*\w+\s*,\s*\{([^}]+)\}/);
    if (onEnterMatch) {
      onEnterProps = parseJSObject(onEnterMatch[1]);
    }

    batches.push({
      selector,
      start: batchProps.start || '',
      once: batchProps.once || '',
      onEnterProps,
      context: findContext(js, m.index)
    });
  }
  return batches;
}

// ─── forEach-based reveal patterns ───
// gsap.utils.toArray('.selector').forEach(function(el) { gsap.to(el, { ... }) })
function extractForEachReveals(js) {
  const reveals = [];
  const feRegex = /gsap\.utils\.toArray\(\s*'([^']+)'\s*\)\.forEach\(function\s*\(\s*(\w+)\s*\)\s*\{/g;
  let m;
  while ((m = feRegex.exec(js)) !== null) {
    const selector = m[1];
    const varName = m[2];
    const fnStart = js.lastIndexOf('{', m.index + m[0].length);
    const fnEnd = balanceBraces(js, fnStart);
    const fnBody = js.substring(fnStart + 1, fnEnd);

    // Find gsap call inside
    const gsapMatch = fnBody.match(/gsap\.(to|from|fromTo)\(\s*\w+\s*,\s*\{/);
    if (gsapMatch) {
      const objStart = fnBody.indexOf('{', gsapMatch.index + gsapMatch[0].length - 1);
      const objEnd = balanceBraces(fnBody, objStart);
      const objBody = fnBody.substring(objStart + 1, objEnd);
      const props = parseJSObject(objBody);
      const st = extractScrollTriggerObj(objBody);
      reveals.push({
        selector,
        method: gsapMatch[1],
        props,
        scrollTrigger: st,
        context: findContext(js, m.index)
      });
    }
  }
  return reveals;
}

// ─── ScrollTrigger.create() standalone ───
function extractStandaloneTriggers(js) {
  const triggers = [];
  const createRegex = /ScrollTrigger\.create\(\s*\{/g;
  let m;
  while ((m = createRegex.exec(js)) !== null) {
    const objStart = m.index + m[0].length - 1;
    const objEnd = balanceBraces(js, objStart);
    const body = js.substring(objStart + 1, objEnd);
    const props = parseJSObject(body);

    // Extract callback content
    const callbacks = {};
    for (const cb of ['onEnter', 'onLeave', 'onEnterBack', 'onLeaveBack']) {
      const cbMatch = body.match(new RegExp(cb + '\\s*:\\s*function\\s*\\(\\)\\s*\\{'));
      if (cbMatch) {
        const cbStart = body.indexOf('{', cbMatch.index);
        const cbEnd = balanceBraces(body, cbStart);
        const cbBody = body.substring(cbStart + 1, cbEnd).trim();
        // Extract gsap targets from callback
        const targets = [];
        const gsapInCb = /gsap\.\w+\(\s*'([^']+)'/g;
        let gm;
        while ((gm = gsapInCb.exec(cbBody)) !== null) {
          targets.push(gm[1]);
        }
        callbacks[cb] = targets;
      }
    }

    triggers.push({
      trigger: props.trigger || '',
      start: props.start || '',
      end: props.end || '',
      pin: props.pin || '',
      scrub: props.scrub || '',
      callbacks,
      context: findContext(js, m.index)
    });
  }
  return triggers;
}

// ─── Event-driven animations (addEventListener + GSAP) ───
function extractEventAnimations(js) {
  const events = [];
  const listenerRegex = /(?:getElementById\(\s*'([^']+)'\s*\)|querySelector\(\s*'([^']+)'\s*\))\.addEventListener\(\s*'(\w+)'/g;
  let m;
  while ((m = listenerRegex.exec(js)) !== null) {
    const element = m[1] ? `#${m[1]}` : m[2];
    const eventType = m[3];
    // Find the callback body
    const fnStart = js.indexOf('{', m.index + m[0].length);
    if (fnStart === -1) continue;
    const fnEnd = balanceBraces(js, fnStart);
    const fnBody = js.substring(fnStart + 1, fnEnd);

    // Extract GSAP calls within
    const gsapCalls = [];
    const gsapRegex = /gsap\.(to|from|fromTo|set)\(\s*(?:'([^']+)'|"([^"]+)"|(\w+))\s*,\s*\{([^}]+)\}/g;
    let gm;
    while ((gm = gsapRegex.exec(fnBody)) !== null) {
      const target = gm[2] || gm[3] || gm[4];
      gsapCalls.push({
        method: gm[1],
        target,
        props: parseJSObject(gm[5])
      });
    }

    if (gsapCalls.length > 0) {
      events.push({
        element,
        event: eventType,
        gsapCalls,
        context: findContext(js, m.index)
      });
    }
  }
  return events;
}

// ─── Lottie animations ───
function extractLottieAnimations(js) {
  const entries = [];
  const lottieRegex = /lottie\.loadAnimation\(\s*\{/g;
  let m;
  while ((m = lottieRegex.exec(js)) !== null) {
    const objStart = m.index + m[0].length - 1;
    const objEnd = balanceBraces(js, objStart);
    const body = js.substring(objStart + 1, objEnd);
    const props = parseJSObject(body);
    // Extract container ID from document.getElementById('xxx')
    const containerMatch = body.match(/container:\s*document\.getElementById\(\s*'([^']+)'\s*\)/);
    const containerId = containerMatch ? `#${containerMatch[1]}` : (props.container || '');
    entries.push({
      container: containerId,
      loop: props.loop || '',
      autoplay: props.autoplay || '',
      path: props.path || ''
    });
  }
  return entries;
}

// ─── ScrollTrigger.matchMedia (accessibility / responsive) ───
function extractMatchMedia(js) {
  const entries = [];
  const mmRegex = /ScrollTrigger\.matchMedia\(\s*\{/g;
  let m;
  while ((m = mmRegex.exec(js)) !== null) {
    const objStart = m.index + m[0].length - 1;
    const objEnd = balanceBraces(js, objStart);
    const body = js.substring(objStart + 1, objEnd);

    // Extract media queries and their gsap.set targets
    const mqRegex = /'([^']+)'\s*:\s*function/g;
    let mqm;
    while ((mqm = mqRegex.exec(body)) !== null) {
      const query = mqm[1];
      const fnStart = body.indexOf('{', mqm.index + mqm[0].length);
      const fnEnd = balanceBraces(body, fnStart);
      const fnBody = body.substring(fnStart + 1, fnEnd).trim();

      // Find gsap calls inside
      const setCalls = [];
      const setRegex = /gsap\.set\(\s*'([^']+)'\s*,\s*\{([^}]+)\}/g;
      let sm;
      while ((sm = setRegex.exec(fnBody)) !== null) {
        setCalls.push({ target: sm[1], props: parseJSObject(sm[2]) });
      }
      entries.push({ query, actions: setCalls });
    }
  }
  return entries;
}

// ─── CSS transitions ───
function extractCSSTransitions(rules) {
  const entries = [];
  for (const rule of rules) {
    if (rule.props['transition']) {
      // Parse "property duration ease, property duration ease"
      const parts = rule.props['transition'].split(',').map(p => p.trim());
      for (const part of parts) {
        const segs = part.split(/\s+/);
        entries.push({
          selector: rule.selector,
          property: segs[0] || '',
          duration: segs[1] || '',
          ease: segs[2] || ''
        });
      }
    }
  }
  return entries;
}

// ─── CSS @keyframes ───
function extractKeyframes(css) {
  const entries = [];
  const kfRegex = /@keyframes\s+(\w+)\s*\{([\s\S]*?)\}\s*\}/g;
  let m;
  while ((m = kfRegex.exec(css)) !== null) {
    entries.push({ name: m[1], body: m[2].trim() });
  }
  return entries;
}

// ─── FOUC Prevention audit ───
function extractFOUC(css, js) {
  const entries = [];
  const invisMatch = css.match(/\.invisible\s*\{([^}]+)\}/);
  if (invisMatch) {
    entries.push({ method: 'CSS class `.invisible`', props: invisMatch[1].trim() });
  }
  const setRegex = /gsap\.set\(\s*'([^']+)'\s*,\s*\{([^}]+)\}/g;
  let m;
  while ((m = setRegex.exec(js)) !== null) {
    const props = m[2].trim();
    // Exclude reduced-motion resets (clearProps/autoAlpha:1 = showing, not hiding)
    if (props.includes('clearProps') || /autoAlpha:\s*1/.test(props)) continue;
    entries.push({ method: `gsap.set('${m[1]}')`, props });
  }
  // Track selectors already covered by the .invisible rule to avoid duplicates
  const coveredSelectors = new Set();
  if (invisMatch) coveredSelectors.add('.invisible');
  for (const rule of cssRules) {
    if (rule.props['opacity'] === '0' && !rule.selector.includes(':hover') &&
        !coveredSelectors.has(rule.selector)) {
      entries.push({ method: `CSS \`${rule.selector}\``, props: `opacity: 0` });
    }
  }
  return entries;
}

// ═══════════════════════════════════════════════════════
// RUN ALL EXTRACTORS
// ═══════════════════════════════════════════════════════

const sections = extractSections(html);
const zIndexEntries = extractZIndex(cssRules);
const positionEntries = extractPositioning(cssRules);
const overflowEntries = extractOverflow(cssRules);
const scrollStack = extractScrollStack(js);
const gsapConfig = extractGSAPConfig(js);
const animConstants = extractAnimationConstants(js);
const gsapTweens = extractGSAPTweens(js);
const timelines = extractTimelines(js);
resolveTimelineLoops(timelines, js, html, animConstants);
const batches = extractBatches(js);
const forEachReveals = extractForEachReveals(js);
const standaloneTriggers = extractStandaloneTriggers(js);
const eventAnimations = extractEventAnimations(js);
const lottieAnims = extractLottieAnimations(js);
const matchMedia = extractMatchMedia(js);
const cssTransitions = extractCSSTransitions(cssRules);
const keyframes = extractKeyframes(css);
const foucEntries = extractFOUC(css, js);

// ═══════════════════════════════════════════════════════
// GENERATE MARKDOWN
// ═══════════════════════════════════════════════════════

let md = `## Layout & Animation State: Acrew Capital Clone

> **Auto-generated** by \`node generate-layout-state.js\` — do not edit manually.
> Regenerate after any CSS, HTML, JS, or animation changes.

---

### Page Sections

| Tag | Classes | Line |
|-----|---------|------|
`;
for (const s of sections) {
  md += `| \`<${s.tag}>\` | \`${s.classes}\` | ${s.line} |\n`;
}

// ─── Scroll Stack ───
md += `
### Scroll Stack

`;
for (const s of scrollStack) {
  const configStr = Object.keys(s.config).length
    ? ` (${Object.entries(s.config).map(([k,v]) => `${k}: ${v}`).join(', ')})`
    : '';
  md += `- ${s.name}${configStr}\n`;
}

// ─── GSAP Config ───
md += `
### GSAP Configuration

| Setting | Value |
|---------|-------|
`;
if (gsapConfig.defaults) {
  for (const [k, v] of Object.entries(gsapConfig.defaults)) {
    md += `| gsap.defaults.${k} | \`${v}\` |\n`;
  }
}
if (gsapConfig.lagSmoothing !== undefined) {
  md += `| gsap.ticker.lagSmoothing | \`${gsapConfig.lagSmoothing}\` |\n`;
}
if (gsapConfig.scrollTriggerConfig) {
  for (const [k, v] of Object.entries(gsapConfig.scrollTriggerConfig)) {
    md += `| ScrollTrigger.config.${k} | \`${v}\` |\n`;
  }
}

// ─── Animation Constants ───
if (animConstants.length > 0) {
  md += `
### Animation Constants

| Variable | Value |
|----------|-------|
`;
  for (const c of animConstants) {
    md += `| \`${c.name}\` | ${c.value} |\n`;
  }
}

// ─── Z-Index Registry ───
md += `
### Z-Index Registry

| Selector | Z-Index | Position |
|----------|---------|----------|
`;
for (const e of zIndexEntries) {
  md += `| \`${e.selector}\` | ${e.zIndex} | ${e.position} |\n`;
}

// ─── Position Registry ───
md += `
### Position Registry (non-static)

| Selector | Position | Top | Z-Index |
|----------|----------|-----|---------|
`;
for (const e of positionEntries) {
  md += `| \`${e.selector}\` | ${e.position} | ${e.top || '-'} | ${e.zIndex || '-'} |\n`;
}

// ─── Overflow Audit ───
md += `
### Overflow Audit

| Selector | Property | Value |
|----------|----------|-------|
`;
for (const e of overflowEntries) {
  if (e['overflow']) md += `| \`${e.selector}\` | overflow | ${e['overflow']} |\n`;
  if (e['overflow-x']) md += `| \`${e.selector}\` | overflow-x | ${e['overflow-x']} |\n`;
  if (e['overflow-y']) md += `| \`${e.selector}\` | overflow-y | ${e['overflow-y']} |\n`;
}

// ─── Lottie Animations ───
if (lottieAnims.length > 0) {
  md += `
### Lottie Animations

`;
  for (const l of lottieAnims) {
    md += `- **Container:** \`${l.container}\`  loop: ${l.loop}  autoplay: ${l.autoplay}\n`;
    if (l.path) md += `  Path: \`${l.path}\`\n`;
  }
}

// ─── GSAP Tweens ───
md += `
### GSAP Tweens (top-level)

`;

// Group by context
const tweensByContext = {};
for (const t of gsapTweens) {
  const ctx = t.context || '(ungrouped)';
  if (!tweensByContext[ctx]) tweensByContext[ctx] = [];
  tweensByContext[ctx].push(t);
}

for (const [ctx, tweens] of Object.entries(tweensByContext)) {
  md += `#### ${ctx}\n\n`;
  md += `| Method | Target | Properties | Duration | Ease | Scrub |\n`;
  md += `|--------|--------|------------|----------|------|-------|\n`;
  for (const t of tweens) {
    // Build property string
    const propKeys = Object.keys(t.props).filter(k =>
      !['duration', 'ease', 'scrollTrigger', 'onComplete', 'onStart',
       'stagger', 'toggleActions', 'overwrite', 'clearProps',
       // ScrollTrigger config keys (flattened from nested object)
       'trigger', 'start', 'end', 'scrub', 'pin', 'pinSpacing',
       'anticipatePin', 'markers', 'once', 'snap', 'pinType'].includes(k)
    );
    let propStr;
    if (t.method === 'fromTo' && t.fromProps) {
      propStr = propKeys.map(k => {
        const from = t.fromProps[k];
        const to = t.props[k];
        return from !== undefined ? `${k}: ${from}→${to}` : `${k}: ${to}`;
      }).join(', ');
    } else {
      propStr = propKeys.map(k => `${k}: ${t.props[k]}`).join(', ');
    }
    const dur = t.props.duration || '-';
    const ease = t.props.ease || '-';
    const scrub = t.scrollTrigger ? (t.scrollTrigger.scrub || '-') : '-';
    md += `| ${t.method} | \`${t.target}\` | ${propStr} | ${dur} | ${ease} | ${scrub} |\n`;
  }
  md += '\n';

  // If any have scrollTrigger, show detail
  const withST = tweens.filter(t => t.scrollTrigger);
  if (withST.length > 0) {
    md += `**ScrollTrigger detail:**\n\n`;
    for (const t of withST) {
      const st = t.scrollTrigger;
      md += `- \`${t.target}\`: trigger=\`${st.trigger || '(self)'}\` start=\`${st.start}\` end=\`${st.end || '-'}\``;
      if (st.pin) md += ` pin=${st.pin}`;
      if (st.anticipatePin) md += ` anticipatePin=${st.anticipatePin}`;
      md += ` scrub=${st.scrub}\n`;
    }
    md += '\n';
  }
}

// ─── Pinned Timelines ───
if (timelines.length > 0) {
  md += `### Pinned Timelines\n\n`;
  for (const tl of timelines) {
    md += `#### Timeline: \`${tl.varName}\`\n\n`;
    if (tl.context) md += `Context: ${tl.context}\n\n`;
    if (tl.scrollTrigger) {
      const st = tl.scrollTrigger;
      md += `| Config | Value |\n`;
      md += `|--------|-------|\n`;
      if (st.trigger) md += `| trigger | \`${st.trigger}\` |\n`;
      if (st.pin) md += `| pin | ${st.pin} |\n`;
      if (st.anticipatePin) md += `| anticipatePin | ${st.anticipatePin} |\n`;
      if (st.start) md += `| start | \`${st.start}\` |\n`;
      if (st.end) md += `| end | \`${st.end}\` |\n`;
      if (st.scrub) md += `| scrub | ${st.scrub} |\n`;
      md += '\n';
    }

    if (tl.children.length > 0) {
      md += `**Children:**\n\n`;
      md += `| # | Method | Target | Properties | Duration | Ease | Position |\n`;
      md += `|---|--------|--------|------------|----------|------|----------|\n`;
      tl.children.forEach((c, i) => {
        const propKeys = Object.keys(c.props).filter(k =>
          !['duration', 'ease'].includes(k)
        );
        const propStr = propKeys.map(k => `${k}: ${c.props[k]}`).join(', ');
        md += `| ${i + 1} | ${c.method} | \`${c.target}\` | ${propStr} | ${c.props.duration || '-'} | ${c.props.ease || '-'} | ${c.position || '(sequential)'} |\n`;
      });
      md += '\n';
    }
  }
}

// ─── Batch Reveals ───
if (batches.length > 0) {
  md += `### Batch Reveals (ScrollTrigger.batch)\n\n`;
  md += `| Selector | Start | Once | Properties | Duration | Stagger | Ease |\n`;
  md += `|----------|-------|------|------------|----------|---------|------|\n`;
  for (const b of batches) {
    const p = b.onEnterProps;
    const propKeys = Object.keys(p).filter(k =>
      !['duration', 'ease', 'stagger'].includes(k)
    );
    const propStr = propKeys.map(k => `${k}: ${p[k]}`).join(', ');
    md += `| \`${b.selector}\` | ${b.start} | ${b.once || '-'} | ${propStr} | ${p.duration || '-'} | ${p.stagger || '-'} | ${p.ease || '-'} |\n`;
  }
  md += '\n';
}

// ─── forEach Reveals ───
if (forEachReveals.length > 0) {
  md += `### forEach Reveals (gsap.utils.toArray)\n\n`;
  md += `| Selector | Method | Properties | Duration | Ease | Trigger Start | Scrub |\n`;
  md += `|----------|--------|------------|----------|------|---------------|-------|\n`;
  for (const r of forEachReveals) {
    const propKeys = Object.keys(r.props).filter(k =>
      !['duration', 'ease', 'scrollTrigger',
       'trigger', 'start', 'end', 'scrub', 'pin', 'pinSpacing',
       'anticipatePin', 'markers', 'once', 'snap', 'pinType',
       'toggleActions'].includes(k)
    );
    const propStr = propKeys.map(k => `${k}: ${r.props[k]}`).join(', ');
    const stStart = r.scrollTrigger ? r.scrollTrigger.start || '-' : '-';
    const scrub = r.scrollTrigger ? r.scrollTrigger.scrub || '-' : '-';
    md += `| \`${r.selector}\` | ${r.method} | ${propStr} | ${r.props.duration || '-'} | ${r.props.ease || '-'} | ${stStart} | ${scrub} |\n`;
  }
  md += '\n';
}

// ─── Standalone ScrollTriggers ───
if (standaloneTriggers.length > 0) {
  md += `### Standalone ScrollTriggers\n\n`;
  for (const t of standaloneTriggers) {
    md += `#### ${t.context || 'Trigger'}: \`${t.trigger}\`\n\n`;
    md += `- start: \`${t.start}\``;
    if (t.end) md += `  end: \`${t.end}\``;
    if (t.pin) md += `  pin: ${t.pin}`;
    md += '\n';
    if (Object.keys(t.callbacks).length > 0) {
      md += `- Callbacks:\n`;
      for (const [cb, targets] of Object.entries(t.callbacks)) {
        md += `  - ${cb}: → ${targets.map(t => `\`${t}\``).join(', ')}\n`;
      }
    }
    md += '\n';
  }
}

// ─── Event-Driven Animations ───
if (eventAnimations.length > 0) {
  md += `### Event-Driven Animations\n\n`;
  md += `| Element | Event | GSAP Method | Target | Properties | Duration | Ease |\n`;
  md += `|---------|-------|-------------|--------|------------|----------|------|\n`;
  for (const ev of eventAnimations) {
    for (const call of ev.gsapCalls) {
      const propKeys = Object.keys(call.props).filter(k =>
        !['duration', 'ease', 'onComplete'].includes(k)
      );
      const propStr = propKeys.map(k => `${k}: ${call.props[k]}`).join(', ');
      md += `| \`${ev.element}\` | ${ev.event} | ${call.method} | \`${call.target}\` | ${propStr} | ${call.props.duration || '-'} | ${call.props.ease || '-'} |\n`;
    }
  }
  md += '\n';
}

// ─── CSS Transitions ───
if (cssTransitions.length > 0) {
  md += `### CSS Transitions\n\n`;
  md += `| Selector | Property | Duration | Ease |\n`;
  md += `|----------|----------|----------|------|\n`;
  for (const t of cssTransitions) {
    md += `| \`${t.selector}\` | ${t.property} | ${t.duration} | ${t.ease || '-'} |\n`;
  }
  md += '\n';
}

// ─── Keyframes ───
if (keyframes.length > 0) {
  md += `### CSS @keyframes\n\n`;
  for (const kf of keyframes) {
    md += `#### \`${kf.name}\`\n\`\`\`css\n${kf.body}\n\`\`\`\n\n`;
  }
}

// ─── FOUC Prevention ───
md += `### FOUC Prevention\n\n`;
md += `| Method | Properties |\n`;
md += `|--------|------------|\n`;
for (const e of foucEntries) {
  md += `| ${e.method} | \`${e.props}\` |\n`;
}
md += '\n';

// ─── Accessibility / Reduced Motion ───
if (matchMedia.length > 0) {
  md += `### Accessibility / Reduced Motion\n\n`;
  for (const mm of matchMedia) {
    md += `#### \`${mm.query}\`\n\n`;
    if (mm.actions.length > 0) {
      md += `| Action | Target | Properties |\n`;
      md += `|--------|--------|------------|\n`;
      for (const a of mm.actions) {
        const propStr = Object.entries(a.props).map(([k,v]) => `${k}: ${v}`).join(', ');
        md += `| gsap.set | \`${a.target}\` | ${propStr} |\n`;
      }
    }
    md += '\n';
  }
}

md += `---\n*Generated: ${new Date().toISOString()}*\n`;

fs.writeFileSync(path.join(__dirname, 'LAYOUT-STATE.md'), md);
console.log('LAYOUT-STATE.md generated.');
