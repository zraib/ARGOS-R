import type { Config } from "tailwindcss";

/**
 * Tokens de design IRIS.
 *
 * DEUX FAMILLES, par ordre de préférence pour du code neuf :
 *
 * 1. Les tokens SÉMANTIQUES (`bg-surface`, `text-fg`, `border-line`, `text-sec`…) :
 *    des variables CSS déclarées dans `globals.css`, qui changent seules avec le
 *    thème. Un écran écrit avec eux n'a pas besoin de variante `dark:`.
 * 2. Les palettes `rdia` (encres et surfaces) et `or` (or de l'insigne), que
 *    les tokens sémantiques reprennent : des surfaces sombres presque neutres,
 *    à peine teintées de vert, sur lesquelles les couleurs d'état (rouge,
 *    ambre, vert) se détachent.
 *
 * Les contrastes texte/fond de ces valeurs sont vérifiés par
 * `src/lib/__tests__/design-tokens.test.ts` (WCAG AA).
 *
 * Les couleurs sont déclarées au format canal `rgb(r g b / <alpha-value>)` pour
 * que les modificateurs d'opacité Tailwind (ex. `bg-or-500/15`) fonctionnent.
 */
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        // --- tokens sémantiques (voir globals.css) ---
        app: token("bg"),
        surface: {
          DEFAULT: token("surface"),
          2: token("surface-2"),
          3: token("surface-3"),
        },
        line: {
          DEFAULT: token("line"),
          strong: token("line-strong"),
          // Contour d'un champ de saisie (3:1 sur chaque surface).
          field: token("field"),
        },
        fg: {
          DEFAULT: token("fg"),
          2: token("fg-2"),
          3: token("fg-3"),
        },
        accent: {
          DEFAULT: token("accent"),
          fill: token("accent-fill"),
          on: token("accent-on"),
        },
        // Couleur de la section courante : posée par `data-section` sur un
        // conteneur (coquille, carte de l'accueil).
        sec: token("sec"),
        // Séries SANS état d'un graphique (`--serie-cat-*`), dans leur ordre
        // fixe : pour une marque pleine. Un trait SVG passe par `palette.ts`.
        serie: {
          1: token("serie-cat-1"),
          2: token("serie-cat-2"),
          3: token("serie-cat-3"),
          4: token("serie-cat-4"),
        },
        // Vigilance d'un aléa (jaune, orange, rouge), pour une marque pleine.
        vigi: { 2: token("vigi-2"), 3: token("vigi-3"), 4: token("vigi-4") },
        // Anneau de focus du thème courant.
        focus: token("focus"),
        // Vert de l'insigne — identité, bouton primaire du thème clair.
        brand: {
          400: "rgb(63 153 104 / <alpha-value>)",
          500: "rgb(45 122 74 / <alpha-value>)",
          600: "rgb(27 77 46 / <alpha-value>)",
          700: "rgb(22 61 36 / <alpha-value>)",
        },
        // Encres et surfaces (noms historiques). 50–400 : textes sur fond
        // sombre, du plus fort au plus discret. 500–600 : traits et reliefs du
        // thème sombre, encre du thème clair. 700–900 : cartes, chrome, fond.
        rdia: {
          50: "rgb(238 242 238 / <alpha-value>)",
          100: "rgb(209 219 213 / <alpha-value>)",
          200: "rgb(171 186 177 / <alpha-value>)",
          300: "rgb(144 162 153 / <alpha-value>)",
          400: "rgb(123 142 133 / <alpha-value>)",
          500: "rgb(53 70 63 / <alpha-value>)",
          600: "rgb(36 50 45 / <alpha-value>)",
          700: "rgb(24 35 31 / <alpha-value>)",
          800: "rgb(17 26 23 / <alpha-value>)",
          900: "rgb(11 17 15 / <alpha-value>)",
        },
        // Or — actions, état actif, jauges
        or: {
          50: "rgb(251 246 229 / <alpha-value>)",
          100: "rgb(246 236 200 / <alpha-value>)",
          200: "rgb(240 222 160 / <alpha-value>)",
          300: "rgb(235 207 122 / <alpha-value>)",
          400: "rgb(221 187 92 / <alpha-value>)",
          500: "rgb(208 171 75 / <alpha-value>)",
          600: "rgb(168 135 58 / <alpha-value>)",
          700: "rgb(126 102 46 / <alpha-value>)",
          800: "rgb(92 75 37 / <alpha-value>)",
          900: "rgb(61 51 30 / <alpha-value>)",
        },
        // Neutres. L'échelle SUIT LE THÈME (variables de globals.css) : 50–300
        // sont des fonds et des traits, 400–900 des textes, du plus discret au
        // plus fort — dans le thème sombre comme dans le clair. Un écran qui a
        // oublié sa variante `dark:` reste ainsi lisible. Teintés de vert pour
        // s'accorder aux encres ; 400 et au-delà passent le contraste AA.
        gray: {
          50: token("gray-50"),
          100: token("gray-100"),
          200: token("gray-200"),
          300: token("gray-300"),
          400: token("gray-400"),
          500: token("gray-500"),
          600: token("gray-600"),
          700: token("gray-700"),
          800: token("gray-800"),
          900: token("gray-900"),
        },
        // Danger — rouge
        danger: {
          50: "rgb(254 242 242 / <alpha-value>)",
          100: "rgb(254 226 226 / <alpha-value>)",
          400: "rgb(248 113 113 / <alpha-value>)",
          500: "rgb(239 68 68 / <alpha-value>)",
          600: "rgb(220 38 38 / <alpha-value>)",
        },
      },
      // L'or EN TEXTE change avec le thème : l'or de l'insigne se lit sur fond
      // sombre, pas sur blanc (2,3:1). Les fonds et bordures `or-*` ne bougent pas.
      textColor: {
        or: {
          500: token("or-text-500"),
          600: token("or-text-600"),
        },
      },
      fontFamily: {
        // Une seule pile pour les trois langues : Inter dessine le latin et
        // les chiffres, Amiri l'arabe (Inter n'en a pas les glyphes). Le
        // fichier Amiri n'est téléchargé que si la page contient de l'arabe
        // (plages `unicode-range` de public/fonts/fonts.css).
        sans: [
          "Inter",
          "Amiri",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        mono: [
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "monospace",
        ],
      },
      borderRadius: {
        card: "14px",
      },
      boxShadow: {
        card: "var(--shadow-card)",
        raised: "var(--shadow-raised)",
        overlay: "var(--shadow-overlay)",
      },
      keyframes: {
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "fade-in-up": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      // Ouverture d'un menu, d'une boîte, d'un toast : 180 ms, opacité et
      // translation seulement (docs/11-design-system.md § 3).
      animation: {
        "fade-in": "fade-in 0.18s ease-out both",
        "fade-in-up": "fade-in-up 0.18s ease-out both",
      },
    },
  },
  plugins: [],
};

export default config;
