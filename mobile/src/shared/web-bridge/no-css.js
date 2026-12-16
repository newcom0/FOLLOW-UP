// The website's shared/lib/utils.ts joins CSS class names with clsx and tailwind-merge. The phone has no CSS classes
// and never calls that helper, so metro.config.js gives the website's files this stand-in for both packages.
const join = (...parts) => parts.flat(Infinity).filter((p) => typeof p === "string" && p).join(" ");
module.exports = { clsx: join, default: join, twMerge: (s) => s, extendTailwindMerge: () => (s) => s };
