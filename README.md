# NOVA — Scientific Calculator

![NOVA Logo](assets/logo.svg)

A sleek, futuristic, glassmorphic scientific calculator web application built with **HTML5**, **CSS3**, and **Vanilla JavaScript** — engineered with a custom zero-`eval()` mathematical expression parser, full keyboard support, memory registers, persistent calculation history, and responsive mobile-to-desktop layouts.

> **Internship Project:** CodeAlpha Frontend Development Internship — **Task 02**  
> **Repository Name:** `CodeAlpha_Calculator`

---

## Screenshots

### Desktop View (1440 × 900)
![NOVA Desktop Screenshot](assets/screenshot-desktop.png)

### Mobile View (375 × 812)
![NOVA Mobile Screenshot](assets/screenshot-mobile.png)

---

## Features

### Standard Calculator
- Basic arithmetic: Addition (`+`), Subtraction (`−`), Multiplication (`×`), Division (`÷`)
- Percentage (`%`) and nested parentheses `( )`
- Decimal input with duplicate-point prevention and automatic leading-zero insertion
- Positive / negative sign toggle (`+/−`)
- Clear All (`AC`), Clear Entry (`CE`), and token-aware Backspace (`⌫`)
- Real-time result preview while typing valid expressions
- Previous Answer (`ANS`) insertion and automatic result chaining on operators

### Scientific Calculator
- **Trigonometry:** `sin(x)`, `cos(x)`, `tan(x)` and inverse functions `sin⁻¹(x)`, `cos⁻¹(x)`, `tan⁻¹(x)` via `2nd` toggle
- **Hyperbolic:** `sinh(x)`, `cosh(x)`, `tanh(x)` and inverse `sinh⁻¹(x)`, `cosh⁻¹(x)`, `tanh⁻¹(x)`
- **Angle Modes:** `DEG` (Degrees) and `RAD` (Radians) with exact special-angle precision
- **Powers & Roots:** `x²`, `x³`, `xʸ` (right-associative `^`), `√x`, `∛x`
- **Logarithms & Exponentials:** `ln(x)`, `log(x)` (base 10), `eˣ`, `10ˣ`
- **Additional Math:** Factorial (`x!`), Absolute value (`|x|`), Reciprocal (`1/x`), Modulo (`mod`), Constants (`π`, `e`)
- **Scientific Notation:** `EXP` exponent entry (`E`) and `F-E` / `SCI` output formatting toggle
- **Memory Registers:** `MC` (Clear), `MR` (Recall), `M+` (Add), `M−` (Subtract), `MS` (Store)

### User Experience & Accessibility
- **Futuristic Glassmorphism:** Obsidian `#080B14` and midnight navy `#111827` surfaces with electric violet (`#8B5CF6`) and cyan (`#22D3EE`) accents
- **Theme Switching:** Smooth animated Dark / Light theme toggle persisted in `localStorage`
- **Persistent History:** Calculation history with timestamps, angle mode badges, one-click expression reuse, result insertion, copy button, and inline clear confirmation
- **Toast Notifications:** Instant visual feedback when copying results or updating memory
- **Fullscreen Mode:** Optional fullscreen toggle with graceful fallback
- **Accessible by Design:** Semantic HTML5 landmarks, ARIA labels, `aria-live` result announcements, visible `:focus-visible` outlines, and `prefers-reduced-motion` support
- **Responsive Layout:** Side-by-side calculator + history on desktop (`≥ 961px`) and compact calculator + slide-over history drawer on tablets and phones (`320px`–`960px`)

---

## Technologies Used

- **HTML5** — Semantic structure, accessible ARIA attributes, SVG branding
- **CSS3** — CSS Custom Properties, Flexbox/Grid, glassmorphism (`backdrop-filter`), responsive media queries, reduced-motion support
- **Vanilla JavaScript (ES6+)** — Modular zero-dependency architecture (`calculator-engine.js` + `script.js`)
- **Web Storage API (`localStorage`)** — Persistent theme, mode, angle unit, memory, and calculation history

No frameworks (React, Angular, Vue), backends, API keys, or external runtime dependencies are required.

---

## Project Structure

```text
CodeAlpha_Calculator/
├── index.html                  # Main application markup
├── style.css                   # Glassmorphic dark/light theme & responsive styles
├── calculator-engine.js        # Safe tokenizer, recursive-descent parser & evaluator
├── script.js                   # UI controller, keyboard, memory & localStorage history
├── README.md                   # Project documentation
├── assets/
│   ├── logo.svg                # Custom NOVA SVG logo
│   ├── screenshot-desktop.png  # Desktop layout screenshot (1440×900)
│   └── screenshot-mobile.png   # Mobile layout screenshot (375×812)
└── tests/
    └── calculator-tests.html   # Browser-runnable unit test suite (42 test cases)
```

---

## Installation & Running Locally

1. **Clone the repository:**
   ```bash
   git clone https://github.com/<your-username>/CodeAlpha_Calculator.git
   cd CodeAlpha_Calculator
   ```
2. **Run the application:**
   - **Direct open:** Double-click `index.html` to open it in any modern browser.
   - **Local static server (recommended):**
     ```bash
     npx serve .
     # or using Python:
     python -m http.server 8080
     ```
     Then visit `http://localhost:8080`.
3. **Run the unit tests:**
   Open `tests/calculator-tests.html` in your browser to view live pass/fail results for all 42 test cases.

---

## Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `0` – `9` | Enter digits |
| `.` | Decimal point |
| `+`, `-`, `*`, `/` | Addition, subtraction, multiplication, division |
| `^` | Power (`xʸ`) |
| `%` | Percentage |
| `!` | Factorial |
| `(`, `)` | Parentheses |
| `Enter` or `=` | Evaluate expression |
| `Backspace` | Delete last digit or function token |
| `Escape` | Clear all (`AC`) or close active drawer/dialog |

---

## Mathematical Engine Explanation

All expression parsing and evaluation is handled by `NovaEngine` inside `calculator-engine.js` **without using `eval()` or the `Function` constructor**.

### Parsing Pipeline
1. **Normalization:** Display operators (`−`, `×`, `÷`) are normalized to canonical symbols (`-`, `*`, `/`).
2. **Tokenization:** Scans numbers (including scientific notation like `1.5E3` or `1.5e-4`), constants (`π`, `e`), functions (`sin`, `sin⁻¹`, `ln`, `log`, `√`, `∛`, etc.), operators, and `ANS`.
3. **Implicit Multiplication:** Inserts multiplication tokens for adjacent terms such as `2(3+4)`, `2π`, or `3sin(30)`.
4. **Recursive-Descent Evaluation:** Enforces standard mathematical precedence from lowest to highest:
   - Addition / Subtraction (`+`, `-`)
   - Multiplication / Division / Modulo (`*`, `/`, `mod`)
   - Unary signs (`+`, `-`)
   - Right-associative Exponentiation (`^`, so `2^3^2` evaluates as `2^(3^2) = 512`)
   - Postfix operators (`!`, `%`, `²`, `³`)
   - Parentheses, constants, functions, and prefix roots (`√`, `∛`)
5. **Precision & Error Handling:** Cleans IEEE-754 binary floating-point artifacts (e.g., `0.1 + 0.2 → 0.3`), computes exact values at special degree/radian angles, trims unnecessary trailing zeros, and surfaces descriptive errors for division by zero, negative square roots, non-positive logarithms, factorial domain/overflow errors, and `tan` asymptotes.

### Percentage (`%`) vs. Modulo (`mod`) Behavior
- **Percentage (`%`)** is implemented as a **postfix unary operator** equivalent to dividing the preceding operand or parenthesized group by `100` (`x% = x / 100`).
  - Examples: `50% = 0.5`, `200 × 15% = 30`, `(20 + 30)% = 0.5`.
- **Modulo (`mod`)** is implemented as a **binary remainder operator** at the same precedence level as multiplication and division.
  - Example: `17 mod 5 = 2`.

---

## GitHub Pages Deployment

1. Push the project files to a GitHub repository named `CodeAlpha_Calculator`.
2. Go to **Settings → Pages** in your GitHub repository.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Select the `main` branch and `/ (root)` folder, then click **Save**.
5. Your live calculator will be published at `https://<your-username>.github.io/CodeAlpha_Calculator/`.

---

## Test Results & Known Limitations

### Executed Tests
Verified in headless Chromium (`tests/calculator-tests.html` and automated DOM/layout checks):
- **Calculation Engine Suite (`tests/calculator-tests.html`):** **42 / 42 Passed**
  - Covers all required cases (`5 + 3 = 8`, `10 - 4 = 6`, `6 × 7 = 42`, `100 ÷ 5 = 20`, `2 + 3 × 4 = 14`, `(2 + 3) × 4 = 20`, `2³ = 8`, `2^3^2 = 512`, `√144 = 12`, `∛27 = 3`, `5! = 120`, `0! = 1`, `sin(30°) = 0.5`, `cos(60°) = 0.5`, `tan(45°) = 1`, `sin(π/2) = 1` in `RAD`, `log(100) = 2`, `ln(e) = 1`, `0.1 + 0.2 = 0.3`, `1 ÷ 0` division-by-zero error, `√(-1)` domain error) plus inverse trig, hyperbolic, `mod`, `%`, scientific notation, implicit multiplication, and domain/overflow errors.
- **UI & Responsive Verification (`index.html`):** **28 / 29 Automated Checks Passed** with **0 JavaScript console/page errors**
  - Verified click calculations, real-time preview, `DEG` trig, `2nd` toggle, memory (`MS`, `MR`, `MC`), theme toggle & reload persistence, history persistence across reload, keyboard input (`5+3 Enter`, `Escape`), inline clear-history confirmation, mobile drawer open/close, and zero horizontal overflow / zero clipped buttons across `1440×900`, `1024×768`, `768×1024`, `375×812`, and `320×568` viewports.
  - Note on the 1 non-passing headless check: programmatic `.click()` in an automated headless iframe lacks Chromium transient user activation, causing browser clipboard security policy to decline the copy call (the app catches this gracefully and displays the `"Unable to copy to clipboard"` toast without crashing; real user clicks in a normal browser tab copy as expected).

### Known Limitations
- **Floating-Point Range:** Uses standard IEEE-754 64-bit floating-point arithmetic; values exceeding `~1.797e+308` report an overflow error, and factorials are capped at `170!`.
- **Real Numbers Only:** Complex/imaginary results (such as `√(-1)`) return a clear domain error rather than `i` notation.
- **Clipboard Permissions:** One-click copy via `navigator.clipboard` requires a user gesture and a secure context (`HTTPS`, `localhost`, or modern browser local tab); restricted embedded contexts fall back gracefully with a toast notification.

---

Built for **CodeAlpha Frontend Development Internship — Task 02**.
