import type { Config } from "tailwindcss";

export default {
	darkMode: ["class"],
	content: [
		"./pages/**/*.{ts,tsx}",
		"./components/**/*.{ts,tsx}",
		"./app/**/*.{ts,tsx}",
		"./src/**/*.{ts,tsx}",
	],
	prefix: "",
	theme: {
		container: {
			center: true,
			padding: '2rem',
			screens: {
				'2xl': '1400px'
			}
		},
		extend: {
			colors: {
				border: 'hsl(var(--border))',
				input: 'hsl(var(--input))',
				ring: 'hsl(var(--ring))',
				background: 'hsl(var(--background))',
				foreground: 'hsl(var(--foreground))',
				primary: {
					DEFAULT: 'hsl(var(--primary))',
					foreground: 'hsl(var(--primary-foreground))'
				},
				secondary: {
					DEFAULT: 'hsl(var(--secondary))',
					foreground: 'hsl(var(--secondary-foreground))'
				},
				destructive: {
					DEFAULT: 'hsl(var(--destructive))',
					foreground: 'hsl(var(--destructive-foreground))'
				},
				muted: {
					DEFAULT: 'hsl(var(--muted))',
					foreground: 'hsl(var(--muted-foreground))'
				},
				accent: {
					DEFAULT: 'hsl(var(--accent))',
					foreground: 'hsl(var(--accent-foreground))'
				},
				popover: {
					DEFAULT: 'hsl(var(--popover))',
					foreground: 'hsl(var(--popover-foreground))'
				},
				card: {
					DEFAULT: 'hsl(var(--card))',
					foreground: 'hsl(var(--card-foreground))'
				},
				// Tool-module palette (AV summary, lecture summarizer): semantic scale mapped onto the
				// portal theme variables in index.css, so every module follows the same look.
				ink: {
					950: 'hsl(var(--ink-950) / <alpha-value>)', 900: 'hsl(var(--ink-900) / <alpha-value>)',
					850: 'hsl(var(--ink-850) / <alpha-value>)', 800: 'hsl(var(--ink-800) / <alpha-value>)',
					750: 'hsl(var(--ink-750) / <alpha-value>)', 700: 'hsl(var(--ink-700) / <alpha-value>)',
					600: 'hsl(var(--ink-600) / <alpha-value>)'
				},
				fog: {
					50: 'hsl(var(--fog-50) / <alpha-value>)', 100: 'hsl(var(--fog-100) / <alpha-value>)',
					200: 'hsl(var(--fog-200) / <alpha-value>)', 300: 'hsl(var(--fog-300) / <alpha-value>)',
					400: 'hsl(var(--fog-400) / <alpha-value>)', 500: 'hsl(var(--fog-500) / <alpha-value>)',
					600: 'hsl(var(--fog-600) / <alpha-value>)'
				},
				brand: {
					300: 'hsl(var(--brand-300) / <alpha-value>)', 400: 'hsl(var(--brand-400) / <alpha-value>)',
					500: 'hsl(var(--brand-500) / <alpha-value>)', 600: 'hsl(var(--brand-600) / <alpha-value>)'
				},
				plum: {
					300: 'hsl(var(--plum-300) / <alpha-value>)', 400: 'hsl(var(--plum-400) / <alpha-value>)',
					500: 'hsl(var(--plum-500) / <alpha-value>)'
				},
				lagoon: {
					300: 'hsl(var(--lagoon-300) / <alpha-value>)', 400: 'hsl(var(--lagoon-400) / <alpha-value>)',
					500: 'hsl(var(--lagoon-500) / <alpha-value>)'
				},
				danger: 'hsl(var(--danger) / <alpha-value>)',
				warn: 'hsl(var(--warn) / <alpha-value>)',
				ok: 'hsl(var(--ok) / <alpha-value>)',
				university: {
					blue: 'hsl(var(--university-blue))',
					'blue-light': 'hsl(var(--university-blue-light))',
					'blue-dark': 'hsl(var(--university-blue-dark))'
				},
				table: {
					header: 'hsl(var(--table-header))',
					'row-alt': 'hsl(var(--table-row-alt))'
				},
				sidebar: {
					DEFAULT: 'hsl(var(--sidebar-background))',
					foreground: 'hsl(var(--sidebar-foreground))',
					primary: 'hsl(var(--sidebar-primary))',
					'primary-foreground': 'hsl(var(--sidebar-primary-foreground))',
					accent: 'hsl(var(--sidebar-accent))',
					'accent-foreground': 'hsl(var(--sidebar-accent-foreground))',
					border: 'hsl(var(--sidebar-border))',
					ring: 'hsl(var(--sidebar-ring))'
				}
			},
			borderRadius: {
				xs: '0.125rem',
				lg: 'var(--radius)',
				md: 'calc(var(--radius) - 2px)',
				sm: 'calc(var(--radius) - 4px)'
			},
			keyframes: {
				'accordion-down': {
					from: {
						height: '0'
					},
					to: {
						height: 'var(--radix-accordion-content-height)'
					}
				},
				'accordion-up': {
					from: {
						height: 'var(--radix-accordion-content-height)'
					},
					to: {
						height: '0'
					}
				}
			},
			animation: {
				'accordion-down': 'accordion-down 0.2s ease-out',
				'accordion-up': 'accordion-up 0.2s ease-out'
			}
		}
	},
	plugins: [require("tailwindcss-animate")],
} satisfies Config;
