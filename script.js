document.addEventListener('DOMContentLoaded', () => {
    // No change to script.js needed if I handle it in HTML filter.
    // Just ensuring script.js stays correct.

    // USER CONFIGURATION for Article Hover Effect
    const INK_BLEED_BLUR = 2.7;       // Blur amount in px
    const INK_BLEED_THRESHOLD = 10;  // Threshold intensity

    // Get filter function elements for each group
    const transferFuncsGood = Array.from(document.getElementsByClassName('transfer-func-good'));
    const transferFuncsNight = Array.from(document.getElementsByClassName('transfer-func-night'));
    const transferFuncsRest = Array.from(document.getElementsByClassName('transfer-func-rest'));
    const transferFuncsArticle = Array.from(document.getElementsByClassName('transfer-func-article')); // New filter
    const transferFuncsComponents = Array.from(document.getElementsByClassName('transfer-func-components')); // Components filter
    const transferFuncsMomImage = Array.from(document.getElementsByClassName('transfer-func-mom-image')); // Mom Image filter
    const transferFuncsSideImages = Array.from(document.getElementsByClassName('transfer-func-side-images')); // Side Images filter
    // Transfer functions for elements 1-8
    const transferFuncsPanic = [];
    for (let i = 1; i <= 8; i++) {
        transferFuncsPanic.push(document.querySelectorAll(`.transfer-func-panic-${i}`));
    }
    const transferFuncsYes = Array.from(document.getElementsByClassName('transfer-func-panic-yes'));
    const transferFuncsNo = Array.from(document.getElementsByClassName('transfer-func-panic-no'));




    // Target elements for blur updates
    const elGood = document.querySelector('.headline.justify-block span:nth-child(1)');
    const elNight = document.querySelector('.headline.justify-block span:nth-child(2)');
    // main-content-section headlines are "rest"
    // On panic.html, excluding .panic-num from elsRest to handle them separately
    const elsRest = Array.from(document.querySelectorAll('.main-content-section .headline'))
        .filter(el => !el.classList.contains('panic-num') && !el.classList.contains('panic-btn'));


    function generateThresholdTable() {
        const table = {};
        for (let i = 0; i <= 100; i++) {
            if (i === 0) { table[0] = '1'; }
            else if (i === 100) { table[100] = '0'; }
            else {
                const zeros = Array(i).fill('0');
                const ones = Array(100 - i).fill('1');
                table[i] = [...zeros, ...ones].join(' ');
            }
        }
        return table;
    }

    const table = generateThresholdTable();

    const isPanic = window.location.pathname.includes('panic.html');
    const isSleep = window.location.pathname.includes('sleep.html');

    // --- Global State ---
    let isLockedInactive = false; // Flag to keep site blurred permanently
    let kindPopupTriggered = false; // Flag for soldier videos sequence
    let kindPopupTimeout = null; // Timer for soldier videos sequence
    let kindSoldierCtrls = []; // Global access for the trigger function




    // --- Refactored Inkbleed Animation Controller ---

    class InkbleedController {
        constructor(name, elements, transferFuncs, config) {
            this.name = name;
            this.elements = Array.isArray(elements) ? elements : [elements];
            this.transferFuncs = transferFuncs;
            this.config = config; // { startThresh, endThresh, startBlur, endBlur, delay, pulseConfig }

            this.state = 'IDLE'; // IDLE, DELAY, ANIMATING, PULSING
            this.startTime = 0;
            this.reqId = null;
            this.hasPlayed = false; // Track if it has played once (for initial delay)
            this.currentDelay = 0;  // Store delay for the current session

            // Real-time tracking for smooth reversal
            this.currentThreshold = this.config.startThresh;
            this.currentBlur = this.config.startBlur;

            // Initialize to start values
            this.applyValues(this.config.startThresh, this.config.startBlur);
        }

        applyValues(threshold, blur) {
            this.currentThreshold = threshold;
            this.currentBlur = blur;

            const threshIndex = Math.round(Math.max(0, Math.min(100, threshold)));
            this.transferFuncs.forEach(f => f.setAttribute('tableValues', table[threshIndex]));

            const filterUrl = this.config.filterUrl;
            this.elements.forEach(el => {
                el.style.filter = `blur(${blur}px) ${filterUrl}`;
            });
        }

        trigger(forceDelay = false) {
            if (this.state === 'ANIMATING' || this.state === 'DELAY' || this.state === 'PULSING') return;

            this.state = 'DELAY';
            this.startTime = performance.now();

            // Lock delay for this session
            this.currentDelay = (this.hasPlayed && !forceDelay) ? 0 : this.config.delay;

            this.loop(this.startTime);
        }

        reset() {
            if (this.reqId) cancelAnimationFrame(this.reqId);
            this.reqId = null;
            this.state = 'IDLE';
            this.hasPlayed = false; // Reset played state to allow fresh start
            this.applyValues(this.config.startThresh, this.config.startBlur);
        }

        loop(timestamp) {
            if (this.state === 'IDLE') return;

            const globalTime = timestamp - this.startTime;
            const waitingTime = Math.max(0, globalTime);
            const effectiveDelay = (this.state === 'REVERSING') ? 0 : this.currentDelay;

            if (this.state === 'DELAY') {
                if (waitingTime >= effectiveDelay) {
                    this.state = 'ANIMATING';
                    this.hasPlayed = true;
                    // Reset animation start point to current values in case we were mid-reverse? 
                    // Actually, simple trigger always goes start -> end.
                    this.animStartThresh = this.config.startThresh;
                    this.animStartBlur = this.config.startBlur;
                }
            }

            if (this.state === 'ANIMATING') {
                const animTime = waitingTime - effectiveDelay;
                const duration = this.config.duration || 2000;

                if (animTime < duration) {
                    let progress = animTime / duration;
                    progress = Math.max(0, Math.min(1, progress));
                    const ease = progress < 0.5 ? 2 * progress * progress : -1 + (4 - 2 * progress) * progress;

                    const threshold = this.config.startThresh - (this.config.startThresh - this.config.endThresh) * ease;
                    const blur = this.config.startBlur - (this.config.startBlur - this.config.endBlur) * ease;

                    this.applyValues(threshold, blur);
                } else {
                    this.hasPlayed = true;
                    if (this.config.noPulse) {
                        this.applyValues(this.config.endThresh, this.config.endBlur);
                        this.state = 'IDLE';
                        this.reqId = null;
                        if (this.config.onAnimationComplete) {
                            this.config.onAnimationComplete();
                        }
                        return; // Stop here
                    }
                    this.state = 'PULSING';
                    if (this.config.onAnimationComplete) {
                        this.config.onAnimationComplete();
                    }
                }
            }


            if (this.state === 'PULSING') {
                const animTime = waitingTime - effectiveDelay - (this.config.duration || 2000);
                const pulseDuration = 10000;
                const wave = (1 - Math.cos((2 * Math.PI * animTime) / pulseDuration)) / 2;

                const pulseThreshMax = this.config.pulseMaxThresh || 90;
                const pulseBlurMax = this.config.pulseMaxBlur || 11;

                const threshold = this.config.endThresh + (pulseThreshMax - this.config.endThresh) * wave;
                const blur = this.config.endBlur + (pulseBlurMax - this.config.endBlur) * wave;

                this.applyValues(threshold, blur);
            }

            if (this.state === 'REVERSING') {
                const animTime = waitingTime;
                const duration = 1000; // Consistent reverse speed (1s)

                if (animTime < duration) {
                    let progress = animTime / duration;
                    progress = Math.max(0, Math.min(1, progress));
                    const ease = progress < 0.5 ? 2 * progress * progress : -1 + (4 - 2 * progress) * progress;

                    // Interpolate from WHERE WE WERE back to START
                    const threshold = this.revStartThresh - (this.revStartThresh - this.config.startThresh) * ease;
                    const blur = this.revStartBlur - (this.revStartBlur - this.config.startBlur) * ease;

                    this.applyValues(threshold, blur);
                } else {
                    this.applyValues(this.config.startThresh, this.config.startBlur);
                    this.state = 'IDLE';
                    this.reqId = null;
                    if (this.onComplete) this.onComplete();
                    return;
                }
            }

            this.reqId = requestAnimationFrame((t) => this.loop(t));
        }

        reverse(onComplete) {
            if (this.state === 'REVERSING') return;

            // If already at start values and IDLE, nothing to reverse
            if (this.state === 'IDLE' && this.currentThreshold === this.config.startThresh && this.currentBlur === this.config.startBlur) return;

            if (this.reqId) cancelAnimationFrame(this.reqId);

            // Store current state to reverse FROM
            this.revStartThresh = this.currentThreshold;
            this.revStartBlur = this.currentBlur;

            this.state = 'REVERSING';
            this.onComplete = onComplete;
            this.startTime = performance.now();

            this.loop(this.startTime);
        }
    }

    // --- Global Visibility Tracking ---
    const visibleHeadlines = new Set();

    function updateVisibilityTrack(element, isVisible) {
        if (isVisible) visibleHeadlines.add(element);
        else visibleHeadlines.delete(element);

        // Check for kind.html popup trigger whenever visibility changes
        checkKindPopupTrigger();
        checkTaxPopupTrigger();
    }

    function checkKindPopupTrigger() {
        if (kindPopupTriggered || !window.location.pathname.includes('kind.html')) return;

        if (visibleHeadlines.size === 0) {
            // No headlines visible: Start/Resume 3-second countdown
            if (!kindPopupTimeout) {
                kindPopupTimeout = setTimeout(triggerKindPopupSequence, 3000);
            }
        } else {
            // Headline became visible: Reset countdown
            if (kindPopupTimeout) {
                clearTimeout(kindPopupTimeout);
                kindPopupTimeout = null;
            }
        }
    }

    // Tax Page Logic
    let taxPopupTimeout = null;

    function checkTaxPopupTrigger() {
        if (!window.location.pathname.includes('tax.html')) return;

        // If popup is already open, don't queue another one
        if (isPopupVisible) return;

        if (visibleHeadlines.size === 0) {
            // No headlines visible: Start/Resume 5-second countdown
            if (!taxPopupTimeout) {
                taxPopupTimeout = setTimeout(() => {
                    showPopup();
                    taxPopupTimeout = null; // Clear so it can run again later
                }, 5000);
            }
        } else {
            // Headline became visible: Reset countdown
            if (taxPopupTimeout) {
                clearTimeout(taxPopupTimeout);
                taxPopupTimeout = null;
            }
        }
    }

    function triggerKindPopupSequence() {
        if (kindPopupTriggered) return;
        kindPopupTriggered = true;

        let currentDelay = 0; // Immediate stagger start

        kindSoldierCtrls.forEach((ctrl, i) => {
            setTimeout(() => {
                ctrl.trigger();

                // If this is the last one in the sequence, show the textual popup after a 2-second buffer
                if (i === kindSoldierCtrls.length - 1) {
                    setTimeout(() => {
                        showPopup();
                    }, 2000);
                }
            }, currentDelay);

            // Add random delay between 0.1s and 1s for the NEXT one
            currentDelay += 100 + Math.random() * 900;
        });
    }

    // Configs
    const startThreshold = 5;
    const startBlur = 9;
    const duration = 2000;

    const inkbleedControllers = [];

    // Check for skip intro flag (internal navigation)
    const skipIntro = sessionStorage.getItem('skipIntroAnimation') === 'true';
    if (skipIntro) {
        sessionStorage.removeItem('skipIntroAnimation'); // Clear for refresh
    }

    // Check for Header Transition State
    let headerTransitionState = null;
    try {
        const storedState = sessionStorage.getItem('headerTransitionState');
        if (storedState) {
            headerTransitionState = JSON.parse(storedState);
            sessionStorage.removeItem('headerTransitionState'); // Clear after use
        }
    } catch (e) {
        console.error('Failed to parse headerTransitionState', e);
    }

    // GOOD
    if (elGood) {
        const path = window.location.pathname;
        const isIndex = path.includes('index.html') || path === '/' || path.endsWith('/');
        const isHeaderExcluded = isPanic || isSleep;

        // If transition state exists, start THERE. Else if skipIntro, start at FINAL. Else default.
        const goodStored = headerTransitionState && headerTransitionState['GOOD'];

        // Refined values for global, original for panic/sleep
        let targetEndThresh = isHeaderExcluded ? 95 : 5;
        let targetEndBlur = isHeaderExcluded ? 5 : 6.3;
        let targetStartThresh = isHeaderExcluded ? 5 : 85;
        let targetStartBlur = isHeaderExcluded ? 9 : 18;

        const goodStartThresh = goodStored ? goodStored.thresh : targetStartThresh;
        const goodStartBlur = goodStored ? goodStored.blur : targetStartBlur;
        const goodDelay = goodStored ? 0 : 0;

        const ctrlGood = new InkbleedController(
            'GOOD',
            [elGood],
            transferFuncsGood,
            {
                startThresh: goodStartThresh,
                endThresh: targetEndThresh,
                startBlur: goodStartBlur,
                endBlur: targetEndBlur,
                delay: goodDelay,
                duration: duration,
                pulseMaxThresh: targetEndThresh,
                pulseMaxBlur: isHeaderExcluded ? 10 : 11,
                filterUrl: 'url(#svgThreshold-good)'
            }
        );

        // Observer
        new IntersectionObserver((entries) => {
            entries.forEach(e => {
                updateVisibilityTrack(e.target, e.isIntersecting); // Track visibility
                if (e.isIntersecting) ctrlGood.trigger();
                else ctrlGood.reset();
            });
        }).observe(elGood);
        inkbleedControllers.push(ctrlGood);
    }

    // NIGHT
    if (elNight) {
        const path = window.location.pathname;
        const isIndex = path.includes('index.html') || path === '/' || path.endsWith('/');
        const isHeaderExcluded = path.includes('panic.html') || path.includes('sleep.html');

        // If transition state exists, start THERE. Else if skipIntro, start at FINAL. Else default.
        const nightStored = headerTransitionState && headerTransitionState['NIGHT'];

        // Refined values for global, original for panic/sleep
        let targetEndThresh = isHeaderExcluded ? 95 : 5;
        let targetEndBlur = isHeaderExcluded ? 5 : 6.3;
        let targetStartThresh = isHeaderExcluded ? 5 : 85;
        let targetStartBlur = isHeaderExcluded ? 9 : 18;

        const nightStartThresh = nightStored ? nightStored.thresh : targetStartThresh;
        const nightStartBlur = nightStored ? nightStored.blur : targetStartBlur;
        const nightDelay = nightStored ? 0 : 1000;

        const ctrlNight = new InkbleedController(
            'NIGHT',
            [elNight],
            transferFuncsNight,
            {
                startThresh: nightStartThresh,
                endThresh: targetEndThresh,
                startBlur: nightStartBlur,
                endBlur: targetEndBlur,
                delay: nightDelay,
                duration: duration,
                pulseMaxThresh: targetEndThresh,
                pulseMaxBlur: isHeaderExcluded ? 11 : 11,
                filterUrl: 'url(#svgThreshold-night)'
            }
        );

        new IntersectionObserver((entries) => {
            entries.forEach(e => {
                updateVisibilityTrack(e.target, e.isIntersecting); // Track visibility
                if (e.isIntersecting) ctrlNight.trigger();
                else ctrlNight.reset();
            });
        }).observe(elNight);
        inkbleedControllers.push(ctrlNight);
    }

    // REST (Group) - Staggered site-wide, grouped on specific pages
    if (elsRest.length > 0) {
        const path = window.location.pathname;
        const isExcludedFromStagger = isSleep || isPanic;

        if (!isExcludedFromStagger) {
            // STAGGERED WORD-BY-WORD LOGIC
            const allWords = [];
            const globalSvg = document.getElementById('svgThreshold-rest')?.closest('svg')
                || document.querySelector('svg');
            let wordCount = 0;
            elsRest.forEach(headline => {
                // textContent: innerText can be "" before layout / when filtered
                const text = headline.textContent.trim();
                if (!text) {
                    console.warn('REST headline has no text, skipping stagger:', headline);
                    return;
                }

                headline.style.filter = 'none'; // Clear parent filter to prevent doubling
                const words = text.split(/\s+/).filter(Boolean);
                headline.innerHTML = ''; // Clear to rebuild
                words.forEach((word, i) => {
                    if (!word) return;
                    wordCount++;
                    const wordId = `rest-word-${wordCount}`;

                    // Create word span
                    const span = document.createElement('span');
                    span.innerText = word;
                    span.classList.add('inkbleed-word');
                    headline.appendChild(span);

                    // Add space if not last word
                    if (i < words.length - 1) {
                        headline.appendChild(document.createTextNode(' '));
                    }

                    // Create unique filter for this word
                    const filterId = `svgThreshold-${wordId}`;
                    const transferClass = `transfer-func-${wordId}`;
                    const filter = document.createElementNS("http://www.w3.org/2000/svg", "filter");
                    filter.id = filterId;
                    const feComponentTransfer = document.createElementNS("http://www.w3.org/2000/svg", "feComponentTransfer");
                    ['G', 'B', 'A', 'R'].forEach(chan => {
                        const func = document.createElementNS("http://www.w3.org/2000/svg", `feFunc${chan}`);
                        func.setAttribute('type', 'discrete');
                        func.setAttribute('tableValues', table[85]); // Start clear
                        func.classList.add(transferClass);
                        feComponentTransfer.appendChild(func);
                    });
                    filter.appendChild(feComponentTransfer);
                    if (globalSvg) globalSvg.appendChild(filter);

                    const transferFuncs = Array.from(document.getElementsByClassName(transferClass));

                    // Create Controller
                    const ctrl = new InkbleedController(
                        `WORD_${wordCount}`,
                        [span],
                        transferFuncs,
                        {
                            startThresh: 85, // Swap these for Clear -> Distorted transition
                            endThresh: startThreshold,
                            startBlur: 18, // 2x previous (9) to hide letters better initially
                            endBlur: 6.3, // 0.7x previous (9) to make final state less aggressive
                            delay: wordCount * 250, // 250ms stagger
                            duration: duration,
                            pulseMaxThresh: (startThreshold > 85) ? 90 : startThreshold, // Safety check
                            pulseMaxBlur: 11,
                            filterUrl: `url(#${filterId})`
                        }
                    );

                    allWords.push({ el: span, ctrl });
                    inkbleedControllers.push(ctrl);
                });
            });

            // Observer for staggered words
            const visibleWords = new Set();
            const obsWords = new IntersectionObserver((entries) => {
                entries.forEach(e => {
                    updateVisibilityTrack(e.target, e.isIntersecting);
                    if (e.isIntersecting) visibleWords.add(e.target);
                    else visibleWords.delete(e.target);
                });

                allWords.forEach(item => {
                    if (visibleWords.has(item.el)) item.ctrl.trigger();
                    else item.ctrl.reset();
                });
            });
            allWords.forEach(item => obsWords.observe(item.el));

        } else {
            // EXISTING GROUP LOGIC (For panic.html, etc)
            const ctrlRest = new InkbleedController(
                'REST',
                Array.from(elsRest),
                transferFuncsRest,
                {
                    startThresh: startThreshold,
                    endThresh: 95,
                    startBlur: startBlur,
                    endBlur: (isSleep || isPanic) ? 5 : 9,
                    delay: 0,
                    duration: duration,
                    pulseMaxThresh: (isSleep || isPanic) ? 95 : 90,
                    pulseMaxBlur: (isSleep || isPanic) ? 5 : 11,
                    filterUrl: (isSleep || isPanic) ? 'url(#svgThreshold-rest) invert(1)' : 'url(#svgThreshold-rest)',
                    noPulse: isPanic || isSleep
                }
            );

            const visibleSet = new Set();
            const obsRest = new IntersectionObserver((entries) => {
                entries.forEach(e => {
                    updateVisibilityTrack(e.target, e.isIntersecting);
                    if (e.isIntersecting) visibleSet.add(e.target);
                    else visibleSet.delete(e.target);
                });

                if (visibleSet.size > 0) ctrlRest.trigger();
                else ctrlRest.reset();
            });

            elsRest.forEach(el => obsRest.observe(el));
            inkbleedControllers.push(ctrlRest);
        }
    }




    // PANIC NUMBERS (Individual)
    const panicNumControllers = [];
    const panicNums = Array.from(document.querySelectorAll('.panic-num'));

    // Phase State
    let panicPhase = 'BREATH_IN';

    // Sleep Page Override: Skip directly to ARE_YOU_OK
    if (isSleep) {
        panicPhase = 'ARE_YOU_OK';
    }

    // Define Reset Function
    const resetPanicSequence = () => {
        // Find the main headline controller
        const restCtrl = inkbleedControllers.find(c => c.name === 'REST');

        // callback for when headline fully disappears
        const onHeadlineHidden = () => {
            if (panicPhase === 'BREATH_IN') {
                // Switch to HOLD phase
                panicPhase = 'HOLD';
                restCtrl.elements.forEach(el => el.innerText = 'HOLD');

                // Show numbers 5, 6, 7 (Hide 8)
                const allNums = document.querySelectorAll('.panic-num');
                allNums.forEach(el => {
                    const n = parseInt(el.getAttribute('data-num'));
                    if (n > 4 && n <= 7) el.classList.remove('hidden-phase-num');
                    else if (n > 7) el.classList.add('hidden-phase-num');
                });
                restCtrl.trigger();

            } else if (panicPhase === 'HOLD') {
                // Switch to BREATHE_OUT phase
                panicPhase = 'BREATHE_OUT';
                restCtrl.elements.forEach(el => el.innerText = 'BREATHE OUT');

                // Show numbers 5, 6, 7, 8
                const allNums = document.querySelectorAll('.panic-num');
                allNums.forEach(el => {
                    const n = parseInt(el.getAttribute('data-num'));
                    if (n > 4) el.classList.remove('hidden-phase-num');
                });
                restCtrl.trigger();

            } else if (panicPhase === 'BREATHE_OUT') {
                // Switch to ARE_YOU_OK phase (Final)
                panicPhase = 'ARE_YOU_OK';
                restCtrl.elements.forEach(el => el.innerText = 'ARE YOU OK?');

                // Hide ALL extra numbers (1-4 stay but invisible)
                const allNums = document.querySelectorAll('.panic-num');
                allNums.forEach(el => {
                    const n = parseInt(el.getAttribute('data-num'));
                    if (n > 4) el.classList.add('hidden-phase-num');
                });

                // Hide the number container so buttons can move up
                const numRow = document.querySelector('.panic-numbers-row');
                if (numRow) numRow.style.display = 'none';

                restCtrl.trigger();


                // Trigger YES/NO buttons
                const btnYes = inkbleedControllers.find(c => c.name === 'PANIC_BTN_YES');
                const btnNo = inkbleedControllers.find(c => c.name === 'PANIC_BTN_NO');

                // Show bits (Remove display:none)
                const yesEl = document.querySelector('.panic-btn[data-btn="yes"]');
                const noEl = document.querySelector('.panic-btn[data-btn="no"]');
                if (yesEl) yesEl.classList.remove('hidden-phase-num');
                if (noEl) noEl.classList.remove('hidden-phase-num');

                if (btnYes) btnYes.trigger();
                if (btnNo) btnNo.trigger();

            }
            // If ARE_YOU_OK, do nothing (static)
        };



        if (restCtrl) restCtrl.reverse(onHeadlineHidden);

        // Reverse all numbers to hide them
        panicNumControllers.forEach(ctrl => ctrl.reverse());
    };

    panicNums.forEach((el, i) => {
        const num = el.getAttribute('data-num');
        const ctrlPanicNum = new InkbleedController(
            `PANIC_NUM_${num}`,
            [el],
            transferFuncsPanic[i],
            {
                startThresh: 0, // Solid (effectively hidden on black bg after invert)
                endThresh: 95,
                startBlur: startBlur,
                endBlur: 5,
                delay: i * 1000,
                duration: duration,
                noPulse: true,
                pulseMaxThresh: 95, // Equal to endThresh (no pulse)
                pulseMaxBlur: 5,    // Equal to endBlur (no pulse)
                filterUrl: `url(#svgThreshold-panic-${num}) invert(1)`,
                onAnimationComplete: () => {
                    if (panicPhase === 'BREATH_IN' && num === '4') resetPanicSequence();
                    if (panicPhase === 'HOLD' && num === '7') resetPanicSequence();
                    if (panicPhase === 'BREATHE_OUT' && num === '8') resetPanicSequence();
                }

            }
        );

        new IntersectionObserver((entries) => {
            entries.forEach(e => {
                updateVisibilityTrack(e.target, e.isIntersecting);
                // Numbers only trigger on long press, so we do NOT call trigger here
                if (!e.isIntersecting) ctrlPanicNum.reset();
            });
        }).observe(el);
        inkbleedControllers.push(ctrlPanicNum);
        panicNumControllers.push(ctrlPanicNum);
    });

    // YES/NO Controllers
    const elYes = document.querySelector('.panic-btn[data-btn="yes"]');
    const elNo = document.querySelector('.panic-btn[data-btn="no"]');

    if (elYes && elNo) {
        const ctrlYes = new InkbleedController(
            'PANIC_BTN_YES',
            [elYes],
            transferFuncsYes,
            {
                startThresh: 0,
                endThresh: 95,
                startBlur: startBlur,
                endBlur: 5,
                delay: 1000,
                duration: duration,
                noPulse: true,
                pulseMaxThresh: 95,
                pulseMaxBlur: 5,
                filterUrl: (isSleep || isPanic) ? `url(#svgThreshold-panic-yes) invert(1)` : `url(#svgThreshold-panic-yes)`
            }
        );
        inkbleedControllers.push(ctrlYes);

        const ctrlNo = new InkbleedController(
            'PANIC_BTN_NO',
            [elNo],
            transferFuncsNo,
            {
                startThresh: 0,
                endThresh: 95,
                startBlur: startBlur,
                endBlur: 5,
                delay: 1000,
                duration: duration,
                noPulse: true,
                pulseMaxThresh: 95,
                pulseMaxBlur: 5,
                filterUrl: (isSleep || isPanic) ? `url(#svgThreshold-panic-no) invert(1)` : `url(#svgThreshold-panic-no)`
            }
        );
        inkbleedControllers.push(ctrlNo);

        // Sleep Page Override: Immediately show final phase
        if (isSleep) {
            const restCtrl = inkbleedControllers.find(c => c.name === 'REST');
            if (restCtrl) {
                restCtrl.elements.forEach(el => el.innerHTML = 'DID YOU FALL<br>ASLEEP YET?');
            }

            // Hide the numbers row
            const numRow = document.querySelector('.panic-numbers-row');
            if (numRow) numRow.style.display = 'none';

            // Show YES button ONLY
            elYes.innerText = "i'm up";
            elYes.classList.remove('hidden-phase-num');
            // Ensure NO is hidden (it is by default in HTML, but being explicit)
            elNo.classList.add('hidden-phase-num');

            // Trigger controller (short delay to ensure DOM is ready)
            setTimeout(() => {
                ctrlYes.trigger();
                // NO is NOT triggered here
            }, 100);
        }

        // Hover Interactions (Cross-Blur) with Smooth JS Animation
        const activeBlurAnimations = new Map(); // Store reqIds for each element

        const animateBlur = (el, targetBlur, duration = 800) => {
            // Cancel existing animation for this element
            if (activeBlurAnimations.has(el)) {
                cancelAnimationFrame(activeBlurAnimations.get(el));
            }

            const startBlur = parseFloat(getComputedStyle(el).getPropertyValue('--blur')) || 2;
            const startTime = performance.now();

            const loop = (time) => {
                const elapsed = time - startTime;
                const progress = Math.min(elapsed / duration, 1);

                // Ease out cubic (or similar smooth ease)
                // 1 - (1 - x)^3
                const ease = 1 - Math.pow(1 - progress, 3);

                const current = startBlur + (targetBlur - startBlur) * ease;
                el.style.setProperty('--blur', current + 'px');

                if (progress < 1) {
                    activeBlurAnimations.set(el, requestAnimationFrame(loop));
                } else {
                    activeBlurAnimations.delete(el);
                }
            };
            activeBlurAnimations.set(el, requestAnimationFrame(loop));
        };

        elYes.addEventListener('mouseenter', () => animateBlur(elNo, 4.8));
        elYes.addEventListener('mouseleave', () => animateBlur(elNo, 2));

        elNo.addEventListener('mouseenter', () => animateBlur(elYes, 4.8));
        elNo.addEventListener('mouseleave', () => animateBlur(elYes, 2));

        // Hide them initially (reset ensures startThresh 0 is applied)
        // They are initialized with startThresh 0 so they are hidden.

        // "YES" Button Logic - Play Video
        elYes.addEventListener('click', () => {
            const video = document.getElementById('inkbleed-video');
            if (video) {
                video.style.display = 'block';
                video.play().catch(e => console.error("Video play failed:", e));

                // Redirect on Video End
                video.onended = () => {
                    const pages = ['index.html', 'shoes.html', 'count.html', 'tax.html', 'money.html', 'teacher.html', 'fat.html'];
                    const randomPage = pages[Math.floor(Math.random() * pages.length)];
                    window.location.href = randomPage;
                };
            }
        });

        // "NO" Button Logic - Restart Sequence
        elNo.addEventListener('click', () => {
            // 1. Fade out Buttons IMMEDIATELY
            ctrlYes.reverse();
            ctrlNo.reverse();

            // 2. Fade out "ARE YOU OK?"
            const restCtrl = inkbleedControllers.find(c => c.name === 'REST');
            if (restCtrl) {
                restCtrl.reverse(() => {
                    // 3. Reset Phase (Original panic logic)
                    panicPhase = 'BREATH_IN';
                    restCtrl.elements.forEach(el => el.innerText = 'BREATH IN');

                    // 4. Hide YES/NO
                    elYes.classList.add('hidden-phase-num');
                    elNo.classList.add('hidden-phase-num');

                    // Reset their controllers to be hidden (fade out if needed or just reset)
                    // Reset to ensure they are clean for next time
                    ctrlYes.reset();
                    ctrlNo.reset();

                    // 5. Reset Numbers
                    const allNums = document.querySelectorAll('.panic-num');
                    allNums.forEach(el => {
                        const n = parseInt(el.getAttribute('data-num'));
                        if (n <= 4) el.classList.remove('hidden-phase-num'); // Show 1-4
                        else el.classList.add('hidden-phase-num'); // Hide 5-8
                    });

                    // Show Container
                    const numRow = document.querySelector('.panic-numbers-row');
                    if (numRow) numRow.style.display = 'flex'; // Restore matching CSS display

                    // Reset all number controllers
                    panicNumControllers.forEach(c => c.reset());

                    // 6. Fade In "BREATH IN"
                    restCtrl.trigger();
                });
            }
        });
    }

    // Long Press Detection (Panic Page)
    if (isPanic) {
        let longPressTimeout;
        const LONG_PRESS_DURATION = 600; // 0.6 seconds hold

        const startLongPress = (e) => {
            // Check if already triggered or if not a primary click
            if (e.button !== 0 && e.type !== 'touchstart') return;

            longPressTimeout = setTimeout(() => {
                panicNumControllers.forEach(ctrl => {
                    // Logic to trigger only relevant numbers
                    const num = parseInt(ctrl.name.split('_')[2]);
                    if (panicPhase === 'BREATH_IN' && num > 4) return;
                    if (panicPhase === 'HOLD' && num > 7) return;
                    if (panicPhase === 'ARE_YOU_OK') return; // Don't trigger anything in final phase

                    ctrl.trigger(true);
                });


            }, LONG_PRESS_DURATION);

        };

        const cancelLongPress = () => {
            clearTimeout(longPressTimeout);

            // Determine if the *current* phase's target number has finished.
            // If it has, we don't reverse because the transition is already committed or in progress.
            let targetIdx = -1;
            if (panicPhase === 'BREATH_IN') targetIdx = 3; // Num 4
            else if (panicPhase === 'HOLD') targetIdx = 6; // Num 7
            else if (panicPhase === 'BREATHE_OUT') targetIdx = 7; // Num 8
            else if (panicPhase === 'ARE_YOU_OK') return;

            const lastCtrl = panicNumControllers[targetIdx];
            // If the last number of the phase finished (IDLE + hasPlayed), don't reverse.
            if (lastCtrl && lastCtrl.state === 'IDLE' && lastCtrl.hasPlayed) {
                return;
            }

            // Otherwise, reverse everything to clear the partial progress
            panicNumControllers.forEach(ctrl => ctrl.reverse());
        };



        window.addEventListener('mousedown', startLongPress);
        window.addEventListener('touchstart', startLongPress);
        window.addEventListener('mouseup', cancelLongPress);
        window.addEventListener('mouseleave', cancelLongPress);
        window.addEventListener('touchend', cancelLongPress);
    }


    // --- Existing Logic Below ---
    // --- Persistence Logic ---
    const timeDisplay = document.getElementById('time-wasted-text');

    // Initialize start time if not present
    if (!localStorage.getItem('timeWastedStart')) {
        localStorage.setItem('timeWastedStart', Date.now());
    }

    function getElapsedSeconds() {
        const startTime = parseInt(localStorage.getItem('timeWastedStart'), 10);
        const now = Date.now();
        return Math.floor((now - startTime) / 1000);
    }

    function formatTime(totalSeconds) {
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const secs = totalSeconds % 60;

        const pad = (num) => num.toString().padStart(2, '0');
        return `time wasted : ${pad(hours)}:${pad(minutes)}:${pad(secs)}`;
    }

    if (timeDisplay) {
        timeDisplay.textContent = formatTime(getElapsedSeconds());
        setInterval(() => {
            timeDisplay.textContent = formatTime(getElapsedSeconds());
        }, 1000);
    }

    const chatterContainer = document.getElementById('chatter-container');
    const chatterText = document.getElementById('chatter-text');

    if (chatterContainer) {
        const chatterContent = chatterContainer.querySelector('.chatter-content');
        const chatterTrigger = chatterContainer.querySelector('svg');

        if (chatterTrigger && chatterContent && chatterText) {
            chatterTrigger.addEventListener('click', () => {
                const isOpen = chatterContent.classList.toggle('is-open');
                chatterText.textContent = isOpen ? 'chatter [-]' : 'chatter [+]';
            });
        }
    }

    // --- Hover Article Preview Logic ---
    const hoverPreview = document.getElementById('hover-article-preview');
    const articleLinks = document.querySelectorAll('.custom-link[data-article]');

    const articles = {
        'id': {
            content: `<span class="popup-main-text">you lost your ID</span><br><span class="spiral-time">7 min spiral >></span>`,
            alignClass: 'item-3' // Right column
        },
        'grandad': {
            content: `<span class="popup-main-text">you’re grandpa died and you didn’t even cry at the funeral</span><br><span class="spiral-time">13 min spiral >></span>`,
            alignClass: 'item-1' // Left column
        },
        'taxes': {
            content: `<span class="popup-main-text">you are bleeding out money by the minute</span><br><span class="spiral-time">20 min spiral >></span>`,
            alignClass: 'item-4'
        },
        'talking': {
            content: `<span class="popup-main-text">you are too hard on yourself</span><br><span class="spiral-time">10 min spiral >></span>`,
            alignClass: 'item-2'
        },
        'mom': {
            content: `<span class="popup-main-text">remember calling your teacher mom in 2nd grade?</span><br><span class="spiral-time">10 min spiral >></span>`,
            alignClass: 'item-3'
        },
        'boots': {
            content: `<span class="popup-main-text">you have way too many shoes</span><br><span class="spiral-time">1 min spiral >></span>`,
            alignClass: 'item-4' // Same as taxes was
        },
        'funeral': {
            content: `<span class="popup-main-text">your grandpa died and you didn’t even cry at the funeral</span><br><span class="spiral-time">13 min spiral >></span>`,
            alignClass: 'item-4'
        },
        'fat': {
            content: `<span class="popup-main-text">you are getting so fat</span><br><span class="spiral-time">15 min spiral >></span>`,
            alignClass: 'item-3'
        },
        'money': {
            content: `<span class="popup-main-text">you are bleeding out money by the minute</span><br><span class="spiral-time">20 min spiral >></span>`,
            alignClass: 'item-4'
        }
    };

    // Event Delegation for Hover Preview (since nodes are rebuilt by Reveal logic)
    document.addEventListener('mouseover', (e) => {
        const link = e.target.closest('.custom-link[data-article]');
        if (link && hoverPreview) {
            const articleKey = link.getAttribute('data-article');
            const data = articles[articleKey];

            if (data) {
                // 1. Set Content
                hoverPreview.innerHTML = data.content;

                // 2. Calculate Top Position
                // We need absolute Page Coordinates.
                const rect = link.getBoundingClientRect();
                const scrollTop = window.pageYOffset || document.documentElement.scrollTop;

                // Align top of popup with top of link
                const topPos = rect.top + scrollTop;

                hoverPreview.style.top = `${topPos}px`;

                // 3. Grid Geometry Calculation for X Position and Width
                const gridContainer = document.querySelector('.grid-container');
                if (gridContainer) {
                    const computedStyle = window.getComputedStyle(gridContainer);
                    const containerWidth = gridContainer.clientWidth; // Width without scrollbar
                    const paddingLeft = parseFloat(computedStyle.paddingLeft);
                    const paddingRight = parseFloat(computedStyle.paddingRight);
                    const columnGap = parseFloat(computedStyle.columnGap);

                    // Available width for columns
                    const availableWidth = containerWidth - paddingLeft - paddingRight - (3 * columnGap);
                    const colWidth = availableWidth / 4;

                    // Width: 75% of column width
                    const popupWidth = colWidth * 0.75;
                    hoverPreview.style.width = `${popupWidth}px`;

                    // Calculate Absolute Left Positions relative to document/body
                    // Note: .grid-container relative to screen. We need page coordinates.
                    // Assuming grid container is centered or fills width, its offsetLeft is likely 0 or determined by margin.
                    const containerRect = gridContainer.getBoundingClientRect();
                    const containerLeft = containerRect.left + window.pageXOffset;

                    const col1Left = containerLeft + paddingLeft;
                    // Col 4 starts after 3 cols + 3 gaps
                    let col4Left = containerLeft + paddingLeft + (3 * colWidth) + (3 * columnGap);

                    // Gutter Logic: Ensure right column popup is at least 5px from article
                    const articleSection = document.querySelector('.article-section');
                    if (articleSection) {
                        const articleRect = articleSection.getBoundingClientRect();
                        // We need page-relative right edge
                        const articleRightAbs = articleRect.right + window.pageXOffset;

                        // If col4Left is overlapping or too close, push it
                        if (col4Left < articleRightAbs + 5) {
                            col4Left = articleRightAbs + 5;
                        }
                    }

                    if (data.alignClass === 'item-1') {
                        // Align to Left of Col 1
                        hoverPreview.style.left = `${col1Left}px`;
                        hoverPreview.style.textAlign = 'left';
                    } else if (data.alignClass === 'item-4') {
                        // Align to Left of Col 4
                        hoverPreview.style.left = `${col4Left}px`;
                        hoverPreview.style.textAlign = 'left';
                    } else {
                        hoverPreview.style.left = `${col4Left}px`; // Default
                    }
                } else {
                    // Fallback if grid not found
                    hoverPreview.style.left = '1829px';
                    hoverPreview.style.width = '220px';
                }

                // 4. Style maintenance (ensure class matches footer-item for consistency if needed, but we used IDs)
                hoverPreview.classList.add('footer-item'); // Inherit general text styles

                // 5. Show
                hoverPreview.style.display = 'block';
            }
        }
    });

    document.addEventListener('mouseout', (e) => {
        const link = e.target.closest('.custom-link[data-article]');
        if (link && hoverPreview) {
            // Only hide if we are truly leaving the link (not entering a child)
            if (!link.contains(e.relatedTarget)) {
                hoverPreview.style.display = 'none';
            }
        }
    });

    // --- Text Reveal Animation Logic ---

    const articleParagraphs = document.querySelectorAll('.article-section p, .article-closer p');

    // Helper to wrap words in spans, then group by line
    function processTextReveal(paragraph) {
        // Skip if already processed or empty
        if (paragraph.classList.contains('processed-reveal') || !paragraph.textContent.trim()) return;

        // 1. Split text into words, preserving existing HTML (like spans for custom links) is tricky.
        // Simple approach: Walk nodes. 
        // Better approach for this specific static content:
        // innerHTML split by spaces might break nested tags. 
        // Let's use a tree walker or simple recursion if needed.
        // BUT, given the content structure is simple text + some <span class="custom-link">, 
        // we need to be careful not to break the span.

        // Strategy: 
        // 1. Clone the content.
        // 2. Wrap every single word in a temporary <span>.
        // 3. Measure Y positions to group into lines.
        // 4. Wrap lines in <div class="reveal-line"><span class="line-content">...</span></div>

        // Since we have custom links, we must preserve them. 
        // We will perform a "word wrap" on text nodes only.

        const originalHTML = paragraph.innerHTML;

        // Temporarily replace content to measure
        // We need to wrap words but keep structure.

        // Helper to wrap text nodes in a root
        function wrapWordsInNode(node) {
            if (node.nodeType === 3) { // Text node
                const text = node.nodeValue;
                if (!text.trim()) return; // Skip empty whitespace-only

                // Replace text node with series of spans
                const wrapper = document.createElement('span');
                const words = text.split(/(\s+)/); // Split by whitespace but keep delimiters to preserve spacing

                words.forEach(word => {
                    if (word.match(/^\s+$/)) {
                        // It's whitespace
                        wrapper.appendChild(document.createTextNode(word));
                    } else if (word) {
                        const wordSpan = document.createElement('span');
                        wordSpan.classList.add('reveal-word');
                        wordSpan.textContent = word;
                        wrapper.appendChild(wordSpan);
                    }
                });

                // Replace original text node with new spans
                node.parentNode.replaceChild(wrapper, node);
                // Unwrap the wrapper so spans sit directly in parent
                const parent = wrapper.parentNode;
                while (wrapper.firstChild) {
                    parent.insertBefore(wrapper.firstChild, wrapper);
                }
                parent.removeChild(wrapper);

            } else if (node.nodeType === 1) { // Element
                // Recursively handle children
                Array.from(node.childNodes).forEach(wrapWordsInNode);
            }
        }

        // Apply wrapping
        wrapWordsInNode(paragraph);

        // Now group by line
        const words = paragraph.querySelectorAll('.reveal-word');
        if (words.length === 0) return; // No text found

        const lines = {};
        let lineIndex = 0;
        let lastTop = -1;

        // Force a layout read to ensure positions are correct
        // const forceReflow = paragraph.offsetHeight; 

        // Important: Position relative on words might affect offsetTop if not careful, 
        // but default span is static (inline). offsetTop is relative to offsetParent.
        // Paragraph offsetParent is likely .article-section (absolute) or body.
        // We need relative offset to the paragraph itself or consistently compared.

        // Actually, inline elements' offsetTop works well usually.

        words.forEach(word => {
            const top = word.offsetTop;

            // Allow small margin of error for sub-pixel rendering (e.g. 2px)
            if (lastTop === -1 || Math.abs(top - lastTop) > 15) {
                lineIndex++;
                lastTop = top;
            }

            if (!lines[lineIndex]) lines[lineIndex] = [];
            lines[lineIndex].push(word);
        });

        // Reconstruct DOM with lines
        // This is destructive to structure if spans crossed lines (unlikely for words).
        // BUT: if a .custom-link spans two lines, we have a problem. 
        // Our 'wrapWordsInNode' kept the .custom-link wrapper and wrapped words INSIDE it.
        // So a .custom-link now contains spans. 
        // If we move those spans into new Line DIVs, we break the .custom-link parent.

        // Workaround for this specific project: 
        // The Custom Links are short "mother", "eat", etc. likely single line. 
        // If "how to yell at tax coordinator..." is a link, it might wrap.
        // If it wraps, splitting it will break the hover effect trigger (as the parent <span> is split).

        // Alternative implementation (Plan B):
        // Don't re-structure. 
        // Just set `opacity: 0; transform: translateY(20px)` on the words themselves, 
        // and trigger them line by line.
        // BUT user asked for "line appear", usually implies the "clip" effect.
        // Let's try to rebuild strictly. If a link is split, we close and reopen the link tag.

        // For simplicity and robustness on this short timeline:
        // We will REBUILD the paragraph HTML.
        // Iterate through grouped words. 
        // If a word was inside a specific parent (like .custom-link), we recreate that wrapper.

        // Optimized Rebuild:
        // Clear paragraph.
        // For each line group:
        //   Create <div class="reveal-line"><span class="line-content"></span></div>
        //   Append words. 
        //   If a word has a special parent class/data, wrap it. 
        //   Merge adjacent identical wrappers.

        const fragment = document.createDocumentFragment();

        Object.keys(lines).forEach(idx => {
            const lineWords = lines[idx];

            const lineDiv = document.createElement('div');
            lineDiv.classList.add('reveal-line');

            const lineContent = document.createElement('span');
            lineContent.classList.add('line-content');

            let currentWrapper = null;
            let currentWrapperType = null; // Store signature to match

            lineWords.forEach((word, wordIdx) => {
                // word is the span .reveal-word
                const parent = word.parentNode;

                // Determine if we are inside a special tag (not the paragraph itself)
                const isSpecial = parent !== paragraph;

                if (isSpecial) {
                    // Check if we need to start a new wrapper
                    // We use outerHTML signature to detect change of wrapper
                    const signature = parent.outerHTML.split('>')[0];

                    if (currentWrapperType !== signature) {
                        // Create new wrapper matching original
                        currentWrapper = parent.cloneNode(false); // Shallow clone attributes
                        currentWrapperType = signature;
                        lineContent.appendChild(currentWrapper);
                    }

                    currentWrapper.appendChild(document.createTextNode(word.textContent));
                } else {
                    // Not special, just direct text
                    currentWrapper = null;
                    currentWrapperType = null;
                    lineContent.appendChild(document.createTextNode(word.textContent));
                }

                // Re-add spaces between words for natural spacing
                if (wordIdx < lineWords.length - 1) {
                    if (isSpecial && currentWrapper) {
                        currentWrapper.appendChild(document.createTextNode(' '));
                    } else {
                        lineContent.appendChild(document.createTextNode(' '));
                    }
                }
            });

            lineDiv.appendChild(lineContent);
            fragment.appendChild(lineDiv);
        });

        paragraph.innerHTML = '';
        paragraph.appendChild(fragment);
        paragraph.classList.add('processed-reveal');
    }

    // Run processing
    articleParagraphs.forEach(processTextReveal);

    // Setup Observer
    const observerOptions = {
        root: null,
        rootMargin: '0px',
        threshold: 0.1 // Trigger when 10% visible
    };

    const revealObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('is-visible');
            } else {
                // Remove class when out of view to reset animation
                entry.target.classList.remove('is-visible');
            }
        });
    }, observerOptions);

    document.querySelectorAll('.reveal-line').forEach(line => {
        revealObserver.observe(line);
    });

    // --- Components Inkbleed Initialization ---
    // Initialize components with threshold logic (Threshold 10)
    // Blur 1.5 is hardcoded in CSS
    const componentThreshold = 10;
    const componentThreshIndex = Math.round(Math.max(0, Math.min(100, componentThreshold)));
    transferFuncsComponents.forEach(f => f.setAttribute('tableValues', table[componentThreshIndex]));

    // --- Mom Image Inkbleed Animation ---
    // --- Mom Image & Shoes Main Images Inkbleed Animation ---
    const mainImages = document.querySelectorAll('.mom-image-section img, .shoes-main-image-section img, .money-image-section img, .soldier-video');
    const moneyImageControllers = []; // Store for access during hover/inactivity on money page
    const shoesImageControllers = []; // Store for access during inactivity on shoes page


    // Get the template filter
    const templateFilter = document.querySelector('#svgThreshold-mom-image');

    if (templateFilter) {
        mainImages.forEach((img, index) => {
            // 1. Create Unique Filter
            const newFilterId = `svgThreshold-main-${index}`;
            const newFilter = templateFilter.cloneNode(true);
            newFilter.id = newFilterId;

            // Append to SVG container
            templateFilter.parentElement.appendChild(newFilter);

            // 2. Select Transfer Functions within this NEW filter
            const newTransferFuncs = Array.from(newFilter.querySelectorAll('feFuncR, feFuncG, feFuncB, feFuncA'));

            // 3. Configure Values per specific image type
            let targetStartThresh = 0;
            let targetEndThresh = 45;
            let targetStartBlur = 1;
            let targetEndBlur = 0.1;
            let animationDuration = 2000;

            if (img.closest('.shoes-main-image-section')) {
                animationDuration = 1000;
            }

            if (img.closest('.money-image-section')) {
                animationDuration = 1000;
                targetEndBlur = 0.3; // Softer focus like side images
                targetEndThresh = 89;
            }

            if (img.classList.contains('soldier-video')) {
                targetEndBlur = 0.3; // Softer focus like side images
                targetEndThresh = 45;

                // SPECIAL: Kind Page Sharp Transition for Soldier Videos
                if (window.location.pathname.includes('kind.html')) {
                    animationDuration = 1; // Sharp/Instant transition
                }
            }

            if (img.src && img.src.includes('tax.png')) {
                targetEndThresh = 70;
                targetEndBlur = 1.5;
            }

            if (img.src && img.src.includes('fat_1.png')) {
                // Default is 45. 45 * 1.5 = 67.5
                targetEndThresh = 67.5;
            }

            // 4. Create Independent Controller
            const ctrl = new InkbleedController(
                `MAIN_IMAGE_${index}`,
                [img],
                newTransferFuncs,
                {
                    startThresh: targetStartThresh,
                    endThresh: targetEndThresh,
                    startBlur: targetStartBlur,
                    endBlur: targetEndBlur,
                    delay: 0,
                    duration: animationDuration,
                    pulseMaxThresh: targetEndThresh,
                    pulseMaxBlur: targetEndBlur,
                    filterUrl: `url(#${newFilterId})`
                }
            );

            // SPECIAL: Store money image controllers for inflation effects
            if (img.closest('.money-image-section')) {
                ctrl.restingThresh = targetEndThresh; // 89
                ctrl.restingBlur = targetEndBlur;     // 0.3
                moneyImageControllers.push(ctrl);
            }

            // SPECIAL: Store shoes image controllers for inflation effects
            if (img.closest('.shoes-main-image-section')) {
                ctrl.restingThresh = targetEndThresh; // 45
                ctrl.restingBlur = targetEndBlur;     // 0.1
                shoesImageControllers.push(ctrl);
            }


            // 5. Independent Observer (Exclude Kind Soldier Videos from Scroll Trigger)
            // 5. Independent Observer (Exclude Kind Soldier Videos from Scroll Trigger)
            if (img.classList.contains('soldier-video') && window.location.pathname.includes('kind.html')) {
                kindSoldierCtrls.push(ctrl);
            } else {
                new IntersectionObserver((entries) => {
                    entries.forEach(e => {
                        if (e.isIntersecting) {
                            ctrl.trigger();
                        } else {
                            ctrl.reset();
                        }
                    });
                }).observe(img);
            }
        });
    }

    // --- Side Images Inkbleed Animation ---
    // Specifically targeting mom_2, mom_3, mom_4, mom_5 AND index_2, index_3, index_4 AND footer images
    const sideImageMap = [
        { selector: 'img[src*="mom_2"]', filterId: 'side-2', transferClass: 'transfer-func-side-2' },
        { selector: 'img[src*="mom_3"]', filterId: 'side-3', transferClass: 'transfer-func-side-3' },
        { selector: 'img[src*="mom_4"]', filterId: 'side-4', transferClass: 'transfer-func-side-4' },
        { selector: 'img[src*="mom_5"]', filterId: 'side-5', transferClass: 'transfer-func-side-5' },
        { selector: 'img[src*="index_2"]', filterId: 'side-index-2', transferClass: 'transfer-func-side-index-2' },
        { selector: 'img[src*="index_3"]', filterId: 'side-index-3', transferClass: 'transfer-func-side-index-3' },
        { selector: 'img[src*="index_4"]', filterId: 'side-index-4', transferClass: 'transfer-func-side-index-4' },
        // Custom Resting Values & Behavior: Footer Images (No Entry anim, Static/No Inactivity)
        { selector: 'img[src*="footer_taxes"]', filterId: 'footer-1', transferClass: 'transfer-func-footer-1', restingThresh: 90, restingBlur: 0, noEntry: true, disableAnimation: true },
        { selector: 'img[src*="footer_grandpa"]', filterId: 'footer-2', transferClass: 'transfer-func-footer-2', noEntry: true, disableAnimation: true },
        { selector: 'img[src*="footer shoes"]', filterId: 'footer-3', transferClass: 'transfer-func-footer-3', noEntry: true, disableAnimation: true },
        { selector: 'img[src*="footer_money"]', filterId: 'footer-4', transferClass: 'transfer-func-footer-4', restingThresh: 80, restingBlur: 0, noEntry: true, disableAnimation: true }
    ];

    const sideImageControllers = []; // Store for access during hover

    sideImageMap.forEach(item => {
        const img = document.querySelector(item.selector);
        const transferFuncs = Array.from(document.getElementsByClassName(item.transferClass));

        // Defaults if not specified
        const restingThresh = item.restingThresh !== undefined ? item.restingThresh : 45;
        const restingBlur = item.restingBlur !== undefined ? item.restingBlur : 0.3;

        if (img && transferFuncs.length > 0) {
            // Apply Initial State Immediately if noEntry
            if (item.noEntry) {
                const threshIndex = Math.round(Math.max(0, Math.min(100, restingThresh)));
                transferFuncs.forEach(f => f.setAttribute('tableValues', table[threshIndex]));
                img.style.filter = `blur(${restingBlur}px) url(#svgThreshold-${item.filterId})`;
            }

            // Create Controller ONLY if entry animation is desired (and not static, though static implies no entry usually)
            if (!item.noEntry && !item.disableAnimation) {
                const ctrl = new InkbleedController(
                    `SIDE_IMAGE_${item.filterId}`,
                    [img],
                    transferFuncs,
                    {
                        startThresh: 0,
                        endThresh: restingThresh,
                        startBlur: 0.8,
                        endBlur: restingBlur,
                        delay: 0,
                        duration: 1000,
                        pulseMaxThresh: restingThresh, // No pulsing beyond resting
                        pulseMaxBlur: restingBlur,
                        filterUrl: `url(#svgThreshold-${item.filterId})`
                    }
                );

                // Individual Observer
                new IntersectionObserver((entries) => {
                    entries.forEach(e => {
                        if (e.isIntersecting) ctrl.trigger();
                        else ctrl.reset();
                    });
                }).observe(img);

                inkbleedControllers.push(ctrl);
                sideImageControllers.push(ctrl);
            }
        }
    });

    // --- Fat Page: Repeating Sport Videos Column ---
    const sportVideoControllers = [];

    function initSportVideosColumn() {
        const article = document.querySelector('.article-section[data-page="fat"]');
        if (!article) return;

        const leftColumn = document.querySelector('.side-sport-column.left');
        const rightColumn = document.querySelector('.side-sport-column.right');
        if (!leftColumn && !rightColumn) return;

        const videoFiles = [
            'sport_1.mp4', 'sport_2.mp4', 'sport_3.mp4', 'sport_4.mp4',
            'sport_5.mp4', 'sport_6.mp4', 'sport_7.mp4'
        ];

        const templateFilter = document.getElementById('svgThreshold-side-images');
        if (!templateFilter) return;

        const articleHeight = article.offsetHeight;

        function fillColumn(column, side, isRandom) {
            let currentHeight = 0;
            let videoIdx = 0;
            let files = [...videoFiles];
            if (isRandom) {
                // Shuffle array
                files.sort(() => Math.random() - 0.5);
            }

            while (currentHeight < articleHeight + 500) {
                const fileName = files[videoIdx % files.length];

                // Unique Filter for this side and index
                const newFilterId = `svgThreshold-sport-${side}-${videoIdx}`;
                const newFilter = templateFilter.cloneNode(true);
                newFilter.id = newFilterId;
                templateFilter.parentElement.appendChild(newFilter);

                const newTransferFuncs = Array.from(newFilter.querySelectorAll('feFuncR, feFuncG, feFuncB, feFuncA'));

                const video = document.createElement('video');
                video.src = `דימויים/${fileName}`;
                video.autoplay = true;
                video.loop = true;
                video.muted = true;
                video.playsInline = true;
                video.classList.add('sport-video');
                video.classList.add(`side-${side}`);
                video.setAttribute('data-side', side);
                video.setAttribute('data-idx', videoIdx);

                column.appendChild(video);

                const ctrl = new InkbleedController(
                    `SPORT_VIDEO_${side.toUpperCase()}_${videoIdx}`,
                    [video],
                    newTransferFuncs,
                    {
                        startThresh: 0,
                        endThresh: 45,
                        startBlur: 0.8,
                        endBlur: 0.3,
                        delay: 0,
                        duration: 1000,
                        pulseMaxThresh: 45,
                        pulseMaxBlur: 0.3,
                        filterUrl: `url(#${newFilterId})`
                    }
                );

                new IntersectionObserver((entries) => {
                    entries.forEach(e => {
                        if (e.isIntersecting) ctrl.trigger();
                        else ctrl.reset();
                    });
                }).observe(video);

                inkbleedControllers.push(ctrl);
                sportVideoControllers.push(ctrl);

                currentHeight += 215;
                videoIdx++;
                if (videoIdx > 50) break;
            }
        }

        if (leftColumn) fillColumn(leftColumn, 'left', false);
        if (rightColumn) fillColumn(rightColumn, 'right', true);
    }

    // Call it after article content is ready (Wait a tiny bit for offsets if needed)
    setTimeout(initSportVideosColumn, 100);


    // --- Article Hover Inkbleed Effect ---
    // Initialize the article filter with the configured threshold
    const articleThreshIndex = Math.round(Math.max(0, Math.min(100, INK_BLEED_THRESHOLD)));
    transferFuncsArticle.forEach(f => f.setAttribute('tableValues', table[articleThreshIndex]));

    // Use event delegation for hover effects since text is dynamically rebuilt
    const articleSection = document.querySelector('.article-section');

    // --- Ink Bleed Animation State (Moved to Scope) ---
    let activeInkbleedLink = null;
    const articleBlurState = {
        current: 0,
        target: 0,
        lastTime: 0,
        duration: 700 // Default duration default speed approx
    };
    let articleReqId = null;

    function animateArticleBlur(timestamp) {
        // Target ALL text wrappers, or fallback to sections if wrappers are missing
        let blurTargets = document.querySelectorAll('.article-section .article-text');
        if (blurTargets.length === 0) {
            blurTargets = document.querySelectorAll('.article-section');
        }

        if (blurTargets.length === 0) return;
        if (!articleBlurState.lastTime) articleBlurState.lastTime = timestamp;
        const dt = timestamp - articleBlurState.lastTime;
        articleBlurState.lastTime = timestamp;

        // Dynamic Speed based on distance and requested duration
        const animDuration = articleBlurState.duration || 700;
        const fullRange = 3.0; // Max expected blur
        const speed = fullRange / animDuration;

        const step = speed * dt;

        if (Math.abs(articleBlurState.target - articleBlurState.current) <= step) {
            // Close enough, snap to target
            articleBlurState.current = articleBlurState.target;
        } else if (articleBlurState.current < articleBlurState.target) {
            articleBlurState.current += step;
        } else {
            articleBlurState.current -= step;
        }

        // Apply filter to ALL targets
        blurTargets.forEach(target => {
            target.style.filter = `blur(${articleBlurState.current}px) url(#svgThreshold-article)`;
        });

        if (articleBlurState.current !== articleBlurState.target) {
            articleReqId = requestAnimationFrame(animateArticleBlur);
        } else {
            articleReqId = null;
            articleBlurState.lastTime = 0;

            // Cleanup if we reached 0 blur (fade out complete)
            if (articleBlurState.target === 0) {
                if (activeInkbleedLink) {
                    activeInkbleedLink.style.opacity = '1';
                    const clone = document.getElementById('temp-inkbleed-clone');
                    if (clone) clone.remove();
                    activeInkbleedLink = null;
                }
            }
        }
    }

    function triggerArticleBlur(targetVal) {
        articleBlurState.target = targetVal;
        if (!articleReqId) {
            articleBlurState.lastTime = 0;
            articleReqId = requestAnimationFrame(animateArticleBlur);
        }
    }

    // --- Side Image Hover Animation Logic (Global Progress) ---
    const sideImageHoverState = {
        currentBlur: 0.3, // Start at resting state
        targetBlur: 0.3,
        currentThresh: 45, // Start at resting state
        targetThresh: 45,
        lastTime: 0,
        duration: 1000 // 1s transition
    };
    let sideImageHoverReq = null;

    function animateSideImagesHover(timestamp) {
        if (!sideImageHoverState.lastTime) sideImageHoverState.lastTime = timestamp;
        const dt = timestamp - sideImageHoverState.lastTime;
        sideImageHoverState.lastTime = timestamp;

        const lerpFactor = 0.1; // Smooth ease

        // Updating Current Values
        // Threshold
        sideImageHoverState.currentThresh += (sideImageHoverState.targetThresh - sideImageHoverState.currentThresh) * lerpFactor;
        // Blur
        sideImageHoverState.currentBlur += (sideImageHoverState.targetBlur - sideImageHoverState.currentBlur) * lerpFactor;

        // Check for completion snap
        if (Math.abs(sideImageHoverState.targetBlur - sideImageHoverState.currentBlur) < 0.05) sideImageHoverState.currentBlur = sideImageHoverState.targetBlur;
        if (Math.abs(sideImageHoverState.targetThresh - sideImageHoverState.currentThresh) < 0.5) sideImageHoverState.currentThresh = sideImageHoverState.targetThresh;

        // Apply Values
        const threshIndex = Math.round(Math.max(0, Math.min(100, sideImageHoverState.currentThresh)));

        // Apply to all side image filters
        sideImageMap.forEach(item => {
            if (item.disableAnimation) return; // Skip static items

            const transferFuncs = document.getElementsByClassName(item.transferClass);
            Array.from(transferFuncs).forEach(f => f.setAttribute('tableValues', table[threshIndex]));

            // Apply CSS Blur
            const img = document.querySelector(item.selector);
            if (img) {
                // Must preserve the filter URL
                img.style.filter = `blur(${sideImageHoverState.currentBlur}px) url(#svgThreshold-${item.filterId})`;
            }
        });

        // ALSO Apply to Sport Videos if on Fat Page (Independent Filters)
        const sportVideos = document.querySelectorAll('.sport-video');
        if (sportVideos.length > 0) {
            sportVideos.forEach((v) => {
                const side = v.getAttribute('data-side');
                const idx = v.getAttribute('data-idx');
                const uniqueFilterId = `svgThreshold-sport-${side}-${idx}`;
                const filterEl = document.getElementById(uniqueFilterId);
                if (filterEl) {
                    const funcs = filterEl.querySelectorAll('feFuncR, feFuncG, feFuncB, feFuncA');
                    funcs.forEach(f => f.setAttribute('tableValues', table[threshIndex]));
                }
                v.style.filter = `blur(${sideImageHoverState.currentBlur}px) url(#${uniqueFilterId})`;
            });
        }


        if (sideImageHoverState.currentBlur !== sideImageHoverState.targetBlur || sideImageHoverState.currentThresh !== sideImageHoverState.targetThresh) {
            sideImageHoverReq = requestAnimationFrame(animateSideImagesHover);
        } else {
            sideImageHoverReq = null;
            sideImageHoverState.lastTime = 0;
        }
    }

    function triggerSideImagesHover(targetBlur, targetThresh) {
        // Stop conflicting controllers
        sideImageControllers.forEach(ctrl => {
            if (ctrl.reqId) cancelAnimationFrame(ctrl.reqId);
        });
        sportVideoControllers.forEach(ctrl => {
            if (ctrl.reqId) cancelAnimationFrame(ctrl.reqId);
        });


        sideImageHoverState.targetBlur = targetBlur;
        sideImageHoverState.targetThresh = targetThresh;
        if (!sideImageHoverReq) {
            sideImageHoverState.lastTime = 0;
            sideImageHoverReq = requestAnimationFrame(animateSideImagesHover);
        }
    }

    // --- Money Page Specific "Inflated" Logic ---
    const moneyImageHoverState = {
        currentBlur: 0.3,
        targetBlur: 0.3,
        currentThresh: 89,
        targetThresh: 89,
        lastTime: 0
    };
    let moneyImageHoverReq = null;

    function animateMoneyImagesHover(timestamp) {
        if (!moneyImageHoverState.lastTime) moneyImageHoverState.lastTime = timestamp;
        moneyImageHoverState.lastTime = timestamp;

        const lerpFactor = 0.1;
        moneyImageHoverState.currentThresh += (moneyImageHoverState.targetThresh - moneyImageHoverState.currentThresh) * lerpFactor;
        moneyImageHoverState.currentBlur += (moneyImageHoverState.targetBlur - moneyImageHoverState.currentBlur) * lerpFactor;

        if (Math.abs(moneyImageHoverState.targetBlur - moneyImageHoverState.currentBlur) < 0.01) moneyImageHoverState.currentBlur = moneyImageHoverState.targetBlur;
        if (Math.abs(moneyImageHoverState.targetThresh - moneyImageHoverState.currentThresh) < 0.1) moneyImageHoverState.currentThresh = moneyImageHoverState.targetThresh;

        moneyImageControllers.forEach(ctrl => {
            ctrl.applyValues(moneyImageHoverState.currentThresh, moneyImageHoverState.currentBlur);
        });

        if (moneyImageHoverState.currentBlur !== moneyImageHoverState.targetBlur || moneyImageHoverState.currentThresh !== moneyImageHoverState.targetThresh) {
            moneyImageHoverReq = requestAnimationFrame(animateMoneyImagesHover);
        } else {
            moneyImageHoverReq = null;
            moneyImageHoverState.lastTime = 0;
        }
    }

    function triggerMoneyImagesHover(isInflated) {
        // Stop main entry controllers for these images if running
        moneyImageControllers.forEach(ctrl => {
            if (ctrl.reqId) cancelAnimationFrame(ctrl.reqId);
        });

        if (isInflated) {
            moneyImageHoverState.targetBlur = 4.05; // 3x the previous extreme value (1.35)
            moneyImageHoverState.targetThresh = 89; // Return to final/resting value
        } else {
            moneyImageHoverState.targetBlur = 0.3;
            moneyImageHoverState.targetThresh = 89;
        }

        if (!moneyImageHoverReq) {
            moneyImageHoverState.lastTime = 0;
            moneyImageHoverReq = requestAnimationFrame(animateMoneyImagesHover);
        }
    }

    // --- Shoes Images Inactivity Logic (Inflated State) ---
    const shoesImageHoverState = {
        currentBlur: 0.1,    // Resting value
        targetBlur: 0.1,
        currentThresh: 45,   // Resting value
        targetThresh: 45,
        lastTime: 0,
        duration: 2000 // Slow transition like inactivity
    };
    let shoesImageHoverReq = null;

    function animateShoesImagesHover(timestamp) {
        if (!shoesImageHoverState.lastTime) shoesImageHoverState.lastTime = timestamp;
        const dt = timestamp - shoesImageHoverState.lastTime;
        shoesImageHoverState.lastTime = timestamp;

        const lerpFactor = 0.05; // Very smooth

        // Updating Current Values
        shoesImageHoverState.currentBlur += (shoesImageHoverState.targetBlur - shoesImageHoverState.currentBlur) * lerpFactor;

        // Check for completion snap
        if (Math.abs(shoesImageHoverState.targetBlur - shoesImageHoverState.currentBlur) < 0.01) {
            shoesImageHoverState.currentBlur = shoesImageHoverState.targetBlur;
        }

        const threshIndex = Math.round(Math.max(0, Math.min(100, shoesImageHoverState.currentThresh)));

        // Apply to all shoes image controllers
        shoesImageControllers.forEach(ctrl => {
            const transferFuncs = ctrl.transferFuncs;
            if (transferFuncs) {
                transferFuncs.forEach(f => f.setAttribute('tableValues', table[threshIndex]));
            }

            // Apply CSS Blur - updating the filter URL is crucial
            ctrl.elements.forEach(img => {
                // Must preserve the filter URL (we can get it from ctrl.filterUrl or parsing)
                // Since controllers store filterUrl, we use it.
                // However, ctrl.filterUrl contains "url(#...)", we need to combine.
                img.style.filter = `blur(${shoesImageHoverState.currentBlur}px) ${ctrl.config.filterUrl || ''}`;
            });
        });

        if (shoesImageHoverState.currentBlur !== shoesImageHoverState.targetBlur) {
            shoesImageHoverReq = requestAnimationFrame(animateShoesImagesHover);
        } else {
            shoesImageHoverReq = null;
            shoesImageHoverState.lastTime = 0;
        }
    }

    function triggerShoesImagesHover(isInflated) {
        // Stop main entry controllers if running to avoid conflict
        shoesImageControllers.forEach(ctrl => {
            if (ctrl.reqId) cancelAnimationFrame(ctrl.reqId);
        });

        if (isInflated) {
            shoesImageHoverState.targetBlur = 4.0; // Increased further to be very severe (was 2.0)
            shoesImageHoverState.targetThresh = 45; // Same as resting
        } else {
            shoesImageHoverState.targetBlur = 0.1;
            shoesImageHoverState.targetThresh = 45;
        }

        if (!shoesImageHoverReq) {
            shoesImageHoverState.lastTime = 0;
            shoesImageHoverReq = requestAnimationFrame(animateShoesImagesHover);
        }
    }


    const articleSections = document.querySelectorAll('.article-section');

    if (articleSections.length > 0) {
        articleSections.forEach(section => {
            // Target the text wrapper first, fallback to section
            const blurTarget = section.querySelector('.article-text') || section;

            // Clear filter on parent if we are targeting child (optimization)
            if (blurTarget !== section) {
                section.style.filter = 'none';
            }

            // Initialize Base State (Normal: Blur 0, Thresh 10) - Ensure it's set on specific target
            // We might be setting this multiple times but that's fine safe
            blurTarget.style.filter = `blur(0px) url(#svgThreshold-article)`;

            section.addEventListener('mouseover', (e) => {
                const link = e.target.closest('.custom-link');
                // Ensure we don't trigger if we are just moving inside the link logic
                if (link) {
                    // If switching links, clean up the previous one immediately to avoid stuck clones
                    if (activeInkbleedLink && activeInkbleedLink !== link) {
                        activeInkbleedLink.style.opacity = '1';
                        const oldClone = document.getElementById('temp-inkbleed-clone');
                        if (oldClone) oldClone.remove();
                    }
                    activeInkbleedLink = link;

                    // Check if clone already exists to avoid flickering re-creation
                    let clone = document.getElementById('temp-inkbleed-clone');
                    if (!clone) {
                        // 1. Create Clone
                        const rect = link.getBoundingClientRect();
                        clone = link.cloneNode(true);

                        // 2. Style Clone to match exactly and sit on top
                        const computed = window.getComputedStyle(link);

                        clone.style.position = 'absolute';
                        clone.style.top = (rect.top + window.pageYOffset) + 'px';
                        clone.style.left = (rect.left + window.pageXOffset) + 'px';
                        clone.style.width = rect.width + 'px';
                        clone.style.height = rect.height + 'px';
                        clone.style.margin = '0';
                        clone.style.pointerEvents = 'none'; // Pass events to underlying link
                        clone.style.zIndex = '10000';

                        // Copy font properties to ensure it matches losing parent context
                        clone.style.fontFamily = computed.fontFamily;
                        clone.style.fontSize = computed.fontSize;
                        clone.style.fontWeight = computed.fontWeight;
                        clone.style.fontStyle = computed.fontStyle;
                        clone.style.lineHeight = computed.lineHeight;
                        clone.style.letterSpacing = computed.letterSpacing;
                        clone.style.color = computed.color;
                        clone.style.textDecoration = computed.textDecoration;
                        clone.style.webkitTextStroke = computed.webkitTextStroke;

                        clone.id = 'temp-inkbleed-clone';
                        document.body.appendChild(clone);

                        // 3. Hide Original Link (Prevent blurred halo)
                        link.style.opacity = '0';

                        // 4. Apply Filter to Container (via JS Animation)
                        // Note: triggerArticleBlur targets ALL text wrappers now, so we don't need per-section target here
                        triggerArticleBlur(INK_BLEED_BLUR);

                        // 5. Trigger Side Images Hover (Blur 4, Thresh 60)
                        triggerSideImagesHover(4, 60);

                        if (window.location.pathname.includes('money.html')) {
                            triggerMoneyImagesHover(true);
                        }
                    }
                }
            });

            section.addEventListener('mouseout', (e) => {
                const link = e.target.closest('.custom-link');
                if (link) {
                    // Reset

                    // Only reset if we are actually LEAVING the link
                    // e.relatedTarget is where we went to.
                    // If we went to the clone? (pointer-events: none, so impossible)
                    // If we went to a child of the link? (unlikely as link contains text)
                    // e.target.contains(e.relatedTarget) check handles child logic
                    if (!link.contains(e.relatedTarget)) {
                        // Revert to Base State (Blur 0) - NOT 'none' to keep threshold active
                        triggerArticleBlur(0);

                        // Revert Side Images to Resting State (Blur 0.3, Thresh 45)
                        triggerSideImagesHover(0.3, 45);

                        if (window.location.pathname.includes('money.html')) {
                            triggerMoneyImagesHover(false);
                        }

                        // DO NOT restore link opacity here. Wait for animation to finish.
                    }
                }
            });
        });
    }

    const isTaxPage = window.location.pathname.includes('tax.html');
    const isKindPage = window.location.pathname.includes('kind.html');



    // --- Inactivity Popup Logic ---
    const inactivityPopup = document.getElementById('inactivity-popup');
    const popupTitleSpans = document.querySelectorAll('.popup-title-span');
    const popupBtns = document.querySelectorAll('.popup-btn');
    const transferFuncsPopup = Array.from(document.getElementsByClassName('transfer-func-popup'));
    const transferFuncsPopupBtnSnooze = Array.from(document.getElementsByClassName('transfer-func-popup-btn-snooze'));
    const transferFuncsPopupBtnYes = Array.from(document.getElementsByClassName('transfer-func-popup-btn-yes'));
    const transferFuncsPopupBtnNo = Array.from(document.getElementsByClassName('transfer-func-popup-btn-no'));

    let activityTimer;
    let popupAnimationReq;
    let popupStartTime = 0;

    // No changes needed to script.js as class names remain compatible.
    const POPUP_ANIM_DURATION = 5000; // 1.5s title + 1s buffer + 2.5s staggered buttons

    // Title Params
    const POPUP_START_BLUR = 18;
    const POPUP_END_BLUR = 6.3;
    const POPUP_START_THRESH = 85;
    const POPUP_END_THRESH = 5;

    // Button Params
    const POPUP_BTN_START_BLUR = 7.6;
    const POPUP_BTN_END_BLUR = 2.5;
    const POPUP_BTN_START_THRESH = 75;
    const POPUP_BTN_END_THRESH = 43;

    // Flag to track if the popup is currently active/visible to strict user interaction rules
    let isPopupVisible = false;

    // Helper to run one frame of animation (forward or backward)
    // direction: 1 (appear) or -1 (disappear)
    function runPopupAnimationStep(progress, direction) {
        // Total duration: 5.0s (5000ms)
        // 0.0s - 1.5s: Title (0.0 to 0.3)
        // 1.5s - 2.5s: Buffer (0.3 to 0.5)
        // 2.5s - 3.5s: SNOOZE? (0.5 to 0.7)
        // 3.0s - 4.0s: YES (0.6 to 0.8)
        // 3.5s - 4.5s: NO (0.7 to 0.9)

        const titleEnd = 1.5 / 5.0;
        const snoozeStart = 2.5 / 5.0;
        const yesStart = 3.0 / 5.0;
        const noStart = 3.5 / 5.0;
        const btnRevealDuration = 1.0 / 5.0;

        // Path-specific reverse behavior check
        // If not tax page, we might maintain legacy (broken/instant) behavior if desired, 
        // but let's make it work correctly for tax as requested.
        const useCorrectReverse = isTaxPage;

        // Effective progress: 0->1 for show, 1->0 for hide (if using correct reverse)
        const effProgress = (direction === 1 || !useCorrectReverse) ? progress : (1 - progress);

        const isTaxReversal = (direction === -1 && isTaxPage);

        // Title Progress
        let currentTitleProgress;
        if (direction === 1 || !useCorrectReverse) {
            currentTitleProgress = Math.min(1, effProgress / titleEnd);
        } else {
            currentTitleProgress = Math.min(1, effProgress / titleEnd);
        }

        const titleE = isTaxReversal ? (1 - Math.pow(1 - effProgress, 3)) : (1 - Math.pow(1 - currentTitleProgress, 3));

        // Individual Button Progress
        function getBtnE(p, start) {
            const prog = Math.max(0, Math.min(1, (p - start) / btnRevealDuration));
            return 1 - Math.pow(1 - prog, 3);
        }

        const snoozeE = isTaxReversal ? (1 - Math.pow(1 - effProgress, 3)) : getBtnE(effProgress, snoozeStart);
        const yesE = isTaxReversal ? (1 - Math.pow(1 - effProgress, 3)) : getBtnE(effProgress, yesStart);
        const noE = isTaxReversal ? (1 - Math.pow(1 - effProgress, 3)) : getBtnE(effProgress, noStart);

        // Always interpolate from Start (Distorted) to End (Clear)
        // The direction is handled by effProgress moving from 1 back to 0.
        let targetStartBlur = POPUP_START_BLUR;
        let targetEndBlur = POPUP_END_BLUR;
        let targetStartThresh = POPUP_START_THRESH;
        let targetEndThresh = POPUP_END_THRESH;

        let btnStartBlur = POPUP_BTN_START_BLUR;
        let btnEndBlur = POPUP_BTN_END_BLUR;
        let btnStartThresh = POPUP_BTN_START_THRESH;
        let btnEndThresh = POPUP_BTN_END_THRESH;

        // Legacy/Existing mismatch fix for non-tax pages if we want to preserve "instant" feel
        if (direction === -1 && !useCorrectReverse) {
            // This is what it was doing: snapping to distorted and slowly becoming clear again? 
            // Or just snapping. If it snaps, it's because progress=0 => 1-0=1 => end values.
            // Let's just keep the fix simple.
        }

        // Apply Title Values
        const currentBlur = targetStartBlur + (targetEndBlur - targetStartBlur) * titleE;
        const currentThresh = targetStartThresh + (targetEndThresh - targetStartThresh) * titleE;
        const threshIndex = Math.round(Math.max(0, Math.min(100, currentThresh)));

        if (transferFuncsPopup.length) {
            transferFuncsPopup.forEach(f => f.setAttribute('tableValues', table[threshIndex]));
        }
        popupTitleSpans.forEach(span => {
            span.style.filter = `blur(${currentBlur}px) url(#svgThreshold-popup)`;
        });

        // Apply Buttons Staggered
        popupBtns.forEach(btn => {
            let e, filters, url;
            const text = btn.textContent.trim().toUpperCase();

            if (btn.classList.contains('snooze-btn')) {
                e = snoozeE;
                filters = transferFuncsPopupBtnSnooze;
                url = 'url(#svgThreshold-popup-btn-snooze)';
            } else if (text === 'YES') {
                e = yesE;
                filters = transferFuncsPopupBtnYes;
                url = 'url(#svgThreshold-popup-btn-yes)';
            } else {
                e = noE;
                filters = transferFuncsPopupBtnNo;
                url = 'url(#svgThreshold-popup-btn-no)';
            }

            const blur = btnStartBlur + (btnEndBlur - btnStartBlur) * e;
            const thresh = btnStartThresh + (btnEndThresh - btnStartThresh) * e;
            const threshIdx = Math.round(Math.max(0, Math.min(100, thresh)));

            if (filters.length) {
                filters.forEach(f => f.setAttribute('tableValues', table[threshIdx]));
            }
            btn.style.filter = `blur(${blur}px) ${url}`;
        });
    }

    function animatePopup(timestamp) {
        if (!popupStartTime) popupStartTime = timestamp;
        const progress = Math.min(1, (timestamp - popupStartTime) / POPUP_ANIM_DURATION);

        runPopupAnimationStep(progress, 1); // 1 = Show

        if (progress < 1) {
            popupAnimationReq = requestAnimationFrame(animatePopup);
        }
    }

    function animateDismiss(timestamp) {
        if (!popupStartTime) popupStartTime = timestamp;
        const duration = isTaxPage ? 1000 : POPUP_ANIM_DURATION;
        const progress = Math.min(1, (timestamp - popupStartTime) / duration);

        runPopupAnimationStep(progress, -1); // -1 = Hide

        if (progress < 1) {
            popupAnimationReq = requestAnimationFrame(animateDismiss);
        } else {
            // Done
            if (inactivityPopup) {
                inactivityPopup.style.display = 'none';
                isPopupVisible = false;
                resetInactivityTimer(); // Restart monitoring
            }
        }
    }

    // --- Mom Image Visibility Tracking for Popup Suppression ---
    let isMomImageVisible = false;
    const momImageForPopup = document.querySelector('.mom-image-section img');
    if (momImageForPopup) {
        new IntersectionObserver((entries) => {
            entries.forEach(e => {
                isMomImageVisible = e.isIntersecting;
            });
        }).observe(momImageForPopup);
    }

    function showPopup() {
        // Restrict to tax.html and kind.html
        if (!isTaxPage && !isKindPage) return;

        if (visibleHeadlines.size > 0) return; // Do not show if headlines are visible

        // Show if main Mom Image is visible ONLY if NOT on tax page
        if (isMomImageVisible && !isTaxPage) return;

        if (inactivityPopup && !isPopupVisible) {
            // ALSO trigger site-wide inactivity effects when popup appears
            // User requested: 2-second buffer from the moment the popup rises
            setTimeout(() => {
                if (window.location.pathname.includes('kind.html')) {
                    // Force inactivity on kind.html and lock it
                    triggerInactivity(true);
                    isLockedInactive = true;
                } else {
                    triggerInactivity();
                }
            }, 2000);

            // Ensure buttons are always YES / NO
            if (popupBtns.length >= 2) {
                popupBtns[0].textContent = 'yes';
                popupBtns[1].style.removeProperty('display');
            }

            isPopupVisible = true;
            inactivityPopup.style.display = 'flex';
            popupStartTime = 0;
            cancelAnimationFrame(popupAnimationReq);
            popupAnimationReq = requestAnimationFrame(animatePopup);

            // Also pause video timer if popup is showing?
            // User requirement: "If popup rises... 2s later trigger inactivity". 
            // If they wait 15s total, video should play?
            // Usually popup acts as a block. Let's clear video timer to avoid conflict on top of popup.
            clearTimeout(videoInactivityTimer);
        }
    }

    function dismissPopup() {
        if (isPopupVisible) {
            // Start reverse animation
            popupStartTime = 0;
            cancelAnimationFrame(popupAnimationReq);
            popupAnimationReq = requestAnimationFrame(animateDismiss);
        }
    }

    function resetInactivityTimer() {
        // NEW: If global video is playing, do NOT reset timer. Video is unstoppable.
        const video = document.getElementById('global-inkbleed-video');
        if (video && video.style.display !== 'none') return;
        // If state is locked (kind.html sticky effect), do not reset the timer or logic
        if (typeof isLockedInactive !== 'undefined' && isLockedInactive) return;

        // Condition: Only trigger original behavior if NOT on kind.html, NOT on sleep.html, NOT on panic.html
        // On kind.html, showPopup is triggered by the video sequence instead.
        if (window.location.pathname.includes('kind.html') || window.location.pathname.includes('sleep.html') || window.location.pathname.includes('panic.html')) return;

        // On tax.html, we use the specific header-visibility logic. 
        // When resetInactivityTimer is called (e.g. after popup dismiss), we re-check that logic.
        if (window.location.pathname.includes('tax.html')) {
            checkTaxPopupTrigger();
            return;
        }

        // Only reset if popup is NOT visible. If visible, lock it until user clicks NO.
        if (!isPopupVisible) {
            clearTimeout(activityTimer);
            clearTimeout(videoInactivityTimer);

            activityTimer = setTimeout(showPopup, 5000); // 5 seconds
            videoInactivityTimer = setTimeout(triggerInactivityVideo, 120000); // 120 seconds
        }
    }

    // --- Global Video Inactivity Logic ---
    let videoInactivityTimer;

    // Inject the video element if it doesn't exist
    function injectGlobalVideoOverlay() {
        if (!document.getElementById('global-inkbleed-video')) {
            const video = document.createElement('video');
            video.id = 'global-inkbleed-video';
            video.className = 'global-video-overlay';
            video.muted = true;
            video.playsInline = true;
            video.preload = 'auto';
            video.loop = false; // Play once and then redirect

            const source = document.createElement('source');
            source.src = 'דימויים/INKBLEED.mp4';
            source.type = 'video/mp4';

            video.appendChild(source);

            // Redirect to sleep.html when video ends
            video.onended = () => {
                window.location.href = 'sleep.html';
            };

            document.body.appendChild(video);
        }
    }

    let isReversingVideo = false;
    let reverseVideoInterval = null;

    function triggerInactivityVideo() {
        injectGlobalVideoOverlay();
        const video = document.getElementById('global-inkbleed-video');
        if (video) {
            isReversingVideo = false;
            if (reverseVideoInterval) cancelAnimationFrame(reverseVideoInterval);
            video.style.display = 'block';
            video.play().catch(e => console.error("Global video play failed", e));
        }
    }

    function resetGlobalVideo(onComplete) {
        const video = document.getElementById('global-inkbleed-video');
        if (video && video.style.display !== 'none' && !isReversingVideo) {
            isReversingVideo = true;
            video.pause();

            // Wait 0.5 seconds then reverse
            setTimeout(() => {
                const step = () => {
                    if (video.currentTime > 0) {
                        video.currentTime = Math.max(0, video.currentTime - 0.1); // Adjust speed if needed
                        reverseVideoInterval = requestAnimationFrame(step);
                    } else {
                        video.style.display = 'none';
                        video.currentTime = 0;
                        isReversingVideo = false;
                        if (onComplete) onComplete();
                    }
                };
                reverseVideoInterval = requestAnimationFrame(step);
            }, 500);
        } else if (onComplete) {
            // If video not active or already reversing, we should still ensure the callback triggers if needed,
            // but for this specific logic, resetInactivity handles the "not active" case.
            // Still, adding safety for other callers if any.
            if (!isReversingVideo) onComplete();
        }
    }

    // Bind Buttons

    // Bind Buttons
    if (popupBtns.length >= 2) {
        // YES / fine, yes button (Index 0)
        const btnYes = popupBtns[0];
        btnYes.addEventListener('click', (e) => {
            e.stopPropagation();
            // User requested YES to act as NEXT and follow with persistent popup
            sessionStorage.setItem('persistentPopup', 'true');
            navigateToRandomPage();
        });

        // NO button (Index 1)
        const btnNo = popupBtns[1];
        btnNo.addEventListener('click', (e) => {
            e.stopPropagation();

            // Trigger video overlay if on kind.html
            if (window.location.pathname.includes('kind.html')) {
                const video = document.getElementById('inkbleed-overlay');
                if (video) {
                    video.style.display = 'block';
                    video.play();
                }
                // Do NOT dismiss popup on kind.html as per user request
            } else {
                dismissPopup();
            }

            // Clicking NO stops the persistence
            sessionStorage.removeItem('persistentPopup');
        });

        // Redirect when inkbleed video ends (kind.html)
        if (isKindPage) {
            const video = document.getElementById('inkbleed-overlay');
            if (video) {
                video.onended = () => {
                    window.location.href = 'panic.html';
                };
            }
        }
    }

    // Initialize timer
    resetInactivityTimer();

    // Persistent Popup Logic: If user clicked YES on a previous page, trigger popup automatically
    if (sessionStorage.getItem('persistentPopup') === 'true') {
        // Use a 2-second buffer to allow page to load/settle
        setTimeout(() => {
            showPopup();
        }, 2000);
    }

    // Listen for activity
    document.addEventListener('mousemove', resetInactivityTimer);
    document.addEventListener('scroll', resetInactivityTimer);
    document.addEventListener('keydown', resetInactivityTimer);
    document.addEventListener('click', (e) => {
        // If clicking 'NO', handled by specific listener. 
        // Generalized click should just reset timer if popup not visible.
        resetInactivityTimer();
    });



    // --- Page Transition Animation ---
    function navigateToRandomPage() {
        // Pool: index.html, teacher.html, tax.html (excluding count.html)
        const availablePages = ['index.html', 'teacher.html', 'tax.html', 'money.html', 'shoes.html', 'kind.html', 'fat.html'];

        // Get current page filename
        const currentPath = window.location.pathname;
        const currentPage = currentPath.substring(currentPath.lastIndexOf('/') + 1) || 'index.html';

        // Filter out current page to ensure navigation always happens
        const pool = availablePages.filter(p => p !== currentPage);

        // Pick random target
        const targetPage = pool[Math.floor(Math.random() * pool.length)];

        // Check Immediate Transition Condition:
        // If no headlines are currently within the browser boundaries, navigate concurrently without animation.
        if (visibleHeadlines.size === 0) {
            sessionStorage.setItem('skipIntroAnimation', 'true'); // Optional: Maintain fast entry on next page too? Assuming yes.
            window.location.href = targetPage;
            return;
        }

        // Set flag for next page load
        sessionStorage.setItem('skipIntroAnimation', 'true');

        // Trigger reverse on all controllers

        let completedCount = 0;
        const total = inkbleedControllers.length;

        if (total === 0) {
            window.location.href = targetPage;
            return;
        }

        // Reverse ALL controllers
        inkbleedControllers.forEach(ctrl => {
            ctrl.reverse(() => {
                completedCount++;
                if (completedCount === total) {
                    window.location.href = targetPage;
                }
            });
        });

        // Safety timeout
        setTimeout(() => {
            window.location.href = targetPage;
        }, 2500);
    }

    // --- Page Transition Animation ---
    const nextLinks = document.querySelectorAll('.next-link');
    nextLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            navigateToRandomPage();
        });
    });

    // --- Inactivity Logic ---
    let inactivityTimer;
    let isInactive = false;

    // Helper: Generic Blur Animator
    // Manages a list of active animations to prevent conflicts
    const activeAnimations = new Map();

    function animateProperty(id, updateFn, startVal, targetVal, duration = 2000) {
        const startTime = performance.now();
        const initialVal = startVal;

        // Cancel existing animation for this ID
        if (activeAnimations.has(id)) {
            cancelAnimationFrame(activeAnimations.get(id));
        }

        function loop(now) {
            const elapsed = now - startTime;
            const progress = Math.min(elapsed / duration, 1);
            // Ease out cubic
            const ease = 1 - Math.pow(1 - progress, 3);

            const current = initialVal + (targetVal - initialVal) * ease;
            updateFn(current);

            if (progress < 1) {
                activeAnimations.set(id, requestAnimationFrame(loop));
            } else {
                activeAnimations.delete(id);
            }
        }

        activeAnimations.set(id, requestAnimationFrame(loop));
    }

    // Target Elements
    // Small Text Row components
    const smallTextComponents = document.querySelectorAll('.small-text-row .inkbleed-component');
    // Footer Items
    const footerItems = document.querySelectorAll('.footer-item');
    // Footer Label
    const footerLabel = document.querySelector('.footer-label');
    // Article Closer
    const articleCloser = document.querySelector('.article-closer');
    // Chatter Content
    const chatterContent = document.querySelector('.chatter-content');

    // Track current states (approximate initial values)
    const state = {
        smallText: 0.2, // Initial default
        footer: 0.6,    // Initial default
        footerLabel: 0, // Initial default
        articleCloser: 0, // Initial default
        chatterContent: 0 // Initial default
    };

    function restoreInkbleedRestingStates() {
        // 1. Restore Small Text Row (0.2px)
        animateProperty('smallText', (val) => {
            state.smallText = val;
            smallTextComponents.forEach(el => {
                el.style.filter = `blur(${val}px) url(#svgThreshold-components)`;
            });
        }, state.smallText, 0.2, 2000);

        // 2. Restore Footer (0.6px)
        animateProperty('footer', (val) => {
            state.footer = val;
            footerItems.forEach(el => {
                el.style.filter = `blur(${val}px) url(#svgThreshold-components)`;
            });
        }, state.footer, 0.6, 2000);

        // 3. Restore Footer Label (0px)
        if (footerLabel) {
            animateProperty('footerLabel', (val) => {
                state.footerLabel = val;
                footerLabel.style.filter = `blur(${val}px) url(#svgThreshold-components)`;
            }, state.footerLabel, 0, 2000);
        }

        // 4. Restore Article Closer (0px)
        if (articleCloser) {
            animateProperty('articleCloser', (val) => {
                state.articleCloser = val;
                articleCloser.style.filter = `blur(${val}px) url(#svgThreshold-components)`;
            }, state.articleCloser, 0, 2000);
        }

        // 5. Restore Chatter Content (0px)
        if (chatterContent) {
            animateProperty('chatterContent', (val) => {
                state.chatterContent = val;
                chatterContent.style.filter = `blur(${val}px) url(#svgThreshold-components)`;
            }, state.chatterContent, 0, 2000);
        }

        // 6. Restore Article Blur
        articleBlurState.target = 0;
        articleBlurState.duration = 2000;

        // 7. Restore Side Images to Resting State
        triggerSideImagesHover(0.3, 45);

        // 8. Restore Money Images to Resting State
        if (window.location.pathname.includes('money.html')) {
            triggerMoneyImagesHover(false);
        }

        // 9. Restore Shoes Images to Resting State
        if (window.location.pathname.includes('shoes.html')) {
            triggerShoesImagesHover(false);
        }

        if (!articleReqId) {
            articleBlurState.lastTime = 0;
            articleReqId = requestAnimationFrame(animateArticleBlur);
        }
    }

    function resetInactivity() {
        // NEW: If global video is playing, do NOT reset state. Video is unstoppable.
        const video = document.getElementById('global-inkbleed-video');
        if (video && video.style.display !== 'none') return;

        // If state is locked (kind.html sticky effect), on sleep.html, or on panic.html, do not revert to active state
        if (isLockedInactive || window.location.pathname.includes('sleep.html') || window.location.pathname.includes('panic.html')) return;

        if (isInactive) {
            isInactive = false;
            document.body.classList.remove('website-inactive');

            const video = document.getElementById('global-inkbleed-video');
            const isVideoVisible = video && video.style.display !== 'none';

            if (isVideoVisible) {
                // Defer visual reset until video finish reversing
                resetGlobalVideo(restoreInkbleedRestingStates);
            } else {
                // Immediate visual reset + ensure video is hidden (if it was somehow pending)
                resetGlobalVideo();
                restoreInkbleedRestingStates();
            }

            // Global overwrite: if hovering a link right as we return, maintain link blur
            // This needs to happen AFTER or AS PART OF the restoration to ensure correctness
            const hoveringLink = document.querySelector('.custom-link:hover');
            if (hoveringLink) {
                // If hovering, we adjust the targets we just set in restoreInkbleedRestingStates
                articleBlurState.target = 2.7;
                triggerSideImagesHover(4, 60);
                if (window.location.pathname.includes('money.html')) {
                    triggerMoneyImagesHover(true);
                }
                if (window.location.pathname.includes('shoes.html')) {
                    triggerShoesImagesHover(true);
                }
            }
        }

        clearTimeout(inactivityTimer);
        inactivityTimer = setTimeout(triggerInactivity, 7000); // 7 seconds

        // Sheep Video Inactivity Logic Removed
    }

    function findEmptySpot(width, height) {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const maxAttempts = 50;

        for (let i = 0; i < maxAttempts; i++) {
            const x = Math.random() * (vw - width);
            const y = Math.random() * (vh - height);

            // Points to check: center, 4 corners
            const points = [
                [x + width / 2, y + height / 2],
                [x + 10, y + 10],
                [x + width - 10, y + 10],
                [x + 10, y + height - 10],
                [x + width - 10, y + height - 10]
            ];

            let isClear = true;
            for (const [px, py] of points) {
                const elements = document.elementsFromPoint(px, py);
                const hasBlockingElement = elements.some(el => {
                    const tag = el.tagName.toLowerCase();
                    if (tag === 'html' || tag === 'body' || el.classList.contains('grid-container')) return false;

                    return true;
                });

                if (hasBlockingElement) {
                    isClear = false;
                    break;
                }
            }

            if (isClear) return { x, y };
        }
        return { x: Math.random() * (vw - width), y: Math.random() * (vh - height) };
    }



    function triggerInactivity(force = false) {
        if (!force && visibleHeadlines.size > 0) return; // Do not trigger if headlines are visible unless forced
        if (isInactive || window.location.pathname.includes('sleep.html') || window.location.pathname.includes('panic.html')) return; // Already inactive or on sleep/panic page
        isInactive = true;
        document.body.classList.add('website-inactive');

        // 1. Animate Small Text Row (-> 1.5px)
        animateProperty('smallText', (val) => {
            state.smallText = val;
            smallTextComponents.forEach(el => {
                el.style.filter = `blur(${val}px) url(#svgThreshold-components)`;
            });
        }, state.smallText, 1.5, 5000);

        // 2. Animate Footer (-> 2.9px)
        animateProperty('footer', (val) => {
            state.footer = val;
            footerItems.forEach(el => {
                el.style.filter = `blur(${val}px) url(#svgThreshold-components)`;
            });
        }, state.footer, 2.9, 5000);

        // 3. Animate Footer Label (-> 2.0px)
        if (footerLabel) {
            animateProperty('footerLabel', (val) => {
                state.footerLabel = val;
                footerLabel.style.filter = `blur(${val}px) url(#svgThreshold-components)`;
            }, state.footerLabel, 2.0, 5000);
        }

        // 4. Animate Article Closer (-> 3.0px)
        if (articleCloser) {
            animateProperty('articleCloser', (val) => {
                state.articleCloser = val;
                articleCloser.style.filter = `blur(${val}px) url(#svgThreshold-components)`;
            }, state.articleCloser, 3.0, 5000);
        }

        // 5. Animate Chatter Content (-> 1.8px)
        if (chatterContent) {
            animateProperty('chatterContent', (val) => {
                state.chatterContent = val;
                chatterContent.style.filter = `blur(${val}px) url(#svgThreshold-components)`;
            }, state.chatterContent, 1.8, 5000);
        }

        // 3. Animate Article (-> 2.7px) - Uses existing loop with modified speed
        if (articleSection) {
            articleBlurState.target = 2.7;
            articleBlurState.duration = 5000;
            articleBlurState.lastTime = 0;
            if (!articleReqId) {
                articleReqId = requestAnimationFrame(animateArticleBlur);
            }

            // 4. Animate Side Images (-> Blur 4, Thresh 60)
            triggerSideImagesHover(4, 60);

            if (window.location.pathname.includes('money.html')) {
                triggerMoneyImagesHover(true);
            }
            if (window.location.pathname.includes('shoes.html')) {
                triggerShoesImagesHover(true);
            }
        }
    }

    // Listen for interactions on the whole document
    const interactionEvents = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
    interactionEvents.forEach(evt => {
        document.addEventListener(evt, resetInactivity, { passive: true });
    });

    // Initialize
    resetInactivity();

    resetInactivity();

    // --- Components Inkbleed Initialization ---
    // Initialize Count Images Threshold (45)
    const countThreshold = 45;
    const countThreshIndex = Math.round(Math.max(0, Math.min(100, countThreshold)));
    const transferFuncsCount = Array.from(document.getElementsByClassName('transfer-func-count'));
    if (transferFuncsCount.length > 0) {
        transferFuncsCount.forEach(f => f.setAttribute('tableValues', table[countThreshIndex]));
    }

    // --- Count Images Dynamic Generation & Animation ---
    const goatContainer2 = document.getElementById('goat-container-2');
    const goatContainer3 = document.getElementById('goat-container-3');
    const globalSvg = document.querySelector('svg'); // Assuming the main SVG container is available

    if (goatContainer2 && goatContainer3 && globalSvg) {
        const rowsToGenerate = 40;
        let countImgIdCounter = 0;

        // Helper to create a unique filter for an image
        const createFilterForImage = (uniqueId) => {
            const filterId = `svgThreshold-count-${uniqueId}`;
            const transferClass = `transfer-func-count-${uniqueId}`;

            // Create filter element
            const filter = document.createElementNS("http://www.w3.org/2000/svg", "filter");
            filter.id = filterId;

            // Saturation
            const feColorMatrix = document.createElementNS("http://www.w3.org/2000/svg", "feColorMatrix");
            feColorMatrix.setAttribute("type", "saturate");
            feColorMatrix.setAttribute("values", "0");
            filter.appendChild(feColorMatrix);

            // Component Transfer
            const feComponentTransfer = document.createElementNS("http://www.w3.org/2000/svg", "feComponentTransfer");

            ['R', 'G', 'B', 'A'].forEach(channel => {
                const func = document.createElementNS("http://www.w3.org/2000/svg", `feFunc${channel}`);
                func.setAttribute("type", "discrete");
                func.setAttribute("tableValues", "0 1"); // Default
                func.classList.add(transferClass);
                // We need to be able to select this later for the controller
                feComponentTransfer.appendChild(func);
            });

            filter.appendChild(feComponentTransfer);
            globalSvg.appendChild(filter);

            return { filterId, transferClass };
        };

        const setupInkbleedForImage = (img) => {
            countImgIdCounter++;
            const { filterId, transferClass } = createFilterForImage(countImgIdCounter);

            // Get the transfer function elements we just created
            const transferFuncs = Array.from(document.getElementsByClassName(transferClass));

            // Create Controller
            // Start: blur=3, threshold=0. End: blur=0, threshold=45. Duration: 1s.
            const ctrl = new InkbleedController(
                `COUNT_IMG_${countImgIdCounter}`,
                [img],
                transferFuncs,
                {
                    startThresh: 0,
                    endThresh: 20,
                    startBlur: 3,
                    endBlur: 0,
                    delay: 0,
                    duration: 1000,
                    noPulse: true,
                    pulseMaxThresh: 20, // No pulsing
                    pulseMaxBlur: 0,    // No pulsing
                    filterUrl: `url(#${filterId})`
                }
            );

            // Observer
            new IntersectionObserver((entries) => {
                entries.forEach(e => {
                    if (e.isIntersecting) ctrl.trigger();
                    else ctrl.reset();
                });
            }).observe(img);

            // Add to global controllers list if needed for page transitions
            inkbleedControllers.push(ctrl);
        };

        for (let i = 0; i < rowsToGenerate; i++) {
            const createGoatRow = () => {
                const row = document.createElement('div');
                row.classList.add('goat-row');

                const img1 = document.createElement('img');
                img1.src = 'דימויים/count.jpeg';
                img1.classList.add('goat-img');
                img1.alt = 'goat';
                setupInkbleedForImage(img1);

                const img2 = document.createElement('img');
                img2.src = 'דימויים/count.jpeg';
                img2.classList.add('goat-img');
                img2.alt = 'goat';
                setupInkbleedForImage(img2);

                row.appendChild(img1);
                row.appendChild(img2);
                return row;
            };

            goatContainer2.appendChild(createGoatRow());
            goatContainer3.appendChild(createGoatRow());
        }

        // Apply to static footer images
        const footerGoatImages = document.querySelectorAll('.footer-item .goat-img');
        footerGoatImages.forEach(img => {
            setupInkbleedForImage(img);
        });
    }

});
