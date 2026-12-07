/**
 * NOVA — Scientific Calculator UI Controller
 * ------------------------------------------
 * Coordinates DOM rendering, user interactions, keyboard shortcuts,
 * memory registers, theme persistence, localStorage history, and
 * delegates all mathematical evaluation to NovaEngine.
 */

(function () {
    'use strict';

    const STORAGE_KEYS = {
        THEME: 'nova_calc_theme',
        HISTORY: 'nova_calc_history',
        ANGLE: 'nova_calc_angle',
        MODE: 'nova_calc_mode',
        MEMORY: 'nova_calc_memory'
    };

    const MAX_HISTORY_ITEMS = 50;

    // Smart token suffixes for clean Backspace deletion
    const MULTI_CHAR_TOKENS = [
        'sinh⁻¹(',
        'cosh⁻¹(',
        'tanh⁻¹(',
        'sin⁻¹(',
        'cos⁻¹(',
        'tan⁻¹(',
        'sinh(',
        'cosh(',
        'tanh(',
        'sqrt(',
        'cbrt(',
        'sin(',
        'cos(',
        'tan(',
        'abs(',
        '10^(',
        'mod ',
        ' mod ',
        'log(',
        'e^(',
        'ln(',
        '√(',
        '∛(',
        'ANS'
    ];

    // Application State
    const state = {
        expression: '',
        result: '0',
        lastNumericResult: 0,
        justEvaluated: false,
        hasError: false,
        angleMode: 'DEG',
        calcMode: 'scientific',
        isSecondMode: false,
        forceSciNotation: false,
        hasMemory: false,
        memoryValue: 0,
        history: [],
        historyCollapsedDesktop: false
    };

    // DOM Elements
    const els = {
        html: document.documentElement,
        workspace: document.getElementById('workspace'),
        displayPanel: document.querySelector('.display-panel'),
        expressionDisplay: document.getElementById('expression-display'),
        resultDisplay: document.getElementById('result-display'),
        previewDisplay: document.getElementById('preview-display'),
        ansIndicator: document.getElementById('ans-indicator'),
        angleIndicator: document.getElementById('angle-indicator'),
        sciNotationIndicator: document.getElementById('sci-notation-indicator'),
        memoryIndicator: document.getElementById('memory-indicator'),
        btnDegRad: document.getElementById('btn-deg-rad'),
        btnSecond: document.getElementById('btn-second'),
        btnSciToggle: document.getElementById('btn-sci-toggle'),
        scientificKeypad: document.getElementById('scientific-keypad'),
        modeStandard: document.getElementById('mode-standard'),
        modeScientific: document.getElementById('mode-scientific'),
        themeToggle: document.getElementById('theme-toggle'),
        historyToggle: document.getElementById('history-toggle'),
        historyBadge: document.getElementById('history-badge'),
        fullscreenToggle: document.getElementById('fullscreen-toggle'),
        copyResultBtn: document.getElementById('copy-result-btn'),
        historyPanel: document.getElementById('history-panel'),
        historyBackdrop: document.getElementById('history-backdrop'),
        closeHistoryBtn: document.getElementById('close-history-btn'),
        clearHistoryBtn: document.getElementById('clear-history-btn'),
        clearConfirmBar: document.getElementById('clear-confirm-bar'),
        confirmClearYes: document.getElementById('confirm-clear-yes'),
        confirmClearNo: document.getElementById('confirm-clear-no'),
        historyList: document.getElementById('history-list'),
        historyEmpty: document.getElementById('history-empty'),
        historyCount: document.getElementById('history-count'),
        toast: document.getElementById('toast')
    };

    let toastTimer = null;

    /* ======================================================================
       Storage Helpers (Fail-safe for restricted environments)
       ====================================================================== */
    function safeGetStorage(key, fallback = null) {
        try {
            const val = localStorage.getItem(key);
            return val !== null ? val : fallback;
        } catch {
            return fallback;
        }
    }

    function safeSetStorage(key, value) {
        try {
            localStorage.setItem(key, value);
        } catch {
            // Ignore storage quota or privacy-mode errors gracefully
        }
    }

    /* ======================================================================
       Toast & Clipboard Helpers
       ====================================================================== */
    function showToast(message) {
        if (!els.toast) return;
        els.toast.textContent = message;
        els.toast.hidden = false;
        // Force reflow so transition plays reliably
        void els.toast.offsetWidth;
        els.toast.classList.add('visible');

        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            els.toast.classList.remove('visible');
            setTimeout(() => {
                if (!els.toast.classList.contains('visible')) {
                    els.toast.hidden = true;
                }
            }, 220);
        }, 2200);
    }

    async function copyText(text, successMsg = 'Result copied to clipboard') {
        let copied = false;

        if (navigator.clipboard && window.isSecureContext) {
            try {
                await navigator.clipboard.writeText(text);
                copied = true;
            } catch {
                // Fall back to execCommand below when Clipboard API permission is restricted
            }
        }

        if (!copied) {
            try {
                const textarea = document.createElement('textarea');
                textarea.value = text;
                textarea.setAttribute('readonly', '');
                textarea.style.position = 'fixed';
                textarea.style.opacity = '0';
                document.body.appendChild(textarea);
                textarea.focus();
                textarea.select();
                textarea.setSelectionRange(0, text.length);
                copied = document.execCommand('copy');
                document.body.removeChild(textarea);
            } catch {
                copied = false;
            }
        }

        showToast(copied ? successMsg : 'Unable to copy to clipboard');
    }

    /* ======================================================================
       Theme, Mode, Angle, and Scientific Notation Controls
       ====================================================================== */
    function applyTheme(theme) {
        const normalized = theme === 'light' ? 'light' : 'dark';
        els.html.setAttribute('data-theme', normalized);
        els.themeToggle.setAttribute(
            'aria-label',
            normalized === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
        );
        safeSetStorage(STORAGE_KEYS.THEME, normalized);
    }

    function toggleTheme() {
        const current = els.html.getAttribute('data-theme');
        applyTheme(current === 'dark' ? 'light' : 'dark');
    }

    function applyCalcMode(mode) {
        state.calcMode = mode === 'standard' ? 'standard' : 'scientific';
        const isSci = state.calcMode === 'scientific';

        els.scientificKeypad.classList.toggle('is-hidden', !isSci);
        els.modeScientific.classList.toggle('active', isSci);
        els.modeStandard.classList.toggle('active', !isSci);
        els.modeScientific.setAttribute('aria-selected', String(isSci));
        els.modeStandard.setAttribute('aria-selected', String(!isSci));

        safeSetStorage(STORAGE_KEYS.MODE, state.calcMode);
    }

    function applyAngleMode(mode) {
        state.angleMode = mode === 'RAD' ? 'RAD' : 'DEG';
        els.angleIndicator.textContent = state.angleMode;
        els.btnDegRad.textContent = state.angleMode;
        els.angleIndicator.setAttribute(
            'aria-label',
            `Angle mode: ${state.angleMode === 'DEG' ? 'Degrees' : 'Radians'}. Click to switch`
        );
        safeSetStorage(STORAGE_KEYS.ANGLE, state.angleMode);
        updateLivePreview();
    }

    function toggleAngleMode() {
        applyAngleMode(state.angleMode === 'DEG' ? 'RAD' : 'DEG');
    }

    function toggleSecondMode() {
        state.isSecondMode = !state.isSecondMode;
        els.btnSecond.classList.toggle('active-toggle', state.isSecondMode);
        els.btnSecond.setAttribute('aria-pressed', String(state.isSecondMode));

        document.querySelectorAll('.btn-trig').forEach((btn) => {
            const label = state.isSecondMode ? btn.dataset.altLabel : btn.dataset.label;
            btn.textContent = label;
        });
    }

    function toggleSciNotation() {
        state.forceSciNotation = !state.forceSciNotation;
        els.sciNotationIndicator.classList.toggle('active', state.forceSciNotation);
        els.sciNotationIndicator.setAttribute('aria-pressed', String(state.forceSciNotation));
        els.btnSciToggle.classList.toggle('active-toggle', state.forceSciNotation);
        els.btnSciToggle.setAttribute('aria-pressed', String(state.forceSciNotation));

        if (!state.hasError && state.justEvaluated) {
            state.result = NovaEngine.formatNumber(state.lastNumericResult, {
                forceSci: state.forceSciNotation
            });
        }
        renderDisplay();
        updateLivePreview();
    }

    /* ======================================================================
       Display & Live Preview Rendering
       ====================================================================== */
    function renderDisplay() {
        els.expressionDisplay.textContent = state.expression;
        els.resultDisplay.textContent = state.result;
        els.resultDisplay.classList.toggle('is-error', state.hasError);
        els.displayPanel.classList.toggle('has-error', state.hasError);

        // Keep horizontal scroll pinned to the rightmost character as user types
        els.expressionDisplay.scrollLeft = els.expressionDisplay.scrollWidth;
        els.resultDisplay.scrollLeft = els.resultDisplay.scrollWidth;

        els.ansIndicator.textContent = `ANS: ${NovaEngine.formatNumber(state.lastNumericResult)}`;

        if (state.hasMemory) {
            const memFormatted = NovaEngine.formatNumber(state.memoryValue);
            els.memoryIndicator.hidden = false;
            els.memoryIndicator.textContent = `M: ${memFormatted}`;
            els.memoryIndicator.setAttribute('aria-label', `Memory stored: ${memFormatted}`);
            els.memoryIndicator.title = `Memory value: ${memFormatted}`;
        } else {
            els.memoryIndicator.hidden = true;
            els.memoryIndicator.setAttribute('aria-label', 'Memory empty');
        }
    }

    function updateLivePreview() {
        const expr = state.expression.trim();
        els.previewDisplay.classList.remove('is-error');

        if (!expr || state.justEvaluated || state.hasError) {
            els.previewDisplay.textContent = '';
            return;
        }

        const evalRes = NovaEngine.evaluatePreview(expr, {
            angleMode: state.angleMode,
            ans: state.lastNumericResult,
            forceSci: state.forceSciNotation
        });

        if (evalRes.ok && evalRes.formatted !== expr) {
            els.previewDisplay.textContent = `= ${evalRes.formatted}`;
        } else {
            els.previewDisplay.textContent = '';
        }
    }

    /* ======================================================================
       Expression Editing & Evaluation
       ====================================================================== */
    function isBinaryOperatorChar(ch) {
        return ['+', '−', '×', '÷', '^'].includes(ch);
    }

    function getLastNumberSegment(expr) {
        const match = expr.match(/([0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/);
        return match ? match[0] : '';
    }

    function insertToken(token) {
        if (state.hasError) {
            state.expression = '';
            state.result = '0';
            state.hasError = false;
        }

        const isBinaryOp = ['+', '−', '×', '÷', '^', ' mod '].includes(token);
        const isPostfixOp = ['!', '%', '²', '³'].includes(token);

        if (state.justEvaluated) {
            if (isBinaryOp || isPostfixOp) {
                // Continue calculating from the previous result
                const base = NovaEngine.formatNumber(state.lastNumericResult);
                state.expression = base;
            } else {
                // Start a new expression when entering a number, constant, paren, or function
                state.expression = '';
            }
            state.justEvaluated = false;
        }

        // Prevent duplicate decimal points in the same numeric literal
        if (token === '.') {
            const segment = getLastNumberSegment(state.expression);
            if (segment.includes('.')) {
                return;
            }
            const lastChar = state.expression.slice(-1);
            if (!state.expression || !/[0-9]/.test(lastChar)) {
                state.expression += '0.';
                renderDisplay();
                updateLivePreview();
                return;
            }
        }

        // Handle consecutive operators cleanly
        if (isBinaryOp) {
            const trimmedEnd = state.expression.trimEnd();
            const lastChar = trimmedEnd.slice(-1);

            if (!trimmedEnd) {
                // Allow leading unary minus only
                if (token === '−') {
                    state.expression = '−';
                    renderDisplay();
                    updateLivePreview();
                }
                return;
            }

            // Allow negative sign after '(', '^', '×', '÷', or 'mod'
            if (token === '−' && (lastChar === '(' || lastChar === '^' || lastChar === '×' || lastChar === '÷' || trimmedEnd.endsWith('mod'))) {
                state.expression += '−';
                renderDisplay();
                updateLivePreview();
                return;
            }

            // Replace trailing binary operator instead of stacking invalid operators
            if (isBinaryOperatorChar(lastChar)) {
                // Avoid replacing a unary minus right after '('
                const beforeLast = trimmedEnd.slice(-2, -1);
                if (!(lastChar === '−' && (beforeLast === '' || beforeLast === '(' || isBinaryOperatorChar(beforeLast)))) {
                    state.expression = trimmedEnd.slice(0, -1) + token;
                    renderDisplay();
                    updateLivePreview();
                    return;
                }
                return;
            }

            if (trimmedEnd.endsWith('mod')) {
                state.expression = trimmedEnd.slice(0, -3).trimEnd() + token;
                renderDisplay();
                updateLivePreview();
                return;
            }
        }

        state.expression += token;
        renderDisplay();
        updateLivePreview();
    }

    function insertExpNotation() {
        if (state.hasError) {
            state.expression = '';
            state.hasError = false;
        }
        if (state.justEvaluated) {
            state.expression = NovaEngine.formatNumber(state.lastNumericResult);
            state.justEvaluated = false;
        }
        const lastChar = state.expression.slice(-1);
        if (/[0-9]/.test(lastChar)) {
            state.expression += 'E';
        } else {
            state.expression += '1E';
        }
        renderDisplay();
        updateLivePreview();
    }

    function clearAll() {
        state.expression = '';
        state.result = '0';
        state.justEvaluated = false;
        state.hasError = false;
        els.previewDisplay.textContent = '';
        renderDisplay();
    }

    function clearEntry() {
        if (state.hasError || state.justEvaluated || !state.expression) {
            clearAll();
            return;
        }

        // Remove trailing whitespace first, then last numeric literal or token
        let expr = state.expression.replace(/\s+$/, '');
        const numMatch = expr.match(/([0-9]+(?:\.[0-9]*)?(?:[eE][+-]?[0-9]*)?)$/);
        if (numMatch) {
            expr = expr.slice(0, -numMatch[0].length);
        } else {
            // Fall back to smart token removal
            state.expression = expr;
            backspace();
            return;
        }

        state.expression = expr;
        if (!state.expression) {
            state.result = '0';
        }
        renderDisplay();
        updateLivePreview();
    }

    function backspace() {
        if (state.hasError) {
            clearAll();
            return;
        }
        if (state.justEvaluated) {
            state.justEvaluated = false;
        }
        if (!state.expression) {
            return;
        }

        for (const token of MULTI_CHAR_TOKENS) {
            if (state.expression.endsWith(token)) {
                state.expression = state.expression.slice(0, -token.length);
                renderDisplay();
                updateLivePreview();
                return;
            }
        }

        state.expression = state.expression.slice(0, -1);
        if (!state.expression) {
            state.result = '0';
        }
        renderDisplay();
        updateLivePreview();
    }

    function toggleSign() {
        if (state.hasError) {
            clearAll();
            return;
        }

        if (state.justEvaluated) {
            const negated = -state.lastNumericResult;
            state.lastNumericResult = Object.is(negated, -0) ? 0 : negated;
            const formatted = NovaEngine.formatNumber(state.lastNumericResult, {
                forceSci: state.forceSciNotation
            });
            state.result = formatted;
            state.expression = formatted;
            renderDisplay();
            return;
        }

        if (!state.expression) {
            state.expression = '−';
            renderDisplay();
            return;
        }

        // Check if expression ends with wrapped negative number like (−5)
        const wrappedNeg = state.expression.match(/\([−-]([0-9.]+)\)$/);
        if (wrappedNeg) {
            state.expression = state.expression.slice(0, -wrappedNeg[0].length) + wrappedNeg[1];
            renderDisplay();
            updateLivePreview();
            return;
        }

        // Check if expression ends with a standalone number
        const trailingNum = state.expression.match(/([0-9]+(?:\.[0-9]*)?)$/);
        if (trailingNum) {
            const prefix = state.expression.slice(0, -trailingNum[0].length);
            if (!prefix) {
                state.expression = `−${trailingNum[0]}`;
            } else if (prefix === '−' || prefix === '-') {
                state.expression = trailingNum[0];
            } else {
                state.expression = `${prefix}(−${trailingNum[0]})`;
            }
            renderDisplay();
            updateLivePreview();
        }
    }

    function applyReciprocal() {
        if (state.hasError) {
            clearAll();
        }

        if (state.justEvaluated) {
            const base = NovaEngine.formatNumber(state.lastNumericResult);
            state.expression = `1÷(${base})`;
            state.justEvaluated = false;
            evaluateExpression();
            return;
        }

        const trailingNum = state.expression.match(/([0-9]+(?:\.[0-9]*)?|π|e|ANS)$/);
        if (trailingNum) {
            const prefix = state.expression.slice(0, -trailingNum[0].length);
            state.expression = `${prefix}1÷(${trailingNum[0]})`;
        } else {
            state.expression += '1÷(';
        }
        renderDisplay();
        updateLivePreview();
    }

    function evaluateExpression() {
        let expr = state.expression.trim();
        if (!expr) return;

        // Auto-close unclosed parentheses on Equals for smooth UX
        let openCount = 0;
        let closeCount = 0;
        for (const ch of expr) {
            if (ch === '(') openCount++;
            else if (ch === ')') closeCount++;
        }
        if (openCount > closeCount) {
            expr += ')'.repeat(openCount - closeCount);
            state.expression = expr;
        }

        const evalRes = NovaEngine.evaluate(expr, {
            angleMode: state.angleMode,
            ans: state.lastNumericResult,
            forceSci: state.forceSciNotation
        });

        if (evalRes.ok) {
            state.result = evalRes.formatted;
            state.lastNumericResult = evalRes.value;
            state.justEvaluated = true;
            state.hasError = false;
            els.previewDisplay.textContent = '';

            addToHistory({
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                expression: expr,
                result: evalRes.formatted,
                rawValue: evalRes.value,
                angleMode: state.angleMode,
                timestamp: Date.now()
            });
        } else {
            state.hasError = true;
            state.justEvaluated = false;
            state.result = evalRes.error || 'Math Error';
            els.previewDisplay.textContent = 'Check expression and try again';
            els.previewDisplay.classList.add('is-error');
        }

        renderDisplay();
    }

    /* ======================================================================
       Memory Functions (MC, MR, M+, M-, MS)
       ====================================================================== */
    function getCurrentValueForMemory() {
        if (state.expression.trim() && !state.justEvaluated) {
            const res = NovaEngine.evaluatePreview(state.expression, {
                angleMode: state.angleMode,
                ans: state.lastNumericResult
            });
            if (res.ok) return res.value;
            return null;
        }
        if (state.hasError) return null;
        return state.justEvaluated ? state.lastNumericResult : Number(state.result) || 0;
    }

    function persistMemory() {
        safeSetStorage(
            STORAGE_KEYS.MEMORY,
            JSON.stringify({ hasMemory: state.hasMemory, memoryValue: state.memoryValue })
        );
    }

    function handleMemoryAction(action) {
        if (action === 'mc') {
            state.hasMemory = false;
            state.memoryValue = 0;
            persistMemory();
            renderDisplay();
            showToast('Memory cleared');
            return;
        }

        if (action === 'mr') {
            if (!state.hasMemory) {
                showToast('Memory is empty');
                return;
            }
            const memStr = NovaEngine.formatNumber(state.memoryValue);
            insertToken(memStr);
            return;
        }

        const currentVal = getCurrentValueForMemory();
        if (currentVal === null || !Number.isFinite(currentVal)) {
            showToast('No valid value to store');
            return;
        }

        if (action === 'ms') {
            state.memoryValue = NovaEngine.cleanPrecision(currentVal);
            state.hasMemory = true;
            showToast(`Stored ${NovaEngine.formatNumber(state.memoryValue)} in memory`);
        } else if (action === 'm-plus') {
            state.memoryValue = NovaEngine.cleanPrecision((state.hasMemory ? state.memoryValue : 0) + currentVal);
            state.hasMemory = true;
            showToast(`Added to memory (${NovaEngine.formatNumber(state.memoryValue)})`);
        } else if (action === 'm-minus') {
            state.memoryValue = NovaEngine.cleanPrecision((state.hasMemory ? state.memoryValue : 0) - currentVal);
            state.hasMemory = true;
            showToast(`Subtracted from memory (${NovaEngine.formatNumber(state.memoryValue)})`);
        }

        persistMemory();
        renderDisplay();
    }

    /* ======================================================================
       Calculation History & Drawer Management
       ====================================================================== */
    function formatTimestamp(ts) {
        try {
            return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        } catch {
            return '';
        }
    }

    function addToHistory(entry) {
        // Avoid pushing identical back-to-back entries
        const latest = state.history[0];
        if (latest && latest.expression === entry.expression && latest.result === entry.result) {
            return;
        }
        state.history.unshift(entry);
        if (state.history.length > MAX_HISTORY_ITEMS) {
            state.history = state.history.slice(0, MAX_HISTORY_ITEMS);
        }
        saveHistory();
        renderHistory();
    }

    function saveHistory() {
        safeSetStorage(STORAGE_KEYS.HISTORY, JSON.stringify(state.history));
    }

    function loadHistory() {
        try {
            const raw = safeGetStorage(STORAGE_KEYS.HISTORY, '[]');
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                state.history = parsed.slice(0, MAX_HISTORY_ITEMS);
            }
        } catch {
            state.history = [];
        }
    }

    function renderHistory() {
        // Clear existing items (preserving #history-empty)
        els.historyList.querySelectorAll('.history-item').forEach((node) => node.remove());

        const count = state.history.length;
        els.historyCount.textContent = String(count);
        els.clearHistoryBtn.disabled = count === 0;
        els.historyBadge.hidden = count === 0;
        els.historyEmpty.hidden = count > 0;

        if (count === 0) {
            els.clearConfirmBar.hidden = true;
            return;
        }

        const fragment = document.createDocumentFragment();

        state.history.forEach((item) => {
            const card = document.createElement('div');
            card.className = 'history-item';
            card.setAttribute('role', 'listitem');

            // Top row: timestamp + angle mode
            const meta = document.createElement('div');
            meta.className = 'history-item-meta';

            const timeSpan = document.createElement('span');
            timeSpan.textContent = formatTimestamp(item.timestamp);

            const modeSpan = document.createElement('span');
            modeSpan.className = 'history-item-mode';
            modeSpan.textContent = item.angleMode || 'DEG';

            meta.appendChild(timeSpan);
            meta.appendChild(modeSpan);

            // Expression button (reuse expression)
            const exprBtn = document.createElement('button');
            exprBtn.type = 'button';
            exprBtn.className = 'history-expr-btn';
            exprBtn.textContent = `${item.expression} =`;
            exprBtn.title = 'Click to reuse expression';
            exprBtn.setAttribute('aria-label', `Reuse expression ${item.expression}`);
            exprBtn.addEventListener('click', () => {
                state.expression = item.expression;
                state.justEvaluated = false;
                state.hasError = false;
                renderDisplay();
                updateLivePreview();
                closeMobileHistoryDrawer();
            });

            // Bottom row: Copy button + Result button
            const bottom = document.createElement('div');
            bottom.className = 'history-item-bottom';

            const copyBtn = document.createElement('button');
            copyBtn.type = 'button';
            copyBtn.className = 'history-copy-btn';
            copyBtn.setAttribute('aria-label', `Copy result ${item.result}`);
            copyBtn.innerHTML = `
                <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect>
                    <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path>
                </svg>
                <span>Copy</span>
            `;
            copyBtn.addEventListener('click', () => {
                copyText(item.result, `Copied ${item.result}`);
            });

            const resBtn = document.createElement('button');
            resBtn.type = 'button';
            resBtn.className = 'history-result-btn';
            resBtn.textContent = item.result;
            resBtn.title = 'Click to insert result';
            resBtn.setAttribute('aria-label', `Insert result ${item.result}`);
            resBtn.addEventListener('click', () => {
                insertToken(item.result);
                closeMobileHistoryDrawer();
            });

            bottom.appendChild(copyBtn);
            bottom.appendChild(resBtn);

            card.appendChild(meta);
            card.appendChild(exprBtn);
            card.appendChild(bottom);
            fragment.appendChild(card);
        });

        els.historyList.appendChild(fragment);
    }

    function isMobileLayout() {
        return window.matchMedia('(max-width: 960px)').matches;
    }

    function openMobileHistoryDrawer() {
        els.historyPanel.classList.add('drawer-open');
        els.historyBackdrop.hidden = false;
        els.historyToggle.setAttribute('aria-expanded', 'true');
        els.historyToggle.classList.add('active');
    }

    function closeMobileHistoryDrawer() {
        els.historyPanel.classList.remove('drawer-open');
        els.historyBackdrop.hidden = true;
        if (isMobileLayout()) {
            els.historyToggle.setAttribute('aria-expanded', 'false');
            els.historyToggle.classList.remove('active');
        }
    }

    function toggleHistoryPanel() {
        if (isMobileLayout()) {
            const isOpen = els.historyPanel.classList.contains('drawer-open');
            if (isOpen) {
                closeMobileHistoryDrawer();
            } else {
                openMobileHistoryDrawer();
            }
        } else {
            state.historyCollapsedDesktop = !state.historyCollapsedDesktop;
            els.workspace.classList.toggle('history-collapsed', state.historyCollapsedDesktop);
            els.historyToggle.setAttribute('aria-expanded', String(!state.historyCollapsedDesktop));
            els.historyToggle.classList.toggle('active', !state.historyCollapsedDesktop);
        }
    }

    /* ======================================================================
       Fullscreen Mode (Graceful Fallback)
       ====================================================================== */
    async function toggleFullscreen() {
        if (!document.fullscreenEnabled && !document.webkitFullscreenEnabled) {
            showToast('Fullscreen is not supported in this browser');
            return;
        }
        try {
            if (!document.fullscreenElement) {
                await document.documentElement.requestFullscreen();
                els.fullscreenToggle.classList.add('active');
            } else {
                await document.exitFullscreen();
                els.fullscreenToggle.classList.remove('active');
            }
        } catch {
            showToast('Fullscreen unavailable in this view');
        }
    }

    /* ======================================================================
       Button Click & Keyboard Event Binding
       ====================================================================== */
    function handleButtonPress(btn) {
        const action = btn.dataset.action;
        if (action) {
            switch (action) {
                case 'clear-all':
                    clearAll();
                    break;
                case 'clear-entry':
                    clearEntry();
                    break;
                case 'backspace':
                    backspace();
                    break;
                case 'negate':
                    toggleSign();
                    break;
                case 'equals':
                    evaluateExpression();
                    break;
                case 'second':
                    toggleSecondMode();
                    break;
                case 'toggle-angle':
                    toggleAngleMode();
                    break;
                case 'reciprocal':
                    applyReciprocal();
                    break;
                case 'exp-notation':
                    insertExpNotation();
                    break;
                case 'toggle-sci':
                    toggleSciNotation();
                    break;
                case 'mc':
                case 'mr':
                case 'm-plus':
                case 'm-minus':
                case 'ms':
                    handleMemoryAction(action);
                    break;
            }
            return;
        }

        const insertVal =
            state.isSecondMode && btn.dataset.altInsert
                ? btn.dataset.altInsert
                : btn.dataset.insert;

        if (insertVal !== undefined) {
            insertToken(insertVal);
        }
    }

    function flashKeyButton(keyAttr) {
        const target = document.querySelector(`.btn[data-key="${CSS.escape(keyAttr)}"]`);
        if (!target) return;
        target.classList.add('is-pressed');
        setTimeout(() => target.classList.remove('is-pressed'), 140);
    }

    function handleKeyDown(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) {
            return;
        }

        const key = e.key;

        if (/^[0-9]$/.test(key)) {
            e.preventDefault();
            flashKeyButton(key);
            insertToken(key);
            return;
        }

        switch (key) {
            case '+':
                e.preventDefault();
                flashKeyButton('+');
                insertToken('+');
                break;
            case '-':
                e.preventDefault();
                flashKeyButton('-');
                insertToken('−');
                break;
            case '*':
                e.preventDefault();
                flashKeyButton('*');
                insertToken('×');
                break;
            case '/':
                e.preventDefault();
                flashKeyButton('/');
                insertToken('÷');
                break;
            case '^':
                e.preventDefault();
                flashKeyButton('^');
                insertToken('^');
                break;
            case '%':
                e.preventDefault();
                flashKeyButton('%');
                insertToken('%');
                break;
            case '.':
                e.preventDefault();
                flashKeyButton('.');
                insertToken('.');
                break;
            case '(':
                e.preventDefault();
                flashKeyButton('(');
                insertToken('(');
                break;
            case ')':
                e.preventDefault();
                flashKeyButton(')');
                insertToken(')');
                break;
            case '!':
                e.preventDefault();
                insertToken('!');
                break;
            case 'Enter':
            case '=':
                e.preventDefault();
                flashKeyButton('Enter');
                evaluateExpression();
                break;
            case 'Backspace':
                e.preventDefault();
                flashKeyButton('Backspace');
                backspace();
                break;
            case 'Escape':
                e.preventDefault();
                if (!els.clearConfirmBar.hidden) {
                    els.clearConfirmBar.hidden = true;
                } else if (isMobileLayout() && els.historyPanel.classList.contains('drawer-open')) {
                    closeMobileHistoryDrawer();
                } else {
                    flashKeyButton('Escape');
                    clearAll();
                }
                break;
        }
    }

    /* ======================================================================
       Initialization
       ====================================================================== */
    function init() {
        // Restore saved preferences
        applyTheme(safeGetStorage(STORAGE_KEYS.THEME, 'dark'));
        applyCalcMode(safeGetStorage(STORAGE_KEYS.MODE, 'scientific'));
        applyAngleMode(safeGetStorage(STORAGE_KEYS.ANGLE, 'DEG'));

        try {
            const memRaw = safeGetStorage(STORAGE_KEYS.MEMORY, null);
            if (memRaw) {
                const memObj = JSON.parse(memRaw);
                if (memObj && typeof memObj.memoryValue === 'number' && Number.isFinite(memObj.memoryValue)) {
                    state.hasMemory = Boolean(memObj.hasMemory);
                    state.memoryValue = memObj.memoryValue;
                }
            }
        } catch {
            state.hasMemory = false;
        }

        loadHistory();
        renderHistory();
        renderDisplay();

        // Sync initial history toggle visual state based on viewport
        if (isMobileLayout()) {
            els.historyToggle.setAttribute('aria-expanded', 'false');
        } else {
            els.historyToggle.classList.add('active');
        }

        // Bind calculator keypad buttons
        document.querySelectorAll('.calculator-card .btn').forEach((btn) => {
            btn.addEventListener('click', () => handleButtonPress(btn));
        });

        // Mode switcher tabs
        els.modeStandard.addEventListener('click', () => applyCalcMode('standard'));
        els.modeScientific.addEventListener('click', () => applyCalcMode('scientific'));

        // Toolbar pills & header buttons
        els.angleIndicator.addEventListener('click', toggleAngleMode);
        els.sciNotationIndicator.addEventListener('click', toggleSciNotation);
        els.themeToggle.addEventListener('click', toggleTheme);
        els.historyToggle.addEventListener('click', toggleHistoryPanel);
        els.closeHistoryBtn.addEventListener('click', closeMobileHistoryDrawer);
        els.historyBackdrop.addEventListener('click', closeMobileHistoryDrawer);
        els.fullscreenToggle.addEventListener('click', toggleFullscreen);

        document.addEventListener('fullscreenchange', () => {
            els.fullscreenToggle.classList.toggle('active', Boolean(document.fullscreenElement));
        });

        // Copy result
        els.copyResultBtn.addEventListener('click', () => {
            if (state.hasError) {
                showToast('Cannot copy an error message');
                return;
            }
            copyText(state.result);
        });

        // Clear history with inline confirmation
        els.clearHistoryBtn.addEventListener('click', () => {
            if (state.history.length > 0) {
                els.clearConfirmBar.hidden = false;
            }
        });

        els.confirmClearNo.addEventListener('click', () => {
            els.clearConfirmBar.hidden = true;
        });

        els.confirmClearYes.addEventListener('click', () => {
            state.history = [];
            saveHistory();
            renderHistory();
            els.clearConfirmBar.hidden = true;
            showToast('Calculation history cleared');
        });

        // Keyboard listener
        document.addEventListener('keydown', handleKeyDown);

        // Handle resize between desktop & mobile drawer modes cleanly
        window.addEventListener('resize', () => {
            if (!isMobileLayout()) {
                els.historyPanel.classList.remove('drawer-open');
                els.historyBackdrop.hidden = true;
                els.historyToggle.setAttribute('aria-expanded', String(!state.historyCollapsedDesktop));
                els.historyToggle.classList.toggle('active', !state.historyCollapsedDesktop);
            } else if (!els.historyPanel.classList.contains('drawer-open')) {
                els.historyToggle.setAttribute('aria-expanded', 'false');
                els.historyToggle.classList.remove('active');
            }
        });
    }

    init();
})();
