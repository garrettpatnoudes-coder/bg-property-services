/* ==========================================================================
   B&G Property Services — Interactive Quote Calculator, Weather & Booking
   Pure Vanilla ES6+ JavaScript • Zero Dependencies • Works on HTTP & file://
   ========================================================================== */

(function () {
  'use strict';

  /* ------------------------------------------------------------------------
     1. Default Configuration & Pricing Constants
     ------------------------------------------------------------------------ */
  const DEFAULT_CONFIG = {
    businessName: 'B&G Property Services',
    phoneDisplay: '(630) 551-8737',
    phoneRaw: '6305518737',
    email: 'bgsnowoswego@gmail.com',
    websiteUrl: 'https://bgpropertyservices.vercel.app',
    webhookUrl: '',
    manualSnowOverride: null,
    earlyBirdOpen: true,
    stripeLinks: {
      enabled: false,
      standard_1_2: '',
      standard_3_4: '',
      standard_5_6: '',
      generalPayLink: ''
    }
  };

  const OPEN_METEO_URL =
    'https://api.open-meteo.com/v1/forecast?latitude=41.6828&longitude=-88.3515&hourly=snowfall,temperature_2m&daily=snowfall_sum&timezone=America/Chicago&past_days=1&forecast_days=2&temperature_unit=fahrenheit';

  const DRIVEWAYS = {
    '1_2': {
      key: '1_2',
      tier: '1–2 Car Driveway',
      shortLabel: '1–2 Car',
      basePrice: 50,
      isOversized: false
    },
    '3_4': {
      key: '3_4',
      tier: '3–4 Car Driveway',
      shortLabel: '3–4 Car',
      basePrice: 65,
      isOversized: false
    },
    '5_6': {
      key: '5_6',
      tier: '5–6 Car Driveway',
      shortLabel: '5–6 Car',
      basePrice: 85,
      isOversized: false
    },
    oversized: {
      key: 'oversized',
      tier: 'Oversized (6+ Cars / Circular / Long Estate)',
      shortLabel: 'Oversized (6+ Cars)',
      basePrice: null,
      isOversized: true
    }
  };

  const SNOW_DEPTHS = {
    standard: {
      key: 'standard',
      label: '2"–5" Standard',
      multiplier: 1.0
    },
    heavy: {
      key: 'heavy',
      label: '6"–9" Heavy (+35%)',
      multiplier: 1.35
    },
    blizzard: {
      key: 'blizzard',
      label: '10"+ Storm (+65%)',
      multiplier: 1.65
    }
  };

  const TOWNS = {
    Oswego: 'core',
    Montgomery: 'core',
    'South Aurora': 'core',
    Yorkville: 'extended',
    Plainfield: 'extended',
    'Naperville (South/West)': 'extended',
    'Sugar Grove': 'extended',
    'Outside 10 Miles (Other Town)': 'outside'
  };

  const FEES = {
    wetSlush: 15,
    cornerLot: 15,
    plowBerm: 15,
    backPatio: 20,
    extendedTravel: 10,
    extendedWaiverThreshold: 75
  };

  /* ------------------------------------------------------------------------
     2. Pure Pricing, Weather & Stripe Helper Module (exposed on window.BGPricing)
     ------------------------------------------------------------------------ */
  function roundToNearest5(amount) {
    return Math.round(amount / 5) * 5;
  }

  function calculateQuote(inputState) {
    const s = inputState || {};
    const driveway = DRIVEWAYS[s.drivewayKey] || DRIVEWAYS['3_4'];
    const depth = SNOW_DEPTHS[s.snowDepthKey] || SNOW_DEPTHS.standard;
    const town = Object.prototype.hasOwnProperty.call(TOWNS, s.town) ? s.town : 'Oswego';
    const zone = TOWNS[town];
    const isOutsideArea = zone === 'outside';
    const isOversized = Boolean(driveway.isOversized);

    const wetSlush = Boolean(s.wetSlush);
    const cornerLot = Boolean(s.cornerLot);
    const plowBerm = Boolean(s.plowBerm);
    const backPatio = Boolean(s.backPatio);
    const skipSalt = Boolean(s.skipSalt);
    const neighborBundle = Boolean(s.neighborBundle);

    const adjustedBase = isOversized
      ? null
      : roundToNearest5(driveway.basePrice * depth.multiplier);

    const wetSlushFee = wetSlush ? FEES.wetSlush : 0;

    const addOns = [];
    let paidAddOnsTotal = 0;

    if (cornerLot) {
      addOns.push('Corner Lot (+$15)');
      paidAddOnsTotal += FEES.cornerLot;
    }
    if (plowBerm) {
      addOns.push('Heavy City Plow Berm at Apron (+$15)');
      paidAddOnsTotal += FEES.plowBerm;
    }
    if (backPatio) {
      addOns.push('Back Patio / Side Path (+$20)');
      paidAddOnsTotal += FEES.backPatio;
    }

    const saltPreference = skipSalt
      ? 'NO SALT - NEW CONCRETE'
      : 'Pet-Safe Ice Melt Included';

    const subtotal = isOversized
      ? null
      : adjustedBase + wetSlushFee + paidAddOnsTotal;

    let travelFee = 0;
    let travelFeeWaived = false;
    let waiverReason = null;
    let amountNeededForWaiver = 0;

    if (zone === 'extended' && !isOversized) {
      if (subtotal >= FEES.extendedWaiverThreshold) {
        travelFee = 0;
        travelFeeWaived = true;
        waiverReason = 'subtotal';
      } else if (neighborBundle) {
        travelFee = 0;
        travelFeeWaived = true;
        waiverReason = 'neighbor';
      } else {
        travelFee = FEES.extendedTravel;
        travelFeeWaived = false;
        waiverReason = null;
        amountNeededForWaiver = FEES.extendedWaiverThreshold - subtotal;
      }
    }

    let quotedPrice = null;
    let quotedPriceDisplay = '';

    if (isOutsideArea) {
      quotedPrice = null;
      quotedPriceDisplay = 'Outside 10-Mile Service Area';
    } else if (isOversized) {
      quotedPrice = null;
      quotedPriceDisplay = 'Free Satellite Custom Quote';
    } else {
      quotedPrice = subtotal + travelFee;
      quotedPriceDisplay = '$' + quotedPrice;
    }

    const snowCondition = depth.label + (wetSlush ? ' + Wet / Heavy Slush' : '');

    return {
      drivewayKey: driveway.key,
      drivewayTier: driveway.tier,
      drivewayShortLabel: driveway.shortLabel,
      basePrice: driveway.basePrice,
      snowDepthKey: depth.key,
      snowDepthLabel: depth.label,
      snowMultiplier: depth.multiplier,
      snowCondition,
      adjustedBase,
      wetSlush,
      wetSlushFee,
      cornerLot,
      plowBerm,
      backPatio,
      skipSalt,
      saltPreference,
      addOns,
      paidAddOnsTotal,
      subtotal,
      town,
      zone,
      isOutsideArea,
      isOversized,
      neighborBundle,
      travelFee,
      travelFeeWaived,
      waiverReason,
      amountNeededForWaiver,
      quotedPrice,
      quotedPriceDisplay
    };
  }

  function getStripeLink(config, quote) {
    if (!config || !config.stripeLinks || config.stripeLinks.enabled !== true) {
      return '';
    }
    if (!quote || quote.isOversized || quote.isOutsideArea) {
      return '';
    }

    const links = config.stripeLinks;
    const isPureStandard =
      quote.snowDepthKey === 'standard' &&
      !quote.wetSlush &&
      quote.paidAddOnsTotal === 0 &&
      quote.travelFee === 0;

    if (isPureStandard) {
      const tierMap = {
        '1_2': links.standard_1_2,
        '3_4': links.standard_3_4,
        '5_6': links.standard_5_6
      };
      const specificUrl = (tierMap[quote.drivewayKey] || '').trim();
      if (specificUrl) {
        return specificUrl;
      }
    }

    return (links.generalPayLink || '').trim();
  }

  function evaluateWeather(opts) {
    const o = opts || {};
    const override = o.manualSnowOverride;

    if (override === 'standard') {
      return {
        statusText: 'Oswego Storm Advisory — Standard 2"–5" Snow Rates Active',
        metaLabel: 'Override Active',
        barClass: 'weather-standard',
        autoDepthKey: 'standard',
        suggestWetSlush: false,
        autoEnableWetSlush: false,
        summaryForPayload: 'Manual Override: Standard 2"–5" Snow'
      };
    }
    if (override === 'heavy') {
      return {
        statusText: 'Oswego Storm Alert — Heavy 6"–9" Snow Rates Active (+35%)',
        metaLabel: 'Heavy Snow Active',
        barClass: 'weather-storm',
        autoDepthKey: 'heavy',
        suggestWetSlush: false,
        autoEnableWetSlush: false,
        summaryForPayload: 'Manual Override: Heavy 6"–9" Snow'
      };
    }
    if (override === 'blizzard') {
      return {
        statusText: 'Oswego Blizzard Alert — 10"+ Storm Rates Active (+65%)',
        metaLabel: 'Blizzard Rates Active',
        barClass: 'weather-storm',
        autoDepthKey: 'blizzard',
        suggestWetSlush: false,
        autoEnableWetSlush: false,
        summaryForPayload: 'Manual Override: 10"+ Blizzard Storm'
      };
    }
    if (override === 'wet_slush') {
      return {
        statusText: 'Oswego Storm Alert — Heavy Wet Snow / Slush Active (+$15 Wet/Slush)',
        metaLabel: 'Wet Slush Active',
        barClass: 'weather-storm',
        autoDepthKey: 'standard',
        suggestWetSlush: true,
        autoEnableWetSlush: true,
        summaryForPayload: 'Manual Override: Wet / Heavy Slush'
      };
    }

    const totalInches = typeof o.totalInches === 'number' && !Number.isNaN(o.totalInches)
      ? o.totalInches
      : 0;
    const hasTemp = typeof o.tempF === 'number' && !Number.isNaN(o.tempF);
    const roundedTemp = hasTemp ? Math.round(o.tempF) : null;

    if (totalInches < 0.5) {
      return {
        statusText: 'No Active Storm in Oswego — Showing Standard 2"–5" Rates',
        metaLabel: hasTemp ? roundedTemp + '°F • Oswego, IL' : 'Oswego, IL',
        barClass: 'weather-clear',
        autoDepthKey: 'standard',
        suggestWetSlush: false,
        autoEnableWetSlush: false,
        summaryForPayload: hasTemp
          ? 'Clear / No Active Storm (' + roundedTemp + '°F)'
          : 'No Active Storm (Standard Rates)'
      };
    }

    const roundedInches = Math.round(totalInches * 10) / 10;
    const isWet = hasTemp && roundedTemp >= 28 && roundedTemp <= 35;
    const tempPart = hasTemp ? ' • ' + roundedTemp + '°F' : '';

    let autoDepthKey = 'standard';
    let rateLabel = isWet ? 'Standard Wet Snow Active' : 'Standard Snow Rates Active';
    let barClass = isWet ? 'weather-storm' : 'weather-standard';
    let metaLabel = isWet ? 'Wet Snow Advisory' : 'Snow Forecast Active';

    if (roundedInches >= 10) {
      autoDepthKey = 'blizzard';
      rateLabel = isWet ? '10"+ Wet Storm Rates Active' : '10"+ Storm Rates Active';
      barClass = 'weather-storm';
      metaLabel = 'Storm Rates Active';
    } else if (roundedInches >= 6) {
      autoDepthKey = 'heavy';
      rateLabel = isWet ? 'Heavy Wet Snow Active' : 'Heavy Snow Rates Active';
      barClass = 'weather-storm';
      metaLabel = 'Heavy Snow Active';
    }

    const statusText =
      'Live Oswego Conditions: ' +
      roundedInches.toFixed(1) +
      '" forecast' +
      tempPart +
      ' — ' +
      rateLabel;

    return {
      statusText,
      metaLabel,
      barClass,
      autoDepthKey,
      suggestWetSlush: isWet,
      autoEnableWetSlush: isWet,
      summaryForPayload: statusText
    };
  }

  window.BGPricing = {
    DEFAULT_CONFIG,
    DRIVEWAYS,
    SNOW_DEPTHS,
    TOWNS,
    FEES,
    roundToNearest5,
    calculateQuote,
    getStripeLink,
    evaluateWeather
  };

  /* ------------------------------------------------------------------------
     3. Runtime Application State
     ------------------------------------------------------------------------ */
  let appConfig = cloneDefaultConfig();

  const state = {
    drivewayKey: '3_4',
    snowDepthKey: 'standard',
    wetSlush: false,
    wetSlushSuggested: false,
    wetSlushSuggestedTemp: null,
    cornerLot: false,
    plowBerm: false,
    backPatio: false,
    skipSalt: false,
    town: 'Oswego',
    neighborBundle: false,
    serviceWindow: 'Before-You-Get-Home (1:30 PM – 5:00 PM)',
    weatherSummary: 'No Active Storm in Oswego — Showing Standard 2"–5" Rates',
    userTouchedDepth: false,
    userTouchedSlush: false,
    isConfirmed: false
  };

  function cloneDefaultConfig() {
    return {
      ...DEFAULT_CONFIG,
      stripeLinks: { ...DEFAULT_CONFIG.stripeLinks }
    };
  }

  function sanitizePhoneRaw(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    return digits || DEFAULT_CONFIG.phoneRaw;
  }

  function generateJobId() {
    const num = Math.floor(1000 + Math.random() * 9000);
    return 'BG-' + num;
  }

  /* ------------------------------------------------------------------------
     4. Config Loading & Dynamic DOM Binding
     ------------------------------------------------------------------------ */
  async function loadConfig() {
    try {
      const response = await fetch('./config.json', { cache: 'no-store' });
      if (!response.ok) {
        throw new Error('HTTP ' + response.status);
      }
      const loaded = await response.json();
      if (loaded && typeof loaded === 'object') {
        appConfig = {
          ...cloneDefaultConfig(),
          ...loaded,
          stripeLinks: {
            ...DEFAULT_CONFIG.stripeLinks,
            ...(loaded.stripeLinks && typeof loaded.stripeLinks === 'object'
              ? loaded.stripeLinks
              : {})
          }
        };
      }
    } catch (_err) {
      appConfig = cloneDefaultConfig();
    }

    applyConfigToDOM(appConfig);
  }

  function applyConfigToDOM(cfg) {
    const phoneRaw = sanitizePhoneRaw(cfg.phoneRaw);
    const phoneDisplay = cfg.phoneDisplay || DEFAULT_CONFIG.phoneDisplay;
    const email = cfg.email || DEFAULT_CONFIG.email;
    const businessName = cfg.businessName || DEFAULT_CONFIG.businessName;

    document.querySelectorAll('[data-config-phone]').forEach((el) => {
      el.textContent = phoneDisplay;
    });

    document.querySelectorAll('[data-config-sms]').forEach((el) => {
      el.setAttribute('href', 'sms:' + phoneRaw);
    });

    document.querySelectorAll('[data-config-tel]').forEach((el) => {
      el.setAttribute('href', 'tel:' + phoneRaw);
    });

    document.querySelectorAll('[data-config-email]').forEach((el) => {
      el.setAttribute('href', 'mailto:' + email);
      el.textContent = email;
    });

    document.querySelectorAll('[data-config-name]').forEach((el) => {
      el.textContent = businessName;
    });

    const springLink = document.getElementById('spring-list-link');
    if (springLink) {
      const springMsg =
        'Hi Garrett & Braden, please add me to the April 2027 Spring Cleanup & Lawn Care priority list.';
      springLink.setAttribute('href', 'sms:' + phoneRaw + '?&body=' + encodeURIComponent(springMsg));
    }

    // Apply Early-Bird Open / Closed setting
    const earlyBirdInput = document.getElementById('window-early-bird');
    const earlyBirdCard = document.getElementById('window-early-bird-card');
    const earlyBirdBadge = document.getElementById('early-bird-badge');
    const earlyBirdDesc = document.getElementById('early-bird-desc');
    const beforeHomeInput = document.getElementById('window-before-home');

    if (earlyBirdInput && earlyBirdCard) {
      if (cfg.earlyBirdOpen === false) {
        earlyBirdInput.disabled = true;
        earlyBirdCard.classList.add('is-disabled');
        if (earlyBirdBadge) {
          earlyBirdBadge.textContent = 'Full / Next Storm Only';
          earlyBirdBadge.className = 'tag tag-slate';
        }
        if (earlyBirdDesc) {
          earlyBirdDesc.textContent =
            'Currently full — select Before-You-Get-Home or Next Upcoming Storm';
        }
        if (earlyBirdInput.checked && beforeHomeInput) {
          earlyBirdInput.checked = false;
          beforeHomeInput.checked = true;
          state.serviceWindow = beforeHomeInput.value;
          syncWindowCards();
        }
      } else {
        earlyBirdInput.disabled = false;
        earlyBirdCard.classList.remove('is-disabled');
        if (earlyBirdBadge) {
          earlyBirdBadge.textContent = 'Limited Availability';
          earlyBirdBadge.className = 'tag tag-amber';
        }
        if (earlyBirdDesc) {
          earlyBirdDesc.textContent = 'Weekend & Winter Break priority';
        }
      }
    }
  }

  /* ------------------------------------------------------------------------
     5. Live Oswego Weather (Open-Meteo + Manual Override)
     ------------------------------------------------------------------------ */
  function getChicagoCurrentHourKey() {
    try {
      const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Chicago',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        hour12: false
      });
      const parts = {};
      formatter.formatToParts(new Date()).forEach((p) => {
        parts[p.type] = p.value;
      });
      const hour = parts.hour === '24' ? '00' : parts.hour;
      return parts.year + '-' + parts.month + '-' + parts.day + 'T' + hour + ':00';
    } catch (_err) {
      return null;
    }
  }

  function applyWeatherEvaluation(evalResult, tempF) {
    const bar = document.getElementById('weather-status-bar');
    const textEl = document.getElementById('weather-status-text');
    const metaEl = document.getElementById('weather-status-meta');

    if (bar) {
      bar.classList.remove('weather-clear', 'weather-standard', 'weather-storm');
      bar.classList.add(evalResult.barClass);
    }
    if (textEl) {
      textEl.textContent = evalResult.statusText;
    }
    if (metaEl) {
      metaEl.textContent = evalResult.metaLabel;
    }

    state.weatherSummary = evalResult.summaryForPayload;
    state.wetSlushSuggested = Boolean(evalResult.suggestWetSlush);
    state.wetSlushSuggestedTemp = typeof tempF === 'number' && !Number.isNaN(tempF)
      ? Math.round(tempF)
      : null;

    state.snowDepthKey = evalResult.autoDepthKey || 'standard';
    state.wetSlush = Boolean(evalResult.autoEnableWetSlush);

    updateUI();
  }

  async function initWeather() {
    if (appConfig.manualSnowOverride) {
      const overrideEval = evaluateWeather({
        manualSnowOverride: appConfig.manualSnowOverride
      });
      applyWeatherEvaluation(overrideEval, null);
      return;
    }

    let controller = null;
    let timeoutId = null;

    try {
      const fetchOpts = { cache: 'no-store' };
      if (typeof AbortController !== 'undefined') {
        controller = new AbortController();
        fetchOpts.signal = controller.signal;
        timeoutId = setTimeout(() => controller.abort(), 6000);
      }

      const response = await fetch(OPEN_METEO_URL, fetchOpts);
      if (timeoutId) clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error('Weather API HTTP ' + response.status);
      }

      const data = await response.json();
      const times = data && data.hourly && Array.isArray(data.hourly.time) ? data.hourly.time : [];
      const snowArr = data && data.hourly && Array.isArray(data.hourly.snowfall) ? data.hourly.snowfall : [];
      const tempArr = data && data.hourly && Array.isArray(data.hourly.temperature_2m) ? data.hourly.temperature_2m : [];

      if (times.length === 0 || snowArr.length === 0) {
        throw new Error('Empty weather hourly arrays');
      }

      const currentHourKey = getChicagoCurrentHourKey();
      let nowIdx = currentHourKey ? times.indexOf(currentHourKey) : -1;
      if (nowIdx === -1) {
        nowIdx = Math.min(Math.max(24, Math.floor(times.length / 2)), times.length - 1);
      }

      const startIdx = Math.max(0, nowIdx - 24);
      const endIdx = Math.min(times.length - 1, nowIdx + 23);

      let totalSnowCm = 0;
      for (let i = startIdx; i <= endIdx; i++) {
        const val = Number(snowArr[i]);
        if (!Number.isNaN(val) && val > 0) {
          totalSnowCm += val;
        }
      }

      const totalInches = totalSnowCm / 2.54;
      const currentTempF = tempArr[nowIdx] !== undefined ? Number(tempArr[nowIdx]) : null;

      const evalResult = evaluateWeather({
        totalInches,
        tempF: currentTempF,
        manualSnowOverride: null
      });

      applyWeatherEvaluation(evalResult, currentTempF);
    } catch (_err) {
      if (timeoutId) clearTimeout(timeoutId);
      const fallbackEval = evaluateWeather({
        totalInches: 0,
        tempF: null,
        manualSnowOverride: null
      });
      applyWeatherEvaluation(fallbackEval, null);
    }
  }

  /* ------------------------------------------------------------------------
     6. UI Synchronization & Rendering
     ------------------------------------------------------------------------ */
  function createSummaryLine(label, valueText, extraClass, badgeText) {
    const li = document.createElement('li');
    li.className = 'summary-line';

    const labelSpan = document.createElement('span');
    labelSpan.className = 'summary-line-label';
    labelSpan.textContent = label;

    const valSpan = document.createElement('span');
    valSpan.className = 'summary-line-val';

    if (badgeText) {
      const badge = document.createElement('span');
      badge.className = 'tag tag-success';
      badge.textContent = badgeText;
      valSpan.appendChild(badge);
    }

    const textNode = document.createElement('span');
    if (extraClass) {
      textNode.className = extraClass;
    }
    textNode.textContent = valueText;
    valSpan.appendChild(textNode);

    li.appendChild(labelSpan);
    li.appendChild(valSpan);
    return li;
  }

  function syncCardVisualStates(quote) {
    // Step 1 driveway cards
    document.querySelectorAll('.driveway-card').forEach((card) => {
      const input = card.querySelector('input[type="radio"]');
      card.classList.toggle('is-selected', Boolean(input && input.checked));
    });

    // Step 2 read-only automatic Oswego conditions panel
    const autoDepthBadge = document.getElementById('auto-depth-badge');
    const autoDepthDesc = document.getElementById('auto-depth-desc');
    const autoSlushBadge = document.getElementById('auto-slush-badge');
    const autoSlushDesc = document.getElementById('auto-slush-desc');

    if (autoDepthBadge) {
      autoDepthBadge.textContent = quote.snowDepthLabel;
      const depthRow = autoDepthBadge.closest('.auto-condition-row');
      if (depthRow) {
        depthRow.classList.toggle('is-storm-active', quote.snowDepthKey !== 'standard');
      }
    }
    if (autoDepthDesc) {
      if (quote.snowDepthKey === 'blizzard') {
        autoDepthDesc.textContent = 'Major 10"+ winter storm (+65% for deep snow clearing)';
      } else if (quote.snowDepthKey === 'heavy') {
        autoDepthDesc.textContent = 'Heavy 6"–9" snowfall (+35% for deeper clearing)';
      } else {
        autoDepthDesc.textContent = 'Standard 2"–5" snowfall — base all-inclusive rate';
      }
    }

    if (autoSlushBadge) {
      autoSlushBadge.textContent = quote.wetSlush ? 'Wet / Heavy (+$15)' : 'Normal Snow';
      const slushRow = autoSlushBadge.closest('.auto-condition-row');
      if (slushRow) {
        slushRow.classList.toggle('is-slush-active', quote.wetSlush);
      }
    }
    if (autoSlushDesc) {
      if (quote.wetSlush) {
        autoSlushDesc.textContent =
          state.wetSlushSuggestedTemp !== null
            ? 'Heavy wet snow around ' + state.wetSlushSuggestedTemp + '°F (+$15 for extra clearing time)'
            : 'Heavy wet snow active (+$15 for extra clearing time)';
      } else {
        autoSlushDesc.textContent = 'Light/normal snow — no extra heavy-slush fee';
      }
    }

    // Standard checkbox rows
    const cornerRow = document.querySelector('label[for="addon-corner-lot"]');
    if (cornerRow) cornerRow.classList.toggle('is-checked', state.cornerLot);

    const bermRow = document.querySelector('label[for="addon-plow-berm"]');
    if (bermRow) bermRow.classList.toggle('is-checked', state.plowBerm);

    const patioRow = document.querySelector('label[for="addon-back-patio"]');
    if (patioRow) patioRow.classList.toggle('is-checked', state.backPatio);

    // Skip Salt — New Concrete highlight
    const skipSaltLabel = document.getElementById('skip-salt-label');
    const skipSaltBadge = document.getElementById('skip-salt-badge');
    if (skipSaltLabel) {
      skipSaltLabel.classList.toggle('is-checked-nosalt', state.skipSalt);
    }
    if (skipSaltBadge) {
      skipSaltBadge.classList.toggle('hidden', !state.skipSalt);
    }

    // Neighbor bundle highlight when Extended Zone selected
    const neighborLabel = document.getElementById('neighbor-bundle-label');
    const neighborBadge = document.getElementById('neighbor-waiver-badge');
    const neighborHelp = document.getElementById('neighbor-help-text');
    const showExtendedHighlight = quote.zone === 'extended' && !quote.isOversized;

    if (neighborLabel) {
      neighborLabel.classList.toggle('is-checked', state.neighborBundle);
      neighborLabel.classList.toggle(
        'is-highlighted-waiver',
        showExtendedHighlight && !quote.travelFeeWaived && !state.neighborBundle
      );
    }
    if (neighborBadge) {
      neighborBadge.classList.toggle('hidden', !showExtendedHighlight);
      if (quote.waiverReason === 'neighbor') {
        neighborBadge.textContent = '$10 Travel Fee Waived!';
      } else if (quote.waiverReason === 'subtotal') {
        neighborBadge.textContent = 'Already Waived ($75+)';
      } else {
        neighborBadge.textContent = 'Waives $10 Travel Fee';
      }
    }
    if (neighborHelp) {
      if (quote.zone === 'extended' && !quote.travelFeeWaived && !quote.isOversized) {
        neighborHelp.textContent =
          'Check this box if a neighbor is booking too — instantly waives the $10 ' + quote.town + ' travel fee.';
      } else {
        neighborHelp.textContent =
          'Auto-waives the $10 Extended Zone travel fee for Yorkville, Plainfield, Naperville & Sugar Grove.';
      }
    }

    // Outside 10-mile notice under Step 3
    const outsideNotice = document.getElementById('outside-area-notice');
    if (outsideNotice) {
      outsideNotice.classList.toggle('hidden', !quote.isOutsideArea);
    }
  }

  function syncWindowCards() {
    document.querySelectorAll('.window-card').forEach((card) => {
      const input = card.querySelector('input[type="radio"]');
      card.classList.toggle('is-selected', Boolean(input && input.checked && !input.disabled));
    });
  }

  function renderSummaryCard(quote) {
    const zoneLabel = document.getElementById('summary-zone-label');
    const standardView = document.getElementById('summary-standard-view');
    const oversizedView = document.getElementById('summary-oversized-view');
    const outsideView = document.getElementById('summary-outside-view');
    const lineList = document.getElementById('summary-line-items');
    const oversizedList = document.getElementById('summary-oversized-details');
    const waiverHint = document.getElementById('summary-waiver-hint');
    const totalPriceEl = document.getElementById('summary-total-price');
    const ctaBtn = document.getElementById('summary-cta-btn');
    const outsideSmsBtn = document.getElementById('summary-outside-sms-btn');

    if (zoneLabel) {
      if (quote.zone === 'core') {
        zoneLabel.textContent = quote.town + ' • Core Zone';
      } else if (quote.zone === 'extended') {
        zoneLabel.textContent = quote.town + ' • Extended Zone';
      } else {
        zoneLabel.textContent = 'Outside 10-Mile Area';
      }
    }

    // Toggle exact summary mode
    if (standardView) standardView.classList.toggle('hidden', quote.isOversized || quote.isOutsideArea);
    if (oversizedView) oversizedView.classList.toggle('hidden', !quote.isOversized || quote.isOutsideArea);
    if (outsideView) outsideView.classList.toggle('hidden', !quote.isOutsideArea);

    if (ctaBtn) ctaBtn.classList.toggle('hidden', quote.isOutsideArea);
    if (outsideSmsBtn) outsideSmsBtn.classList.toggle('hidden', !quote.isOutsideArea);

    if (quote.isOutsideArea) {
      return;
    }

    if (quote.isOversized) {
      if (oversizedList) {
        oversizedList.innerHTML = '';
        oversizedList.appendChild(createSummaryLine('Driveway Size', quote.drivewayShortLabel));
        oversizedList.appendChild(createSummaryLine('Snow Conditions', quote.snowCondition));
        if (quote.addOns.length > 0) {
          oversizedList.appendChild(createSummaryLine('Add-Ons', quote.addOns.join(', ')));
        }
        oversizedList.appendChild(
          createSummaryLine(
            'Ice Melt',
            quote.skipSalt ? 'Skipped — New Concrete' : 'Pet-Safe Included',
            quote.skipSalt ? 'summary-line-nosalt' : 'summary-line-included'
          )
        );
        oversizedList.appendChild(createSummaryLine('Town', quote.town));
      }
      if (ctaBtn) {
        ctaBtn.textContent = 'Request Free Satellite Quote';
      }
      return;
    }

    // Standard itemized view
    if (lineList) {
      lineList.innerHTML = '';
      lineList.appendChild(
        createSummaryLine(
          quote.drivewayTier + ' (' + quote.snowDepthLabel + ')',
          '$' + quote.adjustedBase
        )
      );

      if (quote.wetSlush) {
        lineList.appendChild(createSummaryLine('Wet / Heavy Slush', '+$15'));
      }
      if (quote.cornerLot) {
        lineList.appendChild(createSummaryLine('Corner Lot (Wrap-Around Sidewalk)', '+$15'));
      }
      if (quote.plowBerm) {
        lineList.appendChild(createSummaryLine('Heavy City Plow Berm at Apron', '+$15'));
      }
      if (quote.backPatio) {
        lineList.appendChild(createSummaryLine('Back Patio / Side Path', '+$20'));
      }

      // Salt preference line
      lineList.appendChild(
        createSummaryLine(
          'Pet-Safe Ice Melt',
          quote.skipSalt ? 'Skipped — New Concrete' : 'Included',
          quote.skipSalt ? 'summary-line-nosalt' : 'summary-line-included'
        )
      );

      // Travel fee line
      if (quote.zone === 'core') {
        lineList.appendChild(createSummaryLine('Travel Fee (' + quote.town + ')', '$0'));
      } else if (quote.zone === 'extended') {
        if (quote.travelFeeWaived) {
          lineList.appendChild(
            createSummaryLine('Travel Fee (' + quote.town + ')', '$0', 'summary-line-included', 'Waived!')
          );
        } else {
          lineList.appendChild(createSummaryLine('Travel Fee (' + quote.town + ')', '+$10'));
        }
      }
    }

    if (waiverHint) {
      if (quote.zone === 'extended' && !quote.travelFeeWaived && quote.amountNeededForWaiver > 0) {
        waiverHint.classList.remove('hidden');
        waiverHint.textContent =
          'Tip: Extended Zone ($10) is auto-waived at $75+ (add $' +
          quote.amountNeededForWaiver +
          ') or check "Booking with a neighbor" to waive it now.';
      } else {
        waiverHint.classList.add('hidden');
      }
    }

    if (totalPriceEl) {
      totalPriceEl.textContent = '$' + quote.quotedPrice;
    }

    const subnoteEl = document.getElementById('summary-subnote');
    if (subnoteEl) {
      subnoteEl.textContent = quote.skipSalt
        ? 'Includes walkway & sidewalk (ice melt skipped for new concrete). Pay after photo proof.'
        : 'Includes walkway, sidewalk & pet-safe salt. Pay after photo proof.';
    }

    if (ctaBtn) {
      ctaBtn.textContent = 'Lock In This Price';
    }
  }

  function renderBookingSync(quote) {
    // Synced banner above form
    const summaryTextEl = document.getElementById('booking-quote-summary-text');
    const metaTextEl = document.getElementById('booking-quote-meta-text');
    const priceEl = document.getElementById('booking-quote-price');
    const submitBtn = document.getElementById('booking-submit-btn');
    const outsideAlert = document.getElementById('booking-outside-alert');
    const outsideSmsBtn = document.getElementById('booking-outside-sms-btn');

    if (summaryTextEl) {
      summaryTextEl.textContent =
        quote.drivewayTier + ' • ' + quote.snowCondition + ' • ' + quote.town;
    }

    if (metaTextEl) {
      const parts = [];
      if (quote.skipSalt) {
        parts.push('NO SALT — NEW CONCRETE');
      } else {
        parts.push('Pet-Safe Ice Melt Included');
      }
      if (quote.addOns.length > 0) {
        parts.push('Add-Ons: ' + quote.addOns.join(', '));
      }
      if (quote.zone === 'extended' && !quote.isOversized) {
        parts.push(quote.travelFeeWaived ? 'Extended Travel Fee Waived' : 'Includes $10 Extended Travel Fee');
      }
      metaTextEl.textContent = parts.join(' • ');
      metaTextEl.classList.toggle('is-nosalt', quote.skipSalt);
    }

    if (priceEl) {
      if (quote.isOutsideArea) {
        priceEl.textContent = 'Outside 10 Mi';
        priceEl.classList.add('is-custom');
      } else if (quote.isOversized) {
        priceEl.textContent = 'Free Satellite Quote';
        priceEl.classList.add('is-custom');
      } else {
        priceEl.textContent = '$' + quote.quotedPrice;
        priceEl.classList.remove('is-custom');
      }
    }

    if (outsideAlert) {
      outsideAlert.classList.toggle('hidden', !quote.isOutsideArea);
    }
    if (submitBtn) {
      submitBtn.classList.toggle('hidden', quote.isOutsideArea);
      if (quote.isOversized) {
        submitBtn.textContent = 'Request Free Satellite Quote';
      } else {
        submitBtn.textContent = 'Lock In This Price — $' + quote.quotedPrice;
      }
    }
    if (outsideSmsBtn) {
      outsideSmsBtn.classList.toggle('hidden', !quote.isOutsideArea);
    }

    // Hidden form fields
    setHidden('hidden-driveway-key', quote.drivewayKey);
    setHidden('hidden-driveway-tier', quote.drivewayTier);
    setHidden('hidden-snow-depth-key', quote.snowDepthKey);
    setHidden('hidden-snow-condition', quote.snowCondition);
    setHidden('hidden-wet-slush', String(quote.wetSlush));
    setHidden('hidden-skip-salt', String(quote.skipSalt));
    setHidden('hidden-salt-preference', quote.saltPreference);
    setHidden('hidden-addons', quote.addOns.join(', '));
    setHidden('hidden-neighbor-bundle', String(quote.neighborBundle));
    setHidden('hidden-zone', quote.zone);
    setHidden('hidden-quoted-price', quote.quotedPrice === null ? '' : String(quote.quotedPrice));
    setHidden('hidden-quoted-price-display', quote.quotedPriceDisplay);
    setHidden('hidden-travel-fee', String(quote.travelFee));
    setHidden('hidden-travel-fee-waived', String(quote.travelFeeWaived));
    setHidden('hidden-weather-summary', state.weatherSummary);
  }

  function renderMobileStickyBar(quote) {
    const labelEl = document.getElementById('mobile-sticky-label');
    const priceEl = document.getElementById('mobile-sticky-price');
    const ctaEl = document.getElementById('mobile-sticky-cta');

    if (!labelEl || !priceEl || !ctaEl) return;

    if (quote.isOutsideArea) {
      labelEl.textContent = 'Outside 10 Miles';
      priceEl.textContent = 'Text for Multi-Driveway';
      ctaEl.textContent = 'Text Us';
    } else if (quote.isOversized) {
      labelEl.textContent = 'Oversized Driveway';
      priceEl.textContent = 'Free Satellite Quote';
      ctaEl.textContent = 'Request Quote';
    } else {
      labelEl.textContent = quote.drivewayShortLabel + ' • All-Inclusive';
      priceEl.textContent = '$' + quote.quotedPrice;
      ctaEl.textContent = 'Lock In Price';
    }
  }

  function setHidden(id, val) {
    const el = document.getElementById(id);
    if (el) el.value = val;
  }

  function updateUI() {
    const quote = calculateQuote(state);
    syncCardVisualStates(quote);
    renderSummaryCard(quote);
    renderBookingSync(quote);
    renderMobileStickyBar(quote);
  }

  /* ------------------------------------------------------------------------
     7. Booking Form Submission, Webhook POST & Confirmation Screen
     ------------------------------------------------------------------------ */
  function buildSmsBody(jobId, payload) {
    const lines = [
      (payload.isOversized ? 'B&G Satellite Quote Request' : 'B&G Snow Clearing Booking') +
        ' (' + jobId + ')',
      'Name: ' + payload.customerName,
      'Phone: ' + payload.phone,
      'Address: ' + payload.address + ', ' + payload.town,
      'Driveway: ' + payload.drivewayTier,
      'Conditions: ' + payload.snowCondition,
      'Salt: ' + payload.saltPreference
    ];

    if (payload.addOns && payload.addOns.length > 0) {
      lines.push('Add-Ons: ' + payload.addOns.join(', '));
    }
    if (payload.neighborBundle) {
      lines.push('Neighbor Bundle: Yes (Extended Travel Fee Waiver)');
    }
    lines.push('Window: ' + payload.serviceWindow);
    lines.push('Quote: ' + payload.quotedPriceDisplay);
    if (payload.notes) {
      lines.push('Notes: ' + payload.notes);
    }

    return lines.join('\n');
  }

  function createConfirmRow(label, value) {
    const wrap = document.createElement('div');
    wrap.className = 'confirm-detail-row';

    const dt = document.createElement('dt');
    dt.textContent = label;

    const dd = document.createElement('dd');
    dd.textContent = value;

    wrap.appendChild(dt);
    wrap.appendChild(dd);
    return wrap;
  }

  function showConfirmationScreen(jobId, payload, quote, webhookSucceeded) {
    const formEl = document.getElementById('booking-form');
    const confirmCard = document.getElementById('booking-confirmation');
    const jobIdEl = document.getElementById('confirm-job-id');
    const titleEl = document.getElementById('confirm-title');
    const messageEl = document.getElementById('confirm-message');
    const noSaltBanner = document.getElementById('confirm-nosalt-banner');
    const summaryList = document.getElementById('confirm-summary-list');
    const smsBtn = document.getElementById('confirm-sms-btn');
    const payBtn = document.getElementById('confirm-pay-btn');

    if (jobIdEl) jobIdEl.textContent = jobId;

    if (titleEl) {
      titleEl.textContent = payload.isOversized
        ? 'Satellite Quote Request Ready'
        : webhookSucceeded
          ? 'Booking Confirmed'
          : 'Booking Summary Ready';
    }

    if (messageEl) {
      if (webhookSucceeded) {
        messageEl.textContent = payload.isOversized
          ? 'We received your address and are pulling satellite imagery now. Expect a text at ' +
            payload.phone +
            ' within 10 minutes with your exact all-inclusive price.'
          : 'You are on our Oswego dispatch list! We will text ' +
            payload.phone +
            ' with an arrival heads-up and send bare-pavement photo proof when finished.';
      } else {
        messageEl.textContent = payload.isOversized
          ? 'Tap the button below to text your pre-filled address straight to Garrett & Braden so we can pull satellite imagery and reply with your exact all-inclusive price within 10 minutes.'
          : 'Tap the button below to text your pre-filled booking summary straight to Garrett & Braden at ' +
            appConfig.phoneDisplay +
            ' to immediately lock in your spot on the dispatch route.';
      }
    }

    if (noSaltBanner) {
      noSaltBanner.classList.toggle('hidden', !payload.skipSalt);
    }

    if (summaryList) {
      summaryList.innerHTML = '';
      summaryList.appendChild(createConfirmRow('Customer', payload.customerName + ' • ' + payload.phone));
      summaryList.appendChild(createConfirmRow('Property Address', payload.address + ', ' + payload.town));
      summaryList.appendChild(createConfirmRow('Driveway', payload.drivewayTier));
      summaryList.appendChild(createConfirmRow('Snow Conditions', payload.snowCondition));
      summaryList.appendChild(createConfirmRow('Salt Preference', payload.saltPreference));
      if (payload.addOns.length > 0) {
        summaryList.appendChild(createConfirmRow('Add-Ons', payload.addOns.join(', ')));
      }
      if (payload.zone === 'extended' && !payload.isOversized) {
        summaryList.appendChild(
          createConfirmRow(
            'Extended Travel Fee',
            payload.travelFeeWaived ? '$0 (Waived)' : '+$' + payload.travelFee
          )
        );
      }
      summaryList.appendChild(createConfirmRow('Service Window', payload.serviceWindow));
      summaryList.appendChild(createConfirmRow('Quoted Price', payload.quotedPriceDisplay));
      if (payload.notes) {
        summaryList.appendChild(createConfirmRow('Special Notes', payload.notes));
      }
    }

    if (smsBtn) {
      const phoneRaw = sanitizePhoneRaw(appConfig.phoneRaw);
      const smsBody = buildSmsBody(jobId, payload);
      smsBtn.setAttribute('href', 'sms:' + phoneRaw + '?&body=' + encodeURIComponent(smsBody));
      smsBtn.className = webhookSucceeded
        ? 'btn btn-secondary btn-lg btn-full'
        : 'btn btn-primary btn-lg btn-full';
      const span = smsBtn.querySelector('span');
      if (span) {
        span.textContent = webhookSucceeded
          ? 'Copy / Send Booking Details via Text'
          : 'Send This Booking via Text';
      }
    }

    if (payBtn) {
      const stripeUrl = getStripeLink(appConfig, quote);
      if (stripeUrl) {
        payBtn.setAttribute('href', stripeUrl);
        payBtn.classList.remove('hidden');
      } else {
        payBtn.classList.add('hidden');
        payBtn.setAttribute('href', '#');
      }
    }

    state.isConfirmed = true;
    const mobileBar = document.getElementById('mobile-sticky-bar');
    if (mobileBar) mobileBar.classList.remove('is-visible');

    if (formEl) formEl.classList.add('hidden');
    if (confirmCard) {
      confirmCard.classList.remove('hidden');
      confirmCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  async function handleBookingSubmit(event) {
    event.preventDefault();

    const errorBox = document.getElementById('booking-error');
    const nameInput = document.getElementById('book-name');
    const phoneInput = document.getElementById('book-phone');
    const addressInput = document.getElementById('book-address');
    const notesInput = document.getElementById('book-notes');
    const submitBtn = document.getElementById('booking-submit-btn');

    if (errorBox) {
      errorBox.classList.add('hidden');
      errorBox.textContent = '';
    }

    const quote = calculateQuote(state);

    if (quote.isOutsideArea) {
      showFormError(
        'We currently dispatch within 10 miles of Oswego, IL. Please text ' +
          appConfig.phoneDisplay +
          ' for multi-driveway requests.'
      );
      return;
    }

    const customerName = nameInput ? nameInput.value.trim() : '';
    const phone = phoneInput ? phoneInput.value.trim() : '';
    const address = addressInput ? addressInput.value.trim() : '';
    const notes = notesInput ? notesInput.value.trim() : '';

    if (!customerName) {
      showFormError('Please enter your full name.');
      if (nameInput) nameInput.focus();
      return;
    }

    const phoneDigits = phone.replace(/\D/g, '');
    if (phoneDigits.length < 7) {
      showFormError('Please enter a valid mobile phone number so we can text your ETA and photo proof.');
      if (phoneInput) phoneInput.focus();
      return;
    }

    if (!address) {
      showFormError('Please enter your street address.');
      if (addressInput) addressInput.focus();
      return;
    }

    const selectedWindowInput = document.querySelector('input[name="serviceWindow"]:checked');
    const serviceWindow = selectedWindowInput
      ? selectedWindowInput.value
      : 'Before-You-Get-Home (1:30 PM – 5:00 PM)';
    state.serviceWindow = serviceWindow;

    const payload = {
      customerName,
      phone,
      address,
      town: quote.town,
      zone: quote.zone,
      drivewayTier: quote.drivewayTier,
      drivewayKey: quote.drivewayKey,
      isOversized: quote.isOversized,
      snowCondition: quote.snowCondition,
      snowDepthKey: quote.snowDepthKey,
      wetSlush: quote.wetSlush,
      skipSalt: quote.skipSalt,
      saltPreference: quote.saltPreference,
      addOns: quote.addOns,
      neighborBundle: quote.neighborBundle,
      serviceWindow,
      quotedPrice: quote.quotedPrice,
      quotedPriceDisplay: quote.quotedPriceDisplay,
      travelFee: quote.travelFee,
      travelFeeWaived: quote.travelFeeWaived,
      weatherSummary: state.weatherSummary,
      notes
    };

    let jobId = generateJobId();
    let webhookSucceeded = false;
    const webhookUrl = (appConfig.webhookUrl || '').trim();

    if (webhookUrl) {
      const originalBtnText = submitBtn ? submitBtn.textContent : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Submitting Your Request…';
      }

      try {
        const res = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(payload)
        });

        if (res.ok) {
          webhookSucceeded = true;
          try {
            const json = await res.json();
            if (json && json.jobId) {
              jobId = String(json.jobId);
            }
            if (json && json.ok === false) {
              webhookSucceeded = false;
            }
          } catch (_parseErr) {
            // Some Apps Script deployments return opaque or non-JSON responses after redirect
            webhookSucceeded = true;
          }
        }
      } catch (_netErr) {
        // Network error — fall back cleanly to pre-filled SMS button so zero leads are lost
        webhookSucceeded = false;
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = originalBtnText;
        }
      }
    }

    showConfirmationScreen(jobId, payload, quote, webhookSucceeded);
  }

  function showFormError(msg) {
    const errorBox = document.getElementById('booking-error');
    if (errorBox) {
      errorBox.textContent = msg;
      errorBox.classList.remove('hidden');
    }
  }

  function resetForAnotherBooking() {
    const formEl = document.getElementById('booking-form');
    const confirmCard = document.getElementById('booking-confirmation');
    const errorBox = document.getElementById('booking-error');

    ['book-name', 'book-phone', 'book-address', 'book-notes'].forEach((id) => {
      const input = document.getElementById(id);
      if (input) input.value = '';
    });

    if (errorBox) {
      errorBox.classList.add('hidden');
      errorBox.textContent = '';
    }

    state.isConfirmed = false;
    if (confirmCard) confirmCard.classList.add('hidden');
    if (formEl) formEl.classList.remove('hidden');

    const quoteSection = document.getElementById('quote');
    if (quoteSection) {
      quoteSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /* ------------------------------------------------------------------------
     8. Event Listeners, FAQ Accordion & Mobile Sticky Observer
     ------------------------------------------------------------------------ */
  function jumpToBooking() {
    const quote = calculateQuote(state);
    if (quote.isOutsideArea) {
      window.location.href = 'sms:' + sanitizePhoneRaw(appConfig.phoneRaw);
      return;
    }

    if (state.isConfirmed) {
      resetForAnotherBooking();
    }

    const bookSection = document.getElementById('book');
    const nameInput = document.getElementById('book-name');
    if (bookSection) {
      bookSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (nameInput) {
      setTimeout(() => {
        try {
          nameInput.focus({ preventScroll: true });
        } catch (_e) {
          nameInput.focus();
        }
      }, 380);
    }
  }

  function syncTownSelects(newTown) {
    state.town = newTown;
    const calcTown = document.getElementById('calc-town-select');
    const bookTown = document.getElementById('book-town-select');
    if (calcTown && calcTown.value !== newTown) calcTown.value = newTown;
    if (bookTown && bookTown.value !== newTown) bookTown.value = newTown;
    updateUI();
  }

  function bindEvents() {
    // Driveway size radio buttons
    document.querySelectorAll('input[name="drivewaySize"]').forEach((radio) => {
      radio.addEventListener('change', (e) => {
        state.drivewayKey = e.target.value;
        updateUI();
      });
    });

    // Property add-on checkboxes
    const cornerCb = document.getElementById('addon-corner-lot');
    if (cornerCb) {
      cornerCb.addEventListener('change', (e) => {
        state.cornerLot = e.target.checked;
        updateUI();
      });
    }

    const bermCb = document.getElementById('addon-plow-berm');
    if (bermCb) {
      bermCb.addEventListener('change', (e) => {
        state.plowBerm = e.target.checked;
        updateUI();
      });
    }

    const patioCb = document.getElementById('addon-back-patio');
    if (patioCb) {
      patioCb.addEventListener('change', (e) => {
        state.backPatio = e.target.checked;
        updateUI();
      });
    }

    const skipSaltCb = document.getElementById('addon-skip-salt');
    if (skipSaltCb) {
      skipSaltCb.addEventListener('change', (e) => {
        state.skipSalt = e.target.checked;
        updateUI();
      });
    }

    const neighborCb = document.getElementById('addon-neighbor-bundle');
    if (neighborCb) {
      neighborCb.addEventListener('change', (e) => {
        state.neighborBundle = e.target.checked;
        updateUI();
      });
    }

    // Bidirectional Town sync
    const calcTown = document.getElementById('calc-town-select');
    if (calcTown) {
      calcTown.addEventListener('change', (e) => syncTownSelects(e.target.value));
    }

    const bookTown = document.getElementById('book-town-select');
    if (bookTown) {
      bookTown.addEventListener('change', (e) => syncTownSelects(e.target.value));
    }

    // Summary CTA & Mobile Sticky CTA
    const summaryCta = document.getElementById('summary-cta-btn');
    if (summaryCta) {
      summaryCta.addEventListener('click', jumpToBooking);
    }

    const mobileStickyCta = document.getElementById('mobile-sticky-cta');
    if (mobileStickyCta) {
      mobileStickyCta.addEventListener('click', jumpToBooking);
    }

    // Service Window cards
    document.querySelectorAll('input[name="serviceWindow"]').forEach((radio) => {
      radio.addEventListener('change', (e) => {
        state.serviceWindow = e.target.value;
        syncWindowCards();
      });
    });

    // Booking form submit
    const bookingForm = document.getElementById('booking-form');
    if (bookingForm) {
      bookingForm.addEventListener('submit', handleBookingSubmit);
    }

    // Book another driveway reset
    const bookAnotherBtn = document.getElementById('book-another-btn');
    if (bookAnotherBtn) {
      bookAnotherBtn.addEventListener('click', resetForAnotherBooking);
    }

    // FAQ Accordion
    document.querySelectorAll('.faq-trigger').forEach((trigger) => {
      trigger.addEventListener('click', () => {
        const isExpanded = trigger.getAttribute('aria-expanded') === 'true';
        const panelId = trigger.getAttribute('aria-controls');
        const panel = panelId ? document.getElementById(panelId) : null;

        trigger.setAttribute('aria-expanded', String(!isExpanded));
        if (panel) {
          panel.hidden = isExpanded;
        }
      });
    });
  }

  function initMobileStickyBar() {
    const mobileBar = document.getElementById('mobile-sticky-bar');
    const quoteSection = document.getElementById('quote');
    const summaryCard = document.getElementById('quote-summary-card');

    if (!mobileBar || !quoteSection || !summaryCard || typeof IntersectionObserver === 'undefined') {
      return;
    }

    let quoteVisible = false;
    let summaryVisible = false;

    const updateBarVisibility = () => {
      const shouldShow = quoteVisible && !summaryVisible && !state.isConfirmed;
      mobileBar.classList.toggle('is-visible', shouldShow);
      mobileBar.setAttribute('aria-hidden', String(!shouldShow));
    };

    const quoteObserver = new IntersectionObserver(
      (entries) => {
        quoteVisible = entries[0].isIntersecting;
        updateBarVisibility();
      },
      { threshold: 0.08, rootMargin: '-80px 0px -120px 0px' }
    );

    const summaryObserver = new IntersectionObserver(
      (entries) => {
        summaryVisible = entries[0].isIntersecting;
        updateBarVisibility();
      },
      { threshold: 0.15 }
    );

    quoteObserver.observe(quoteSection);
    summaryObserver.observe(summaryCard);
  }

  /* ------------------------------------------------------------------------
     9. Initialize App
     ------------------------------------------------------------------------ */
  async function init() {
    const yearEl = document.getElementById('footer-year');
    if (yearEl) {
      yearEl.textContent = String(new Date().getFullYear());
    }

    bindEvents();
    applyConfigToDOM(appConfig);
    updateUI();
    initMobileStickyBar();

    await loadConfig();
    updateUI();
    await initWeather();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
