/**
 * NOVA Scientific Calculator — Mathematical Calculation Engine
 * -----------------------------------------------------------
 * A safe, zero-eval expression tokenizer, recursive-descent parser,
 * and evaluator supporting:
 * - Operator precedence & nested parentheses
 * - Right-associative exponentiation (^)
 * - Unary signs (+ / -) and prefix roots (√, ∛)
 * - Postfix operators (! factorial, % percentage, ² square, ³ cube)
 * - Implicit multiplication (e.g., 2π, 2(3+4), (2)(3), 3sin(30))
 * - Trigonometric, inverse trig, hyperbolic, logarithmic, and utility functions
 * - DEG / RAD angle conversion with exact special-angle precision handling
 * - Modulo (mod) distinct from percentage (%)
 * - Floating-point precision cleanup & intelligent number formatting
 * - Clear, user-friendly domain and syntax error messages
 */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.NovaEngine = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    /**
     * Custom error class for predictable math and syntax errors.
     */
    class CalculationError extends Error {
        constructor(message, type = 'MATH_ERROR') {
            super(message);
            this.name = 'CalculationError';
            this.type = type;
        }
    }

    const CONSTANTS = {
        pi: Math.PI,
        'π': Math.PI,
        e: Math.E
    };

    // Map unicode/alias function names to canonical internal function names
    const FUNCTION_ALIASES = {
        sin: 'sin',
        cos: 'cos',
        tan: 'tan',
        asin: 'asin',
        'sin⁻¹': 'asin',
        arcsin: 'asin',
        acos: 'acos',
        'cos⁻¹': 'acos',
        arccos: 'acos',
        atan: 'atan',
        'tan⁻¹': 'atan',
        arctan: 'atan',
        sinh: 'sinh',
        cosh: 'cosh',
        tanh: 'tanh',
        asinh: 'asinh',
        'sinh⁻¹': 'asinh',
        acosh: 'acosh',
        'cosh⁻¹': 'acosh',
        atanh: 'atanh',
        'tanh⁻¹': 'atanh',
        ln: 'ln',
        log: 'log',
        log10: 'log',
        sqrt: 'sqrt',
        cbrt: 'cbrt',
        abs: 'abs',
        exp: 'exp'
    };

    const EPSILON_TRIG = 1e-13;
    const MAX_FACTORIAL = 170; // 171! overflows IEEE-754 double precision

    /**
     * Normalize operator symbols from UI display into canonical tokens.
     */
    function normalizeInput(expr) {
        return String(expr)
            .replace(/\u2212/g, '-') // Unicode minus −
            .replace(/\u00D7/g, '*') // Multiplication sign ×
            .replace(/\u00F7/g, '/') // Division sign ÷
            .replace(/,/g, '');      // Strip thousands separators if pasted
    }

    /**
     * Tokenize a mathematical expression string into typed tokens.
     * Supports numbers (including scientific notation like 1.5e-4 or 2E6),
     * identifiers (functions, constants, mod, ans), operators, and parens.
     */
    function tokenize(rawExpr) {
        const expr = normalizeInput(rawExpr).trim();
        if (!expr) {
            throw new CalculationError('Empty expression', 'EMPTY');
        }

        const tokens = [];
        let i = 0;

        while (i < expr.length) {
            const ch = expr[i];

            // Skip whitespace
            if (/\s/.test(ch)) {
                i++;
                continue;
            }

            // Numbers: digits or leading decimal point (e.g., 42, .5, 1.5e-3, 2E6)
            if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < expr.length && /[0-9]/.test(expr[i + 1]))) {
                let numStr = '';
                let hasDot = false;

                while (i < expr.length && (/[0-9]/.test(expr[i]) || expr[i] === '.')) {
                    if (expr[i] === '.') {
                        if (hasDot) {
                            throw new CalculationError('Invalid number format', 'SYNTAX_ERROR');
                        }
                        hasDot = true;
                    }
                    numStr += expr[i];
                    i++;
                }

                // Check for scientific notation exponent: e/E followed by optional +/- and digits
                if (i < expr.length && (expr[i] === 'e' || expr[i] === 'E')) {
                    const next = expr[i + 1];
                    const afterNext = expr[i + 2];
                    const hasExponentDigits =
                        (next && /[0-9]/.test(next)) ||
                        ((next === '+' || next === '-') && afterNext && /[0-9]/.test(afterNext));

                    if (hasExponentDigits) {
                        numStr += expr[i]; // 'e' or 'E'
                        i++;
                        if (expr[i] === '+' || expr[i] === '-') {
                            numStr += expr[i];
                            i++;
                        }
                        while (i < expr.length && /[0-9]/.test(expr[i])) {
                            numStr += expr[i];
                            i++;
                        }
                    }
                }

                const value = Number(numStr);
                if (!Number.isFinite(value)) {
                    throw new CalculationError('Number out of range', 'OVERFLOW_ERROR');
                }
                tokens.push({ type: 'NUMBER', value, raw: numStr });
                continue;
            }

            // Standalone decimal point error
            if (ch === '.') {
                throw new CalculationError('Invalid decimal point', 'SYNTAX_ERROR');
            }

            // Special constant π
            if (ch === 'π') {
                tokens.push({ type: 'CONST', value: 'π' });
                i++;
                continue;
            }

            // Prefix root symbols √ and ∛
            if (ch === '√' || ch === '∛') {
                tokens.push({ type: 'ROOT', value: ch });
                i++;
                continue;
            }

            // Postfix superscript powers ² and ³
            if (ch === '²' || ch === '³') {
                tokens.push({ type: 'POSTFIX', value: ch });
                i++;
                continue;
            }

            // Identifiers: function names (including ⁻¹ suffix), constants, mod, ans
            if (/[a-zA-Z]/.test(ch)) {
                let ident = '';
                while (i < expr.length && /[a-zA-Z0-9_]/.test(expr[i])) {
                    ident += expr[i];
                    i++;
                }
                // Include optional unicode inverse suffix ⁻¹ (U+207B U+00B9)
                if (expr.slice(i, i + 2) === '⁻¹') {
                    ident += '⁻¹';
                    i += 2;
                }

                const lower = ident.toLowerCase();

                if (lower === 'mod') {
                    tokens.push({ type: 'OP', value: 'mod' });
                } else if (lower === 'ans') {
                    tokens.push({ type: 'ANS', value: 'ANS' });
                } else if (Object.prototype.hasOwnProperty.call(FUNCTION_ALIASES, lower)) {
                    tokens.push({ type: 'FUNC', value: FUNCTION_ALIASES[lower] });
                } else if (Object.prototype.hasOwnProperty.call(CONSTANTS, lower)) {
                    tokens.push({ type: 'CONST', value: lower });
                } else {
                    throw new CalculationError(`Unknown symbol "${ident}"`, 'SYNTAX_ERROR');
                }
                continue;
            }

            // Parentheses
            if (ch === '(') {
                tokens.push({ type: 'LPAREN', value: '(' });
                i++;
                continue;
            }
            if (ch === ')') {
                tokens.push({ type: 'RPAREN', value: ')' });
                i++;
                continue;
            }

            // Postfix operators (! and %)
            if (ch === '!' || ch === '%') {
                tokens.push({ type: 'POSTFIX', value: ch });
                i++;
                continue;
            }

            // Binary / Unary operators
            if ('+-*/^'.includes(ch)) {
                tokens.push({ type: 'OP', value: ch });
                i++;
                continue;
            }

            throw new CalculationError(`Unexpected character "${ch}"`, 'SYNTAX_ERROR');
        }

        return insertImplicitMultiplication(tokens);
    }

    /**
     * Insert explicit '*' tokens for implicit multiplication cases such as:
     * 2π, 2(3+4), (2)(3), 3sin(30), 2√9, πe, 5!2, 50%2
     */
    function insertImplicitMultiplication(tokens) {
        const result = [];

        function canEndTerm(tok) {
            return (
                tok.type === 'NUMBER' ||
                tok.type === 'CONST' ||
                tok.type === 'ANS' ||
                tok.type === 'RPAREN' ||
                tok.type === 'POSTFIX'
            );
        }

        function canStartTerm(tok) {
            return (
                tok.type === 'NUMBER' ||
                tok.type === 'CONST' ||
                tok.type === 'ANS' ||
                tok.type === 'FUNC' ||
                tok.type === 'ROOT' ||
                tok.type === 'LPAREN'
            );
        }

        for (let i = 0; i < tokens.length; i++) {
            const curr = tokens[i];
            if (i > 0) {
                const prev = tokens[i - 1];
                if (canEndTerm(prev) && canStartTerm(curr)) {
                    result.push({ type: 'OP', value: '*' });
                }
            }
            result.push(curr);
        }

        return result;
    }

    /**
     * Compute factorial for non-negative integers up to MAX_FACTORIAL.
     */
    function factorial(n) {
        if (!Number.isFinite(n)) {
            throw new CalculationError('Result is undefined', 'MATH_ERROR');
        }
        // Allow tiny floating-point noise around an integer (e.g. 5.000000000000001!)
        const rounded = Math.round(n);
        if (Math.abs(n - rounded) > 1e-12) {
            throw new CalculationError('Factorial requires a non-negative integer', 'DOMAIN_ERROR');
        }
        if (rounded < 0) {
            throw new CalculationError('Factorial of negative number is undefined', 'DOMAIN_ERROR');
        }
        if (rounded > MAX_FACTORIAL) {
            throw new CalculationError('Overflow: factorial exceeds limit', 'OVERFLOW_ERROR');
        }
        let res = 1;
        for (let k = 2; k <= rounded; k++) {
            res *= k;
        }
        return res;
    }

    /**
     * Convert angle from current mode (DEG or RAD) to radians.
     */
    function toRadians(val, angleMode) {
        if (angleMode === 'DEG') {
            return (val * Math.PI) / 180;
        }
        return val;
    }

    /**
     * Convert angle from radians to current mode (DEG or RAD).
     */
    function fromRadians(rad, angleMode) {
        if (angleMode === 'DEG') {
            return (rad * 180) / Math.PI;
        }
        return rad;
    }

    /**
     * Evaluate sin, cos, tan with exact handling at multiples of 90° / π/2.
     */
    function evaluateTrig(fn, input, angleMode) {
        if (angleMode === 'DEG') {
            // Normalize degrees to [0, 360) for maximal precision
            const norm = ((input % 360) + 360) % 360;

            if (fn === 'sin') {
                if (Math.abs(norm - 0) < 1e-12 || Math.abs(norm - 180) < 1e-12 || Math.abs(norm - 360) < 1e-12) {
                    return 0;
                }
                if (Math.abs(norm - 30) < 1e-12 || Math.abs(norm - 150) < 1e-12) return 0.5;
                if (Math.abs(norm - 210) < 1e-12 || Math.abs(norm - 330) < 1e-12) return -0.5;
                if (Math.abs(norm - 90) < 1e-12) return 1;
                if (Math.abs(norm - 270) < 1e-12) return -1;
                return Math.sin((norm * Math.PI) / 180);
            }

            if (fn === 'cos') {
                if (Math.abs(norm - 90) < 1e-12 || Math.abs(norm - 270) < 1e-12) return 0;
                if (Math.abs(norm - 60) < 1e-12 || Math.abs(norm - 300) < 1e-12) return 0.5;
                if (Math.abs(norm - 120) < 1e-12 || Math.abs(norm - 240) < 1e-12) return -0.5;
                if (Math.abs(norm - 0) < 1e-12 || Math.abs(norm - 360) < 1e-12) return 1;
                if (Math.abs(norm - 180) < 1e-12) return -1;
                return Math.cos((norm * Math.PI) / 180);
            }

            if (fn === 'tan') {
                if (Math.abs(norm - 90) < 1e-12 || Math.abs(norm - 270) < 1e-12) {
                    throw new CalculationError('Undefined: tan is undefined at 90° + 180°k', 'DOMAIN_ERROR');
                }
                if (Math.abs(norm - 0) < 1e-12 || Math.abs(norm - 180) < 1e-12 || Math.abs(norm - 360) < 1e-12) {
                    return 0;
                }
                if (Math.abs(norm - 45) < 1e-12 || Math.abs(norm - 225) < 1e-12) return 1;
                if (Math.abs(norm - 135) < 1e-12 || Math.abs(norm - 315) < 1e-12) return -1;
                return Math.tan((norm * Math.PI) / 180);
            }
        }

        // RAD mode
        const halfPiMultiple = input / (Math.PI / 2);
        const nearestHalfPi = Math.round(halfPiMultiple);
        const isNearHalfPi = nearestHalfPi !== 0 && Math.abs(halfPiMultiple - nearestHalfPi) < EPSILON_TRIG;

        if (fn === 'sin') {
            if (isNearHalfPi && nearestHalfPi % 2 === 0) return 0;
            return Math.sin(input);
        }
        if (fn === 'cos') {
            if (isNearHalfPi && Math.abs(nearestHalfPi % 2) === 1) return 0;
            return Math.cos(input);
        }
        if (fn === 'tan') {
            if (isNearHalfPi && Math.abs(nearestHalfPi % 2) === 1) {
                throw new CalculationError('Undefined: tan asymptote at π/2 + kπ', 'DOMAIN_ERROR');
            }
            if (isNearHalfPi && nearestHalfPi % 2 === 0) return 0;
            return Math.tan(input);
        }

        throw new CalculationError(`Unknown trig function ${fn}`, 'SYNTAX_ERROR');
    }

    /**
     * Evaluate a named scientific function with strict domain checks.
     */
    function applyFunction(fn, arg, angleMode) {
        if (!Number.isFinite(arg)) {
            throw new CalculationError('Invalid input for function', 'MATH_ERROR');
        }

        let res;
        switch (fn) {
            case 'sin':
            case 'cos':
            case 'tan':
                res = evaluateTrig(fn, arg, angleMode);
                break;
            case 'asin':
                if (arg < -1 || arg > 1) {
                    throw new CalculationError('Domain error: sin⁻¹ input must be in [-1, 1]', 'DOMAIN_ERROR');
                }
                res = fromRadians(Math.asin(arg), angleMode);
                break;
            case 'acos':
                if (arg < -1 || arg > 1) {
                    throw new CalculationError('Domain error: cos⁻¹ input must be in [-1, 1]', 'DOMAIN_ERROR');
                }
                res = fromRadians(Math.acos(arg), angleMode);
                break;
            case 'atan':
                res = fromRadians(Math.atan(arg), angleMode);
                break;
            case 'sinh':
                res = Math.sinh(arg);
                break;
            case 'cosh':
                res = Math.cosh(arg);
                break;
            case 'tanh':
                res = Math.tanh(arg);
                break;
            case 'asinh':
                res = Math.asinh(arg);
                break;
            case 'acosh':
                if (arg < 1) {
                    throw new CalculationError('Domain error: cosh⁻¹ requires x ≥ 1', 'DOMAIN_ERROR');
                }
                res = Math.acosh(arg);
                break;
            case 'atanh':
                if (arg <= -1 || arg >= 1) {
                    throw new CalculationError('Domain error: tanh⁻¹ requires -1 < x < 1', 'DOMAIN_ERROR');
                }
                res = Math.atanh(arg);
                break;
            case 'ln':
                if (arg <= 0) {
                    throw new CalculationError('Domain error: ln requires positive input', 'DOMAIN_ERROR');
                }
                res = Math.log(arg);
                break;
            case 'log':
                if (arg <= 0) {
                    throw new CalculationError('Domain error: log requires positive input', 'DOMAIN_ERROR');
                }
                res = Math.log10(arg);
                break;
            case 'sqrt':
                if (arg < 0) {
                    throw new CalculationError('Domain error: √ of negative number', 'DOMAIN_ERROR');
                }
                res = Math.sqrt(arg);
                break;
            case 'cbrt':
                res = Math.cbrt(arg);
                break;
            case 'abs':
                res = Math.abs(arg);
                break;
            case 'exp':
                res = Math.exp(arg);
                break;
            default:
                throw new CalculationError(`Unknown function "${fn}"`, 'SYNTAX_ERROR');
        }

        if (!Number.isFinite(res)) {
            throw new CalculationError('Mathematical overflow', 'OVERFLOW_ERROR');
        }
        return res;
    }

    /**
     * Recursive-descent parser and evaluator.
     * Grammar precedence (lowest to highest):
     *   expression := term ( ('+' | '-') term )*
     *   term       := unary ( ('*' | '/' | 'mod') unary )*
     *   unary      := ('+' | '-') unary | power
     *   power      := postfix ( '^' unary )?       // Right-associative!
     *   postfix    := primary ('!' | '%' | '²' | '³')*
     *   primary    := NUMBER | CONST | ANS | '(' expression ')'
     *               | FUNC '(' expression ')'
     *               | ROOT ( '(' expression ')' | sign? primary )
     */
    function parseAndEvaluate(tokens, options) {
        const angleMode = options.angleMode || 'DEG';
        const ansValue = typeof options.ans === 'number' && Number.isFinite(options.ans) ? options.ans : 0;
        let pos = 0;

        function peek() {
            return tokens[pos] || null;
        }

        function consume() {
            return tokens[pos++];
        }

        function parseExpression() {
            let left = parseTerm();
            while (peek() && peek().type === 'OP' && (peek().value === '+' || peek().value === '-')) {
                const op = consume().value;
                const right = parseTerm();
                left = op === '+' ? left + right : left - right;
                if (!Number.isFinite(left)) {
                    throw new CalculationError('Mathematical overflow', 'OVERFLOW_ERROR');
                }
            }
            return left;
        }

        function parseTerm() {
            let left = parseUnary();
            while (
                peek() &&
                peek().type === 'OP' &&
                (peek().value === '*' || peek().value === '/' || peek().value === 'mod')
            ) {
                const op = consume().value;
                const right = parseUnary();
                if (op === '*') {
                    left = left * right;
                } else if (op === '/') {
                    if (right === 0) {
                        throw new CalculationError('Cannot divide by zero', 'DIV_ZERO');
                    }
                    left = left / right;
                } else if (op === 'mod') {
                    if (right === 0) {
                        throw new CalculationError('Modulo by zero is undefined', 'DIV_ZERO');
                    }
                    left = left % right;
                }
                if (!Number.isFinite(left)) {
                    throw new CalculationError('Mathematical overflow', 'OVERFLOW_ERROR');
                }
            }
            return left;
        }

        function parseUnary() {
            const tok = peek();
            if (tok && tok.type === 'OP' && (tok.value === '+' || tok.value === '-')) {
                consume();
                const val = parseUnary();
                return tok.value === '-' ? -val : val;
            }
            return parsePower();
        }

        function parsePower() {
            const base = parsePostfix();
            const tok = peek();
            if (tok && tok.type === 'OP' && tok.value === '^') {
                consume();
                // Right-associative: exponent parses unary (which recurses into power)
                const exp = parseUnary();

                if (base === 0 && exp < 0) {
                    throw new CalculationError('Cannot divide by zero (0 to negative power)', 'DIV_ZERO');
                }
                if (base < 0 && !Number.isInteger(exp)) {
                    throw new CalculationError('Domain error: negative base with fractional exponent', 'DOMAIN_ERROR');
                }

                const res = Math.pow(base, exp);
                if (!Number.isFinite(res)) {
                    throw new CalculationError('Mathematical overflow', 'OVERFLOW_ERROR');
                }
                return res;
            }
            return base;
        }

        function parsePostfix() {
            let val = parsePrimary();
            while (peek() && peek().type === 'POSTFIX') {
                const op = consume().value;
                if (op === '!') {
                    val = factorial(val);
                } else if (op === '%') {
                    val = val / 100;
                } else if (op === '²') {
                    val = val * val;
                } else if (op === '³') {
                    val = val * val * val;
                }
                if (!Number.isFinite(val)) {
                    throw new CalculationError('Mathematical overflow', 'OVERFLOW_ERROR');
                }
            }
            return val;
        }

        function parsePrimary() {
            const tok = peek();
            if (!tok) {
                throw new CalculationError('Incomplete expression', 'SYNTAX_ERROR');
            }

            if (tok.type === 'NUMBER') {
                consume();
                return tok.value;
            }

            if (tok.type === 'CONST') {
                consume();
                return CONSTANTS[tok.value];
            }

            if (tok.type === 'ANS') {
                consume();
                return ansValue;
            }

            if (tok.type === 'LPAREN') {
                consume();
                if (peek() && peek().type === 'RPAREN') {
                    throw new CalculationError('Empty parentheses', 'SYNTAX_ERROR');
                }
                const val = parseExpression();
                if (!peek() || peek().type !== 'RPAREN') {
                    throw new CalculationError('Missing closing parenthesis', 'SYNTAX_ERROR');
                }
                consume();
                return val;
            }

            if (tok.type === 'FUNC') {
                const fn = consume().value;
                let arg;
                if (peek() && peek().type === 'LPAREN') {
                    consume();
                    if (peek() && peek().type === 'RPAREN') {
                        throw new CalculationError(`Missing argument for ${fn}()`, 'SYNTAX_ERROR');
                    }
                    arg = parseExpression();
                    if (!peek() || peek().type !== 'RPAREN') {
                        throw new CalculationError('Missing closing parenthesis', 'SYNTAX_ERROR');
                    }
                    consume();
                } else {
                    // Allow concise notation like "sin 30" if followed by unary/primary
                    arg = parseUnary();
                }
                return applyFunction(fn, arg, angleMode);
            }

            if (tok.type === 'ROOT') {
                const rootSym = consume().value;
                const fn = rootSym === '√' ? 'sqrt' : 'cbrt';
                let arg;
                if (peek() && peek().type === 'LPAREN') {
                    consume();
                    if (peek() && peek().type === 'RPAREN') {
                        throw new CalculationError(`Missing argument for ${rootSym}()`, 'SYNTAX_ERROR');
                    }
                    arg = parseExpression();
                    if (!peek() || peek().type !== 'RPAREN') {
                        throw new CalculationError('Missing closing parenthesis', 'SYNTAX_ERROR');
                    }
                    consume();
                } else if (peek() && peek().type === 'OP' && (peek().value === '+' || peek().value === '-')) {
                    const sign = consume().value;
                    const inner = parsePrimary();
                    arg = sign === '-' ? -inner : inner;
                } else {
                    arg = parsePrimary();
                }
                return applyFunction(fn, arg, angleMode);
            }

            throw new CalculationError(`Unexpected token "${tok.value}"`, 'SYNTAX_ERROR');
        }

        const value = parseExpression();
        if (pos < tokens.length) {
            throw new CalculationError(`Unexpected token "${tokens[pos].value}"`, 'SYNTAX_ERROR');
        }
        return cleanPrecision(value);
    }

    /**
     * Clean IEEE-754 floating-point representation noise (e.g., 0.1 + 0.2 -> 0.3)
     * while preserving genuine very small and very large values.
     */
    function cleanPrecision(value) {
        if (!Number.isFinite(value)) {
            throw new CalculationError('Mathematical overflow', 'OVERFLOW_ERROR');
        }
        if (Object.is(value, -0) || value === 0) {
            return 0;
        }
        // Use 14 significant digits to strip binary float rounding artifacts
        const cleaned = Number(value.toPrecision(14));
        return Object.is(cleaned, -0) ? 0 : cleaned;
    }

    /**
     * Format a numeric result cleanly for display.
     * - Trims unnecessary trailing zeros
     * - Automatically uses scientific notation for very large/small numbers
     * - Supports explicit scientific notation mode (forceSci)
     */
    function formatNumber(value, options = {}) {
        if (!Number.isFinite(value)) {
            return 'Error';
        }
        if (value === 0) {
            return options.forceSci ? '0e+0' : '0';
        }

        const abs = Math.abs(value);
        const useSci = options.forceSci || abs >= 1e12 || abs < 1e-6;

        if (useSci) {
            const expStr = value.toExponential(8);
            // Strip trailing zeros in mantissa: e.g. 1.50000000e+6 -> 1.5e+6
            return expStr.replace(/(\.\d*?[1-9])0+e/, '$1e').replace(/\.0+e/, 'e');
        }

        const str = String(cleanPrecision(value));
        return str;
    }

    /**
     * Public API: Evaluate an expression string and return structured result.
     * Never throws; returns { ok, value, formatted, error, errorType }.
     */
    function evaluate(expr, options = {}) {
        try {
            const tokens = tokenize(expr);
            const value = parseAndEvaluate(tokens, options);
            const formatted = formatNumber(value, { forceSci: Boolean(options.forceSci) });
            return {
                ok: true,
                value,
                formatted,
                error: null,
                errorType: null
            };
        } catch (err) {
            if (err instanceof CalculationError) {
                return {
                    ok: false,
                    value: null,
                    formatted: null,
                    error: err.message,
                    errorType: err.type
                };
            }
            return {
                ok: false,
                value: null,
                formatted: null,
                error: 'Invalid expression',
                errorType: 'SYNTAX_ERROR'
            };
        }
    }

    /**
     * Helper to auto-close unclosed parentheses for live preview evaluation.
     * E.g., "sin(30" -> previews "sin(30)" safely while the user is still typing.
     */
    function evaluatePreview(expr, options = {}) {
        const trimmed = String(expr || '').trim();
        if (!trimmed) return { ok: false, value: null, formatted: null };

        let openCount = 0;
        let closeCount = 0;
        for (const ch of trimmed) {
            if (ch === '(') openCount++;
            else if (ch === ')') closeCount++;
        }

        let candidate = trimmed;
        if (openCount > closeCount) {
            candidate += ')'.repeat(openCount - closeCount);
        }

        return evaluate(candidate, options);
    }

    return {
        evaluate,
        evaluatePreview,
        formatNumber,
        cleanPrecision,
        tokenize,
        CalculationError
    };
}));
