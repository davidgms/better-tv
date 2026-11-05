/*
 * A JavaScript (ES5) port of a Java port of Project Nayuki's QR Code generator library
 * (https://www.nayuki.io/page/qr-code-generator-library), cut down to byte mode, level M and versions 1 to 10.
 *
 * Copyright (c) Project Nayuki. (MIT License)
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
 * documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
 * rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
 * persons to whom the Software is furnished to do so, subject to the following conditions:
 * - The above copyright notice and this permission notice shall be included in all copies or substantial portions of
 *   the Software.
 * - The Software is provided "as is", without warranty of any kind, express or implied, including but not limited to
 *   the warranties of merchantability, fitness for a particular purpose and noninfringement. In no event shall the
 *   authors or copyright holders be liable for any claim, damages or other liability, whether in an action of
 *   contract, tort or otherwise, arising from, out of or in connection with the Software or the use or other dealings
 *   in the Software.
 */
(function () {
    'use strict';

    // Level M, versions 1 to 10: error correction codewords per block, and blocks.
    var ECC_PER_BLOCK = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
    var BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
    var FINDER = [true, false, true, true, true, false, true, false, false, false, false];

    function grid(size) {
        var out = [], y, x, row;
        for (y = 0; y < size; y++) {
            row = [];
            for (x = 0; x < size; x++) row.push(false);
            out.push(row);
        }
        return out;
    }

    function zeros(n) {
        var out = [];
        while (n-- > 0) out.push(0);
        return out;
    }

    // mask: 0 to 7, or -1 for the one with the lowest penalty. Returns {modules, version, mask}.
    function encodeBytes(data, mask) {
        var version = 1;
        while (data.length > capacity(version)) {
            if (++version > 10) throw new Error('too long for a QR code: ' + data.length + ' bytes');
        }
        var size = version * 4 + 17, modules = grid(size), func = grid(size);
        drawFunctions(version, modules, func);
        drawCodewords(interleave(version, codewords(version, data)), modules, func);
        if (mask < 0) {
            var best = Infinity, m, score;
            for (m = 0; m < 8; m++) {
                applyMask(m, modules, func);
                drawFormat(m, modules, func);
                score = penalty(modules);
                if (score < best) {
                    best = score;
                    mask = m;
                }
                applyMask(m, modules, func);   // XOR again: undone
            }
        }
        applyMask(mask, modules, func);
        drawFormat(mask, modules, func);
        return {modules: modules, version: version, mask: mask};
    }

    // Data bytes a version holds in byte mode (after the 4-bit mode and the character count).
    function capacity(version) {
        return dataCodewords(version) - (version < 10 ? 2 : 3);
    }

    function rawModules(version) {
        var n = (16 * version + 128) * version + 64;
        if (version >= 2) {
            var align = Math.floor(version / 7) + 2;
            n -= (25 * align - 10) * align - 55;
            if (version >= 7) n -= 36;
        }
        return n;
    }

    function dataCodewords(version) {
        return Math.floor(rawModules(version) / 8) - ECC_PER_BLOCK[version] * BLOCKS[version];
    }

    // Function patterns

    function set(modules, func, x, y, dark) {
        modules[y][x] = dark;
        func[y][x] = true;
    }

    function drawFunctions(version, modules, func) {
        var size = modules.length, i, j, dx, dy;
        for (i = 0; i < size; i++) {   // timing
            set(modules, func, 6, i, i % 2 === 0);
            set(modules, func, i, 6, i % 2 === 0);
        }
        drawFinder(modules, func, 3, 3);
        drawFinder(modules, func, size - 4, 3);
        drawFinder(modules, func, 3, size - 4);
        var align = alignmentPositions(version), n = align.length;
        for (i = 0; i < n; i++) {
            for (j = 0; j < n; j++) {
                if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;   // the finders
                for (dy = -2; dy <= 2; dy++) {
                    for (dx = -2; dx <= 2; dx++) {
                        set(modules, func, align[i] + dx, align[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
                    }
                }
            }
        }
        drawFormat(0, modules, func);   // reserves the format areas; drawn again with the real mask
        if (version >= 7) {
            var rem = version;
            for (i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
            var bits = version << 12 | rem;
            for (i = 0; i < 18; i++) {
                var dark = ((bits >>> i) & 1) !== 0, a = size - 11 + i % 3, b = Math.floor(i / 3);
                set(modules, func, a, b, dark);
                set(modules, func, b, a, dark);
            }
        }
    }

    // A finder (7x7 with its light separator) centered on x, y.
    function drawFinder(modules, func, x, y) {
        var size = modules.length, dx, dy, xx, yy, d;
        for (dy = -4; dy <= 4; dy++) {
            for (dx = -4; dx <= 4; dx++) {
                xx = x + dx;
                yy = y + dy;
                d = Math.max(Math.abs(dx), Math.abs(dy));
                if (xx >= 0 && xx < size && yy >= 0 && yy < size) set(modules, func, xx, yy, d !== 2 && d !== 4);
            }
        }
    }

    function alignmentPositions(version) {
        if (version === 1) return [];
        var n = Math.floor(version / 7) + 2;
        var step = Math.floor((version * 4 + n * 2 + 1) / (n * 2 - 2)) * 2;
        var out = zeros(n), i, pos;
        out[0] = 6;
        for (i = n - 1, pos = version * 4 + 10; i >= 1; i--, pos -= step) out[i] = pos;
        return out;
    }

    // The 15 format bits (level M = 00, the mask), twice.
    function drawFormat(mask, modules, func) {
        var rem = mask, i;   // M's two level bits are 00
        for (i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
        var bits = (mask << 10 | rem) ^ 0x5412, size = modules.length;
        for (i = 0; i <= 5; i++) set(modules, func, 8, i, bit(bits, i));
        set(modules, func, 8, 7, bit(bits, 6));
        set(modules, func, 8, 8, bit(bits, 7));
        set(modules, func, 7, 8, bit(bits, 8));
        for (i = 9; i < 15; i++) set(modules, func, 14 - i, 8, bit(bits, i));
        for (i = 0; i < 8; i++) set(modules, func, size - 1 - i, 8, bit(bits, i));
        for (i = 8; i < 15; i++) set(modules, func, 8, size - 15 + i, bit(bits, i));
        set(modules, func, 8, size - 8, true);   // the dark module
    }

    function bit(value, i) {
        return ((value >>> i) & 1) !== 0;
    }

    // Data and error correction

    // Mode, count, the bytes, terminator and padding: the version's data codewords.
    function codewords(version, data) {
        var out = zeros(dataCodewords(version)), at = [0], i, pad;
        append(out, at, 4, 4);   // byte mode
        append(out, at, data.length, version < 10 ? 8 : 16);
        for (i = 0; i < data.length; i++) append(out, at, data[i] & 0xFF, 8);
        var capacityBits = out.length * 8;
        append(out, at, 0, Math.min(4, capacityBits - at[0]));   // terminator
        append(out, at, 0, (8 - at[0] % 8) % 8);
        for (pad = 0xEC; at[0] < capacityBits; pad ^= 0xEC ^ 0x11) append(out, at, pad, 8);
        return out;
    }

    function append(out, at, value, bits) {
        for (var i = bits - 1; i >= 0; i--, at[0]++) {
            if (((value >>> i) & 1) !== 0) out[at[0] >>> 3] |= 0x80 >>> (at[0] & 7);
        }
    }

    // Splits the data into blocks, adds each one's Reed-Solomon codewords, and interleaves them.
    function interleave(version, data) {
        var blocks = BLOCKS[version], ecc = ECC_PER_BLOCK[version], raw = Math.floor(rawModules(version) / 8);
        var shortBlocks = blocks - raw % blocks, shortLen = Math.floor(raw / blocks);
        var divisor = rsDivisor(ecc), all = [], i, j, k, len, block, rem;
        for (i = 0, k = 0; i < blocks; i++) {
            len = shortLen - ecc + (i < shortBlocks ? 0 : 1);
            block = data.slice(k, k + len);
            while (block.length < shortLen + 1 - ecc) block.push(0);
            rem = rsRemainder(data, k, len, divisor);
            all.push(block.concat(rem));
            k += len;
        }
        var out = [];
        for (i = 0; i < shortLen + 1; i++) {
            for (j = 0; j < blocks; j++) {
                if (i !== shortLen - ecc || j >= shortBlocks) out.push(all[j][i]);   // short blocks have no byte there
            }
        }
        return out;
    }

    function rsDivisor(degree) {
        var out = zeros(degree), root = 1, i, j;
        out[degree - 1] = 1;
        for (i = 0; i < degree; i++) {
            for (j = 0; j < degree; j++) {
                out[j] = gfMultiply(out[j], root);
                if (j + 1 < degree) out[j] ^= out[j + 1];
            }
            root = gfMultiply(root, 0x02);
        }
        return out;
    }

    function rsRemainder(data, from, len, divisor) {
        var out = zeros(divisor.length), i, j, factor;
        for (i = from; i < from + len; i++) {
            factor = data[i] ^ out.shift();
            out.push(0);
            for (j = 0; j < out.length; j++) out[j] ^= gfMultiply(divisor[j], factor);
        }
        return out;
    }

    // Multiplication in GF(2^8) modulo x^8 + x^4 + x^3 + x^2 + 1.
    function gfMultiply(x, y) {
        var z = 0;
        for (var i = 7; i >= 0; i--) {
            z = (z << 1) ^ ((z >>> 7) * 0x11D);
            z ^= ((y >>> i) & 1) * x;
        }
        return z;
    }

    // Two columns at a time from the right, up then down, skipping the vertical timing column.
    function drawCodewords(data, modules, func) {
        var size = modules.length, i = 0, right, vert, j, x, y, upward;
        for (right = size - 1; right >= 1; right -= 2) {
            if (right === 6) right = 5;
            for (vert = 0; vert < size; vert++) {
                for (j = 0; j < 2; j++) {
                    x = right - j;
                    upward = ((right + 1) & 2) === 0;
                    y = upward ? size - 1 - vert : vert;
                    if (!func[y][x] && i < data.length * 8) {
                        modules[y][x] = ((data[i >>> 3] >>> (7 - (i & 7))) & 1) !== 0;
                        i++;
                    }
                }
            }
        }
    }

    // Masks

    function applyMask(mask, modules, func) {
        var size = modules.length, x, y, invert;
        for (y = 0; y < size; y++) {
            for (x = 0; x < size; x++) {
                switch (mask) {
                    case 0: invert = (x + y) % 2 === 0; break;
                    case 1: invert = y % 2 === 0; break;
                    case 2: invert = x % 3 === 0; break;
                    case 3: invert = (x + y) % 3 === 0; break;
                    case 4: invert = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
                    case 5: invert = x * y % 2 + x * y % 3 === 0; break;
                    case 6: invert = (x * y % 2 + x * y % 3) % 2 === 0; break;
                    default: invert = ((x + y) % 2 + x * y % 3) % 2 === 0;
                }
                if (invert && !func[y][x]) modules[y][x] = !modules[y][x];
            }
        }
    }

    // The standard's four penalties: runs of 5 or more, 2x2 blocks, finder-like patterns, and dark/light balance.
    function penalty(m) {
        var size = m.length, score = 0, dark = 0, pass, a, b, run, x, y;
        for (pass = 0; pass < 2; pass++) {
            for (a = 0; a < size; a++) {
                run = 1;
                for (b = 1; b <= size; b++) {
                    if (b < size && at(m, pass, a, b) === at(m, pass, a, b - 1)) {
                        run++;
                    } else {
                        if (run >= 5) score += 3 + run - 5;
                        run = 1;
                    }
                }
                for (b = 0; b + 11 <= size; b++) {
                    if (finderLike(m, pass, a, b, false) || finderLike(m, pass, a, b, true)) score += 40;
                }
            }
        }
        for (y = 0; y < size; y++) {
            for (x = 0; x < size; x++) {
                if (m[y][x]) dark++;
                if (x + 1 < size && y + 1 < size && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) {
                    score += 3;
                }
            }
        }
        var total = size * size;
        score += (Math.floor((Math.abs(dark * 20 - total * 10) + total - 1) / total) - 1) * 10;
        return score;
    }

    // Row a (pass 0) or column a (pass 1), module b.
    function at(m, pass, a, b) {
        return pass === 0 ? m[a][b] : m[b][a];
    }

    // 1:1:3:1:1 dark-light-dark with four light modules after it (or before it, reversed).
    function finderLike(m, pass, a, b, reversed) {
        for (var i = 0; i < 11; i++) {
            if (at(m, pass, a, b + i) !== FINDER[reversed ? 10 - i : i]) return false;
        }
        return true;
    }

    window.QR = {
        // The modules, [y][x], true = dark, without the quiet zone (4 modules of light around it).
        encode: function (text) {
            var s = unescape(encodeURIComponent(text)), bytes = [], i;
            for (i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i));
            return encodeBytes(bytes, -1).modules;
        },
        encodeBytes: encodeBytes
    };
})();
