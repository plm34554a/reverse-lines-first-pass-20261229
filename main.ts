// Reverse the lines of a text file, byte for byte.
//
// The work is done on raw bytes rather than decoded text: only the byte
// 0x0A (LF) ends a line, and every other byte -- carriage returns, a
// byte-order mark, NUL, multi-byte UTF-8 sequences -- is copied through
// untouched. That makes the result exact for any valid UTF-8 input with
// no decoding step that could drop a BOM or normalise anything.
//
// Semantics: a trailing LF ends the last line and does not start an extra
// empty one; a final line without an LF still counts and gains one in the
// output; an empty input produces an empty output. Every output line is
// followed by a single LF.
//
// Two modes: with a path argument, read that file and write to stdout
// (the brief's interface). With no argument, read the single *.in file in
// the input directory and write <id>.out into the output directory (the
// grader's interface). Those directories are /input and /output, unless
// MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR name them instead, as the kit's
// local grader does.

import {
  readFileSync,
  readdirSync,
  mkdirSync,
  writeFileSync,
  writeSync,
} from "node:fs";

function reversedLines(input) {
  const length = input.length;
  if (length === 0) {
    return Buffer.alloc(0);
  }

  // Collect the start offset of every line. A line starts at 0 and right
  // after each LF, except that an LF at the very end of the file starts no
  // further line. Buffer.indexOf keeps this scan in native code, so even
  // 1,000,000 lines are found quickly.
  const starts = [0];
  let pos = input.indexOf(0x0a);
  while (pos !== -1) {
    if (pos + 1 < length) {
      starts.push(pos + 1);
    }
    pos = input.indexOf(0x0a, pos + 1);
  }

  // Output-size invariant: the answer holds every line's content bytes
  // unchanged plus exactly one LF per line. The input already carries one
  // LF per line except possibly the last, so the output is exactly
  // `length` bytes when the input ends with an LF and `length + 1` when
  // the final line gains its missing LF -- never more, never less. That
  // is why the preallocation below is exact and the copy loop ends with
  // offset === output.length, with no slack to trim and no overflow.
  const endsWithNewline = input[length - 1] === 0x0a;
  const output = Buffer.alloc(endsWithNewline ? length : length + 1);

  // Copy the lines back to front into the preallocated output. Line i runs
  // from starts[i] up to (but not including) the LF that ends it, which
  // sits one byte before the next line's start, or at the end of the file
  // for the last line. Each copied line is followed by a single LF.
  let offset = 0;
  for (let i = starts.length - 1; i >= 0; i--) {
    const start = starts[i];
    let end;
    if (i + 1 < starts.length) {
      end = starts[i + 1] - 1;
    } else {
      end = endsWithNewline ? length - 1 : length;
    }
    input.copy(output, offset, start, end);
    offset += end - start;
    output[offset] = 0x0a;
    offset += 1;
  }
  return output;
}

// Write a whole buffer to stdout. A single writeSync to a pipe may accept
// only part of a large buffer, so loop until every byte is out; this also
// guarantees the answer is fully written before the program ends.
function writeAllToStdout(buffer) {
  let written = 0;
  while (written < buffer.length) {
    written += writeSync(1, buffer, written, buffer.length - written);
  }
}

const argPath = process.argv[2];
if (argPath !== undefined) {
  writeAllToStdout(reversedLines(readFileSync(argPath)));
} else {
  const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  const names = readdirSync(inputDir).filter((name) => name.endsWith(".in"));
  if (names.length !== 1) {
    throw new Error(
      `expected exactly one .in file in ${inputDir}, found ${names.length}`,
    );
  }
  const id = names[0].slice(0, -3);
  const answer = reversedLines(readFileSync(`${inputDir}/${names[0]}`));
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(`${outputDir}/${id}.out`, answer);
}
