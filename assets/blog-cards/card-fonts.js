// Records which web fonts actually LOADED onto <html data-fonts-loaded="A|B">, so
// scripts/make-hook-cards.mjs can refuse a card rendered in a fallback face.
document.fonts.ready.then(() => {
	const loaded = [...document.fonts]
		.filter((f) => f.status === 'loaded')
		.map((f) => f.family.replace(/["']/g, ''));
	document.documentElement.dataset.fontsLoaded = [...new Set(loaded)].join('|');
});
