import { readFileSync } from 'node:fs';

/**
 * The intrinsic pixel size of an image file, read from its own header.
 *
 * Exists so a page can declare width and height on an <img> without anyone
 * retyping numbers that then drift from the file. /speaking/ served seven
 * photographs with no dimensions at all, so the page reflowed as they arrived,
 * while /about/, /podcast/ and the home page declared a hard 400x400 for
 * derivatives whose real aspect ratio nothing had checked.
 *
 * Node core only, no sharp: this runs inside the Astro page bundle, and a
 * native module there buys nothing that forty lines of header parsing does not.
 * Validated against sharp's own metadata on every image this site serves.
 *
 * Returns null rather than guessing when the format is not one of the three the
 * site uses, or the header is truncated - a caller that cannot get a real size
 * should emit no width and height, not a wrong one.
 */
export function imageSize(file) {
	let b;
	try {
		b = readFileSync(file);
	} catch {
		return null;
	}
	return pngSize(b) ?? webpSize(b) ?? jpegSize(b);
}

function pngSize(b) {
	// 8-byte signature, then the IHDR chunk: length, type, width, height.
	if (b.length < 24) return null;
	if (b.readUInt32BE(0) !== 0x89504e47 || b.toString('latin1', 12, 16) !== 'IHDR') return null;
	return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

function webpSize(b) {
	if (b.length < 30) return null;
	if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return null;
	const fourcc = b.toString('latin1', 12, 16);

	if (fourcc === 'VP8 ') {
		// Key frame: 3-byte frame tag, 3-byte sync code, then 14-bit w and h.
		const f = 20;
		if (b[f + 3] !== 0x9d || b[f + 4] !== 0x01 || b[f + 5] !== 0x2a) return null;
		return { width: b.readUInt16LE(f + 6) & 0x3fff, height: b.readUInt16LE(f + 8) & 0x3fff };
	}
	if (fourcc === 'VP8L') {
		// Signature byte, then 14 bits of width-1 and 14 bits of height-1.
		if (b[20] !== 0x2f) return null;
		const bits = b.readUInt32LE(21);
		return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
	}
	if (fourcc === 'VP8X') {
		// Extended format: flags, then 24-bit canvas width-1 and height-1.
		return {
			width: (b[24] | (b[25] << 8) | (b[26] << 16)) + 1,
			height: (b[27] | (b[28] << 8) | (b[29] << 16)) + 1,
		};
	}
	return null;
}

function jpegSize(b) {
	if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
	// Walk the marker segments to the start-of-frame, which carries the size.
	// 0xC4, 0xC8 and 0xCC are Huffman/arithmetic tables, not frame headers.
	let i = 2;
	while (i + 9 < b.length) {
		if (b[i] !== 0xff) {
			i++;
			continue;
		}
		const marker = b[i + 1];
		if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
			i += 2;
			continue;
		}
		const length = b.readUInt16BE(i + 2);
		if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
			return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
		}
		if (length < 2) return null;
		i += 2 + length;
	}
	return null;
}
