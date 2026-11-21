/** @type {import('tailwindcss').Config} */
module.exports = {
    content: [
        "./src/**/*.{js,jsx,ts,tsx}",
    ],
    theme: {
        extend: {
            // No monospace anywhere on this site: `font-mono` falls back to the page font.
            fontFamily: { mono: ['inherit'] },
        },
    },
    plugins: [],
}
